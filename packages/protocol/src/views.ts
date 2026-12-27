import type { Faction, PersonaId, PhaseKind, RoleId, SpeedPreset, Timings } from '@lastlantern/content';
import type { EventDataMap, EventType, Outcome, RemovalCause } from '@lastlantern/rules';

/** Event as delivered to a client: the internal audience list is never included. */
export interface ClientEvent<T extends EventType = EventType> {
  /**
   * Opaque id (keyed hash of the internal sequence number). Internal sequence numbers are never
   * sent: gaps in them would reveal how many hidden actions happened.
   */
  id: string;
  at: number;
  phaseId: number;
  round: number;
  type: T;
  data: EventDataMap[T];
  /** true when the event is not public (private result, faction or afterlife channel). */
  private: boolean;
}

export type AnyClientEvent = { [K in EventType]: ClientEvent<K> }[EventType];

export interface PlayerView {
  id: string;
  name: string;
  avatar: string;
  isBot: boolean;
  persona: PersonaId | null;
  seat: number;
  alive: boolean;
  removedRound: number | null;
  removedBy: RemovalCause | null;
  /** Only present when the viewer is permitted to know it. */
  role: RoleId | null;
  connected: boolean;
  /** A disclosed bot is temporarily playing this seat for a disconnected human. */
  assisted: boolean;
}

export interface MeView {
  id: string;
  role: RoleId;
  faction: Faction;
  teammates: string[];
  alive: boolean;
  nightTarget: string | null;
  ballot: string | null;
  ready: boolean;
  warden: { lastShelter: string | null; selfUsed: boolean } | null;
  eligibleNight: string[];
  eligibleBallot: string[];
  channels: ('public' | 'veil' | 'afterlife')[];
  /** Living Veil teammates' current proposals (Veil viewers at night only). */
  veilVotes: Record<string, string> | null;
}

export interface MatchStateView {
  matchId: string;
  rulesetVersion: string;
  phase: { id: number; kind: PhaseKind; round: number; startedAt: number; deadline: number | null };
  config: { speed: SpeedPreset; timings: Timings; rescueNight: number };
  rescueIn: number;
  players: PlayerView[];
  me: MeView | null;
  readyCount: { ready: number; total: number };
  distribution: Record<RoleId, number>;
  outcome: Outcome | null;
}

export interface MatchSnapshot {
  state: MatchStateView;
  events: AnyClientEvent[];
  serverNow: number;
}

export interface MatchUpdate {
  state: MatchStateView;
  events: AnyClientEvent[];
  serverNow: number;
}

export type Difficulty = 'easy' | 'normal' | 'hard';

export interface RoomMemberView {
  id: string;
  name: string;
  avatar: string;
  isBot: boolean;
  persona: PersonaId | null;
  isHost: boolean;
  ready: boolean;
  connected: boolean;
}

export interface RoomSettingsView {
  seats: number;
  speed: SpeedPreset;
  customTimings: Partial<Timings>;
  timings: Timings;
  rescueNight: number;
  difficulty: Difficulty;
  linkOnly: boolean;
  fillWithBots: boolean;
  llmBots: boolean;
  llmAvailable: boolean;
  listed: boolean;
  publicRoomsAvailable: boolean;
  allowSpectators: boolean;
}

/** A listed match in progress that can be watched. */
export interface LiveTableView {
  code: string;
  hostName: string;
  hostAvatar: string;
  players: number;
  round: number;
  watching: number;
}

/** What a spectator knows about the room they are watching. Never includes members' private data. */
export interface SpectateView {
  code: string;
  hostName: string;
  status: 'lobby' | 'in_match' | 'results';
  delaySeconds: number;
  watching: number;
}

/** One entry on the open-tables list. Never includes the invite secret. */
export interface OpenTableView {
  code: string;
  hostName: string;
  hostAvatar: string;
  humans: number;
  bots: number;
  seats: number;
  openSeats: number;
  speed: SpeedPreset;
  difficulty: Difficulty;
  llmBots: boolean;
  createdAt: number;
}

export interface LobbyMessage {
  id: number;
  at: number;
  from: string;
  name: string;
  text: string;
  system: boolean;
}

export interface RoomView {
  code: string;
  /** Present only for members (needed to share the invite link). */
  inviteSecret: string;
  hostId: string;
  youId: string;
  status: 'lobby' | 'in_match' | 'results';
  members: RoomMemberView[];
  settings: RoomSettingsView;
  distribution: Record<RoleId, number> | null;
  lobbyChat: LobbyMessage[];
  matchId: string | null;
  matchesPlayed: number;
  takeoverOffers: { playerId: string; name: string }[];
  notices: RoomNotice[];
  solo: boolean;
  /** People watching the delayed public feed. */
  spectators: number;
}

export interface RoomNotice {
  id: number;
  at: number;
  text: string;
}

export interface Ack<T = unknown> {
  ok: boolean;
  error?: string;
  code?: string;
  data?: T;
}

export interface ServerInfo {
  name: string;
  version: string;
  rulesetVersion: string;
  llmAvailable: boolean;
  publicRooms: boolean;
  production: boolean;
  /** Spectating enabled on this server (MAX_SPECTATORS > 0). */
  spectators: boolean;
  spectatorDelaySeconds: number;
}
