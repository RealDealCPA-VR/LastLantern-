import { ROLES, distributionFor, factionOf, type RoleId } from '@lastlantern/content';
import {
  ballotTargetsFor,
  canSee,
  chatChannelsFor,
  livingPlayers,
  nightTargetsFor,
  type AnyGameEvent,
  type MatchState,
} from '@lastlantern/rules';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex } from '@noble/hashes/utils.js';
import type { AnyClientEvent, MatchSnapshot, MatchStateView, MeView, PlayerView } from './views';

/**
 * The projection engine. This is the ONLY function that turns authoritative match state into
 * something a client (human or bot) may see. Every field below is deliberately chosen;
 * anything not copied here never leaves the server.
 */
const idCache = new WeakMap<AnyGameEvent, string>();

/** Keyed, non-sequential id for an event. The match seed never leaves the server. */
export function eventId(seed: string, seq: number): string {
  return bytesToHex(sha256(new TextEncoder().encode(`${seed}:evt:${seq}`))).slice(0, 16);
}

export function projectEvent(e: AnyGameEvent, seed: string): AnyClientEvent {
  let id = idCache.get(e);
  if (!id) {
    id = eventId(seed, e.seq);
    idCache.set(e, id);
  }
  return {
    id,
    at: e.at,
    phaseId: e.phaseId,
    round: e.round,
    type: e.type,
    data: e.data,
    private: e.scope.kind !== 'public',
  } as AnyClientEvent;
}

export function projectEvents(log: readonly AnyGameEvent[], viewerId: string | null, state: MatchState, sinceSeq = 0): AnyClientEvent[] {
  const out: AnyClientEvent[] = [];
  for (const e of log) {
    if (e.seq <= sinceSeq) continue;
    if (canSee(e, viewerId, state)) out.push(projectEvent(e, state.seed));
  }
  return out;
}

function roleVisibleTo(state: MatchState, viewerId: string | null, subjectId: string): RoleId | null {
  const subject = state.players.find((p) => p.id === subjectId);
  if (!subject) return null;
  const role = state.roles[subjectId] ?? null;
  if (state.outcome) return role;
  if (!subject.alive) return role; // removal discloses role publicly
  if (viewerId === null) return null;
  if (viewerId === subjectId) return role;
  // Veil agents know their teammates.
  if (state.roles[viewerId] === 'veil' && role === 'veil') return role;
  return null;
}

export function projectState(
  state: MatchState,
  viewerId: string | null,
  connected: ReadonlySet<string> = new Set(),
  assisted: ReadonlySet<string> = new Set(),
): MatchStateView {
  const seated = viewerId !== null && state.players.some((p) => p.id === viewerId);
  const viewer = seated ? viewerId : null;

  const players: PlayerView[] = state.players.map((p) => ({
    id: p.id,
    name: p.name,
    avatar: p.avatar,
    isBot: p.isBot,
    persona: p.persona ?? null,
    seat: p.seat,
    alive: p.alive,
    removedRound: p.removedRound,
    removedBy: p.removedBy,
    role: roleVisibleTo(state, viewer, p.id),
    connected: p.isBot || connected.has(p.id),
    assisted: assisted.has(p.id),
  }));

  let me: MeView | null = null;
  if (viewer) {
    const p = state.players.find((x) => x.id === viewer)!;
    const role = state.roles[viewer]!;
    const isVeil = role === 'veil';
    let nightTarget: string | null = null;
    if (state.phase.kind === 'night') {
      if (role === 'veil') nightTarget = state.night.veilVotes[viewer] ?? null;
      if (role === 'warden') nightTarget = state.night.shelterBy === viewer ? state.night.shelter : null;
      if (role === 'drifter') nightTarget = state.night.observeBy === viewer ? state.night.observe : null;
    }
    let veilVotes: Record<string, string> | null = null;
    if (isVeil && p.alive && state.phase.kind === 'night') {
      veilVotes = {};
      for (const [k, v] of Object.entries(state.night.veilVotes)) {
        if (state.players.find((x) => x.id === k)?.alive) veilVotes[k] = v;
      }
    }
    me = {
      id: viewer,
      role,
      faction: factionOf(role),
      teammates: isVeil ? state.players.filter((x) => x.id !== viewer && state.roles[x.id] === 'veil').map((x) => x.id) : [],
      alive: p.alive,
      nightTarget,
      ballot: state.phase.kind === 'ballot' ? state.ballots[viewer] ?? null : null,
      ready: state.ready.includes(viewer),
      warden: role === 'warden' ? { ...state.warden } : null,
      eligibleNight: ROLES[role].nightAction ? nightTargetsFor(state, viewer) : [],
      eligibleBallot: ballotTargetsFor(state, viewer),
      channels: chatChannelsFor(state, viewer),
      veilVotes,
    };
  }

  const living = livingPlayers(state);
  const dist = distributionFor(state.players.length)!;
  return {
    matchId: state.matchId,
    rulesetVersion: state.rulesetVersion,
    phase: { ...state.phase },
    config: { speed: state.config.speed, timings: { ...state.config.timings }, rescueNight: state.config.rescueNight },
    rescueIn: Math.max(0, state.config.rescueNight - state.phase.round),
    players,
    me,
    readyCount: { ready: state.ready.filter((id) => living.some((p) => p.id === id)).length, total: living.length },
    distribution: { veil: dist.veil, warden: dist.warden, drifter: dist.drifter, guest: dist.guest },
    outcome: state.outcome ? { ...state.outcome } : null,
  };
}

export function projectSnapshot(
  state: MatchState,
  log: readonly AnyGameEvent[],
  viewerId: string | null,
  now: number,
  connected?: ReadonlySet<string>,
  assisted?: ReadonlySet<string>,
): MatchSnapshot {
  return {
    state: projectState(state, viewerId, connected, assisted),
    events: projectEvents(log, viewerId, state),
    serverNow: now,
  };
}

/**
 * A coarse key that changes whenever the set of historical events a viewer may see changes
 * (removal unlocks the afterlife, match end unlocks secrets). When it changes the server
 * sends a full snapshot instead of an incremental update.
 */
export function visibilityKey(state: MatchState, viewerId: string | null): string {
  const p = viewerId ? state.players.find((x) => x.id === viewerId) : undefined;
  return `${p ? (p.alive ? 'a' : 'd') : 's'}:${state.outcome ? 'end' : 'live'}`;
}
