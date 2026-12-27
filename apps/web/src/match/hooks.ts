import { useMemo } from 'react';
import { ROLES } from '@lastlantern/content';
import type { AnyClientEvent, ClientEvent, MatchStateView } from '@lastlantern/protocol';
import { useStore } from '../store';
import { game } from '../net/client';
import { audio } from '../audio/engine';
import { announce } from '../ui/primitives';

export type SelectMode = 'veil_target' | 'shelter' | 'observe' | 'ballot';

export interface Selection {
  mode: SelectMode | null;
  eligible: Set<string>;
  current: string | null;
  verb: string;
  choose: (id: string) => void;
}

const VERB: Record<SelectMode, string> = {
  veil_target: 'Mark for tonight',
  shelter: 'Shelter',
  observe: 'Watch',
  ballot: 'Vote to send away',
};

/** What clicking a portrait does right now. */
export function useSelection(): Selection {
  const m = useStore((s) => s.match);
  return useMemo(() => {
    const none: Selection = { mode: null, eligible: new Set(), current: null, verb: '', choose: () => undefined };
    if (!m?.me || !m.me.alive || m.outcome) return none;
    const me = m.me;
    if (m.phase.kind === 'night') {
      const kind = ROLES[me.role].nightAction;
      if (!kind) return none;
      const name = (id: string) => m.players.find((p) => p.id === id)?.name ?? 'them';
      return {
        mode: kind,
        eligible: new Set(me.eligibleNight),
        current: me.nightTarget,
        verb: VERB[kind],
        choose: (id) => {
          const withdraw = me.nightTarget === id;
          audio.cue('select');
          void game('night.submit', { targetId: withdraw ? null : id }).then((a) => {
            if (a.ok) announce(withdraw ? 'Night choice withdrawn.' : `Night choice: ${name(id)}.`);
          });
        },
      };
    }
    if (m.phase.kind === 'ballot') {
      return {
        mode: 'ballot',
        eligible: new Set(me.eligibleBallot.filter((x) => x !== 'abstain')),
        current: me.ballot,
        verb: VERB.ballot,
        choose: (id) => {
          audio.cue('vote');
          const name = m.players.find((p) => p.id === id)?.name ?? 'them';
          void game('ballot.submit', { targetId: id }).then((a) => {
            if (a.ok) announce(id === 'abstain' ? 'You abstained.' : `Your secret ballot: ${name}.`);
          });
        },
      };
    }
    return none;
  }, [m]);
}

export function useEventsOf<T extends AnyClientEvent['type']>(type: T): ClientEvent<T>[] {
  const events = useStore((s) => s.events);
  return useMemo(() => events.filter((e): e is Extract<AnyClientEvent, { type: T }> => e.type === type) as unknown as ClientEvent<T>[], [events, type]);
}

/** Last chat time per player, for the "speaking" glow in the council circle. */
export function useLastSpoke(): Map<string, number> {
  const events = useStore((s) => s.events);
  return useMemo(() => {
    const out = new Map<string, number>();
    for (const e of events) if (e.type === 'chat.message' && e.data.channel === 'public') out.set(e.data.from, e.at);
    return out;
  }, [events]);
}

export function ballotForRound(events: AnyClientEvent[], round: number): ClientEvent<'ballot.resolved'> | null {
  for (let i = events.length - 1; i >= 0; i--) {
    const e = events[i]!;
    if (e.type === 'ballot.resolved' && e.round === round) return e as ClientEvent<'ballot.resolved'>;
  }
  return null;
}

export function lastNight(events: AnyClientEvent[], round: number): ClientEvent<'night.resolved'> | null {
  for (let i = events.length - 1; i >= 0; i--) {
    const e = events[i]!;
    if (e.type === 'night.resolved' && e.round === round) return e as ClientEvent<'night.resolved'>;
  }
  return null;
}

export function isVeilMe(m: MatchStateView | null): boolean {
  return m?.me?.role === 'veil';
}
