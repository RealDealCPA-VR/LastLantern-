import { io, type Socket } from 'socket.io-client';
import type { Ack, MatchSnapshot, MatchUpdate, RoomNotice, RoomView, ServerInfo, SpectateView } from '@lastlantern/protocol';
import { useStore } from '../store';
import { sfx } from '../audio/engine';

const TOKEN_KEY = 'll:session';
let socket: Socket | null = null;

function setOffset(serverNow: number) {
  const sample = serverNow - Date.now();
  const prev = useStore.getState().clockOffset;
  // Smooth small corrections, jump on large ones.
  const next = Math.abs(sample - prev) > 1500 || prev === 0 ? sample : prev * 0.7 + sample * 0.3;
  useStore.setState({ clockOffset: next });
}

export function connect(): void {
  if (socket) return;
  const s = io({
    path: '/socket.io',
    transports: ['websocket', 'polling'],
    auth: (cb) => cb({ token: sessionStorage.getItem(TOKEN_KEY) ?? undefined }),
    reconnectionDelay: 600,
    reconnectionDelayMax: 4000,
  });
  socket = s;
  const st = useStore.getState;

  s.on('connect', () => st().set({ conn: 'online' }));
  s.on('disconnect', () => st().set({ conn: 'offline' }));
  s.io.on('reconnect_attempt', () => st().set({ conn: 'connecting' }));
  s.on('connect_error', () => st().set({ conn: 'offline' }));

  s.on('session', (p: { token: string }) => {
    try {
      sessionStorage.setItem(TOKEN_KEY, p.token);
    } catch {
      /* private mode */
    }
  });
  s.on('room.state', (room: RoomView) => {
    const prev = st().room;
    st().set({ room, notices: room.notices });
    if (room.status === 'lobby' && prev?.status === 'results') st().set({ match: null, events: [] });
  });
  s.on('room.none', () => st().set({ room: null, match: null, events: [] }));
  s.on('spectate.state', (v: SpectateView) => {
    const prev = st().spectating;
    // The delayed feed is stamped with capture time; start its clock fresh rather than smoothing from live time.
    st().set(prev ? { spectating: v } : { spectating: v, clockOffset: 0 });
    // A new match begins (or the table returns to its lobby): drop the previous match's frames.
    if (prev && prev.status !== v.status && (v.status === 'lobby' || (v.status === 'in_match' && prev.status === 'lobby'))) st().set({ match: null, events: [] });
  });
  s.on('spectate.end', (e: { reason: string }) => {
    st().set({ spectating: null, match: null, events: [], clockOffset: 0 });
    st().toast(e.reason, 'info');
  });
  s.on('room.kicked', () => {
    st().set({ room: null, match: null, events: [] });
    st().toast('The host asked you to leave that room.', 'error');
  });
  s.on('room.notice', (n: RoomNotice) => {
    const notices = [...st().notices.filter((x) => x.id !== n.id), n].slice(-40);
    st().set({ notices });
  });
  s.on('match.snapshot', (snap: MatchSnapshot) => {
    setOffset(snap.serverNow);
    st().set({ match: snap.state, events: snap.events });
  });
  s.on('match.update', (u: MatchUpdate) => {
    setOffset(u.serverNow);
    const cur = st().match;
    if (cur && cur.matchId !== u.state.matchId) return; // stale
    const seen = new Set(st().events.map((e) => e.id));
    const fresh = u.events.filter((e) => !seen.has(e.id));
    st().set({ match: u.state, events: fresh.length ? [...st().events, ...fresh] : st().events });
    for (const e of fresh) {
      if (e.type === 'chat.message' && e.data.from !== u.state.me?.id) sfx('message');
    }
  });

  fetch('/api/info')
    .then((r) => r.json() as Promise<ServerInfo>)
    .then((info) => st().set({ info }))
    .catch(() => undefined);
}

export function send<T = unknown>(event: string, payload?: unknown): Promise<Ack<T>> {
  return new Promise((resolve) => {
    if (!socket || !socket.connected) {
      resolve({ ok: false, code: 'offline', error: 'Not connected — reconnecting…' });
      return;
    }
    const timer = setTimeout(() => resolve({ ok: false, code: 'timeout', error: 'The server did not answer in time.' }), 8000);
    socket.emit(event, payload ?? {}, (ack: Ack<T>) => {
      clearTimeout(timer);
      resolve(ack);
    });
  });
}

let keySeq = 0;
function idemKey(): string {
  keySeq++;
  const rnd = crypto.getRandomValues(new Uint32Array(2));
  return `c${rnd[0]!.toString(36)}${rnd[1]!.toString(36)}${keySeq.toString(36)}`;
}

/** Gameplay command bound to the current match and phase, with an idempotency key. */
export async function game<T = unknown>(event: string, payload: Record<string, unknown>, opts: { quiet?: boolean } = {}): Promise<Ack<T>> {
  const m = useStore.getState().match;
  if (!m) return { ok: false, code: 'no_match', error: 'No match running.' };
  const ack = await send<T>(event, { matchId: m.matchId, phaseId: m.phase.id, key: idemKey(), ...payload });
  if (!ack.ok && !opts.quiet && ack.code !== 'stale_phase') useStore.getState().toast(ack.error ?? 'That did not work.', 'error');
  return ack;
}

export async function act<T = unknown>(event: string, payload?: unknown): Promise<Ack<T>> {
  const ack = await send<T>(event, payload);
  if (!ack.ok) useStore.getState().toast(ack.error ?? 'That did not work.', 'error');
  return ack;
}

/** Stop watching a table (spectator mode). */
export async function stopWatching(): Promise<void> {
  await send('spectate.leave');
  useStore.getState().set({ spectating: null, match: null, events: [], clockOffset: 0 });
}
