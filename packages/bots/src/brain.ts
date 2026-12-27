import { PERSONAS, ROLES, type PersonaDef, type PersonaId, type RoleId } from '@lastlantern/content';
import { Drbg } from '@lastlantern/rules';
import type { AnyClientEvent, Difficulty, MatchStateView } from '@lastlantern/protocol';
import { LINES, poolFor, render, type LineKey } from './dialogue';
import { buildNameIndex, parseMessage, type NameIndex } from './parse';

export type BotIntent =
  | { kind: 'chat'; channel: 'public' | 'veil' | 'afterlife'; text: string }
  | { kind: 'night'; targetId: string | null }
  | { kind: 'ballot'; targetId: string }
  | { kind: 'ready'; ready: boolean };

interface Task {
  at: number;
  phaseId: number;
  label: string;
  run: () => BotIntent[];
}

export interface BotOptions {
  id: string;
  persona: PersonaId;
  difficulty: Difficulty;
  seed: string;
}

const NOISE: Record<Difficulty, number> = { easy: 2.2, normal: 1.1, hard: 0.45 };
const MIN_GAP_MS = 3_500;

/**
 * A deterministic bot. It only ever sees what the server's projection gives its seat —
 * exactly what a human in that seat would see — and every intent it produces goes through
 * the same validator as human input.
 */
export class BotBrain {
  readonly id: string;
  readonly persona: PersonaDef;
  readonly difficulty: Difficulty;
  private rng: Drbg;
  private view: MatchStateView | null = null;
  private names: NameIndex = buildNameIndex([]);
  private seen = new Set<string>();
  private phaseId = -1;
  private tasks: Task[] = [];
  private lastSpokeAt = -Infinity;
  private clock = 0;

  // memory — built only from this seat's visible events
  private suspicion = new Map<string, number>();
  private activity = new Map<string, number>();
  private roundAcc = new Map<string, Set<string>>();
  private accusations = new Map<string, Map<string, number>>();
  private defenses = new Map<string, Set<string>>();
  private claims = new Map<string, { role: RoleId; round: number }>();
  private reports: { by: string; target: string; acted: boolean; round: number }[] = [];
  private myObs: { target: string; acted: boolean; round: number }[] = [];
  private sharedObs = new Set<number>();
  private accusedMeBy = new Map<string, number>();
  private questionsForMe: string[] = [];
  private victims: { id: string; round: number }[] = [];
  private removedVeil = new Set<string>();
  private removedGuests = new Set<string>();
  private voteLog: { round: number; voter: string; choice: string }[] = [];
  private teammateProposals = new Map<string, string | null>();
  private claimedRole: RoleId | null = null;
  private fakeClaim: { target: string; acted: boolean } | null = null;
  private reactedRound = -1;
  private noiseCache = new Map<string, number>();
  private repliesThisPhase = 0;
  private spokeThisPhase = 0;
  private lastAccused: string | null = null;

  constructor(opts: BotOptions) {
    this.id = opts.id;
    this.persona = PERSONAS[opts.persona] ?? PERSONAS.analytical;
    this.difficulty = opts.difficulty;
    this.rng = new Drbg(opts.seed, `bot:${opts.id}`);
  }

  // -------------------------------------------------------------------------
  // utilities

  private rand(): number {
    return this.rng.nextUint32() / 0x1_0000_0000;
  }

  private chance(p: number): boolean {
    return this.rand() < p;
  }

  private pick<T>(arr: readonly T[]): T {
    return arr[this.rng.nextInt(arr.length)]!;
  }

  private name(id: string): string {
    return this.view?.players.find((p) => p.id === id)?.name ?? 'someone';
  }

  private usedTemplates = new Set<string>();
  private heard: string[] = [];

  /** Pick a line, avoiding templates this bot used and texts anyone said recently. */
  private line(key: Exclude<LineKey, 'reasons'>, vars: Record<string, string> = {}): string {
    const pool = poolFor(key, this.persona.id);
    const fresh = pool.filter((t) => !this.usedTemplates.has(t));
    const candidates = fresh.length ? fresh : pool;
    let chosen = this.pick(candidates);
    for (let i = 0; i < 6; i++) {
      const text = render(chosen, vars);
      if (!this.heard.includes(text)) break;
      chosen = this.pick(candidates);
    }
    this.usedTemplates.add(chosen);
    if (fresh.length <= 1) for (const t of pool) this.usedTemplates.delete(t);
    return render(chosen, vars);
  }

