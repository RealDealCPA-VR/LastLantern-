import {
  AVATAR_IDS,
  BOT_NAMES,
  CHAT_MAX_LENGTH,
  MAX_SEATS,
  MIN_SEATS,
  PERSONA_IDS,
  distributionFor,
  type PersonaId,
  type SpeedPreset,
  type Timings,
} from '@lastlantern/content';
import {
  applyCommand,
  canSee,
  createMatch,
  defaultConfig,
  phaseDue,
  sanitizeText,
  tick,
  timingsFor,
  type AnyGameEvent,
  type ApplyResult,
  type Command,
  type MatchState,
  type PlayerInit,
} from '@lastlantern/rules';
import {
  eventId,
  projectEvent,
  projectSnapshot,
  projectState,
  visibilityKey,
  type Ack,
  type Difficulty,
  type LobbyMessage,
  type RoomConfigureInput,
  type RoomNotice,
  type RoomView,
  type SpectateView,
} from '@lastlantern/protocol';
import { BotBrain, type BotIntent } from '@lastlantern/bots';
import type { ServerConfig } from './config';
import type { Store } from './db';
import type { LlmGateway } from './llm';
import { LatencyWindow, newId, secretToken, seedHex } from './util';

export interface Member {
  id: string;
  sessionId: string | null;
  name: string;
  avatar: string;
  isBot: boolean;
  persona: PersonaId | null;
  ready: boolean;
  joinedAt: number;
  connected: boolean;
  disconnectedAt: number | null;
  /** Disclosed bot takeover of a disconnected human seat. */
  botControlled: boolean;
  reclaimPending: boolean;
  takeoverOffered: boolean;
}

export interface RoomSettings {
  seats: number;
  speed: SpeedPreset;
  customTimings: Partial<Timings>;
  rescueNight: number;
  difficulty: Difficulty;
  linkOnly: boolean;
  fillWithBots: boolean;
  llmBots: boolean;
  /** Shown on the server's open-tables list (only when the operator enables PUBLIC_ROOMS). */
  listed: boolean;
  /** Code/link holders may watch the delayed public feed. */
  allowSpectators: boolean;
}

export interface RoomDeps {
  config: ServerConfig;
  store: Store;
  emit: (channel: string, event: string, payload: unknown) => void;
  llm: LlmGateway | null;
  metrics: { commandLatency: LatencyWindow; phaseCommitLatency: LatencyWindow; commands: number; matchesStarted: number; matchesCompleted: number };
  log: (level: 'info' | 'warn' | 'error', msg: string, extra?: Record<string, unknown>) => void;
}

interface MatchRuntime {
  state: MatchState;
  log: AnyGameEvent[];
  idToSeq: Map<string, number>;
  bots: Map<string, BotBrain>;
  sync: Map<string, { visKey: string; cursor: number; stateJson: string }>;
  botQueue: { botId: string; intent: BotIntent; phaseId: number; at: number }[];
  lastBotChatAt: number;
  debugTimeScale: number;
}

export interface RoomSnapshot {
  code: string;
  inviteSecret: string;
  hostId: string;
  createdAt: number;
  members: Member[];
  settings: RoomSettings;
  status: RoomView['status'];
  lobbyChat: LobbyMessage[];
  notices: RoomNotice[];
  matchId: string | null;
  matchesPlayed: number;
  solo: boolean;
  banned: string[];
  debugSeed: string | null;
  debugTimeScale: number;
}

const BOT_ID_PREFIX = 'bot';

export class Room {
  code: string;
  inviteSecret: string;
  hostId = '';
  createdAt: number;
  members: Member[] = [];
  settings: RoomSettings;
  status: RoomView['status'] = 'lobby';
  lobbyChat: LobbyMessage[] = [];
  notices: RoomNotice[] = [];
  matchesPlayed = 0;
  solo = false;
  banned = new Set<string>();
  match: MatchRuntime | null = null;
  lastActivity: number;
  debugSeed: string | null = null;
  debugTimeScale = 1;
  private msgId = 0;
  private dirty = true;

  constructor(private readonly deps: RoomDeps, code: string, now: number) {
    this.code = code;
    this.inviteSecret = secretToken(18);
    this.createdAt = now;
    this.lastActivity = now;
    this.settings = {
      seats: 10,
      speed: 'standard',
      customTimings: {},
      rescueNight: 8,
      difficulty: deps.config.defaultDifficulty,
      linkOnly: false,
      fillWithBots: true,
      llmBots: false,
      listed: false,
      allowSpectators: true,
    };
  }

