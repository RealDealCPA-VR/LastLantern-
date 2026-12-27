import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { MatchStateView } from '@lastlantern/protocol';
import { RULESET_VERSION } from '@lastlantern/content';
import { PROFILE, TestClient, key, startServer, waitFor } from './helpers';

const handles: { close: () => Promise<void> }[] = [];
const clients: TestClient[] = [];
afterEach(async () => {
  for (const c of clients.splice(0)) c.close();
  for (const h of handles.splice(0)) await h.close();
});

async function server(overrides = {}) {
  const s = await startServer(overrides);
  handles.push(s.handle);
  return s;
}

async function client(url: string, token?: string) {
  const c = new TestClient(url, token);
  clients.push(c);
  await c.connected();
  return c;
}

/** Drive a human client like a lazy-but-valid player: act, vote, ready up every phase. */
function autopilot(c: TestClient): () => void {
  let lastPhase = -1;
  let acted = -1;
  const timer = setInterval(() => {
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
  return () => clearInterval(timer);
}

/** Assert a view never discloses what this viewer may not know. */
function assertNoLeaks(view: MatchStateView, viewerId: string) {
  if (view.outcome) return;
  const me = view.me!;
  for (const p of view.players) {
    if (p.id === viewerId || !p.alive) continue;
    if (me.role === 'veil' && me.teammates.includes(p.id)) {
      expect(p.role).toBe('veil');
      continue;
    }
    expect(p.role, `role of ${p.name} leaked to ${viewerId}`).toBeNull();
  }
  if (me.role !== 'veil') expect(me.veilVotes).toBeNull();
}

describe('server: private multiplayer match end-to-end', () => {
  it('six independent clients join by code + invite, play to the end with bots, and rematch', async () => {
    const { url } = await server();
    const host = await client(url);
    const created = await host.emit<{ code: string; secret: string }>('room.create', { ...PROFILE('Hostess', 'heron'), debug: { timeScale: 0.06 } });
    expect(created.ok).toBe(true);
    const { code, secret } = created.data!;
    expect(code).toMatch(/^[A-Z2-9]{6}$/);

    const guests: TestClient[] = [];
    for (let i = 0; i < 5; i++) {
      const g = await client(url);
      const j = await g.emit('room.join', { code, secret, ...PROFILE(`Guest ${i + 1}`, 'ember') });
      expect(j.ok, j.error).toBe(true);
      guests.push(g);
    }
    const all = [host, ...guests];
    await waitFor(() => host.room?.members.length === 6, 5000, 'six members');

    // Non-host cannot start, and the host cannot start until everyone is ready.
    expect((await guests[0]!.emit('match.start')).code).toBe('forbidden');
    expect((await host.emit('room.configure', { seats: 10, speed: 'fast' })).ok).toBe(true);
    expect((await host.emit('match.start')).ok).toBe(false);
    for (const g of guests) expect((await g.emit('room.ready', { ready: true })).ok).toBe(true);
    const start = await host.emit<{ matchId: string }>('match.start');
    expect(start.ok, start.error).toBe(true);

    await waitFor(() => all.every((c) => c.state?.matchId === start.data!.matchId), 5000, 'snapshots');
    expect(host.state!.players).toHaveLength(10); // 6 humans + 4 bots
    expect(host.state!.players.filter((p) => p.isBot)).toHaveLength(4);
    for (const c of all) expect(c.state!.me!.role).toBeTruthy();
    const roleCounts: Record<string, number> = {};
    for (const c of all) roleCounts[c.state!.me!.role] = (roleCounts[c.state!.me!.role] ?? 0) + 1;

    // Chat ACL in intro: public allowed, veil denied.
    await waitFor(() => host.state!.phase.kind === 'intro', 5000, 'intro');
    const hello = await host.game('chat.send', { channel: 'public', text: 'Hello from the host' });
    expect(hello.ok, hello.error).toBe(true);
    await waitFor(() => guests.every((g) => g.events.some((e) => e.type === 'chat.message' && e.data.text === 'Hello from the host')), 3000, 'chat delivery');
    expect((await host.game('chat.send', { channel: 'veil', text: 'sneaky' })).ok).toBe(false);

    const stops = all.map(autopilot);
    await waitFor(() => all.every((c) => c.state?.outcome), 90_000, 'match end');
    stops.forEach((s) => s());

    // Everyone agrees on the outcome and full disclosure happens at the end.
    const outcome = host.state!.outcome!;
    for (const c of all) {
      expect(c.state!.outcome).toEqual(outcome);
      expect(c.state!.players.every((p) => p.role !== null)).toBe(true);
      expect(c.events.filter((e) => e.type === 'match.completed')).toHaveLength(1);
    }

    // Hidden-information audit across every payload each client received before the end.
    for (const c of all) {
      const id = c.state!.me!.id;
      for (const r of c.raw) {
        const payload = JSON.parse(r.json) as { state: MatchStateView };
        assertNoLeaks(payload.state, id);
        if (!payload.state.outcome) {
          expect(r.json).not.toContain('"night.record"');
          expect(r.json).not.toContain('"seed"');
          if (c.state!.me!.role !== 'drifter') expect(r.json).not.toContain('"observation.received"');
        }
      }
    }

    // Rematch: host returns everyone to the lobby with a fresh match id on start.
    expect(host.room!.status).toBe('results');
    expect((await host.emit('match.rematch')).ok).toBe(true);
    await waitFor(() => host.room?.status === 'lobby', 3000, 'lobby');
    for (const g of guests) await g.emit('room.ready', { ready: true });
    const again = await host.emit<{ matchId: string }>('match.start');
    expect(again.ok, again.error).toBe(true);
    expect(again.data!.matchId).not.toBe(start.data!.matchId);
    await waitFor(() => all.every((c) => c.state?.matchId === again.data!.matchId && !c.state?.outcome), 5000, 'rematch snapshots');
    expect(all.every((c) => c.events.filter((e) => e.type === 'chat.message').length === 0)).toBe(true);
  }, 120_000);
});

describe('server: adversarial clients', () => {
  it('rejects forged, stale, malformed and unauthorised commands', async () => {
    const { url } = await server();
    const host = await client(url);
    const created = await host.emit<{ code: string; secret: string }>('room.create', { ...PROFILE('Host'), debug: { timeScale: 0.1 } });
    const { code, secret } = created.data!;

    // Bad joins.
    const stranger = await client(url);
    expect((await stranger.emit('room.join', { code: 'ZZZZZZ', ...PROFILE('X') })).code).toBe('not_found');
    expect((await stranger.emit('room.join', { code, secret: 'wrong-secret', ...PROFILE('X') })).code).toBe('bad_invite');
    expect((await stranger.emit('room.join', { code, ...PROFILE('<img src=x>') })).ok).toBe(true);
    expect(host.room).toBeTruthy();
    await waitFor(() => host.room!.members.length === 2, 3000, 'member');
    expect(host.room!.members.find((m) => !m.isHost)!.name).toBe('img srcx');

    // Host-only controls.
    expect((await stranger.emit('room.configure', { seats: 6 })).code).toBe('forbidden');
    expect((await stranger.emit('room.addBot', {})).code).toBe('forbidden');
    expect((await stranger.emit('match.start')).code).toBe('forbidden');

    // Link-only rooms refuse bare codes.
    expect((await host.emit('room.configure', { linkOnly: true })).ok).toBe(true);
    const late = await client(url);
    expect((await late.emit('room.join', { code, ...PROFILE('Late') })).code).toBe('invite_required');
    expect((await late.emit('room.join', { code, secret, ...PROFILE('Late') })).ok).toBe(true);

    // Schema violations.
    expect((await host.emit('room.configure', { seats: 99 })).code).toBe('bad_input');
    expect((await host.emit('room.configure', { role: 'veil' })).code).toBe('bad_input');

    await stranger.emit('room.ready', { ready: true });
    await late.emit('room.ready', { ready: true });
    expect((await host.emit('room.configure', { seats: 8 })).ok).toBe(true);
    const start = await host.emit('match.start');
    expect(start.ok, start.error).toBe(true);
    await waitFor(() => !!host.state && !!stranger.state, 3000, 'state');

    // Gameplay forgery.
    const s = host.state!;
    const base = { matchId: s.matchId, key: key() };
    expect((await host.emit('night.submit', { ...base, phaseId: s.phase.id + 5, targetId: null })).code).toBe('stale_phase');
    expect((await host.emit('night.submit', { ...base, key: key(), phaseId: s.phase.id, targetId: null, actor: 'someone-else' })).code).toBe('bad_input');
    expect((await host.emit('ballot.submit', { ...base, key: key(), matchId: 'm_forged', phaseId: s.phase.id, targetId: 'abstain' })).code).toBe('stale_match');
    expect((await host.emit('chat.send', { ...base, key: key(), phaseId: s.phase.id, channel: 'admin', text: 'x' })).code).toBe('bad_input');
    expect((await host.emit('chat.send', { ...base, key: key(), phaseId: s.phase.id, channel: 'public', text: 'too early' })).code).toBe('channel_forbidden');
    expect((await host.emit('ballot.submit', { ...base, key: key(), phaseId: s.phase.id, targetId: 'abstain' })).code).toBe('wrong_phase');
    expect((await host.emit('chat.send', { ...base, key: key(), phaseId: s.phase.id, channel: 'public', text: 'x'.repeat(2000) })).code).toBe('bad_input');

    // Idempotency: replaying a key returns the original ack without re-applying.
    await waitFor(() => host.state!.phase.kind === 'intro', 5000, 'intro');
    const k = key();
    const first = await host.emit('chat.send', { matchId: s.matchId, phaseId: host.state!.phase.id, key: k, channel: 'public', text: 'once' });
    const replay = await host.emit('chat.send', { matchId: s.matchId, phaseId: host.state!.phase.id, key: k, channel: 'public', text: 'once' });
    expect(first.ok).toBe(true);
    expect(replay).toEqual(first);
    await new Promise((r) => setTimeout(r, 200));
    expect(host.events.filter((e) => e.type === 'chat.message' && e.data.text === 'once')).toHaveLength(1);

    // Lobby-only actions during the match.
    expect((await host.emit('room.addBot', {})).code).toBe('wrong_phase');
    expect((await host.emit('room.kick', { playerId: host.state!.players.find((p) => !p.isBot && p.id !== host.state!.me!.id)!.id })).code).toBe('wrong_phase');

    // A guest cannot read or write the Veil channel even at night.
    await waitFor(() => host.state!.phase.kind === 'night', 8000, 'night');
    const nonVeil = [host, stranger, late].find((c) => c.state!.me!.role !== 'veil');
    if (nonVeil) expect((await nonVeil.game('chat.send', { channel: 'veil', text: 'let me in' })).code).toBe('channel_forbidden');
    // Unknown events are ignored, not crashing the server.
    host.socket.emit('admin.revealRoles', {});
    expect((await host.emit('match.sync')).ok).toBe(true);
  }, 60_000);

  it('rate-limits chat floods', async () => {
    const { url } = await server({ chatBurst: 3, chatPerTenSeconds: 1 });
    const c = await client(url);
    await c.emit('room.create', PROFILE('Flooder'));
    const results = [];
    for (let i = 0; i < 8; i++) results.push((await c.emit('lobby.chat', { text: `spam ${i}` })).ok);
    expect(results.filter((x) => !x).length).toBeGreaterThanOrEqual(4);
  });

  it('kicks ban the session from rejoining', async () => {
    const { url } = await server();
    const host = await client(url);
    const { code, secret } = (await host.emit<{ code: string; secret: string }>('room.create', PROFILE('Host'))).data!;
    const pest = await client(url);
    await pest.emit('room.join', { code, secret, ...PROFILE('Pest') });
    await waitFor(() => host.room!.members.length === 2);
    const pestId = host.room!.members.find((m) => m.name === 'Pest')!.id;
    expect((await host.emit('room.kick', { playerId: pestId })).ok).toBe(true);
    await waitFor(() => pest.kicked, 2000, 'kicked');
    expect((await pest.emit('room.join', { code, secret, ...PROFILE('Pest') })).code).toBe('forbidden');
  });
});

describe('server: solo, reconnect and recovery', () => {
  it('solo play starts instantly with bots and the human can finish the match', async () => {
    const { url } = await server();
    const c = await client(url);
    const t0 = Date.now();
    const r = await c.emit('room.create', { ...PROFILE('Solo'), solo: { seats: 6, speed: 'fast', difficulty: 'normal' }, debug: { timeScale: 0.06 } });
    expect(r.ok, r.error).toBe(true);
    await waitFor(() => !!c.state?.me?.role, 3000, 'role card');
    expect(Date.now() - t0).toBeLessThan(3000);
    expect(c.state!.players).toHaveLength(6);
    expect(c.state!.players.filter((p) => p.isBot)).toHaveLength(5);
    const stop = autopilot(c);
    await waitFor(() => !!c.state?.outcome, 60_000, 'solo end');
    stop();
    // Bots spoke.
    expect(c.events.filter((e) => e.type === 'chat.message').length).toBeGreaterThan(3);
    // Solo rematch is a single click.
    const re = await c.emit('match.rematch');
    expect(re.ok, re.error).toBe(true);
    await waitFor(() => !!c.state && !c.state.outcome && c.room?.status === 'in_match', 3000, 'solo rematch');
  }, 90_000);

  it('a refresh keeps the seat, role and clock; the old token is rotated out', async () => {
    const { url } = await server();
    const a = await client(url);
    await a.emit('room.create', { ...PROFILE('Refresher'), solo: { seats: 8, speed: 'fast', difficulty: 'easy' } });
    await waitFor(() => !!a.state?.me, 3000);
    const role = a.state!.me!.role;
    const id = a.state!.me!.id;
    const deadline = a.state!.phase.deadline;
    const oldToken = a.token!;
    a.close();
    await new Promise((r) => setTimeout(r, 100));
    const b = await client(url, oldToken);
    await waitFor(() => !!b.state?.me, 3000, 'resync');
    expect(b.state!.me!.id).toBe(id);
    expect(b.state!.me!.role).toBe(role);
    expect(b.state!.phase.deadline).toBe(deadline);
    expect(b.token).not.toBe(oldToken);
    // The rotated-out token no longer maps to the seat.
    b.close();
    await new Promise((r) => setTimeout(r, 100));
    const thief = await client(url, oldToken);
    await new Promise((r) => setTimeout(r, 200));
    expect(thief.state).toBeNull();
    expect(thief.room).toBeNull();
  });

  it('recovers rooms and matches from SQLite after a restart', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'lastlantern-'));
    const dbPath = join(dir, 'db.sqlite');
    try {
      const s1 = await startServer({ dbPath });
      const a = new TestClient(s1.url);
      await a.connected();
      await a.emit('room.create', { ...PROFILE('Survivor'), solo: { seats: 6, speed: 'standard', difficulty: 'normal' } });
      await waitFor(() => !!a.state?.me, 3000);
      const before = { id: a.state!.me!.id, role: a.state!.me!.role, matchId: a.state!.matchId, phaseId: a.state!.phase.id };
      const token = a.token!;
      a.close();
      await s1.handle.close();

      const s2 = await startServer({ dbPath });
      const b = new TestClient(s2.url, token);
      await b.connected();
      await waitFor(() => !!b.state?.me, 3000, 'recovered snapshot');
      expect(b.state!.matchId).toBe(before.matchId);
      expect(b.state!.me!.id).toBe(before.id);
      expect(b.state!.me!.role).toBe(before.role);
      expect(b.state!.phase.id).toBeGreaterThanOrEqual(before.phaseId);
      b.close();
      await s2.handle.close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('serves health, info and metrics without secrets', async () => {
    const { url } = await server();
    const health = (await (await fetch(`${url}/api/health`)).json()) as { ok: boolean };
    expect(health.ok).toBe(true);
    const info = (await (await fetch(`${url}/api/info`)).json()) as { rulesetVersion: string };
    expect(info.rulesetVersion).toBe(RULESET_VERSION);
    const res = await fetch(`${url}/api/metrics`);
    expect(res.headers.get('content-security-policy')).toContain("default-src 'self'");
    expect(res.headers.get('cache-control')).toBe('no-store');
    const text = await res.text();
    expect(text).not.toMatch(/token|secret|seed/i);
  });
});

describe('server: AI-voiced bots end to end', () => {
  it('a solo match with AI voices uses the model, filters unsafe lines, and never stalls', async () => {
    const { createServer } = await import('node:http');
    let calls = 0;
    let sawUntrustedWrapper = 0;
    const model = createServer((req, res) => {
      let body = '';
      req.on('data', (d) => (body += d));
      req.on('end', () => {
        calls++;
        const parsed = JSON.parse(body) as { messages: { role: string; content: string }[] };
        if (parsed.messages.some((m) => m.content.includes('<transcript>'))) sawUntrustedWrapper++;
        // Every third reply tries to post a link: the gateway must drop it and use the bot's own line.
        const message = calls % 3 === 0 ? 'Read the rules at https://example.com first' : `Lantern line ${calls}: I keep watching the stairs.`;
        res.setHeader('content-type', 'application/json');
        res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ message }) } }] }));
      });
    });
    await new Promise<void>((r) => model.listen(0, '127.0.0.1', () => r()));
    const port = (model.address() as { port: number }).port;
    try {
      const { url, handle } = await server({
        llm: { enabled: true, baseUrl: `http://127.0.0.1:${port}/v1`, model: 'fake', apiKey: '', headers: {}, timeoutMs: 2000, maxConcurrency: 2, maxTokens: 64, allowRemote: false },
      });
      const c = await client(url);
      const r = await c.emit('room.create', { ...PROFILE('Listener'), solo: { seats: 6, speed: 'fast', difficulty: 'normal', llmBots: true }, debug: { timeScale: 0.15 } });
      expect(r.ok, r.error).toBe(true);
      expect(c.room?.settings.llmBots).toBe(true);
      const stop = autopilot(c);
      await waitFor(() => !!c.state?.outcome, 90_000, 'AI-voiced solo end');
      stop();
      const said = c.events.filter((e) => e.type === 'chat.message').map((e) => (e.data as { text: string }).text);
      expect(calls).toBeGreaterThan(0);
      expect(sawUntrustedWrapper).toBe(calls);
      expect(said.some((t) => t.startsWith('Lantern line'))).toBe(true);
      expect(said.some((t) => /https?:\/\//.test(t))).toBe(false);
      const stats = (handle.llm as unknown as { stats: { ok: number; filtered: number } }).stats;
      expect(stats.ok).toBeGreaterThan(0);
      if (calls >= 3) expect(stats.filtered).toBeGreaterThan(0);
    } finally {
      await new Promise((r) => model.close(r));
    }
  }, 120_000);

  it('a solo request for AI voices is ignored when the server has no model', async () => {
    const { url } = await server();
    const c = await client(url);
    const r = await c.emit('room.create', { ...PROFILE('NoModel'), solo: { seats: 6, speed: 'fast', difficulty: 'easy', llmBots: true } });
    expect(r.ok, r.error).toBe(true);
    expect(c.room?.settings.llmBots).toBe(false);
  });
});