  private get me() {
    return this.view?.me ?? null;
  }

  private get role(): RoleId | null {
    return this.me?.role ?? null;
  }

  private get isVeil(): boolean {
    return this.role === 'veil';
  }

  private living(): string[] {
    return (this.view?.players ?? []).filter((p) => p.alive).map((p) => p.id);
  }

  private livingOthers(): string[] {
    return this.living().filter((id) => id !== this.id);
  }

  private teammates(): Set<string> {
    return new Set(this.me?.teammates ?? []);
  }

  private bump(map: Map<string, number>, key: string, by = 1) {
    map.set(key, (map.get(key) ?? 0) + by);
  }

  private noise(target: string): number {
    const round = this.view?.phase.round ?? 0;
    const key = `${round}:${target}`;
    let v = this.noiseCache.get(key);
    if (v === undefined) {
      v = (this.rand() * 2 - 1) * NOISE[this.difficulty];
      this.noiseCache.set(key, v);
    }
    return v;
  }

  // -------------------------------------------------------------------------
  // ingestion

  /** Feed the bot its latest projection and any newly visible events. */
  observe(state: MatchStateView, events: AnyClientEvent[], now: number): void {
    const firstView = this.view === null;
    this.view = state;
    this.clock = now;
    if (firstView || this.names.ids.length !== state.players.length) {
      this.names = buildNameIndex(state.players.map((p) => ({ id: p.id, name: p.name })));
    }
    for (const e of events) {
      if (this.seen.has(e.id)) continue;
      this.seen.add(e.id);
      this.ingest(e);
    }
    if (state.phase.id !== this.phaseId) {
      this.phaseId = state.phase.id;
      this.onPhase(state, now);
    }
  }

  private ingest(e: AnyClientEvent): void {
    switch (e.type) {
      case 'chat.message': {
        const { from, channel, text } = e.data;
        this.heard.push(text);
        if (this.heard.length > 40) this.heard.shift();
        if (from === this.id) return;
        if (channel === 'public') this.onPublicChat(from, text, e.round);
        if (channel === 'veil') {
          const parsed = parseMessage(text, this.names, from);
          const target = parsed.mentioned.find((id) => !this.teammates().has(id) && id !== this.id);
          if (target) this.teammateProposals.set(from, target);
        }
        return;
      }
      case 'veil.proposal':
        if (e.data.from !== this.id) this.teammateProposals.set(e.data.from, e.data.targetId);
        return;
      case 'observation.received':
        this.myObs.push({ target: e.data.target, acted: e.data.acted, round: e.data.round });
        return;
      case 'night.resolved':
        if (e.data.removed) {
          this.victims.push({ id: e.data.removed, round: e.round });
          // Whoever the victim suspected becomes more suspicious (the Veil silence accusers).
          const acc = this.accusations.get(e.data.removed);
          if (acc) for (const [t, n] of acc) this.bump(this.suspicion, t, Math.min(2, 0.7 * n));
        }
        return;
      case 'ballot.resolved': {
        for (const v of e.data.votes) this.voteLog.push({ round: e.round, voter: v.voter, choice: v.choice });
        if (e.data.removed && e.data.role) {
          const removed = e.data.removed;
          const wasVeil = e.data.role === 'veil';
          for (const v of e.data.votes) {
            if (v.choice === removed) this.bump(this.suspicion, v.voter, wasVeil ? -1.6 : 1.3);
            else if (wasVeil && v.choice !== 'abstain') this.bump(this.suspicion, v.voter, 0.6);
          }
        }
        return;
      }
      case 'player.removed': {
        const { playerId, role } = e.data;
        if (role === 'veil') {
          this.removedVeil.add(playerId);
          for (const [defender, set] of this.defenses) if (set.has(playerId)) this.bump(this.suspicion, defender, 1.5);
          for (const [accuser, m] of this.accusations) if (m.has(playerId)) this.bump(this.suspicion, accuser, -1);
        } else {
          this.removedGuests.add(playerId);
        }
        // Claims are settled by the reveal.
        const c = this.claims.get(playerId);
        if (c && c.role !== role) {
          for (const r of this.reports.filter((x) => x.by === playerId)) this.bump(this.suspicion, r.target, r.acted ? -1.5 : 1.5);
        }
        return;
      }
      default:
        return;
    }
  }