  // ---------------------------------------------------------------- members

  member(id: string): Member | undefined {
    return this.members.find((m) => m.id === id);
  }

  humans(): Member[] {
    return this.members.filter((m) => !m.isBot);
  }

  connectedHumans(): Member[] {
    return this.humans().filter((m) => m.connected);
  }

  isFull(): boolean {
    return this.members.length >= MAX_SEATS;
  }

  /** Human seats still free at the planned table size. */
  openHumanSeats(): number {
    return this.isFull() ? 0 : Math.max(0, this.settings.seats - this.humans().length);
  }

  /** On the open-tables list right now? */
  isDiscoverable(): boolean {
    return this.settings.listed && !this.settings.linkOnly && !this.solo && this.status === 'lobby' && this.openHumanSeats() > 0 && this.connectedHumans().length > 0;
  }

  nameTaken(name: string, exceptId?: string): boolean {
    const n = name.trim().toLowerCase();
    return this.members.some((m) => m.id !== exceptId && m.name.toLowerCase() === n);
  }

  uniqueName(name: string, exceptId?: string): string {
    if (!this.nameTaken(name, exceptId)) return name;
    for (let i = 2; i < 50; i++) {
      const candidate = `${name.slice(0, 17)} ${i}`;
      if (!this.nameTaken(candidate, exceptId)) return candidate;
    }
    return `${name.slice(0, 14)} ${Math.floor(Math.random() * 999)}`;
  }

  addHuman(sessionId: string, name: string, avatar: string, now: number): Member {
    const m: Member = {
      id: newId('u', 5),
      sessionId,
      name: this.uniqueName(name),
      avatar,
      isBot: false,
      persona: null,
      ready: false,
      joinedAt: now,
      connected: true,
      disconnectedAt: null,
      botControlled: false,
      reclaimPending: false,
      takeoverOffered: false,
    };
    this.members.push(m);
    if (!this.hostId) this.hostId = m.id;
    this.notice(`${m.name} arrived at the retreat.`, now);
    this.touch(now);
    return m;
  }

  addBot(now: number): Member | null {
    if (this.isFull()) return null;
    const usedNames = new Set(this.members.map((m) => m.name.toLowerCase()));
    const usedAvatars = new Set(this.members.map((m) => m.avatar));
    const offset = Math.floor(Math.random() * BOT_NAMES.length);
    let name = '';
    for (let i = 0; i < BOT_NAMES.length; i++) {
      const n = BOT_NAMES[(offset + i) % BOT_NAMES.length]!;
      if (!usedNames.has(n.toLowerCase())) {
        name = n;
        break;
      }
    }
    if (!name) name = this.uniqueName('Wanderer');
    const freeAvatars = AVATAR_IDS.filter((a) => !usedAvatars.has(a));
    const avatar = (freeAvatars.length ? freeAvatars : AVATAR_IDS)[Math.floor(Math.random() * (freeAvatars.length || AVATAR_IDS.length))]!;
    const persona = PERSONA_IDS[Math.floor(Math.random() * PERSONA_IDS.length)]!;
    const m: Member = {
      id: newId(BOT_ID_PREFIX, 4),
      sessionId: null,
      name,
      avatar,
      isBot: true,
      persona,
      ready: true,
      joinedAt: now,
      connected: true,
      disconnectedAt: null,
      botControlled: false,
      reclaimPending: false,
      takeoverOffered: false,
    };
    this.members.push(m);
    this.touch(now);
    return m;
  }

  removeMember(id: string, now: number, reason: 'left' | 'kicked' | 'bot'): void {
    const m = this.member(id);
    if (!m) return;
    if (this.status === 'in_match' && this.match?.state.players.some((p) => p.id === id)) {
      // Seats are never removed mid-match; the player simply stops acting (abstentions).
      m.connected = false;
      m.disconnectedAt = now;
      this.touch(now);
      return;
    }
    this.members = this.members.filter((x) => x.id !== id);
    if (reason !== 'bot') this.notice(reason === 'kicked' ? `${m.name} was asked to leave.` : `${m.name} left the retreat.`, now);
    if (this.hostId === id) this.migrateHost(now);
    this.touch(now);
  }

