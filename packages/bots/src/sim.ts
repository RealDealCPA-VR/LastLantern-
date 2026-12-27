import { AVATAR_IDS, BOT_NAMES, MIN_EARLY_SECONDS, PERSONA_IDS, type SpeedPreset, type TimedPhase } from '@lastlantern/content';
import {
  allLivingReady,
  applyCommand,
  canSee,
  createMatch,
  defaultConfig,
  phaseDue,
  seedFromLabel,
  tick,
  type AnyGameEvent,
  type Command,
  type MatchState,
  type PlayerInit,
} from '@lastlantern/rules';
import { projectEvent, projectState, type Difficulty } from '@lastlantern/protocol';
import { BotBrain, type BotIntent } from './brain';

export interface SimOptions {
  seats: number;
  label: string;
  difficulty?: Difficulty;
  speed?: SpeedPreset;
  rescueNight?: number;
}

export interface SimResult {
  outcome: NonNullable<MatchState['outcome']>;
  rounds: number;
  events: number;
  chatMessages: number;
  rejected: number;
  rejectedCodes: Record<string, number>;
  nightRemovals: number;
  ballotRemovals: number;
  ties: number;
  noRemovalBallots: number;
  abstentions: number;
  saves: number;
  drifterHits: number;
  drifterChecks: number;
  wardenRemovedRound: number | null;
  drifterRemovedRound: number | null;
  phaseTransitions: number;
  violations: string[];
  state: MatchState;
  log: AnyGameEvent[];
}