  private onPublicChat(from: string, text: string, _round: number): void {
    this.bump(this.activity, from);
    const p = parseMessage(text, this.names, from);
    if (p.claim) {
      const prior = [...this.claims.entries()].filter(([id, c]) => id !== from && c.role === p.claim && p.claim !== 'guest');
      this.claims.set(from, { role: p.claim, round: this.view?.phase.round ?? 0 });
      if (prior.length > 0 && (p.claim === 'drifter' || p.claim === 'warden')) {
        // Counter-claim: somebody is lying.
        this.bump(this.suspicion, from, 1.2);
        for (const [id] of prior) this.bump(this.suspicion, id, 1.0);
      }
      if (p.claim === this.role && (this.role === 'drifter' || this.role === 'warden')) {
        // We know that claim is false.
        this.bump(this.suspicion, from, 5);
      }
    }
    if (p.report) {
      this.reports.push({ by: from, target: p.report.target, acted: p.report.acted, round: this.view?.phase.round ?? 0 });
      if (p.report.target === this.id && p.report.acted && this.role === 'guest') this.bump(this.suspicion, from, 4); // a lie about us
    }
    const target = p.mentioned[0];
    if (target) {
      if (p.sentiment === 'accuse') {
        const m = this.accusations.get(from) ?? new Map<string, number>();
        m.set(target, (m.get(target) ?? 0) + 1);
        this.accusations.set(from, m);
        const set = this.roundAcc.get(target) ?? new Set<string>();
        set.add(from);
        this.roundAcc.set(target, set);
        if (target === this.id) this.bump(this.accusedMeBy, from);
      } else if (p.sentiment === 'defend') {
        const set = this.defenses.get(from) ?? new Set<string>();
        set.add(target);
        this.defenses.set(from, set);
      }
      if (p.question && p.mentioned.includes(this.id)) this.questionsForMe.push(from);
    }
    // Being accused unfairly makes the accuser suspicious to a non-Veil bot.
    if (target === this.id && p.sentiment === 'accuse' && !this.isVeil) this.bump(this.suspicion, from, 0.8);
    if ((this.accusedMeBy.size > 0 || this.questionsForMe.length > 0) && this.view) this.scheduleReply();
  }

  // -------------------------------------------------------------------------
  // scoring

  /** Higher = more likely Veil, from this bot's honest point of view. */
  private scores(): Map<string, number> {
    const out = new Map<string, number>();
    const round = this.view?.phase.round ?? 0;
    const team = this.teammates();
    for (const id of this.livingOthers()) {
      if (team.has(id)) continue;
      let s = this.suspicion.get(id) ?? 0;
      for (const o of this.myObs) if (o.target === id) s += o.acted ? (this.claims.get(id)?.role === 'warden' ? 1.2 : 4) : -3;
      for (const r of this.reports) {
        if (r.target !== id || r.by === this.id) continue;
        const credibility = Math.max(0.2, 1 - Math.max(0, this.suspicion.get(r.by) ?? 0) / 4);
        s += (r.acted ? 2 : -1.5) * credibility;
      }
      const heat = this.roundAcc.get(id)?.size ?? 0;
      s += heat * 0.5 * this.persona.herd - (this.persona.id === 'contrarian' ? heat * 0.4 : 0);
      const talk = this.activity.get(id) ?? 0;
      if (round >= 1 && talk === 0) s += 0.6 * this.persona.skepticism;
      if (this.accusedMeBy.has(id) && !this.isVeil) s += 0.5;
      s += this.noise(id);
      out.set(id, s);
    }
    return out;
  }

  private ranked(): string[] {
    const sc = this.scores();
    return [...sc.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id);
  }