  migrateHost(now: number): void {
    const next = this.humans()
      .filter((m) => m.connected && m.id !== this.hostId)
      .sort((a, b) => a.joinedAt - b.joinedAt)[0];
    if (next) {
      this.hostId = next.id;
      this.notice(`${next.name} is now the host.`, now);
    } else if (!this.humans().some((m) => m.id === this.hostId)) {
      this.hostId = this.humans()[0]?.id ?? '';
    }
  }

  setConnected(id: string, connected: boolean, now: number): void {
    const m = this.member(id);
    if (!m || m.isBot) return;
    m.connected = connected;
    m.disconnectedAt = connected ? null : now;
    if (connected) {
      m.takeoverOffered = false;
      if (m.botControlled) m.reclaimPending = true;
    } else if (this.hostId === id && this.status !== 'in_match') {
      // Host migration happens immediately in the lobby; mid-match after the grace period.
      this.migrateHost(now);
    }
    this.touch(now);
  }

  notice(text: string, now: number): void {
    this.notices.push({ id: ++this.msgId, at: now, text });
    if (this.notices.length > 60) this.notices.shift();
    this.deps.emit(this.channel(), 'room.notice', this.notices.at(-1));
  }

  lobbySay(memberId: string, raw: string, now: number): Ack {
    if (this.status === 'in_match') return { ok: false, code: 'wrong_phase', error: 'Lobby chat is closed during the match.' };
    const m = this.member(memberId);
    if (!m) return { ok: false, code: 'not_in_room', error: 'Not in this room.' };
    const text = sanitizeText(raw);
    if (!text || text.length > CHAT_MAX_LENGTH) return { ok: false, code: 'bad_input', error: 'Message is empty or too long.' };
    const msg: LobbyMessage = { id: ++this.msgId, at: now, from: m.id, name: m.name, text, system: false };
    this.lobbyChat.push(msg);
    if (this.lobbyChat.length > 120) this.lobbyChat.shift();
    this.touch(now);
    return { ok: true };
  }

  // --------------------------------------------------------------- settings

  configure(input: RoomConfigureInput, now: number): Ack {
    if (this.status === 'in_match') return { ok: false, code: 'wrong_phase', error: 'Settings are locked during a match.' };
    const s = this.settings;
    if (input.seats !== undefined) s.seats = Math.max(MIN_SEATS, Math.min(MAX_SEATS, input.seats));
    if (input.speed !== undefined) s.speed = input.speed;
    if (input.customTimings !== undefined) s.customTimings = { ...s.customTimings, ...input.customTimings };
    if (input.rescueNight !== undefined) s.rescueNight = input.rescueNight;
    if (input.difficulty !== undefined) s.difficulty = input.difficulty;
    if (input.linkOnly !== undefined) s.linkOnly = input.linkOnly;
    if (input.listed !== undefined) s.listed = input.listed && this.deps.config.publicRooms && !this.solo;
    // A listed room must be joinable by code; a link-only room is never listed.
    if (input.listed && s.listed) s.linkOnly = false;
    else if (input.linkOnly) s.listed = false;
    if (input.fillWithBots !== undefined) s.fillWithBots = input.fillWithBots;
    if (input.llmBots !== undefined) s.llmBots = input.llmBots && !!this.deps.llm?.available;
    if (input.allowSpectators !== undefined) {
      s.allowSpectators = input.allowSpectators;
      if (!s.allowSpectators) this.endSpectating('The host closed the room to spectators.');
    }
    this.touch(now);
    return { ok: true };
  }

  plannedSeatCount(): number {
    const n = this.members.length;
    return this.settings.fillWithBots ? Math.max(n, this.settings.seats) : n;
  }

  // ------------------------------------------------------------------ match

  canStart(byId: string): string | null {
    if (byId !== this.hostId) return 'Only the host can start the match.';
    if (this.status === 'in_match') return 'A match is already running.';
    const total = this.plannedSeatCount();
    if (total < MIN_SEATS) return `Need at least ${MIN_SEATS} seats — add bots or turn on "fill with bots".`;
    if (total > MAX_SEATS) return `At most ${MAX_SEATS} seats.`;
    const waiting = this.connectedHumans().filter((m) => m.id !== this.hostId && !m.ready);
    if (waiting.length) return `Waiting for ${waiting.map((m) => m.name).join(', ')} to ready up.`;
    return null;
  }

