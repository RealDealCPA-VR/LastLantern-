import {
  CHAT_MAX_LENGTH,
  MIN_EARLY_SECONDS,
  NARRATION,
  RESCUE_NIGHT,
  ROLES,
  RULESET_VERSION,
  distributionFor,
  factionOf,
  fill,
  pickLine,
  type PhaseKind,
  type RoleId,
  type TimedPhase,
} from '@lastlantern/content';
import { Drbg } from './rng';
import type {
  AnyGameEvent,
  ApplyResult,
  BallotCommand,
  BallotRecord,
  BallotVote,
  ChatCommand,
  Command,
  EventDataMap,
  EventType,
  MatchConfig,
  MatchState,
  NightCommand,
  NightRecord,
  Outcome,
  Player,
  PlayerInit,
  ReadyCommand,
  RuleErrorCode,
  Scope,
  TickResult,
} from './types';

export const ABSTAIN = 'abstain';

// ---------------------------------------------------------------------------
// helpers

function emptyNight(): MatchState['night'] {
  return { veilVotes: {}, shelter: null, shelterBy: null, observe: null, observeBy: null };
}

function fail(code: RuleErrorCode, message: string): ApplyResult {
  return { ok: false, code, message };
}

class EventSink {
  readonly events: AnyGameEvent[] = [];
  constructor(private readonly state: MatchState, private readonly now: number) {}
  emit<T extends EventType>(type: T, scope: Scope, data: EventDataMap[T]): void {
    this.state.seq += 1;
    this.events.push({
      seq: this.state.seq,
      at: this.now,
      phaseId: this.state.phase.id,
      round: this.state.phase.round,
      scope,
      type,
      data,
    } as AnyGameEvent);
  }
}

export function playerById(state: MatchState, id: string): Player | undefined {
  return state.players.find((p) => p.id === id);
}

export function roleOf(state: MatchState, id: string): RoleId | undefined {
  return state.roles[id];
}

export function livingPlayers(state: MatchState): Player[] {
  return state.players.filter((p) => p.alive);
}

export function livingVeil(state: MatchState): Player[] {
  return state.players.filter((p) => p.alive && state.roles[p.id] === 'veil');
}

export function nameOf(state: MatchState, id: string): string {
  return playerById(state, id)?.name ?? 'Someone';
}

/** Normalise chat text: strip control characters, collapse blank runs, trim, enforce limit. */
export function sanitizeText(raw: string): string {
  // eslint-disable-next-line no-control-regex
  let t = raw.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000B-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g, '');
  t = t.replace(/\n{3,}/g, '\n\n').trim();
  return t;
}

function phaseDuration(config: MatchConfig, kind: PhaseKind): number | null {
  if (kind === 'game_over') return null;
  return config.timings[kind as TimedPhase] * 1000;
}

function rescueIn(state: MatchState, round: number): number {
  return Math.max(0, state.config.rescueNight - round);
}

function enterPhase(state: MatchState, sink: EventSink, kind: PhaseKind, round: number, now: number, narration: string | null): void {
  const dur = phaseDuration(state.config, kind);
  state.phase = {
    id: state.phase.id + 1,
    kind,
    round,
    startedAt: now,
    deadline: dur === null ? null : now + dur,
  };
  state.ready = [];
  if (kind === 'night') state.night = emptyNight();
  if (kind === 'ballot') state.ballots = {};
  sink.emit('phase.changed', { kind: 'public' }, {
    kind,
    round,
    startedAt: state.phase.startedAt,
    deadline: state.phase.deadline,
    narration,
    rescueIn: rescueIn(state, round),
  });
}

// ---------------------------------------------------------------------------
// match creation

export interface CreateMatchOptions {
  matchId: string;
  seed: string;
  players: PlayerInit[];
  config: MatchConfig;
  now: number;
}

export function validateRoster(players: PlayerInit[]): string | null {
  const dist = distributionFor(players.length);
  if (!dist) return `A match needs between 6 and 14 seats (got ${players.length}).`;
  const ids = new Set(players.map((p) => p.id));
  if (ids.size !== players.length) return 'Duplicate player ids.';
  const names = new Set(players.map((p) => p.name.trim().toLowerCase()));
  if (names.size !== players.length) return 'Duplicate player names.';
  if (players.some((p) => !p.id || !p.name.trim())) return 'Every seat needs an id and a name.';
  return null;
}

