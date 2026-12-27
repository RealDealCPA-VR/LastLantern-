import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createMatch, defaultConfig, type MatchState } from '@lastlantern/rules';
import { Store } from '../../apps/server/src/db';
import { adviceFor, groupOf, summarise, type Row } from '../../scripts/balance-report';

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) {
    try {
      rmSync(d, { recursive: true, force: true });
    } catch {
      /* Windows keeps a failed test's open file locked; the OS temp cleaner gets it */
    }
  }
});

function finished(seats: number, humans: number, winner: 'guests' | 'veil', id: string): MatchState {
  const players = Array.from({ length: seats }, (_, i) => ({ id: `p${i}`, name: `P${i}`, avatar: 'ember', isBot: i >= humans }));
  const { state: st } = createMatch({ matchId: id, seed: 'ab'.repeat(32), players, config: defaultConfig(), now: 0 });
  return { ...st, outcome: { winner, reason: winner === 'guests' ? 'veil_eliminated' : 'veil_control', round: 4, at: 1000 } };
}

describe('match results and the balance report', () => {
  it('records one anonymous row per finished match, keeps it past chat retention, and skips debug matches', () => {
    const dir = mkdtempSync(join(tmpdir(), 'll-bal-'));
    dirs.push(dir);
    const path = join(dir, 'db.sqlite');
    const store = new Store(path);
    store.commitMatch('ROOM01', finished(10, 3, 'guests', 'm1'), []);
    store.commitMatch('ROOM01', finished(10, 3, 'guests', 'm1'), []); // idempotent
    store.commitMatch('ROOM01', finished(8, 0, 'veil', 'm2'), []);
    store.commitMatch('ROOM01', finished(8, 1, 'veil', 'm3'), [], { debug: true });
    const unfinished = { ...finished(6, 1, 'guests', 'm4'), outcome: null };
    store.commitMatch('ROOM01', unfinished, []);

    const rows = store.results();
    expect(rows).toHaveLength(2);
    const r = rows.find((x) => x.seats === 10)!;
    expect(r).toMatchObject({ humans: 3, winner: 'guests', rounds: 4 });
    expect(Object.keys(r).sort()).toEqual(['ended_at', 'human_veil', 'humans', 'reason', 'rescue_night', 'rounds', 'ruleset', 'seats', 'winner']);
    expect(store.matchStats()).toEqual({ total: 2, guests: 1, veil: 1 });

    // Retention drops the chat-bearing logs; the counts stay.
    expect(store.pruneMatches(Date.now() + 1)).toBe(3); // finished matches only
    expect(store.results()).toHaveLength(2);
    store.db.close();

    // A database from before the table existed is backfilled on open.
    const again = new Store(path);
    again.db.exec('DELETE FROM match_results');
    again.commitMatch('ROOM02', finished(12, 6, 'veil', 'm5'), []);
    again.db.exec('DELETE FROM match_results');
    again.db.close();
    const reopened = new Store(path);
    expect(reopened.results().map((x) => x.seats)).toEqual([12]);
    reopened.db.close();
  });

  it('groups tables by who played and judges only cells with enough games', () => {
    expect(groupOf({ humans: 0, seats: 10 })).toBe('bots only');
    expect(groupOf({ humans: 4, seats: 10 })).toBe('mixed');
    expect(groupOf({ humans: 5, seats: 10 })).toBe('human majority');

    const row = (seats: number, humans: number, winner: string): Row => ({ ruleset: 'blackpine-1.1.0', seats, humans, human_veil: 0, rescue_night: 8, rounds: 5, winner, reason: winner === 'guests' ? 'rescue' : 'veil_control', ended_at: 0 });
    const rows: Row[] = [
      ...Array.from({ length: 16 }, () => row(10, 8, 'guests')),
      ...Array.from({ length: 4 }, () => row(10, 8, 'veil')),
      ...Array.from({ length: 5 }, () => row(6, 6, 'veil')),
      ...Array.from({ length: 20 }, (_, i) => row(8, 0, i % 2 ? 'guests' : 'veil')),
    ];
    const cells = summarise(rows, 20);
    const ten = cells.find((c) => c.seats === 10)!;
    expect(ten).toMatchObject({ group: 'human majority', games: 20, guestWins: 16, flag: 'guest-heavy' });
    expect(ten.guestRate).toBeCloseTo(0.8);
    expect(cells.find((c) => c.seats === 6)!.flag).toBe('too few games');
    expect(cells.find((c) => c.seats === 8)!).toMatchObject({ group: 'bots only', flag: 'ok' });
    // Guests win by surviving to rescue, so the fix for guest-heavy tables is a later rescue.
    expect(adviceFor({ flag: 'guest-heavy' })).toMatch(/raise the rescue night/);
    expect(adviceFor({ flag: 'veil-heavy' })).toMatch(/lower the rescue night/);
  });
});