  startMatch(byId: string, now: number): Ack {
    const err = this.canStart(byId);
    if (err) return { ok: false, code: byId === this.hostId ? 'cannot_start' : 'forbidden', error: err };
    // Drop disconnected humans from the lobby roster before seating.
    for (const m of this.humans().filter((x) => !x.connected)) this.members = this.members.filter((x) => x !== m);
    while (this.settings.fillWithBots && this.members.length < this.settings.seats) if (!this.addBot(now)) break;
    if (this.members.length < MIN_SEATS) return { ok: false, code: 'cannot_start', error: 'Not enough seats.' };

    const players: PlayerInit[] = this.members.map((m) => ({ id: m.id, name: m.name, avatar: m.avatar, isBot: m.isBot, persona: m.persona }));
    const config = defaultConfig(this.settings.speed, this.settings.customTimings, this.settings.rescueNight);
    if (this.debugTimeScale < 1) {
      for (const k of Object.keys(config.timings) as (keyof Timings)[]) config.timings[k] = Math.max(1, Math.round(config.timings[k] * this.debugTimeScale));
    }
    const seed = this.debugSeed ?? seedHex();
    const created = createMatch({ matchId: newId('m', 8), seed, players, config, now });
    const runtime: MatchRuntime = {
      state: created.state,
      log: [],
      idToSeq: new Map(),
      bots: new Map(),
      sync: new Map(),
      botQueue: [],
      lastBotChatAt: 0,
      debugTimeScale: this.debugTimeScale,
    };
    for (const m of this.members.filter((x) => x.isBot)) {
      runtime.bots.set(m.id, new BotBrain({ id: m.id, persona: m.persona ?? 'analytical', difficulty: this.settings.difficulty, seed: seedHex() }));
    }
    this.match = runtime;
    this.status = 'in_match';
    for (const m of this.members) {
      m.ready = m.isBot;
      m.botControlled = false;
      m.reclaimPending = false;
      m.takeoverOffered = false;
    }
    this.commit(created.events, now);
    this.deps.metrics.matchesStarted++;
    this.deps.log('info', 'match started', { room: this.code, matchId: created.state.matchId, seats: players.length });
    this.touch(now);
    return { ok: true, data: { matchId: created.state.matchId } };
  }

  /** Append events, persist atomically, then fan out projections. */
  private commit(events: AnyGameEvent[], now: number): void {
    const rt = this.match!;
    for (const e of events) {
      rt.log.push(e);
      rt.idToSeq.set(eventId(rt.state.seed, e.seq), e.seq);
    }
    try {
      this.deps.store.commitMatch(this.code, rt.state, events, { debug: this.debugSeed !== null || rt.debugTimeScale !== 1 });
    } catch (err) {
      this.deps.log('error', 'failed to persist match', { room: this.code, err: String(err) });
    }
    if (rt.state.outcome && this.status === 'in_match') {
      this.status = 'results';
      this.matchesPlayed++;
      this.deps.metrics.matchesCompleted++;
      this.deps.log('info', 'match completed', { room: this.code, matchId: rt.state.matchId, winner: rt.state.outcome.winner, reason: rt.state.outcome.reason });
      for (const m of this.members) m.ready = m.isBot;
      this.dirty = true;
    }
    this.broadcastMatch(now);
  }

  private connectedSet(): Set<string> {
    return new Set(this.members.filter((m) => m.connected && !m.isBot).map((m) => m.id));
  }

  private assistedSet(): Set<string> {
    return new Set(this.members.filter((m) => m.botControlled).map((m) => m.id));
  }

  /** Force a full snapshot to one member (reconnect / sync). */
  sendSnapshot(memberId: string, now: number): void {
    const rt = this.match;
    if (!rt) return;
    const snap = projectSnapshot(rt.state, rt.log, memberId, now, this.connectedSet(), this.assistedSet());
    rt.sync.set(memberId, { visKey: visibilityKey(rt.state, memberId), cursor: rt.log.length, stateJson: JSON.stringify(snap.state) });
    this.deps.emit(this.memberChannel(memberId), 'match.snapshot', snap);
  }