export function createMatch(opts: CreateMatchOptions): { state: MatchState; events: AnyGameEvent[] } {
  const err = validateRoster(opts.players);
  if (err) throw new Error(err);
  const dist = distributionFor(opts.players.length)!;
  const rng = new Drbg(opts.seed, 'roles');

  const deck: RoleId[] = [];
  for (let i = 0; i < dist.veil; i++) deck.push('veil');
  for (let i = 0; i < dist.warden; i++) deck.push('warden');
  for (let i = 0; i < dist.drifter; i++) deck.push('drifter');
  for (let i = 0; i < dist.guest; i++) deck.push('guest');
  const shuffledRoles = rng.shuffle(deck);
  // Seats are also shuffled so seat order carries no information.
  const seating = rng.shuffle(opts.players.map((_, i) => i));

  const players: Player[] = opts.players.map((p, i) => ({
    id: p.id,
    name: p.name.trim(),
    avatar: p.avatar,
    isBot: p.isBot,
    persona: p.persona ?? null,
    seat: seating[i]!,
    alive: true,
    removedRound: null,
    removedBy: null,
  }));
  players.sort((x, y) => x.seat - y.seat);

  const roles: Record<string, RoleId> = {};
  opts.players.forEach((p, i) => {
    roles[p.id] = shuffledRoles[i]!;
  });

  const state: MatchState = {
    matchId: opts.matchId,
    rulesetVersion: RULESET_VERSION,
    seed: opts.seed,
    createdAt: opts.now,
    narrationSalt: rng.nextInt(1_000_000),
    config: { ...opts.config, rescueNight: opts.config.rescueNight || RESCUE_NIGHT },
    players,
    roles,
    phase: { id: 0, kind: 'role_reveal', round: 0, startedAt: opts.now, deadline: null },
    night: emptyNight(),
    ballots: {},
    ready: [],
    warden: { lastShelter: null, selfUsed: false },
    nightLog: [],
    ballotLog: [],
    seq: 0,
    outcome: null,
  };

  const sink = new EventSink(state, opts.now);
  sink.emit('match.started', { kind: 'public' }, {
    seats: players.length,
    distribution: { veil: dist.veil, warden: dist.warden, drifter: dist.drifter, guest: dist.guest },
    rulesetVersion: RULESET_VERSION,
    rescueNight: state.config.rescueNight,
  });
  const veilIds = players.filter((p) => roles[p.id] === 'veil').map((p) => p.id);
  for (const p of players) {
    const role = roles[p.id]!;
    sink.emit('role.assigned', { kind: 'players', ids: [p.id], revealOnEnd: true }, {
      role,
      teammates: role === 'veil' ? veilIds.filter((id) => id !== p.id) : [],
    });
  }
  const dur = phaseDuration(state.config, 'role_reveal')!;
  state.phase = { id: 1, kind: 'role_reveal', round: 0, startedAt: opts.now, deadline: opts.now + dur };
  sink.emit('phase.changed', { kind: 'public' }, {
    kind: 'role_reveal',
    round: 0,
    startedAt: opts.now,
    deadline: state.phase.deadline,
    narration: pickLine(NARRATION.intro, state.narrationSalt),
    rescueIn: state.config.rescueNight,
  });
  return { state, events: sink.events };
}

// ---------------------------------------------------------------------------
// eligibility (shared by validator, UI hints and bots)

export function nightTargetsFor(state: MatchState, actorId: string): string[] {
  if (state.phase.kind !== 'night' || state.outcome) return [];
  const actor = playerById(state, actorId);
  if (!actor || !actor.alive) return [];
  const role = state.roles[actorId];
  const living = livingPlayers(state);
  switch (role) {
    case 'veil':
      return living.filter((p) => p.id !== actorId && state.roles[p.id] !== 'veil').map((p) => p.id);
    case 'warden':
      return living
        .filter((p) => p.id !== state.warden.lastShelter)
        .filter((p) => !(p.id === actorId && state.warden.selfUsed))
        .map((p) => p.id);
    case 'drifter':
      return living.filter((p) => p.id !== actorId).map((p) => p.id);
    default:
      return [];
  }
}

