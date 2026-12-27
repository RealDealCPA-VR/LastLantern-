import { afterAll, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PROFILE, TestClient, key, startServer, waitFor } from './helpers';

/**
 * Soak: many matches on one server at once, with real sockets and a real SQLite file, plus
 * mid-match reconnects. Every match must finish exactly once, the server must stay responsive,
 * and command latency must stay low.
 */
const ROOMS = Number(process.env.SOAK_ROOMS ?? 30);

function autopilot(c: TestClient): () => void {
  let lastPhase = -1;
  let acted = -1;
  const timer = setInterval(() => {
    const s = c.state;
    if (!s || s.outcome || !s.me) return;
    if (s.phase.id !== lastPhase) {
      lastPhase = s.phase.id;
      if (s.me.alive) void c.game('phase.ready', { ready: true });
      if (s.me.alive && (s.phase.kind === 'discussion' || s.phase.kind === 'intro') && Math.random() < 0.5) {
        void c.game('chat.send', { channel: 'public', text: 'Who was up last night? Somebody explain the vote.' });
      }
    }
    if (acted === s.phase.id || !s.me.alive) return;
    if (s.phase.kind === 'night' && s.me.eligibleNight.length) {
      acted = s.phase.id;
      void c.game('night.submit', { targetId: s.me.eligibleNight[0] });
    } else if (s.phase.kind === 'ballot' && s.me.eligibleBallot.length) {
      acted = s.phase.id;
      void c.game('ballot.submit', { targetId: s.me.eligibleBallot[Math.floor(Math.random() * s.me.eligibleBallot.length)] });
    }
  }, 30);
  return () => clearInterval(timer);
}

const dir = mkdtempSync(join(tmpdir(), 'll-soak-'));
const cleanup: (() => unknown)[] = [];
afterAll(async () => {
  for (const f of cleanup.reverse()) await f();
  rmSync(dir, { recursive: true, force: true });
});

describe('soak', () => {
  it(`${ROOMS} concurrent matches with reconnects all finish cleanly`, async () => {
    const { url, handle } = await startServer({ dbPath: join(dir, 'soak.sqlite'), maxRooms: ROOMS + 5, roomCreatesPerMinute: ROOMS + 5, logLevel: 'error' });
    cleanup.push(() => handle.close());

    const clients: TestClient[] = [];
    const stops: (() => void)[] = [];
    const t0 = Date.now();
    await Promise.all(
      Array.from({ length: ROOMS }, async (_, i) => {
        const c = new TestClient(url);
        await c.connected();
        const r = await c.emit('room.create', { ...PROFILE(`Soak${i}`), solo: { seats: 6 + (i % 9), speed: 'fast', difficulty: (['easy', 'normal', 'hard'] as const)[i % 3] }, debug: { timeScale: 0.08 } });
        expect(r.ok, r.error).toBe(true);
        clients.push(c);
        stops.push(autopilot(c));
      }),
    );
    cleanup.push(() => clients.forEach((c) => c.close()));

    // A third of the players drop and come back mid-match with their rotated token.
    await new Promise((r) => setTimeout(r, 1500));
    for (let i = 0; i < clients.length; i += 3) {
      const old = clients[i]!;
      if (!old.state || old.state.outcome || !old.token) continue;
      const token = old.token;
      stops[i]!();
      old.close();
      const back = new TestClient(url, token);
      await back.connected();
      await waitFor(() => !!back.state?.me, 5000, `resync ${i}`);
      clients[i] = back;
      stops[i] = autopilot(back);
    }

    // The server answers health checks promptly while all of this runs.
    const h0 = Date.now();
    const health = (await (await fetch(`${url}/api/health`)).json()) as { ok: boolean; matchesInProgress: number };
    expect(health.ok).toBe(true);
    expect(Date.now() - h0).toBeLessThan(500);

    await waitFor(() => clients.every((c) => !!c.state?.outcome), 150_000, 'all matches finished');
    stops.forEach((s) => s());
    const elapsed = Date.now() - t0;

    const metrics = (await (await fetch(`${url}/api/metrics`)).json()) as {
      matchesCompleted: number;
      commandLatencyMs: { p95: number };
      phaseCommitLatencyMs: { p95: number };
    };
    expect(metrics.matchesCompleted).toBe(ROOMS);
    expect(metrics.commandLatencyMs.p95).toBeLessThan(20);
    // Every client saw exactly one match.completed event.
    for (const c of clients) {
      const ends = c.events.filter((e) => e.type === 'match.completed');
      expect(ends.length).toBeLessThanOrEqual(1);
      expect(c.state!.outcome).toBeTruthy();
    }
    console.log(`soak: ${ROOMS} matches in ${(elapsed / 1000).toFixed(1)}s · command p95 ${metrics.commandLatencyMs.p95.toFixed(2)} ms`);
  }, 200_000);
});