  broadcastMatch(now: number): void {
    const rt = this.match;
    if (!rt) return;
    const connected = this.connectedSet();
    const assisted = this.assistedSet();
    for (const m of this.members) {
      const viewer = m.id;
      const driven = rt.bots.has(viewer);
      const human = !m.isBot && m.connected;
      if (!driven && !human) continue; // offline humans catch up with a snapshot on reconnect
      const prev = rt.sync.get(viewer);
      const visKey = visibilityKey(rt.state, viewer);
      if (!prev || prev.visKey !== visKey) {
        if (driven) this.feedBot(viewer, now, true);
        if (human) this.sendSnapshot(viewer, now);
        continue;
      }
      const state = projectState(rt.state, viewer, connected, assisted);
      const stateJson = JSON.stringify(state);
      const fresh = [];
      for (let i = prev.cursor; i < rt.log.length; i++) {
        const e = rt.log[i]!;
        if (canSee(e, viewer, rt.state)) fresh.push(projectEvent(e, rt.state.seed));
      }
      rt.sync.set(viewer, { visKey, cursor: rt.log.length, stateJson });
      if (stateJson === prev.stateJson && fresh.length === 0) continue;
      if (driven) rt.bots.get(viewer)!.observe(state, fresh, now);
      if (human) this.deps.emit(this.memberChannel(viewer), 'match.update', { state, events: fresh, serverNow: now });
    }
    this.feedSpectators(now);
  }

  private feedBot(id: string, now: number, full: boolean): void {
    const rt = this.match!;
    const brain = rt.bots.get(id);
    if (!brain) return;
    const state = projectState(rt.state, id, this.connectedSet(), this.assistedSet());
    const events = full ? rt.log.filter((e) => canSee(e, id, rt.state)).map((e) => projectEvent(e, rt.state.seed)) : [];
    brain.observe(state, events, now);
    rt.sync.set(id, { visKey: visibilityKey(rt.state, id), cursor: rt.log.length, stateJson: JSON.stringify(state) });
  }

  /** Apply a validated gameplay command for a seat. */
  command(cmd: Command, now: number): ApplyResult {
    const rt = this.match;
    if (!rt) return { ok: false, code: 'game_over', message: 'No match is running.' };
    const t0 = performance.now();
    const r = applyCommand(rt.state, cmd, now);
    if (r.ok) {
      rt.state = r.state;
      this.commit(r.events, now);
    }
    this.deps.metrics.commands++;
    this.deps.metrics.commandLatency.add(performance.now() - t0);
    return r;
  }

  resolveQuote(viewer: string, quoteId: string): { id: string; from: string; text: string } | null {
    const rt = this.match;
    if (!rt) return null;
    const seq = rt.idToSeq.get(quoteId);
    if (seq === undefined) return null;
    const e = rt.log.find((x) => x.seq === seq);
    if (!e || e.type !== 'chat.message' || e.data.channel !== 'public' || !canSee(e, viewer, rt.state)) return null;
    return { id: quoteId, from: e.data.from, text: e.data.text };
  }

  /** Periodic driver: bots, clock, takeover grace. Single-threaded = single writer. */
  step(now: number): void {
    const rt = this.match;
    if (!rt || this.status !== 'in_match') return;

    // Bots act through the same validator as humans.
    for (const [id, brain] of rt.bots) {
      for (const intent of brain.decide(now)) {
        if (intent.kind === 'chat' && intent.channel === 'public') {
          // Two bots composing at the same moment can pick the same line; a parrot is a tell.
          if (this.isEcho(intent.text)) continue;
          rt.botQueue.push({ botId: id, intent, phaseId: rt.state.phase.id, at: now });
        } else {
          this.applyBotIntent(id, intent, now);
        }
      }
    }
    // Release queued public bot chatter one at a time so the room stays readable.
    rt.botQueue = rt.botQueue.filter((q) => q.phaseId === rt.state.phase.id);
    if (rt.botQueue.length && now - rt.lastBotChatAt >= this.deps.config.botMessageGapMs * rt.debugTimeScale) {
      const q = rt.botQueue.shift()!;
      rt.lastBotChatAt = now;
      this.releaseBotChat(q.botId, q.intent, now);
    }

    if (phaseDue(rt.state, now)) {
      const t0 = performance.now();
      const before = rt.state.phase.id;
      const r = tick(rt.state, now);
      if (r.changed) {
        rt.state = r.state;
        this.commit(r.events, now);
        this.deps.metrics.phaseCommitLatency.add(performance.now() - t0 + Math.max(0, now - (rt.state.phase.startedAt ?? now)));
        if (rt.state.phase.id !== before) this.onPhaseBoundary(now);
      }
    }

    // Disconnected humans: after the grace period offer a disclosed bot takeover to the host.
    for (const m of this.humans()) {
      if (m.connected || m.botControlled || m.takeoverOffered || m.disconnectedAt === null) continue;
      const p = rt.state.players.find((x) => x.id === m.id);
      if (!p?.alive) continue;
      if (now - m.disconnectedAt >= this.deps.config.reconnectGraceSeconds * 1000) {
        m.takeoverOffered = true;
        if (this.hostId === m.id) this.migrateHost(now);
        this.notice(`${m.name} has been away for a while. The host can let a bot play their seat (it will be shown as assisted).`, now);
        this.touch(now);
      }
    }
  }