export function ballotTargetsFor(state: MatchState, voterId: string): string[] {
  if (state.phase.kind !== 'ballot' || state.outcome) return [];
  const voter = playerById(state, voterId);
  if (!voter || !voter.alive) return [];
  return livingPlayers(state)
    .filter((p) => p.id !== voterId)
    .map((p) => p.id);
}

export function chatChannelsFor(state: MatchState, actorId: string): ('public' | 'veil' | 'afterlife')[] {
  if (state.outcome) return [];
  const actor = playerById(state, actorId);
  if (!actor) return [];
  if (!actor.alive) return ['afterlife'];
  const out: ('public' | 'veil' | 'afterlife')[] = [];
  const k = state.phase.kind;
  if (k === 'intro' || k === 'discussion') out.push('public');
  if (k === 'night' && state.roles[actorId] === 'veil') out.push('veil');
  return out;
}

// ---------------------------------------------------------------------------
// commands

export function applyCommand(prev: MatchState, cmd: Command, now: number): ApplyResult {
  if (prev.outcome || prev.phase.kind === 'game_over') return fail('game_over', 'The match is over.');
  if (!Number.isInteger(cmd.phaseId) || cmd.phaseId !== prev.phase.id) return fail('stale_phase', 'That action belongs to a phase that has ended.');
  const actor = playerById(prev, cmd.actor);
  if (!actor) return fail('not_in_match', 'You are not seated in this match.');

  const state = structuredClone(prev);
  const sink = new EventSink(state, now);

  switch (cmd.type) {
    case 'chat':
      return chat(state, sink, cmd);
    case 'night':
      return night(state, sink, cmd);
    case 'ballot':
      return ballot(state, sink, cmd);
    case 'ready':
      return ready(state, sink, cmd);
    default:
      return fail('bad_input', 'Unknown command.');
  }
}

function chat(state: MatchState, sink: EventSink, cmd: ChatCommand): ApplyResult {
  if (typeof cmd.text !== 'string') return fail('bad_input', 'Message must be text.');
  const text = sanitizeText(cmd.text);
  if (!text) return fail('bad_input', 'Message is empty.');
  if (text.length > CHAT_MAX_LENGTH) return fail('bad_input', `Messages are limited to ${CHAT_MAX_LENGTH} characters.`);
  const allowed = chatChannelsFor(state, cmd.actor);
  if (!allowed.includes(cmd.channel)) {
    return fail('channel_forbidden', cmd.channel === 'public' ? 'Public talk is closed in this phase.' : 'You cannot speak in that channel.');
  }
  const quote = cmd.quote
    ? { id: String(cmd.quote.id).slice(0, 32), from: cmd.quote.from, text: sanitizeText(cmd.quote.text).slice(0, 160) }
    : null;
  let scope: Scope;
  if (cmd.channel === 'public') scope = { kind: 'public' };
  else if (cmd.channel === 'afterlife') scope = { kind: 'afterlife' };
  else scope = { kind: 'players', ids: livingVeil(state).map((p) => p.id), revealOnEnd: true };
  sink.emit('chat.message', scope, { channel: cmd.channel, from: cmd.actor, text, quote });
  return { ok: true, state, events: sink.events };
}

