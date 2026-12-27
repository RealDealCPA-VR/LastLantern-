import type { Faction, PersonaId, PhaseKind, RoleId, SpeedPreset, Timings } from '@lastlantern/content';

export interface PlayerInit {
  id: string;
  name: string;
  avatar: string;
  isBot: boolean;
  persona?: PersonaId | null;
}

export type RemovalCause = 'night' | 'ballot';

export interface Player extends PlayerInit {
  seat: number;
  alive: boolean;
  removedRound: number | null;
  removedBy: RemovalCause | null;
}

export interface MatchConfig {
  speed: SpeedPreset;
  timings: Timings;
  rescueNight: number;
}

export interface Phase {
  id: number;
  kind: PhaseKind;
  round: number;
  startedAt: number;
  deadline: number | null;
}

export interface NightActions {
  /** veil agent id → proposed target id */
  veilVotes: Record<string, string>;
  shelter: string | null;
  shelterBy: string | null;
  observe: string | null;
  observeBy: string | null;
}

export interface NightRecord {
  round: number;
  veilVotes: Record<string, string>;
  veilTarget: string | null;
  shelter: string | null;
  saved: boolean;
  removed: string | null;
  observe: { by: string; target: string; acted: boolean } | null;
}

export interface BallotVote {
  voter: string;
  choice: string; // player id or 'abstain'
  missed: boolean;
}

export interface BallotRecord {
  round: number;
  votes: BallotVote[];
  tally: Record<string, number>;
  abstentions: number;
  removed: string | null;
}

export type OutcomeReason = 'veil_eliminated' | 'veil_control' | 'rescue';

export interface Outcome {
  winner: Faction;
  reason: OutcomeReason;
  round: number;
  at: number;
}

export interface MatchState {
  matchId: string;
  rulesetVersion: string;
  seed: string;
  createdAt: number;
  narrationSalt: number;
  config: MatchConfig;
  players: Player[];
  roles: Record<string, RoleId>;
  phase: Phase;
  night: NightActions;
  /** voter id → candidate id | 'abstain' */
  ballots: Record<string, string>;
  ready: string[];
  warden: { lastShelter: string | null; selfUsed: boolean };
  nightLog: NightRecord[];
  ballotLog: BallotRecord[];
  seq: number;
  outcome: Outcome | null;
}

export type ChatChannel = 'public' | 'veil' | 'afterlife';

export type Scope =
  | { kind: 'public' }
  | { kind: 'players'; ids: string[]; revealOnEnd: boolean }
  | { kind: 'afterlife' }
  | { kind: 'secret' };

export interface QuoteRef {
  /** Opaque client-facing event id of the quoted message. */
  id: string;
  from: string;
  text: string;
}

export interface EventDataMap {
  'match.started': { seats: number; distribution: Record<RoleId, number>; rulesetVersion: string; rescueNight: number };
  'role.assigned': { role: RoleId; teammates: string[] };
  'phase.changed': { kind: PhaseKind; round: number; startedAt: number; deadline: number | null; narration: string | null; rescueIn: number };
  'chat.message': { channel: ChatChannel; from: string; text: string; quote: QuoteRef | null };
  'action.accepted': { kind: 'night' | 'ballot'; targetId: string | null };
  'veil.proposal': { from: string; targetId: string | null };
  'night.resolved': { removed: string | null; role: RoleId | null; narration: string };
  'observation.received': { target: string; acted: boolean; round: number };
  'ballot.resolved': { votes: BallotVote[]; tally: Record<string, number>; abstentions: number; removed: string | null; role: RoleId | null; narration: string };
  'player.removed': { playerId: string; role: RoleId; cause: RemovalCause; round: number };
  'night.record': NightRecord;
  'match.completed': { winner: Faction; reason: OutcomeReason; round: number; roles: Record<string, RoleId>; narration: string };
}

export type EventType = keyof EventDataMap;

export interface GameEvent<T extends EventType = EventType> {
  seq: number;
  at: number;
  phaseId: number;
  round: number;
  scope: Scope;
  type: T;
  data: EventDataMap[T];
}

export type AnyGameEvent = { [K in EventType]: GameEvent<K> }[EventType];

interface BaseCommand {
  actor: string;
  phaseId: number;
}

export interface ChatCommand extends BaseCommand {
  type: 'chat';
  channel: ChatChannel;
  text: string;
  quote?: QuoteRef | null;
}

export interface NightCommand extends BaseCommand {
  type: 'night';
  /** null withdraws the action (abstain). */
  targetId: string | null;
}

export interface BallotCommand extends BaseCommand {
  type: 'ballot';
  /** player id or 'abstain' */
  targetId: string;
}

export interface ReadyCommand extends BaseCommand {
  type: 'ready';
  ready: boolean;
}

export type Command = ChatCommand | NightCommand | BallotCommand | ReadyCommand;

export type RuleErrorCode =
  | 'game_over'
  | 'stale_phase'
  | 'wrong_phase'
  | 'not_in_match'
  | 'not_alive'
  | 'no_ability'
  | 'invalid_target'
  | 'bad_input'
  | 'channel_forbidden';

export type ApplyResult =
  | { ok: true; state: MatchState; events: AnyGameEvent[] }
  | { ok: false; code: RuleErrorCode; message: string };

export interface TickResult {
  state: MatchState;
  events: AnyGameEvent[];
  changed: boolean;
}