  /** True when the line repeats something queued or said publicly in the recent transcript. */
  private isEcho(text: string): boolean {
    const rt = this.match!;
    const norm = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    const key = norm(text);
    if (rt.botQueue.some((q) => q.intent.kind === 'chat' && norm(q.intent.text) === key)) return true;
    let seen = 0;
    for (let i = rt.log.length - 1; i >= 0 && seen < 30; i--) {
      const e = rt.log[i]!;
      if (e.type !== 'chat.message' || e.data.channel !== 'public') continue;
      seen++;
      if (norm(e.data.text) === key) return true;
    }
    return false;
  }

  private releaseBotChat(botId: string, intent: BotIntent, now: number): void {
    const llm = this.deps.llm;
    const rt = this.match!;
    if (intent.kind === 'chat' && this.settings.llmBots && llm?.available) {
      const phaseId = rt.state.phase.id;
      const view = projectSnapshot(rt.state, rt.log, botId, now);
      llm
        .compose({ botId, persona: this.member(botId)?.persona ?? 'analytical', snapshot: view, fallback: intent.text, channel: intent.channel })
        .then((text) => {
          if (this.match !== rt || rt.state.phase.id !== phaseId) return; // phase ended — drop
          this.applyBotIntent(botId, { ...intent, text }, Date.now());
        })
        .catch(() => {
          if (this.match !== rt || rt.state.phase.id !== phaseId) return;
          this.applyBotIntent(botId, intent, Date.now());
        });
      return;
    }
    this.applyBotIntent(botId, intent, now);
  }

  private applyBotIntent(botId: string, intent: BotIntent, now: number): void {
    const rt = this.match;
    if (!rt) return;
    const phaseId = rt.state.phase.id;
    let cmd: Command;
    if (intent.kind === 'chat') cmd = { type: 'chat', actor: botId, phaseId, channel: intent.channel, text: intent.text.slice(0, CHAT_MAX_LENGTH) };
    else if (intent.kind === 'night') cmd = { type: 'night', actor: botId, phaseId, targetId: intent.targetId };
    else if (intent.kind === 'ballot') cmd = { type: 'ballot', actor: botId, phaseId, targetId: intent.targetId };
    else cmd = { type: 'ready', actor: botId, phaseId, ready: intent.ready };
    const r = this.command(cmd, now);
    if (!r.ok && r.code !== 'stale_phase') this.deps.log('warn', 'bot intent rejected', { room: this.code, bot: botId, code: r.code });
  }

  private onPhaseBoundary(now: number): void {
    const rt = this.match!;
    // Returning humans reclaim their seats at a safe boundary.
    for (const m of this.members) {
      if (m.reclaimPending && m.connected) {
        m.reclaimPending = false;
        m.botControlled = false;
        rt.bots.delete(m.id);
        this.notice(`${m.name} is back and has taken their seat again.`, now);
        this.sendSnapshot(m.id, now);
      }
    }
    if (rt.state.outcome) this.touch(now);
  }

  allowTakeover(byId: string, playerId: string, allow: boolean, now: number): Ack {
    if (byId !== this.hostId) return { ok: false, code: 'forbidden', error: 'Only the host can decide that.' };
    const rt = this.match;
    const m = this.member(playerId);
    if (!rt || !m || m.isBot || m.connected || !m.takeoverOffered) return { ok: false, code: 'bad_input', error: 'No takeover is pending for that player.' };
    m.takeoverOffered = false;
    if (!allow) {
      this.touch(now);
      return { ok: true };
    }
    m.botControlled = true;
    rt.bots.set(m.id, new BotBrain({ id: m.id, persona: 'cautious', difficulty: this.settings.difficulty, seed: seedHex() }));
    this.feedBot(m.id, now, true);
    this.notice(`A bot is now playing for ${m.name} until they return. (Disclosed: the seat is marked “assisted”.)`, now);
    this.broadcastMatch(now);
    this.touch(now);
    return { ok: true };
  }