function night(state: MatchState, sink: EventSink, cmd: NightCommand): ApplyResult {
  if (state.phase.kind !== 'night') return fail('wrong_phase', 'Night actions are only possible at night.');
  const actor = playerById(state, cmd.actor)!;
  if (!actor.alive) return fail('not_alive', 'Removed players cannot act.');
  const role = state.roles[cmd.actor]!;
  if (!ROLES[role].nightAction) return fail('no_ability', 'Your role has no night action.');
  const target = cmd.targetId;
  if (target !== null) {
    if (typeof target !== 'string') return fail('bad_input', 'Invalid target.');
    if (!nightTargetsFor(state, cmd.actor).includes(target)) return fail('invalid_target', invalidNightReason(state, cmd.actor, target));
  }
  const ack: Scope = { kind: 'players', ids: [cmd.actor], revealOnEnd: false };
  if (role === 'veil') {
    if (target === null) delete state.night.veilVotes[cmd.actor];
    else state.night.veilVotes[cmd.actor] = target;
    sink.emit('veil.proposal', { kind: 'players', ids: livingVeil(state).map((p) => p.id), revealOnEnd: true }, { from: cmd.actor, targetId: target });
  } else if (role === 'warden') {
    state.night.shelter = target;
    state.night.shelterBy = target === null ? null : cmd.actor;
    sink.emit('action.accepted', ack, { kind: 'night', targetId: target });
  } else if (role === 'drifter') {
    state.night.observe = target;
    state.night.observeBy = target === null ? null : cmd.actor;
    sink.emit('action.accepted', ack, { kind: 'night', targetId: target });
  }
  return { ok: true, state, events: sink.events };
}

function invalidNightReason(state: MatchState, actorId: string, target: string): string {
  const t = playerById(state, target);
  if (!t) return 'That person is not part of this match.';
  if (!t.alive) return `${t.name} is no longer with the group.`;
  const role = state.roles[actorId];
  if (target === actorId) {
    if (role === 'warden') return 'You have already sheltered yourself once this match.';
    return 'You cannot choose yourself.';
  }
  if (role === 'veil' && state.roles[target] === 'veil') return 'You cannot target a fellow Veil agent.';
  if (role === 'warden' && state.warden.lastShelter === target) return `You sheltered ${t.name} last night — choose someone else.`;
  return 'That target is not allowed.';
}

function ballot(state: MatchState, sink: EventSink, cmd: BallotCommand): ApplyResult {
  if (state.phase.kind !== 'ballot') return fail('wrong_phase', 'Voting is only open during the ballot.');
  const actor = playerById(state, cmd.actor)!;
  if (!actor.alive) return fail('not_alive', 'Removed players cannot vote.');
  if (typeof cmd.targetId !== 'string') return fail('bad_input', 'Invalid vote.');
  if (cmd.targetId !== ABSTAIN && !ballotTargetsFor(state, cmd.actor).includes(cmd.targetId)) {
    return fail('invalid_target', cmd.targetId === cmd.actor ? 'You cannot vote for yourself.' : 'That person cannot be voted for.');
  }
  state.ballots[cmd.actor] = cmd.targetId;
  sink.emit('action.accepted', { kind: 'players', ids: [cmd.actor], revealOnEnd: false }, { kind: 'ballot', targetId: cmd.targetId });
  return { ok: true, state, events: sink.events };
}

function ready(state: MatchState, sink: EventSink, cmd: ReadyCommand): ApplyResult {
  const actor = playerById(state, cmd.actor)!;
  if (!actor.alive) return fail('not_alive', 'Removed players do not gate the clock.');
  if (typeof cmd.ready !== 'boolean') return fail('bad_input', 'Invalid ready flag.');
  const has = state.ready.includes(cmd.actor);
  if (cmd.ready && !has) state.ready.push(cmd.actor);
  if (!cmd.ready && has) state.ready = state.ready.filter((id) => id !== cmd.actor);
  void sink;
  return { ok: true, state, events: [] };
}

// ---------------------------------------------------------------------------
// clock

export function allLivingReady(state: MatchState): boolean {
  const living = livingPlayers(state);
  return living.length > 0 && living.every((p) => state.ready.includes(p.id));
}

export function phaseDue(state: MatchState, now: number): boolean {
  const { phase } = state;
  if (state.outcome || phase.deadline === null || phase.kind === 'game_over') return false;
  if (now >= phase.deadline) return true;
  const min = MIN_EARLY_SECONDS[phase.kind as TimedPhase] * 1000;
  return allLivingReady(state) && now >= phase.startedAt + min;
}