/** Run one fully bot-driven match in simulated time, through the real validator. */
export function simulateMatch(opts: SimOptions): SimResult {
  const seed = seedFromLabel(opts.label);
  const difficulty = opts.difficulty ?? 'normal';
  const players: PlayerInit[] = Array.from({ length: opts.seats }, (_, i) => ({
    id: `b${i + 1}`,
    name: BOT_NAMES[i % BOT_NAMES.length]!,
    avatar: AVATAR_IDS[i % AVATAR_IDS.length]!,
    isBot: true,
    persona: PERSONA_IDS[i % PERSONA_IDS.length]!,
  }));
  let now = 1_700_000_000_000;
  const created = createMatch({ matchId: `sim_${opts.label}`, seed, players, config: defaultConfig(opts.speed ?? 'fast', undefined, opts.rescueNight ?? 8), now });
  let state = created.state;
  const log: AnyGameEvent[] = [...created.events];
  const brains = players.map((p) => new BotBrain({ id: p.id, persona: p.persona!, difficulty, seed }));
  const cursor = new Map<string, number>(players.map((p) => [p.id, 0]));
  const violations: string[] = [];
  const rejectedCodes: Record<string, number> = {};
  let rejected = 0;
  let transitions = 0;

  const feed = () => {
    for (const b of brains) {
      const from = cursor.get(b.id)!;
      const fresh = [];
      for (let i = from; i < log.length; i++) if (canSee(log[i]!, b.id, state)) fresh.push(projectEvent(log[i]!, state.seed));
      cursor.set(b.id, log.length);
      b.observe(projectState(state, b.id), fresh, now);
    }
  };

  const apply = (actor: string, intent: BotIntent) => {
    let cmd: Command;
    const phaseId = state.phase.id;
    if (intent.kind === 'chat') cmd = { type: 'chat', actor, phaseId, channel: intent.channel, text: intent.text };
    else if (intent.kind === 'night') cmd = { type: 'night', actor, phaseId, targetId: intent.targetId };
    else if (intent.kind === 'ballot') cmd = { type: 'ballot', actor, phaseId, targetId: intent.targetId };
    else cmd = { type: 'ready', actor, phaseId, ready: intent.ready };
    const r = applyCommand(state, cmd, now);
    if (!r.ok) {
      rejected++;
      rejectedCodes[r.code] = (rejectedCodes[r.code] ?? 0) + 1;
      if (r.code !== 'stale_phase') violations.push(`${actor} ${intent.kind} rejected: ${r.code} ${r.message}`);
      return;
    }
    state = r.state;
    log.push(...r.events);
  };

  feed();
  let guard = 0;
  while (!state.outcome && guard++ < 20_000) {
    // Next interesting instant: a bot wake-up, an early-ready window, or the deadline.
    const wakes = brains.map((b) => b.nextWakeAt()).filter((x): x is number => x !== null);
    const candidates = [state.phase.deadline ?? Infinity, ...wakes];
    if (allLivingReady(state)) candidates.push(state.phase.startedAt + MIN_EARLY_SECONDS[state.phase.kind as TimedPhase] * 1000);
    const next = Math.max(now, Math.min(...candidates));
    if (!Number.isFinite(next)) {
      violations.push('clock stalled');
      break;
    }
    now = next;
    for (const b of brains) {
      for (const intent of b.decide(now)) {
        apply(b.id, intent);
        feed();
      }
    }
    if (phaseDue(state, now)) {
      const before = state.phase.id;
      const t = tick(state, now);
      state = t.state;
      log.push(...t.events);
      if (t.changed) transitions++;
      if (t.changed && state.phase.id <= before) violations.push('phase id did not increase');
      // Duplicate timer event must be a no-op.
      if (tick(state, now).changed && state.phase.deadline !== null && state.phase.deadline > now) violations.push('double transition');
      feed();
    }
  }
  if (!state.outcome) violations.push('match did not terminate');

  const completed = log.filter((e) => e.type === 'match.completed');
  if (completed.length !== 1) violations.push(`expected 1 match.completed, got ${completed.length}`);
  const ballots = log.filter((e) => e.type === 'ballot.resolved') as Extract<AnyGameEvent, { type: 'ballot.resolved' }>[];
  const nights = log.filter((e) => e.type === 'night.record') as Extract<AnyGameEvent, { type: 'night.record' }>[];
  const obs = log.filter((e) => e.type === 'observation.received') as Extract<AnyGameEvent, { type: 'observation.received' }>[];
  // Invariant: the dead never act after their removal.
  const removedAt = new Map<string, number>();
  for (const e of log) {
    if (e.type === 'player.removed') removedAt.set(e.data.playerId, e.seq);
    if (e.type === 'chat.message' && e.data.channel !== 'afterlife') {
      const r = removedAt.get(e.data.from);
      if (r !== undefined && e.seq > r) violations.push(`removed player ${e.data.from} spoke in ${e.data.channel}`);
    }
  }
  const roles = state.roles;
  const removedRound = (role: string) => {
    const p = state.players.find((x) => roles[x.id] === role && !x.alive);
    return p ? p.removedRound : null;
  };
  let ties = 0;
  for (const b of ballots) {
    const counts = Object.values(b.data.tally);
    const top = Math.max(0, ...counts);
    if (top > 0 && counts.filter((c) => c === top).length > 1) ties++;
  }
  return {
    outcome: state.outcome!,
    rounds: state.phase.round,
    events: log.length,
    chatMessages: log.filter((e) => e.type === 'chat.message').length,
    rejected,
    rejectedCodes,
    nightRemovals: nights.filter((n) => n.data.removed).length,
    ballotRemovals: ballots.filter((b) => b.data.removed).length,
    ties,
    noRemovalBallots: ballots.filter((b) => !b.data.removed).length,
    abstentions: ballots.reduce((a, b) => a + b.data.abstentions, 0),
    saves: nights.filter((n) => n.data.saved).length,
    drifterHits: obs.filter((o) => o.data.acted).length,
    drifterChecks: obs.length,
    wardenRemovedRound: removedRound('warden'),
    drifterRemovedRound: removedRound('drifter'),
    phaseTransitions: transitions,
    violations,
    state,
    log,
  };
}