  rematch(byId: string, now: number): Ack {
    if (this.status !== 'results') return { ok: false, code: 'wrong_phase', error: 'There is no finished match to rematch.' };
    if (byId !== this.hostId) {
      const m = this.member(byId);
      if (m) m.ready = true;
      this.touch(now);
      return { ok: true, data: { waiting: true } };
    }
    this.status = 'lobby';
    this.match = null;
    // Assisted seats return to their humans; vanished humans leave the lobby.
    this.members = this.members.filter((m) => m.isBot || m.connected);
    for (const m of this.members) {
      m.ready = m.isBot;
      m.botControlled = false;
      m.reclaimPending = false;
      m.takeoverOffered = false;
    }
    this.notice('Back at the lodge. Same faces — new secrets.', now);
    this.touch(now);
    if (this.solo) {
      return this.startMatch(byId, now);
    }
    return { ok: true };
  }

  // ------------------------------------------------------------------ views

  channel(): string {
    return `room:${this.code}`;
  }

  memberChannel(id: string): string {
    return `room:${this.code}:m:${id}`;
  }

  view(forId: string): RoomView {
    const dist = distributionFor(this.plannedSeatCount());
    return {
      code: this.code,
      inviteSecret: this.inviteSecret,
      hostId: this.hostId,
      youId: forId,
      status: this.status,
      members: this.members.map((m) => ({
        id: m.id,
        name: m.name,
        avatar: m.avatar,
        isBot: m.isBot,
        persona: m.persona,
        isHost: m.id === this.hostId,
        ready: m.ready,
        connected: m.isBot || m.connected,
      })),
      settings: {
        ...this.settings,
        timings: timingsFor(this.settings.speed, this.settings.customTimings),
        llmAvailable: !!this.deps.llm?.available,
        publicRoomsAvailable: this.deps.config.publicRooms && !this.solo,
      },
      distribution: dist ? { veil: dist.veil, warden: dist.warden, drifter: dist.drifter, guest: dist.guest } : null,
      lobbyChat: this.lobbyChat,
      matchId: this.match?.state.matchId ?? null,
      matchesPlayed: this.matchesPlayed,
      takeoverOffers: forId === this.hostId ? this.members.filter((m) => m.takeoverOffered).map((m) => ({ playerId: m.id, name: m.name })) : [],
      notices: this.notices.slice(-30),
      solo: this.solo,
      spectators: this.spectators.size,
    };
  }

  // ------------------------------------------------------------ spectators

  /** Socket ids watching the delayed public feed (FR-20). Not members: they hold no seat and cannot act. */
  readonly spectators = new Set<string>();
  private specLast = '';

  specChannel(): string {
    return `spec:${this.code}`;
  }

  spectateView(): SpectateView {
    return {
      code: this.code,
      hostName: this.member(this.hostId)?.name ?? 'Host',
      status: this.status,
      delaySeconds: this.deps.config.spectatorDelaySeconds,
      watching: this.spectators.size,
    };
  }

  addSpectator(socketId: string, now: number): void {
    this.spectators.add(socketId);
    this.specLast = '';
    this.feedSpectators(now);
    this.touch(now);
  }

  removeSpectator(socketId: string, now: number): void {
    if (this.spectators.delete(socketId)) this.touch(now);
  }

  endSpectating(reason: string): void {
    if (this.spectators.size === 0) return;
    this.deps.emit(this.specChannel(), 'spectate.end', { reason });
    this.spectators.clear();
    this.dirty = true;
  }

  /**
   * Public-only snapshot (the projection for no seat), captured now and delivered after the configured
   * delay with its capture time, so the spectator's clock shows the moment they are watching. Spectators
   * never see roles before removal or match end, private votes, faction or afterlife chat, or night actions.
   */
  feedSpectators(now: number): void {
    if (this.spectators.size === 0) return;
    const rt = this.match;
    const view = this.spectateView();
    const snap = rt ? projectSnapshot(rt.state, rt.log, null, now, this.connectedSet(), this.assistedSet()) : null;
    const key = JSON.stringify([view.status, view.watching, snap?.state, snap?.events.length]);
    if (key === this.specLast) return;
    this.specLast = key;
    // Table status is not secret and arrives at once; only the match feed itself is delayed.
    this.deps.emit(this.specChannel(), 'spectate.state', view);
    if (!snap) return;
    const deliver = () => this.deps.emit(this.specChannel(), 'match.snapshot', snap);
    const delay = this.deps.config.spectatorDelaySeconds * 1000 * (rt?.debugTimeScale ?? 1);
    if (delay <= 0) deliver();
    else setTimeout(deliver, delay).unref?.();
  }