/** Advance at most one phase if the current one is due. Idempotent for a given (state, now). */
export function tick(prev: MatchState, now: number): TickResult {
  if (!phaseDue(prev, now)) return { state: prev, events: [], changed: false };
  const state = structuredClone(prev);
  const sink = new EventSink(state, now);
  const { kind, round } = state.phase;
  const salt = state.narrationSalt;

  switch (kind) {
    case 'role_reveal':
      enterPhase(state, sink, 'intro', 0, now, null);
      break;
    case 'intro':
      enterPhase(state, sink, 'night', 1, now, pickLine(NARRATION.nightFalls, salt + 1));
      break;
    case 'night': {
      resolveNight(state, sink, now);
      if (!state.outcome) {
        const nights = rescueIn(state, round);
        const radio = nights > 0
          ? fill(pickLine(NARRATION.rescueRadio, salt + round), { nights: `${nights} ${nights === 1 ? 'night' : 'nights'}` })
          : pickLine(NARRATION.rescueRadioFinal, salt + round);
        enterPhase(state, sink, 'dawn', round, now, radio);
      }
      break;
    }
    case 'dawn':
      enterPhase(state, sink, 'discussion', round, now, null);
      break;
    case 'discussion':
      enterPhase(state, sink, 'ballot', round, now, null);
      break;
    case 'ballot':
      resolveBallot(state, sink, now);
      if (!state.outcome) enterPhase(state, sink, 'ballot_result', round, now, null);
      break;
    case 'ballot_result':
      enterPhase(state, sink, 'night', round + 1, now, pickLine(NARRATION.nightFalls, salt + round + 1));
      break;
    default:
      return { state: prev, events: [], changed: false };
  }
  return { state, events: sink.events, changed: true };
}

// ---------------------------------------------------------------------------
// resolution

export function pluralityTarget(votes: Record<string, string>): string | null {
  const counts = new Map<string, number>();
  for (const t of Object.values(votes)) counts.set(t, (counts.get(t) ?? 0) + 1);
  let best: string | null = null;
  let bestN = 0;
  let tied = false;
  for (const [t, n] of counts) {
    if (n > bestN) {
      best = t;
      bestN = n;
      tied = false;
    } else if (n === bestN) {
      tied = true;
    }
  }
  return tied ? null : best;
}

function removePlayer(state: MatchState, sink: EventSink, id: string, cause: 'night' | 'ballot', round: number): RoleId {
  const p = playerById(state, id)!;
  p.alive = false;
  p.removedRound = round;
  p.removedBy = cause;
  state.ready = state.ready.filter((r) => r !== id);
  const role = state.roles[id]!;
  sink.emit('player.removed', { kind: 'public' }, { playerId: id, role, cause, round });
  return role;
}

function resolveNight(state: MatchState, sink: EventSink, now: number): void {
  const round = state.phase.round;
  const n = state.night;

  // Only votes from agents still living and targets still valid count.
  const validVotes: Record<string, string> = {};
  for (const [voter, target] of Object.entries(n.veilVotes)) {
    const v = playerById(state, voter);
    const t = playerById(state, target);
    if (v?.alive && state.roles[voter] === 'veil' && t?.alive && state.roles[target] !== 'veil') validVotes[voter] = target;
  }

  // 1. protection
  const shelter = n.shelter && playerById(state, n.shelter)?.alive ? n.shelter : null;
  // 2. hostile action
  const veilTarget = pluralityTarget(validVotes);
  const saved = veilTarget !== null && veilTarget === shelter;
  const removed = veilTarget !== null && !saved ? veilTarget : null;
  // 3. information — based on accepted actions, regardless of effectiveness.
  let observe: NightRecord['observe'] = null;
  if (n.observe && n.observeBy) {
    const target = n.observe;
    const acted =
      (state.roles[target] === 'veil' && target in n.veilVotes) ||
      (state.roles[target] === 'warden' && n.shelterBy === target && n.shelter !== null);
    observe = { by: n.observeBy, target, acted };
  }

  // Warden history: a missed night resets the consecutive restriction.
  const wardenId = Object.keys(state.roles).find((id) => state.roles[id] === 'warden');
  state.warden.lastShelter = shelter;
  if (shelter && wardenId && shelter === wardenId && n.shelterBy === wardenId) state.warden.selfUsed = true;

  // Commit atomically.
  let removedRole: RoleId | null = null;
  if (removed) removedRole = removePlayer(state, sink, removed, 'night', round);
  const salt = state.narrationSalt + round;
  const narration = removed
    ? fill(pickLine(NARRATION.disappearance, salt), { name: nameOf(state, removed), role: ROLES[removedRole!].name })
    : pickLine(NARRATION.quietDawn, salt);
  sink.emit('night.resolved', { kind: 'public' }, { removed, role: removedRole, narration });
  if (observe) {
    sink.emit('observation.received', { kind: 'players', ids: [observe.by], revealOnEnd: true }, { target: observe.target, acted: observe.acted, round });
  }
  const record: NightRecord = { round, veilVotes: validVotes, veilTarget, shelter, saved, removed, observe };
  state.nightLog.push(record);
  sink.emit('night.record', { kind: 'secret' }, record);
  state.night = emptyNight();

  finishIfTerminal(state, sink, now, false);
}

