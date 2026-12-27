/**
 * Balance report from real games (`pnpm balance`).
 *
 * Reads the server's anonymous match_results table (counts only, kept past chat retention) and prints
 * guest win rates by ruleset and table size, split by who was at the table:
 *   bots only · mixed (some humans) · human majority (at least half the seats)
 * Debug matches are excluded. Rows outside the PRD's 35–65% band are flagged once a cell has enough games
 * to mean something (MIN_GAMES, default 20).
 *
 *   pnpm balance                         # ./data/last-lantern.sqlite
 *   DB_PATH=/data/ll.sqlite pnpm balance # another database (e.g. a copy from the Docker volume)
 *   pnpm balance --json                  # machine-readable
 */
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { Store } from '../apps/server/src/db';

const BAND = { low: 0.35, high: 0.65 };
const MIN_GAMES = Number(process.env.MIN_GAMES ?? 20);

export type Row = ReturnType<Store['results']>[number];
export type Group = 'bots only' | 'mixed' | 'human majority';

export function groupOf(r: Pick<Row, 'humans' | 'seats'>): Group {
  if (r.humans === 0) return 'bots only';
  return r.humans * 2 >= r.seats ? 'human majority' : 'mixed';
}

export interface Cell {
  ruleset: string;
  seats: number;
  group: Group;
  games: number;
  guestWins: number;
  guestRate: number;
  avgRounds: number;
  reasons: Record<string, number>;
  flag: 'ok' | 'guest-heavy' | 'veil-heavy' | 'too few games';
}

export function summarise(rows: readonly Row[], minGames = MIN_GAMES): Cell[] {
  const cells = new Map<string, Cell & { roundSum: number }>();
  for (const r of rows) {
    const group = groupOf(r);
    const k = `${r.ruleset}|${r.seats}|${group}`;
    let c = cells.get(k);
    if (!c) {
      c = { ruleset: r.ruleset, seats: r.seats, group, games: 0, guestWins: 0, guestRate: 0, avgRounds: 0, reasons: {}, flag: 'ok', roundSum: 0 };
      cells.set(k, c);
    }
    c.games++;
    if (r.winner === 'guests') c.guestWins++;
    c.roundSum += r.rounds;
    c.reasons[r.reason] = (c.reasons[r.reason] ?? 0) + 1;
  }
  const order: Group[] = ['human majority', 'mixed', 'bots only'];
  return [...cells.values()]
    .map(({ roundSum, ...c }) => {
      c.guestRate = c.guestWins / c.games;
      c.avgRounds = roundSum / c.games;
      c.flag = c.games < minGames ? 'too few games' : c.guestRate > BAND.high ? 'guest-heavy' : c.guestRate < BAND.low ? 'veil-heavy' : 'ok';
      return c;
    })
    .sort((a, b) => a.ruleset.localeCompare(b.ruleset) || order.indexOf(a.group) - order.indexOf(b.group) || a.seats - b.seats);
}

/** Guests win by unmasking the Veil or by surviving to the rescue night, so a later rescue helps the Veil. */
export function adviceFor(c: Pick<Cell, 'flag'>): string {
  if (c.flag === 'guest-heavy') return 'Guests win too often: raise the rescue night in the lobby (more nights for the Veil), or add a Veil agent for this table size in packages/content/src/roles.ts.';
  if (c.flag === 'veil-heavy') return 'The Veil wins too often: lower the rescue night in the lobby, or remove a Veil agent for this table size in packages/content/src/roles.ts.';
  return 'In band.';
}

function pct(x: number): string {
  return `${(x * 100).toFixed(1)}%`;
}

function main(): void {
  const path = resolve(process.env.DB_PATH ?? './data/last-lantern.sqlite');
  if (!existsSync(path)) {
    console.error(`No database at ${path}. Set DB_PATH to your server's database (a copy is fine).`);
    process.exit(1);
  }
  const store = new Store(path);
  const rows = store.results();
  const cells = summarise(rows);
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify({ games: rows.length, band: BAND, minGames: MIN_GAMES, cells }, null, 2));
    return;
  }
  const humanGames = rows.filter((r) => r.humans > 0).length;
  console.log(`Last Lantern balance report — ${rows.length} finished games (${humanGames} with humans), debug matches excluded`);
  console.log(`Target band: guests win ${pct(BAND.low)}–${pct(BAND.high)}. Cells under ${MIN_GAMES} games are shown but not judged.\n`);
  if (cells.length === 0) {
    console.log('No finished games yet. Play some, then run this again.');
    return;
  }
  let ruleset = '';
  for (const c of cells) {
    if (c.ruleset !== ruleset) {
      ruleset = c.ruleset;
      console.log(`Ruleset ${ruleset}`);
      console.log('  table            seats  games  guests win  avg rounds  how it ended                         verdict');
    }
    const how = Object.entries(c.reasons)
      .sort((a, b) => b[1] - a[1])
      .map(([k, v]) => `${k} ${v}`)
      .join(', ');
    const verdict = c.flag === 'ok' ? 'in band' : c.flag;
    console.log(`  ${c.group.padEnd(16)} ${String(c.seats).padStart(5)}  ${String(c.games).padStart(5)}  ${pct(c.guestRate).padStart(10)}  ${c.avgRounds.toFixed(1).padStart(10)}  ${how.slice(0, 36).padEnd(36)} ${verdict}`);
  }
  const judged = cells.filter((c) => c.group !== 'bots only' && c.flag !== 'too few games');
  const off = judged.filter((c) => c.flag !== 'ok');
  console.log('');
  if (judged.length === 0) console.log(`Not enough human games yet to judge balance (need ${MIN_GAMES} per table size).`);
  else if (off.length === 0) console.log(`Every table size with enough human games is inside the band.`);
  else {
    console.log('Outside the band with humans:');
    for (const c of off) {
      console.log(`  ${c.seats} seats (${c.group}): guests win ${pct(c.guestRate)} over ${c.games} games.`);
      console.log(`    → ${adviceFor(c)}`);
    }
  }
}

if (process.argv[1] && resolve(process.argv[1]).replace(/\.ts$/, '') === resolve(import.meta.dirname, 'balance-report')) main();