  broadcastRoom(): void {
    for (const m of this.humans()) if (m.connected) this.deps.emit(this.memberChannel(m.id), 'room.state', this.view(m.id));
    this.feedSpectators(Date.now());
  }

  touch(now: number): void {
    this.lastActivity = now;
    this.dirty = true;
  }

  /** Flush pending lobby state to clients and storage. */
  flush(): void {
    if (!this.dirty) return;
    this.dirty = false;
    this.broadcastRoom();
    try {
      this.deps.store.saveRoom(this.code, this.snapshot(), Date.now());
    } catch (err) {
      this.deps.log('error', 'failed to persist room', { room: this.code, err: String(err) });
    }
  }

  snapshot(): RoomSnapshot {
    return {
      code: this.code,
      inviteSecret: this.inviteSecret,
      hostId: this.hostId,
      createdAt: this.createdAt,
      members: this.members,
      settings: this.settings,
      status: this.status,
      lobbyChat: this.lobbyChat,
      notices: this.notices,
      matchId: this.match?.state.matchId ?? null,
      matchesPlayed: this.matchesPlayed,
      solo: this.solo,
      banned: [...this.banned],
      debugSeed: this.debugSeed,
      debugTimeScale: this.debugTimeScale,
    };
  }

  /** Rebuild after a restart: everyone starts disconnected; bots re-read the public record. */
  static restore(deps: RoomDeps, snap: RoomSnapshot, now: number): Room {
    const r = new Room(deps, snap.code, snap.createdAt);
    r.inviteSecret = snap.inviteSecret;
    r.hostId = snap.hostId;
    r.members = snap.members.map((m) => ({ ...m, connected: m.isBot, disconnectedAt: m.isBot ? null : now, takeoverOffered: false }));
    r.settings = { ...snap.settings, listed: snap.settings.listed ?? false, allowSpectators: snap.settings.allowSpectators ?? true };
    r.status = snap.status;
    r.lobbyChat = snap.lobbyChat;
    r.notices = snap.notices;
    r.matchesPlayed = snap.matchesPlayed;
    r.solo = snap.solo;
    r.banned = new Set(snap.banned);
    r.debugSeed = snap.debugSeed;
    r.debugTimeScale = snap.debugTimeScale;
    r.lastActivity = now;
    if (snap.matchId && (snap.status === 'in_match' || snap.status === 'results')) {
      const loaded = deps.store.loadMatch(snap.matchId);
      const integrityOk =
        !!loaded &&
        loaded.log.length > 0 &&
        loaded.log.every((e, i) => e.seq === i + 1) &&
        loaded.log.at(-1)!.seq === loaded.state.seq;
      if (loaded && integrityOk) {
        const rt: MatchRuntime = {
          state: loaded.state,
          log: loaded.log,
          idToSeq: new Map(loaded.log.map((e) => [eventId(loaded.state.seed, e.seq), e.seq])),
          bots: new Map(),
          sync: new Map(),
          botQueue: [],
          lastBotChatAt: 0,
          debugTimeScale: snap.debugTimeScale,
        };
        r.match = rt;
        for (const m of r.members.filter((x) => x.isBot)) {
          rt.bots.set(m.id, new BotBrain({ id: m.id, persona: m.persona ?? 'analytical', difficulty: r.settings.difficulty, seed: seedHex() }));
          r.feedBot(m.id, now, true);
        }
        r.status = loaded.state.outcome ? 'results' : 'in_match';
        deps.log('info', 'match recovered', { room: r.code, matchId: loaded.state.matchId, phase: loaded.state.phase.kind });
      } else {
        r.match = null;
        r.status = 'lobby';
        r.notice('The storm knocked out the generator and the last match could not be recovered safely. Start a new one when ready.', now);
        deps.log('warn', 'match recovery failed integrity check', { room: r.code, matchId: snap.matchId });
      }
    }
    return r;
  }
}