  /** Who a Veil agent will publicly push: a guest the room already doubts, or one who doubts the team. */
  private scapegoat(): string | null {
    const team = this.teammates();
    const candidates = this.livingOthers().filter((id) => !team.has(id));
    if (candidates.length === 0) return null;
    const score = (id: string) => {
      let s = (this.roundAcc.get(id)?.size ?? 0) * 1.2;
      const acc = this.accusations.get(id);
      if (acc) for (const [t, n] of acc) if (team.has(t) || t === this.id) s += n * 0.9;
      if (this.claims.get(id)?.role === 'drifter') s += 0.8;
      s += this.noise(id) * 0.8;
      return s;
    };
    return candidates.sort((a, b) => score(b) - score(a))[0] ?? null;
  }

  private topSuspect(): string | null {
    if (this.isVeil) return this.scapegoat();
    return this.ranked()[0] ?? null;
  }

  private reasonFor(target: string): string {
    const R = LINES.reasons;
    const opts: string[] = [];
    const myObs = this.myObs.find((o) => o.target === target && o.acted);
    const rep = this.reports.find((r) => r.target === target && r.acted);
    if (myObs || rep) opts.push(this.pick(R.drifterResult));
    const votedGuest = this.voteLog.find((v) => v.voter === target && this.removedGuests.has(v.choice));
    if (votedGuest) opts.push(render(this.pick(R.votedGuest), { a: this.name(votedGuest.choice) }));
    for (const [defender, set] of this.defenses) {
      if (defender !== target) continue;
      const veil = [...set].find((x) => this.removedVeil.has(x));
      if (veil) opts.push(render(this.pick(R.defendedVeil), { a: this.name(veil) }));
    }
    for (const v of this.victims) {
      if (this.accusations.get(v.id)?.has(target)) opts.push(render(this.pick(R.victimSuspect), { a: this.name(v.id) }));
    }
    if (this.accusedMeBy.has(target)) opts.push(this.pick(R.accusedMe));
    if ((this.activity.get(target) ?? 0) <= 1) opts.push(this.pick(R.quiet));
    if ((this.roundAcc.get(target)?.size ?? 0) >= 2) opts.push(this.pick(R.bandwagon));
    if (this.persona.id === 'contrarian') opts.push(this.pick(R.deflecting));
    if (opts.length === 0) opts.push(this.pick(R.gut));
    // Analytical bots lead with the strongest evidence; others pick freely.
    return this.persona.id === 'analytical' ? opts[0]! : this.pick(opts);
  }

  // -------------------------------------------------------------------------
  // planning

  private at(state: MatchStateView, frac: number): number {
    const dur = (state.phase.deadline ?? state.phase.startedAt) - state.phase.startedAt;
    return state.phase.startedAt + Math.floor(dur * frac);
  }

  private schedule(state: MatchStateView, frac: number, label: string, run: () => BotIntent[]): void {
    this.tasks.push({ at: this.at(state, frac), phaseId: state.phase.id, label, run });
  }

  private onPhase(state: MatchStateView, _now: number): void {
    this.tasks = [];
    this.repliesThisPhase = 0;
    this.spokeThisPhase = 0;
    const me = state.me;
    if (!me || state.outcome) return;
    const kind = state.phase.kind;
    const jitter = () => this.rand() * 0.15;

    if (!me.alive) {
      if (kind === 'discussion' || kind === 'night') {
        if (this.chance(0.25 + this.persona.talkativeness * 0.2)) {
          this.schedule(state, 0.2 + this.rand() * 0.6, 'afterlife', () => [{ kind: 'chat', channel: 'afterlife', text: this.line('afterlife') }]);
        }
      }
      return;
    }

    switch (kind) {
      case 'role_reveal':
        this.schedule(state, 0.35 + jitter(), 'ready', () => [{ kind: 'ready', ready: true }]);
        break;
      case 'intro':
        if (this.chance(0.45 + this.persona.talkativeness * 0.5)) {
          this.schedule(state, 0.1 + this.rand() * 0.5, 'greet', () => this.say(this.line('greet')));
        }
        this.schedule(state, 0.7 + jitter(), 'ready', () => [{ kind: 'ready', ready: true }]);
        break;
      case 'night':
        this.roundAcc = new Map();
        this.accusedMeBy = new Map();
        this.teammateProposals = new Map();
        this.planNight(state);
        break;
      case 'dawn':
        this.schedule(state, 0.45 + jitter(), 'ready', () => [{ kind: 'ready', ready: true }]);
        break;
      case 'discussion': {
        const n = Math.max(1, Math.min(3, Math.round(0.6 + this.persona.talkativeness * 2 + (this.rand() - 0.5))));
        const slots = Array.from({ length: n }, (_, i) => 0.06 + ((i + this.rand() * 0.8) / n) * 0.78).sort((a, b) => a - b);
        slots.forEach((f, i) => this.schedule(state, f, `discuss${i}`, () => this.discuss(i === slots.length - 1)));
        this.schedule(state, 0.8 + jitter(), 'ready', () => [{ kind: 'ready', ready: true }]);
        break;
      }
      case 'ballot':
        this.schedule(state, 0.2 + this.rand() * 0.4, 'vote', () => this.vote(false));
        if (this.persona.herd > 0.5 && this.chance(0.4)) this.schedule(state, 0.82, 'revote', () => this.vote(true));
        this.schedule(state, 0.88, 'ready', () => [{ kind: 'ready', ready: true }]);
        break;
      case 'ballot_result':
        this.schedule(state, 0.4 + jitter(), 'ready', () => [{ kind: 'ready', ready: true }]);
        break;
      default:
        break;
    }
  }

