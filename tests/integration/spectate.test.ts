import { afterEach, describe, expect, it } from 'vitest';
import type { MatchSnapshot, SpectateView } from '@lastlantern/protocol';
import { PROFILE, TestClient, key, startServer, waitFor } from './helpers';

/** FR-20: a delayed public view of live matches that never reveals live secret information. */

const handles: { close: () => Promise<void> }[] = [];
const clients: TestClient[] = [];
afterEach(async () => {
  for (const c of clients.splice(0)) c.close();
  for (const h of handles.splice(0)) await h.close();
});

async function server(overrides = {}) {
  const s = await startServer({ roomCreatesPerMinute: 50, ...overrides });
  handles.push(s.handle);
  return s.url;
}
async function client(url: string) {
  const c = new TestClient(url);
  clients.push(c);
  await c.connected();
  return c;
}

function autopilot(c: TestClient): () => void {
  let acted = -1;
  let lastPhase = -1;
  const t = setInterval(() => {
    const s = c.state;
    if (!s || s.outcome || !s.me) return;
    if (s.phase.id !== lastPhase) {
      lastPhase = s.phase.id;
      if (s.me.alive) void c.game('phase.ready', { ready: true });
    }
    if (acted === s.phase.id || !s.me.alive) return;
    if (s.phase.kind === 'night' && s.me.eligibleNight.length) {
      acted = s.phase.id;
      void c.game('night.submit', { targetId: s.me.eligibleNight[0] });
    } else if (s.phase.kind === 'ballot' && s.me.eligibleBallot.length) {
      acted = s.phase.id;
      void c.game('ballot.submit', { targetId: s.me.eligibleBallot[0] });
    }
  }, 25);
  return () => clearInterval(t);
}

/** Records everything a spectator socket receives. */
function watcher(c: TestClient) {
  const snaps: { at: number; snap: MatchSnapshot }[] = [];
  const views: SpectateView[] = [];
  const ends: string[] = [];
  c.socket.on('match.snapshot', (s: MatchSnapshot) => snaps.push({ at: Date.now(), snap: s }));
  c.socket.on('spectate.state', (v: SpectateView) => views.push(v));
  c.socket.on('spectate.end', (e: { reason: string }) => ends.push(e.reason));
  let updates = 0;
  c.socket.on('match.update', () => updates++);
  let roomStates = 0;
  c.socket.on('room.state', () => roomStates++);
  return { snaps, views, ends, updates: () => updates, roomStates: () => roomStates };
}

const FORBIDDEN_EVENTS = new Set(['action.accepted', 'night.record', 'observation.received', 'role.assigned', 'veil.proposal']);

