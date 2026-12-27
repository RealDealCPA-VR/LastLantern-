import { PHASE_LABELS, ROLES, type PhaseKind, type RoleId } from '@lastlantern/content';
import type { MatchStateView, PlayerView } from '@lastlantern/protocol';
import type { AudioScene } from '../audio/engine';
import type { SceneGrade, SceneKind } from '../art/Scene';

export function sceneFor(state: MatchStateView | null): { kind: SceneKind; grade: SceneGrade } {
  if (!state) return { kind: 'lodge', grade: 'evening' };
  const k = state.phase.kind;
  if (k === 'night') return { kind: 'watchtower', grade: 'night' };
  if (k === 'dawn') return { kind: 'trailhead', grade: 'dawn' };
  if (k === 'game_over') return { kind: 'trailhead', grade: state.outcome?.winner === 'veil' ? 'ominous' : 'rescue' };
  if (k === 'role_reveal' || k === 'intro') return { kind: 'lodge', grade: 'evening' };
  return { kind: 'lodge', grade: 'day' };
}

export function audioSceneFor(state: MatchStateView | null): AudioScene {
  if (!state) return 'lobby';
  switch (state.phase.kind) {
    case 'night':
      return 'night';
    case 'dawn':
      return 'dawn';
    case 'game_over':
      if (!state.outcome || !state.me) return 'dawn';
      return state.outcome.winner === state.me.faction ? 'win' : 'loss';
    default:
      return 'day';
  }
}

export function stormIntensity(state: MatchStateView | null): number {
  if (!state) return 0.35;
  return Math.min(1, 0.25 + (state.phase.round / Math.max(1, state.config.rescueNight)) * 0.75);
}

export function phaseTitle(kind: PhaseKind, round: number): string {
  if (kind === 'night') return `Night ${round}`;
  if (kind === 'dawn') return `Dawn ${round}`;
  if (kind === 'discussion') return `Day ${round} · Discussion`;
  if (kind === 'ballot') return `Day ${round} · Ballot`;
  if (kind === 'ballot_result') return `Day ${round} · The Count`;
  return PHASE_LABELS[kind];
}

export function phaseHint(state: MatchStateView): string {
  const me = state.me;
  const k = state.phase.kind;
  if (!me) return '';
  if (!me.alive && k !== 'game_over') return 'You have been removed. Watch the living, and talk freely in the afterlife.';
  switch (k) {
    case 'role_reveal':
      return 'Read your role card. Nobody else can see it.';
    case 'intro':
      return 'Introduce yourself. First impressions are evidence too.';
    case 'night':
      if (ROLES[me.role].nightAction) return `${ROLES[me.role].nightPrompt}. You can change your mind until the lantern burns out.`;
      return 'The lodge sleeps. Review the record and your notebook.';
    case 'dawn':
      return 'The night is over. See who is still here.';
    case 'discussion':
      return 'Talk it through. Accuse, defend, bluff — the ballot follows.';
    case 'ballot':
      return 'Secret ballot. Pick someone to send away, or abstain.';
    case 'ballot_result':
      return 'The votes are public now. They are evidence.';
    default:
      return '';
  }
}

export function nameMap(state: MatchStateView | null): Map<string, PlayerView> {
  return new Map((state?.players ?? []).map((p) => [p.id, p]));
}

export function roleName(role: RoleId | null | undefined): string {
  return role ? ROLES[role].name : 'Unknown';
}

export function withArticle(role: RoleId): string {
  return role === 'warden' || role === 'drifter' ? `the ${ROLES[role].name}` : `a ${ROLES[role].name}`;
}

export function secondsLeft(deadline: number | null, now: number): number {
  if (deadline === null) return 0;
  return Math.max(0, Math.ceil((deadline - now) / 1000));
}

export function fmtTime(at: number): string {
  const d = new Date(at);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