  private scheduleReply(): void {
    const state = this.view;
    if (!state || state.phase.kind !== 'discussion' && state.phase.kind !== 'intro') return;
    if (!state.me?.alive || this.repliesThisPhase >= 2) return;
    if (this.tasks.some((t) => t.label === 'reply')) return;
    this.repliesThisPhase++;
    const delay = 2_500 + this.rand() * 5_000;
    const at = Math.min(this.clock + delay, (state.phase.deadline ?? Infinity) - 1_000);
    this.tasks.push({ at, phaseId: state.phase.id, label: 'reply', run: () => this.reply() });
  }

  /** Execute tasks that are due. Called frequently by the server's bot scheduler. */
  decide(now: number): BotIntent[] {
    this.clock = Math.max(this.clock, now);
    const state = this.view;
    if (!state || state.outcome) return [];
    const due = this.tasks.filter((t) => t.phaseId === state.phase.id && t.at <= now);
    this.tasks = this.tasks.filter((t) => t.phaseId === state.phase.id && t.at > now);
    const out: BotIntent[] = [];
    for (const t of due.sort((a, b) => a.at - b.at)) {
      const intents = t.run();
      for (const i of intents) {
        if (i.kind === 'chat') {
          if (now - this.lastSpokeAt < MIN_GAP_MS) {
            // Defer: keep the room readable.
            const retry = this.lastSpokeAt + MIN_GAP_MS + this.rand() * 1500;
            if (retry < (state.phase.deadline ?? Infinity) - 800) this.tasks.push({ ...t, at: retry, run: () => [i] });
            continue;
          }
          this.lastSpokeAt = now;
          this.spokeThisPhase++;
        }
        out.push(i);
      }
    }
    return out;
  }

  /** Hint for schedulers: the next time this bot wants to act. */
  nextWakeAt(): number | null {
    if (this.tasks.length === 0) return null;
    return Math.min(...this.tasks.map((t) => t.at));
  }

  // -------------------------------------------------------------------------
  // phase behaviours

  private say(text: string, channel: 'public' | 'veil' | 'afterlife' = 'public'): BotIntent[] {
    if (!this.me?.channels.includes(channel)) return [];
    return [{ kind: 'chat', channel, text }];
  }

  private planNight(state: MatchStateView): void {
    const role = this.role;
    if (!role || !ROLES[role].nightAction) {
      this.schedule(state, 0.4 + this.rand() * 0.3, 'ready', () => [{ kind: 'ready', ready: true }]);
      return;
    }
    if (role === 'veil') {
      const leader = this.isVeilLeader(state);
      this.schedule(state, leader ? 0.12 + this.rand() * 0.1 : 0.25 + this.rand() * 0.15, 'veil-act', () => this.veilAct(leader));
      this.schedule(state, 0.72, 'veil-sync', () => this.veilSync());
      this.schedule(state, 0.85, 'ready', () => [{ kind: 'ready', ready: true }]);
      return;
    }
    this.schedule(state, 0.2 + this.rand() * 0.4, 'act', () => {
      const t = role === 'warden' ? this.chooseShelter() : this.chooseWatch();
      return t ? [{ kind: 'night', targetId: t }] : [];
    });
    this.schedule(state, 0.75 + this.rand() * 0.1, 'ready', () => [{ kind: 'ready', ready: true }]);
  }

