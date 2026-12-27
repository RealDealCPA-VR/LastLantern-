/**
 * Ruleset "blackpine-1.1.0" — roles, distributions and timings.
 * Every match pins RULESET_VERSION; balance changes ship as a new version and never
 * affect matches already in progress.
 */

export const RULESET_VERSION = 'blackpine-1.1.0';

export type RoleId = 'guest' | 'veil' | 'warden' | 'drifter';
export type Faction = 'guests' | 'veil';
export type NightActionKind = 'veil_target' | 'shelter' | 'observe';

export interface RoleDef {
  id: RoleId;
  name: string;
  faction: Faction;
  /** One-line hook for the role card. */
  tagline: string;
  objective: string;
  ability: string;
  /** Short imperative shown in the night action panel. */
  nightPrompt: string | null;
  nightAction: NightActionKind | null;
  restrictions: string[];
}

export const ROLES: Record<RoleId, RoleDef> = {
  guest: {
    id: 'guest',
    name: 'Guest',
    faction: 'guests',
    tagline: 'You came for the reunion. You stay for the truth.',
    objective: 'Expose the Veil and survive until rescue — or until every Veil agent is gone.',
    ability: 'Your voice and your vote. Read the room, question stories, and steer the ballot.',
    nightPrompt: null,
    nightAction: null,
    restrictions: ['No secret night action — use the night to review the record and your notebook.'],
  },
  veil: {
    id: 'veil',
    name: 'Veil Agent',
    faction: 'veil',
    tagline: 'Smile at the fire. Decide who never sees morning.',
    objective: 'Seize control of the gathering: equal the number of living guests before rescue arrives.',
    ability:
      'You know your fellow agents. At night, whisper in the Veil channel and vote on one guest to vanish. The plurality target disappears; a tie means no one does.',
    nightPrompt: 'Choose who disappears tonight',
    nightAction: 'veil_target',
    restrictions: [
      'You cannot target yourself or another Veil agent.',
      'Agree with your team — a tied Veil vote means nobody disappears.',
    ],
  },
  warden: {
    id: 'warden',
    name: 'Warden',
    faction: 'guests',
    tagline: 'One door you can bar each night. Choose well.',
    objective: 'Keep the vulnerable alive without revealing who you are.',
    ability:
      'Each night, secretly shelter one living person. If the Veil chose them, they survive — and the dawn reveals nothing about why.',
    nightPrompt: 'Choose who to shelter tonight',
    nightAction: 'shelter',
    restrictions: [
      'You cannot shelter the same person two nights in a row.',
      'You may shelter yourself only once per match.',
      'Skipping a night resets the consecutive-night restriction.',
    ],
  },
  drifter: {
    id: 'drifter',
    name: 'Drifter',
    faction: 'guests',
    tagline: 'You do not sleep. You watch the doors.',
    objective: 'Work out who moves in the dark — then decide when the truth is worth the risk.',
    ability:
      'Each night, watch one other living person. At dawn you learn only whether they took a night action. Restless is not the same as guilty — the Warden walks at night too.',
    nightPrompt: 'Choose whose door to watch tonight',
    nightAction: 'observe',
    restrictions: [
      'You cannot watch yourself.',
      'You learn whether they acted — never what they did, or which side they are on.',
    ],
  },
};

export const ROLE_ORDER: RoleId[] = ['veil', 'warden', 'drifter', 'guest'];

export interface Distribution {
  veil: number;
  warden: number;
  drifter: number;
  guest: number;
}

export const MIN_SEATS = 6;
export const MAX_SEATS = 14;

/**
 * PRD §4.2 starting distributions, tuned by simulation (subject to human playtesting).
 * 1.1.0: 14 seats drops the Drifter (guests won 70.9% → 61.3% in bot simulation; PRD band 35–65%).
 */
export const DISTRIBUTIONS: Record<number, Distribution> = {
  6: { veil: 1, warden: 1, drifter: 0, guest: 4 },
  7: { veil: 1, warden: 1, drifter: 1, guest: 4 },
  8: { veil: 2, warden: 1, drifter: 1, guest: 4 },
  9: { veil: 2, warden: 1, drifter: 1, guest: 5 },
  10: { veil: 2, warden: 1, drifter: 1, guest: 6 },
  11: { veil: 3, warden: 1, drifter: 1, guest: 6 },
  12: { veil: 3, warden: 1, drifter: 1, guest: 7 },
  13: { veil: 3, warden: 1, drifter: 1, guest: 8 },
  14: { veil: 3, warden: 1, drifter: 0, guest: 10 },
};

export function distributionFor(seats: number): Distribution | null {
  return DISTRIBUTIONS[seats] ?? null;
}

export function factionOf(role: RoleId): Faction {
  return ROLES[role].faction;
}

/** Nights before the rescue party arrives (PRD §4.6). */
export const RESCUE_NIGHT = 8;

export type PhaseKind =
  | 'role_reveal'
  | 'intro'
  | 'night'
  | 'dawn'
  | 'discussion'
  | 'ballot'
  | 'ballot_result'
  | 'game_over';

export type TimedPhase = Exclude<PhaseKind, 'game_over'>;
export type Timings = Record<TimedPhase, number>;
export type SpeedPreset = 'standard' | 'fast' | 'relaxed' | 'custom';

/** Seconds per phase (PRD §4.3). "relaxed" is an addition for new groups and streams. */
export const TIMINGS: Record<Exclude<SpeedPreset, 'custom'>, Timings> = {
  standard: { role_reveal: 10, intro: 30, night: 35, dawn: 8, discussion: 85, ballot: 25, ballot_result: 7 },
  fast: { role_reveal: 6, intro: 15, night: 20, dawn: 5, discussion: 45, ballot: 15, ballot_result: 5 },
  relaxed: { role_reveal: 12, intro: 45, night: 45, dawn: 9, discussion: 120, ballot: 30, ballot_result: 8 },
};

/** Validated bounds for custom timings (seconds). */
export const TIMING_BOUNDS: Record<TimedPhase, [number, number]> = {
  role_reveal: [4, 30],
  intro: [10, 120],
  night: [15, 120],
  dawn: [4, 20],
  discussion: [30, 300],
  ballot: [10, 90],
  ballot_result: [4, 20],
};

/**
 * Minimum seconds before a phase may end early because every living participant marked ready.
 */
export const MIN_EARLY_SECONDS: Record<TimedPhase, number> = {
  role_reveal: 3,
  intro: 8,
  night: 6,
  dawn: 3,
  discussion: 15,
  ballot: 5,
  ballot_result: 3,
};

export const PHASE_LABELS: Record<PhaseKind, string> = {
  role_reveal: 'Role Reveal',
  intro: 'Introductions',
  night: 'Night',
  dawn: 'Dawn',
  discussion: 'Discussion',
  ballot: 'Ballot',
  ballot_result: 'The Count',
  game_over: 'Morning After',
};

export const CHAT_MAX_LENGTH = 500;
export const NAME_MAX_LENGTH = 20;