describe('spectating (FR-20)', () => {
  it('a spectator sees the whole match unfold with only public information, then the public result', async () => {
    const url = await server();
    const player = await client(url);
    const r = await player.emit<{ code: string; secret: string }>('room.create', { ...PROFILE('Lead'), solo: { seats: 10, speed: 'fast', difficulty: 'normal' }, debug: { timeScale: 0.06 } });
    expect(r.ok, r.error).toBe(true);
    const { code, secret } = r.data!;

    const spec = await client(url);
    const w = watcher(spec);
    const s = await spec.emit('room.spectate', { code, secret });
    expect(s.ok, s.error).toBe(true);
    await waitFor(() => player.room?.spectators === 1, 3000, 'players see the spectator count');

    const stop = autopilot(player);
    await waitFor(() => !!player.state?.outcome, 60_000, 'match end');
    stop();
    await waitFor(() => !!w.snaps.at(-1)?.snap.state.outcome, 3000, 'spectator sees the end');

    expect(w.snaps.length).toBeGreaterThan(10);
    expect(w.updates()).toBe(0); // no per-seat deltas
    expect(w.roomStates()).toBe(0); // no member room view (invite secret, lobby chat)
    const roles = player.state!.outcome ? Object.fromEntries(player.state!.players.map((p) => [p.id, p.role])) : {};
    let sawRemovalReveal = false;
    for (const { snap } of w.snaps) {
      const st = snap.state;
      expect(st.me).toBeNull();
      for (const p of st.players) {
        if (st.outcome) continue;
        if (p.alive) expect(p.role, `live role of ${p.name} shown to a spectator`).toBeNull();
        else {
          expect(p.role).toBe(roles[p.id]);
          sawRemovalReveal = true;
        }
      }
      for (const e of snap.events) {
        expect(FORBIDDEN_EVENTS.has(e.type), `spectator received ${e.type}`).toBe(false);
        if (e.type === 'chat.message') expect((e.data as { channel: string }).channel).toBe('public');
      }
      const json = JSON.stringify(snap);
      expect(json).not.toContain(secret);
      expect(json).not.toMatch(/"seed"/);
    }
    expect(sawRemovalReveal).toBe(true);
    // After the end everyone's role is public, exactly as on the results screen.
    const final = w.snaps.at(-1)!.snap.state;
    for (const p of final.players) expect(p.role).toBe(roles[p.id]);
  }, 90_000);

  it('the feed is delayed and stamped with capture time', async () => {
    const url = await server({ spectatorDelaySeconds: 1.5 });
    const player = await client(url);
    const r = await player.emit<{ code: string; secret: string }>('room.create', { ...PROFILE('Lead'), solo: { seats: 6, speed: 'fast', difficulty: 'easy' } });
    const spec = await client(url);
    const w = watcher(spec);
    const t0 = Date.now();
    expect((await spec.emit('room.spectate', { code: r.data!.code, secret: r.data!.secret })).ok).toBe(true);
    await waitFor(() => w.snaps.length > 0, 5000, 'first delayed frame');
    const first = w.snaps[0]!;
    expect(first.at - t0).toBeGreaterThanOrEqual(1400);
    expect(first.at - first.snap.serverNow).toBeGreaterThanOrEqual(1400);
    expect(w.views[0]!.delaySeconds).toBe(1.5);
  });

  it('access follows the room: invite secret for link-only rooms, host can close the gallery, cap applies, no actions', async () => {
    const url = await server({ maxSpectators: 2 });
    const host = await client(url);
    const created = await host.emit<{ code: string; secret: string }>('room.create', PROFILE('Host'));
    const { code, secret } = created.data!;
    await host.emit('room.configure', { linkOnly: true });

    const a = await client(url);
    expect((await a.emit('room.spectate', { code })).code).toBe('invite_required');
    expect((await a.emit('room.spectate', { code, secret: 'nope' })).code).toBe('bad_invite');
    expect((await a.emit('room.spectate', { code, secret })).ok).toBe(true);
    const b = await client(url);
    expect((await b.emit('room.spectate', { code, secret })).ok).toBe(true);
    const c = await client(url);
    expect((await c.emit('room.spectate', { code, secret })).code).toBe('full');

    // Spectators hold no seat: gameplay and lobby commands are refused.
    expect((await a.emit('chat.send', { matchId: 'm_x', phaseId: 0, key: key(), channel: 'public', text: 'hi' })).ok).toBe(false);
    expect((await a.emit('lobby.chat', { text: 'hello' })).ok).toBe(false);

    const wa = watcher(a);
    expect((await host.emit('room.configure', { allowSpectators: false })).ok).toBe(true);
    await waitFor(() => wa.ends.length === 1, 3000, 'gallery closed');
    expect((await c.emit('room.spectate', { code, secret })).code).toBe('forbidden');
  });

  it('spectating can be switched off server-wide', async () => {
    const url = await server({ maxSpectators: 0 });
    const host = await client(url);
    const created = await host.emit<{ code: string }>('room.create', PROFILE('Host'));
    const v = await client(url);
    expect((await v.emit('room.spectate', { code: created.data!.code })).code).toBe('disabled');
  });
});