  private isVeilLeader(state: MatchStateView): boolean {
    const team = [this.id, ...(state.me?.teammates ?? [])]
      .map((id) => state.players.find((p) => p.id === id)!)
      .filter((p) => p && p.alive && p.isBot)
      .sort((a, b) => a.seat - b.seat);
    return team[0]?.id === this.id;
  }

  private veilTargetChoice(): string | null {
    const team = this.teammates();
    const eligible = (this.me?.eligibleNight ?? []).filter((id) => !team.has(id));
    if (eligible.length === 0) return null;
    const score = (id: string) => {
      let s = 0;
      const claim = this.claims.get(id)?.role;
      if (claim === 'drifter') s += 4;
      if (claim === 'warden') s += 3;
      const acc = this.accusations.get(id);
      if (acc) for (const [t, n] of acc) if (team.has(t) || t === this.id) s += 1.5 * n;
      s += (this.activity.get(id) ?? 0) * 0.15; // vocal guests steer the room
      // Keep the scapegoat alive: they draw votes away from us.
      if ((this.roundAcc.get(id)?.size ?? 0) >= 2) s -= 1.5;
      s += this.noise(id) * 0.7;
      return s;
    };
    return eligible.sort((a, b) => score(b) - score(a))[0] ?? null;
  }

  private veilAct(leader: boolean): BotIntent[] {
    const eligible = new Set(this.me?.eligibleNight ?? []);
    // Follow a teammate's proposal (humans first), otherwise lead.
    const proposals = [...this.teammateProposals.entries()].filter(([, t]) => t && eligible.has(t)) as [string, string][];
    const human = proposals.find(([from]) => !this.view?.players.find((p) => p.id === from)?.isBot);
    let target = human?.[1] ?? proposals[0]?.[1] ?? null;
    const out: BotIntent[] = [];
    if (!target) {
      target = this.veilTargetChoice();
      if (target && leader) out.push(...this.say(this.line('veilPropose', { t: this.name(target) }), 'veil'));
    } else if (this.chance(0.7)) {
      out.push(...this.say(this.line('veilAgree', { t: this.name(target) }), 'veil'));
    }
    if (target) out.push({ kind: 'night', targetId: target });
    return out;
  }

  private veilSync(): BotIntent[] {
    // Late check: converge on the majority / human proposal to avoid a tie.
    const eligible = new Set(this.me?.eligibleNight ?? []);
    const votes = this.me?.veilVotes ?? {};
    const mine = votes[this.id] ?? null;
    const others = Object.entries(votes).filter(([id, t]) => id !== this.id && eligible.has(t));
    if (others.length === 0) return mine ? [] : this.veilAct(true);
    const human = others.find(([id]) => !this.view?.players.find((p) => p.id === id)?.isBot);
    const counts = new Map<string, number>();
    for (const [, t] of others) counts.set(t, (counts.get(t) ?? 0) + 1);
    const best = human?.[1] ?? [...counts.entries()].sort((a, b) => b[1] - a[1])[0]![0];
    // Easy bots sometimes fail to coordinate — that is a fair, human-like mistake.
    if (this.difficulty === 'easy' && this.chance(0.25)) return mine ? [] : [{ kind: 'night', targetId: best }];
    if (mine === best) return [];
    return [{ kind: 'night', targetId: best }];
  }

