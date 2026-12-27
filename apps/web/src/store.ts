import { create } from 'zustand';
import { AVATAR_IDS } from '@lastlantern/content';
import type { AnyClientEvent, MatchStateView, RoomNotice, RoomView, ServerInfo, SpectateView } from '@lastlantern/protocol';

export type Contrast = 'normal' | 'high';
export type MotionPref = 'system' | 'reduced' | 'full';

export interface Prefs {
  name: string;
  avatar: string;
  master: number;
  ambience: number;
  music: number;
  sfx: number;
  muted: boolean;
  motion: MotionPref;
  contrast: Contrast;
  textScale: number;
  timestamps: boolean;
  /** Lightweight scenes for low-power devices. */
  lowPower: boolean;
}

const PREFS_KEY = 'll:prefs:v1';

function defaultPrefs(): Prefs {
  return {
    name: '',
    avatar: AVATAR_IDS[Math.floor(Math.random() * AVATAR_IDS.length)]!,
    master: 0.8,
    ambience: 0.7,
    music: 0.5,
    sfx: 0.8,
    muted: false,
    motion: 'system',
    contrast: 'normal',
    textScale: 1,
    timestamps: false,
    lowPower: false,
  };
}

function loadPrefs(): Prefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (raw) return { ...defaultPrefs(), ...(JSON.parse(raw) as Partial<Prefs>) };
  } catch {
    /* ignore */
  }
  return defaultPrefs();
}

export interface Toast {
  id: number;
  text: string;
  tone: 'info' | 'error' | 'success';
}

export type HomeView = 'home' | 'howto' | 'tutorial';

export interface AppState {
  conn: 'connecting' | 'online' | 'offline';
  info: ServerInfo | null;
  room: RoomView | null;
  /** Set while watching another table's delayed public feed (FR-20). */
  spectating: SpectateView | null;
  match: MatchStateView | null;
  events: AnyClientEvent[];
  /** serverNow - Date.now(), smoothed */
  clockOffset: number;
  notices: RoomNotice[];
  homeView: HomeView;
  settingsOpen: boolean;
  notebookOpen: boolean;
  prefs: Prefs;
  toasts: Toast[];
  pendingInvite: { code: string; secret: string } | null;
  /** Set when a new match snapshot arrives so the role card can play. */
  revealSeenFor: string | null;
  set: (p: Partial<AppState>) => void;
  setPrefs: (p: Partial<Prefs>) => void;
  toast: (text: string, tone?: Toast['tone']) => void;
  dismissToast: (id: number) => void;
}

let toastId = 0;

export const useStore = create<AppState>((set, get) => ({
  conn: 'connecting',
  info: null,
  room: null,
  spectating: null,
  match: null,
  events: [],
  clockOffset: 0,
  notices: [],
  homeView: 'home',
  settingsOpen: false,
  notebookOpen: false,
  prefs: loadPrefs(),
  toasts: [],
  pendingInvite: null,
  revealSeenFor: (() => {
    try {
      return sessionStorage.getItem('ll:reveal');
    } catch {
      return null;
    }
  })(),
  set: (p) => {
    if (p.revealSeenFor) {
      try {
        sessionStorage.setItem('ll:reveal', p.revealSeenFor);
      } catch {
        /* ignore */
      }
    }
    set(p);
  },
  setPrefs: (p) => {
    const prefs = { ...get().prefs, ...p };
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch {
      /* storage may be unavailable */
    }
    set({ prefs });
  },
  toast: (text, tone = 'info') => {
    const id = ++toastId;
    set({ toasts: [...get().toasts.slice(-3), { id, text, tone }] });
    setTimeout(() => get().dismissToast(id), tone === 'error' ? 6000 : 4000);
  },
  dismissToast: (id) => set({ toasts: get().toasts.filter((t) => t.id !== id) }),
}));

/** Server-synchronised "now". */
export function serverNow(): number {
  return Date.now() + useStore.getState().clockOffset;
}

export function prefersReducedMotion(p: Prefs): boolean {
  if (p.motion === 'reduced') return true;
  if (p.motion === 'full') return false;
  return typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}
