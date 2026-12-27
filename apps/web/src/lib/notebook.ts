import { create } from 'zustand';

/** A private, local-only notebook per match. Nothing here is ever sent to the server. */
export type Mark = 'none' | 'trust' | 'unsure' | 'suspect';

export interface NotebookData {
  marks: Record<string, Mark>;
  notes: string;
  pins: string[];
  muted: string[];
}

interface NotebookState extends NotebookData {
  matchId: string | null;
  load: (matchId: string) => void;
  setMark: (playerId: string, mark: Mark) => void;
  cycleMark: (playerId: string) => void;
  setNotes: (notes: string) => void;
  togglePin: (eventId: string) => void;
  toggleMute: (playerId: string) => void;
}

const KEY = (id: string) => `ll:notebook:${id}`;
const EMPTY: NotebookData = { marks: {}, notes: '', pins: [], muted: [] };
const ORDER: Mark[] = ['none', 'trust', 'unsure', 'suspect'];

function save(s: NotebookState) {
  if (!s.matchId) return;
  try {
    const data: NotebookData = { marks: s.marks, notes: s.notes, pins: s.pins, muted: s.muted };
    localStorage.setItem(KEY(s.matchId), JSON.stringify(data));
  } catch {
    /* storage unavailable */
  }
}

function prune() {
  try {
    const keys = Object.keys(localStorage).filter((k) => k.startsWith('ll:notebook:'));
    if (keys.length > 12) for (const k of keys.slice(0, keys.length - 12)) localStorage.removeItem(k);
  } catch {
    /* ignore */
  }
}

export const useNotebook = create<NotebookState>((set, get) => {
  const update = (p: Partial<NotebookData>) => {
    set(p);
    save(get());
  };
  return {
    ...EMPTY,
    matchId: null,
    load: (matchId) => {
      if (get().matchId === matchId) return;
      let data = EMPTY;
      try {
        const raw = localStorage.getItem(KEY(matchId));
        if (raw) data = { ...EMPTY, ...(JSON.parse(raw) as Partial<NotebookData>) };
      } catch {
        /* ignore */
      }
      prune();
      set({ ...data, matchId });
    },
    setMark: (id, mark) => update({ marks: { ...get().marks, [id]: mark } }),
    cycleMark: (id) => {
      const cur = get().marks[id] ?? 'none';
      update({ marks: { ...get().marks, [id]: ORDER[(ORDER.indexOf(cur) + 1) % ORDER.length]! } });
    },
    setNotes: (notes) => update({ notes }),
    togglePin: (eventId) => {
      const pins = get().pins;
      update({ pins: pins.includes(eventId) ? pins.filter((x) => x !== eventId) : [...pins, eventId].slice(-40) });
    },
    toggleMute: (id) => {
      const muted = get().muted;
      update({ muted: muted.includes(id) ? muted.filter((x) => x !== id) : [...muted, id] });
    },
  };
});

export const MARK_LABEL: Record<Mark, string> = { none: 'No mark', trust: 'Trusted', unsure: 'Unsure', suspect: 'Suspect' };