  private chooseShelter(): string | null {
    const eligible = this.me?.eligibleNight ?? [];
    if (eligible.length === 0) return null;
    const pressure = [...this.accusedMeBy.values()].reduce((a, b) => a + b, 0);
    if (eligible.includes(this.id) && !this.me?.warden?.selfUsed && pressure >= 2 && this.chance(0.6)) return this.id;
    const drifterClaim = [...this.claims.entries()].find(([id, c]) => c.role === 'drifter' && eligible.includes(id) && (this.suspicion.get(id) ?? 0) < 2);
    if (drifterClaim && this.chance(0.75)) return drifterClaim[0];
    const sc = this.scores();
    const trusted = eligible
      .filter((id) => id !== this.id)
      .sort((a, b) => (sc.get(a) ?? 0) - (this.activity.get(a) ?? 0) * 0.3 - ((sc.get(b) ?? 0) - (this.activity.get(b) ?? 0) * 0.3));
    const top = trusted.slice(0, this.difficulty === 'hard' ? 2 : 4);
    return top.length ? this.pick(top) : eligible[0]!;
  }

  private chooseWatch(): string | null {
    const eligible = new Set(this.me?.eligibleNight ?? []);
    const watched = new Set(this.myObs.map((o) => o.target));
    const order = this.ranked().filter((id) => eligible.has(id));
    const fresh = order.filter((id) => !watched.has(id));
    const pool = (fresh.length ? fresh : order).slice(0, this.difficulty === 'easy' ? 4 : 2);
    return pool.length ? this.pick(pool) : null;
  }

  private discuss(last: boolean): BotIntent[] {
    const state = this.view;
    if (!state?.me?.alive) return [];
    const round = state.phase.round;

    // 1. Answer an accusation.
    const accuser = [...this.accusedMeBy.entries()].sort((a, b) => b[1] - a[1])[0];
    const pressure = [...this.accusedMeBy.values()].reduce((a, b) => a + b, 0);
    if (accuser && this.spokeThisPhase === 0 && this.chance(0.8)) {
      // Under heavy pressure a guest-side power role may reveal itself.
      if (pressure >= 3 && !this.claimedRole) {
        if (this.role === 'drifter' && this.myObs.length) return this.claimDrifter();
        if (this.role === 'warden' && this.chance(0.5)) {
          this.claimedRole = 'warden';
          return this.say(this.line('claimWarden'));
        }
        if (this.role === 'guest' && this.chance(0.4)) return this.say(this.line('claimGuest'));
      }
      return this.say(this.line('defend', { t: this.name(accuser[0]) }));
    }

    // 2. Drifter with a hot result shares it.
    if (this.role === 'drifter') {
      const hot = this.myObs.find((o, i) => o.acted && !this.sharedObs.has(i) && this.living().includes(o.target));
      const share = hot && (round >= 2 || this.persona.aggression > 0.5 || this.difficulty === 'hard') && this.chance(0.75);
      if (share) return this.claimDrifter();
    }

    // 3. Veil may fake-claim Drifter to shield a teammate or frame a guest (hard / bold personas).
    if (this.isVeil && !this.claimedRole && round >= 2 && this.chance(this.difficulty === 'hard' ? 0.25 : 0.08)) {
      const team = [...this.teammates()].filter((id) => this.living().includes(id));
      const heatOnTeam = team.find((id) => (this.roundAcc.get(id)?.size ?? 0) >= 2);
      const realDrifterClaimed = [...this.claims.values()].some((c) => c.role === 'drifter');
      if (!realDrifterClaimed) {
        const goat = this.scapegoat();
        if (heatOnTeam && this.chance(0.5)) this.fakeClaim = { target: heatOnTeam, acted: false };
        else if (goat) this.fakeClaim = { target: goat, acted: true };
        if (this.fakeClaim) {
          this.claimedRole = 'drifter';
          const key = this.fakeClaim.acted ? 'claimDrifter' : 'claimDrifterQuiet';
          return this.say(this.line(key, { t: this.name(this.fakeClaim.target) }));
        }
      }
    }

    // 4. React to the night.
    const victim = this.victims.find((v) => v.round === round);
    if (this.reactedRound !== round && this.spokeThisPhase === 0 && this.chance(0.55)) {
      this.reactedRound = round;
      if (victim) {
        const role = state.players.find((p) => p.id === victim.id)?.role ?? 'guest';
        return this.say(this.line('reactDeath', { v: this.name(victim.id), role: ROLES[role].name }));
      }
      if (round >= 1) return this.say(this.line('reactQuiet'));
    }

    // 5. Answer a direct question.
    const asker = this.questionsForMe.shift();
    if (asker && this.living().includes(asker) && this.chance(0.7)) return this.say(this.line('answerQuestion', { t: this.name(asker) }));

    // 6. Push a suspect (or agree with someone), announce a vote near the end.
    const target = this.topSuspect();
    if (!target) return [];
    if (last && this.chance(0.5)) return this.say(this.line('voteIntent', { t: this.name(target) }));
    const accusers = [...(this.roundAcc.get(target) ?? [])].filter((id) => id !== this.id);
    if (accusers.length > 0 && this.chance(0.35 + this.persona.herd * 0.4)) {
      this.lastAccused = target;
      return this.say(this.line('agree', { a: this.name(this.pick(accusers)), t: this.name(target) }));
    }
    const sc = this.scores().get(target) ?? 0;
    if (!this.isVeil && sc < 0.4 && this.persona.aggression < 0.5) {
      const trust = this.ranked().at(-1);
      if (trust) return this.say(this.line('trust', { t: this.name(trust) }));
    }
    this.lastAccused = target;
    return this.say(this.line('accuse', { t: this.name(target), r: this.reasonFor(target) }));
  }