export function tallyBallots(state: MatchState): { votes: BallotVote[]; tally: Record<string, number>; abstentions: number; removed: string | null } {
  const votes: BallotVote[] = [];
  const tally: Record<string, number> = {};
  let abstentions = 0;
  for (const p of livingPlayers(state)) {
    const choice = state.ballots[p.id];
    const validChoice = choice && choice !== ABSTAIN && playerById(state, choice)?.alive && choice !== p.id ? choice : null;
    if (validChoice) {
      votes.push({ voter: p.id, choice: validChoice, missed: false });
      tally[validChoice] = (tally[validChoice] ?? 0) + 1;
    } else {
      votes.push({ voter: p.id, choice: ABSTAIN, missed: choice === undefined });
      abstentions++;
    }
  }
  let top = 0;
  let leaders: string[] = [];
  for (const [id, n] of Object.entries(tally)) {
    if (n > top) {
      top = n;
      leaders = [id];
    } else if (n === top) leaders.push(id);
  }
  const removed = leaders.length === 1 && top >= 2 && top > abstentions ? leaders[0]! : null;
  return { votes, tally, abstentions, removed };
}

function resolveBallot(state: MatchState, sink: EventSink, now: number): void {
  const round = state.phase.round;
  const { votes, tally, abstentions, removed } = tallyBallots(state);
  let role: RoleId | null = null;
  if (removed) role = removePlayer(state, sink, removed, 'ballot', round);
  const salt = state.narrationSalt + round * 7;
  const narration = removed
    ? fill(pickLine(NARRATION.ballotRemoval, salt), { name: nameOf(state, removed), role: ROLES[role!].name })
    : pickLine(NARRATION.noRemoval, salt);
  sink.emit('ballot.resolved', { kind: 'public' }, { votes, tally, abstentions, removed, role, narration });
  const record: BallotRecord = { round, votes, tally, abstentions, removed };
  state.ballotLog.push(record);
  state.ballots = {};
  finishIfTerminal(state, sink, now, true);
}

export function checkTerminal(state: MatchState, afterBallot: boolean): Omit<Outcome, 'at'> | null {
  const living = livingPlayers(state);
  const veil = living.filter((p) => factionOf(state.roles[p.id]!) === 'veil').length;
  const others = living.length - veil;
  const round = state.phase.round;
  if (veil === 0) return { winner: 'guests', reason: 'veil_eliminated', round };
  if (veil >= others) return { winner: 'veil', reason: 'veil_control', round };
  if (afterBallot && round >= state.config.rescueNight) return { winner: 'guests', reason: 'rescue', round };
  return null;
}

function finishIfTerminal(state: MatchState, sink: EventSink, now: number, afterBallot: boolean): void {
  if (state.outcome) return;
  const t = checkTerminal(state, afterBallot);
  if (!t) return;
  state.outcome = { ...t, at: now };
  state.phase = { id: state.phase.id + 1, kind: 'game_over', round: state.phase.round, startedAt: now, deadline: null };
  state.ready = [];
  sink.emit('phase.changed', { kind: 'public' }, {
    kind: 'game_over',
    round: state.phase.round,
    startedAt: now,
    deadline: null,
    narration: null,
    rescueIn: rescueIn(state, state.phase.round),
  });
  sink.emit('match.completed', { kind: 'public' }, {
    winner: t.winner,
    reason: t.reason,
    round: t.round,
    roles: { ...state.roles },
    narration: NARRATION.endings[t.reason],
  });
}
