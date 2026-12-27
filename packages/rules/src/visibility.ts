import type { AnyGameEvent, MatchState } from './types';

/**
 * The single authorisation predicate for match events.
 *
 * viewerId === null means a spectator / anonymous projection: public events only, and the
 * post-game reveal is limited to the public completion event (spectators never receive
 * private chat history).
 */
export function canSee(event: AnyGameEvent, viewerId: string | null, state: Pick<MatchState, 'outcome' | 'players'>): boolean {
  const ended = state.outcome !== null;
  switch (event.scope.kind) {
    case 'public':
      return true;
    case 'players':
      if (viewerId === null) return false;
      if (event.scope.ids.includes(viewerId)) return true;
      return ended && event.scope.revealOnEnd && isSeated(state, viewerId);
    case 'afterlife': {
      if (viewerId === null) return false;
      const p = state.players.find((x) => x.id === viewerId);
      if (!p) return false;
      return !p.alive || ended;
    }
    case 'secret':
      return viewerId !== null && ended && isSeated(state, viewerId);
    default:
      return false;
  }
}

function isSeated(state: Pick<MatchState, 'players'>, id: string): boolean {
  return state.players.some((p) => p.id === id);
}

export function visibleEvents(log: readonly AnyGameEvent[], viewerId: string | null, state: Pick<MatchState, 'outcome' | 'players'>): AnyGameEvent[] {
  return log.filter((e) => canSee(e, viewerId, state));
}