  private claimDrifter(): BotIntent[] {
    const idx = this.myObs.findIndex((o, i) => !this.sharedObs.has(i) && this.living().includes(o.target));
    const obs = idx >= 0 ? this.myObs[idx]! : this.myObs.at(-1);
    if (!obs) return [];
    if (idx >= 0) this.sharedObs.add(idx);
    this.claimedRole = 'drifter';
    return this.say(this.line(obs.acted ? 'claimDrifter' : 'claimDrifterQuiet', { t: this.name(obs.target) }));
  }

  private reply(): BotIntent[] {
    const accuser = [...this.accusedMeBy.keys()].at(-1);
    if (accuser && this.living().includes(accuser)) {
      this.accusedMeBy.delete(accuser);
      return this.say(this.line('defend', { t: this.name(accuser) }));
    }
    const asker = this.questionsForMe.shift();
    if (asker) return this.say(this.line('answerQuestion', { t: this.name(asker) }));
    return [];
  }

  private vote(revote: boolean): BotIntent[] {
    const me = this.me;
    if (!me?.alive) return [];
    const eligible = new Set(me.eligibleBallot);
    const team = this.teammates();
    let choice: string | null = null;

    if (this.isVeil) {
      const goat = this.scapegoat();
      // Bus a doomed teammate on hard to buy credibility.
      const doomed = [...team].find((id) => eligible.has(id) && (this.roundAcc.get(id)?.size ?? 0) >= Math.ceil(this.living().length / 2));
      if (doomed && this.difficulty === 'hard' && this.chance(0.6)) choice = doomed;
      else choice = goat && eligible.has(goat) ? goat : null;
    } else {
      const sc = this.scores();
      const ranked = this.ranked().filter((id) => eligible.has(id));
      const top = ranked[0];
      const threshold = 0.3 + this.persona.skepticism * 0.6 - (this.view!.phase.round >= 3 ? 0.4 : 0);
      if (top !== undefined && (sc.get(top) ?? 0) >= threshold) choice = top;
      // Herd: follow the loudest accusation when unsure.
      const loud = [...this.roundAcc.entries()].filter(([id]) => eligible.has(id)).sort((a, b) => b[1].size - a[1].size)[0];
      if (loud && loud[1].size >= 2 && (choice === null || this.chance(this.persona.herd * (revote ? 0.6 : 0.3)))) {
        if (!(loud[0] === this.id) && (sc.get(loud[0]) ?? 0) > -1.5) choice = loud[0];
      }
      if (choice === null && this.persona.id === 'impulsive' && top) choice = top;
    }
    if (revote && (choice === null || choice === me.ballot)) return [];
    return [{ kind: 'ballot', targetId: choice ?? 'abstain' }];
  }

  // -------------------------------------------------------------------------
  // introspection for tests and the LLM adapter (never sent to clients)

  debugSnapshot() {
    return {
      id: this.id,
      persona: this.persona.id,
      role: this.role,
      ranked: this.ranked(),
      claims: Object.fromEntries(this.claims),
      lastAccused: this.lastAccused,
    };
  }
}
