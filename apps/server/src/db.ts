import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { AnyGameEvent, MatchState } from '@lastlantern/rules';

/**
 * Durable storage on SQLite (built into Node 22 — no native build step).
 *
 * - sessions: hashed reconnect tokens
 * - rooms: lobby snapshot (members, settings) for recovery
 * - matches: authoritative state snapshot per committed transition
 * - match_events: append-only event log (secrets included — never served raw)
 * - reports: moderation reports
 * - match_results: one anonymous row per finished match (counts only: no names, ids or chat), kept
 *   past chat retention so `pnpm balance` can measure win rates from real games
 */
export class Store {
  readonly db: DatabaseSync;
  private stmts: Record<string, ReturnType<DatabaseSync['prepare']>> = {};

  constructor(path: string) {
    if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
    this.db = new DatabaseSync(path);
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA synchronous = NORMAL;
      PRAGMA foreign_keys = ON;
      CREATE TABLE IF NOT EXISTS sessions (
        token_hash TEXT PRIMARY KEY,
        session_id TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        last_seen INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS sessions_by_id ON sessions(session_id);
      CREATE TABLE IF NOT EXISTS rooms (
        code TEXT PRIMARY KEY,
        snapshot TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS matches (
        match_id TEXT PRIMARY KEY,
        room_code TEXT NOT NULL,
        ruleset TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        ended_at INTEGER,
        winner TEXT,
        reason TEXT,
        state TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS match_events (
        match_id TEXT NOT NULL,
        seq INTEGER NOT NULL,
        at INTEGER NOT NULL,
        body TEXT NOT NULL,
        PRIMARY KEY (match_id, seq)
      );
      CREATE TABLE IF NOT EXISTS match_results (
        match_id TEXT PRIMARY KEY,
        ruleset TEXT NOT NULL,
        ended_at INTEGER NOT NULL,
        seats INTEGER NOT NULL,
        humans INTEGER NOT NULL,
        human_veil INTEGER NOT NULL,
        rescue_night INTEGER NOT NULL,
        rounds INTEGER NOT NULL,
        winner TEXT NOT NULL,
        reason TEXT NOT NULL,
        debug INTEGER NOT NULL DEFAULT 0
      );
      CREATE TABLE IF NOT EXISTS reports (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        room_code TEXT NOT NULL,
        match_id TEXT,
        reporter TEXT NOT NULL,
        target TEXT NOT NULL,
        event_id TEXT,
        reason TEXT NOT NULL,
        note TEXT,
        created_at INTEGER NOT NULL
      );
    `);
    this.backfillResults();
  }

  private s(sql: string) {
    let st = this.stmts[sql];
    if (!st) {
      st = this.db.prepare(sql);
      this.stmts[sql] = st;
    }
    return st;
  }

  // sessions ---------------------------------------------------------------
  findSession(tokenHash: string): { session_id: string; last_seen: number } | undefined {
    return this.s('SELECT session_id, last_seen FROM sessions WHERE token_hash = ?').get(tokenHash) as
      | { session_id: string; last_seen: number }
      | undefined;
  }

  rotateSession(sessionId: string, newHash: string, now: number): void {
    this.tx(() => {
      this.s('DELETE FROM sessions WHERE session_id = ?').run(sessionId);
      this.s('INSERT INTO sessions (token_hash, session_id, created_at, last_seen) VALUES (?, ?, ?, ?)').run(newHash, sessionId, now, now);
    });
  }

  pruneSessions(olderThan: number): void {
    this.s('DELETE FROM sessions WHERE last_seen < ?').run(olderThan);
  }

  // rooms ------------------------------------------------------------------
  saveRoom(code: string, snapshot: unknown, now: number): void {
    this.s('INSERT INTO rooms (code, snapshot, updated_at) VALUES (?, ?, ?) ON CONFLICT(code) DO UPDATE SET snapshot = excluded.snapshot, updated_at = excluded.updated_at').run(
      code,
      JSON.stringify(snapshot),
      now,
    );
  }

  deleteRoom(code: string): void {
    this.s('DELETE FROM rooms WHERE code = ?').run(code);
  }

  loadRooms(): { code: string; snapshot: string; updated_at: number }[] {
    return this.s('SELECT code, snapshot, updated_at FROM rooms').all() as { code: string; snapshot: string; updated_at: number }[];
  }

  // matches ----------------------------------------------------------------
  /** Commit a state snapshot and its new events atomically. */
  commitMatch(roomCode: string, state: MatchState, events: readonly AnyGameEvent[], opts: { debug?: boolean } = {}): void {
    this.tx(() => {
      if (state.outcome) this.recordResult(state, !!opts.debug);
      this.s(
        `INSERT INTO matches (match_id, room_code, ruleset, created_at, ended_at, winner, reason, state) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(match_id) DO UPDATE SET ended_at = excluded.ended_at, winner = excluded.winner, reason = excluded.reason, state = excluded.state`,
      ).run(
        state.matchId,
        roomCode,
        state.rulesetVersion,
        state.createdAt,
        state.outcome?.at ?? null,
        state.outcome?.winner ?? null,
        state.outcome?.reason ?? null,
        JSON.stringify(state),
      );
      const ins = this.s('INSERT OR IGNORE INTO match_events (match_id, seq, at, body) VALUES (?, ?, ?, ?)');
      for (const e of events) ins.run(state.matchId, e.seq, e.at, JSON.stringify(e));
    });
  }

  loadMatch(matchId: string): { state: MatchState; log: AnyGameEvent[] } | null {
    const row = this.s('SELECT state FROM matches WHERE match_id = ?').get(matchId) as { state: string } | undefined;
    if (!row) return null;
    const state = JSON.parse(row.state) as MatchState;
    const log = (this.s('SELECT body FROM match_events WHERE match_id = ? ORDER BY seq').all(matchId) as { body: string }[]).map(
      (r) => JSON.parse(r.body) as AnyGameEvent,
    );
    return { state, log };
  }

  private recordResult(state: MatchState, debug: boolean): void {
    const o = state.outcome!;
    const humans = state.players.filter((p) => !p.isBot);
    this.s(
      'INSERT OR IGNORE INTO match_results (match_id, ruleset, ended_at, seats, humans, human_veil, rescue_night, rounds, winner, reason, debug) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    ).run(state.matchId, state.rulesetVersion, o.at, state.players.length, humans.length, humans.filter((p) => state.roles[p.id] === 'veil').length, state.config.rescueNight, o.round, o.winner, o.reason, debug ? 1 : 0);
  }

  /** Fill match_results from finished matches stored before the table existed (debug flag unknown: 0). */
  backfillResults(): number {
    const rows = this.s('SELECT state FROM matches WHERE ended_at IS NOT NULL AND match_id NOT IN (SELECT match_id FROM match_results)').all() as { state: string }[];
    this.tx(() => {
      for (const r of rows) {
        const st = JSON.parse(r.state) as MatchState;
        if (st.outcome) this.recordResult(st, false);
      }
    });
    return rows.length;
  }

  results(): { ruleset: string; seats: number; humans: number; human_veil: number; rescue_night: number; rounds: number; winner: string; reason: string; ended_at: number }[] {
    return this.s('SELECT ruleset, seats, humans, human_veil, rescue_night, rounds, winner, reason, ended_at FROM match_results WHERE debug = 0 ORDER BY ended_at').all() as never;
  }

  matchStats(): { total: number; guests: number; veil: number } {
    const r = this.s(
      `SELECT COUNT(*) AS total, SUM(CASE WHEN winner = 'guests' THEN 1 ELSE 0 END) AS guests, SUM(CASE WHEN winner = 'veil' THEN 1 ELSE 0 END) AS veil FROM match_results WHERE debug = 0`,
    ).get() as { total: number; guests: number | null; veil: number | null };
    return { total: r.total, guests: r.guests ?? 0, veil: r.veil ?? 0 };
  }

  /** Retention: drop chat-bearing logs of matches that ended before the cutoff. */
  pruneMatches(endedBefore: number): number {
    const ids = (this.s('SELECT match_id FROM matches WHERE ended_at IS NOT NULL AND ended_at < ?').all(endedBefore) as { match_id: string }[]).map((r) => r.match_id);
    this.tx(() => {
      for (const id of ids) {
        this.s('DELETE FROM match_events WHERE match_id = ?').run(id);
        this.s('DELETE FROM matches WHERE match_id = ?').run(id);
      }
    });
    return ids.length;
  }

  // reports ----------------------------------------------------------------
  addReport(r: { room: string; match: string | null; reporter: string; target: string; eventId: string | null; reason: string; note: string | null; at: number }): void {
    this.s('INSERT INTO reports (room_code, match_id, reporter, target, event_id, reason, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(
      r.room,
      r.match,
      r.reporter,
      r.target,
      r.eventId,
      r.reason,
      r.note,
      r.at,
    );
  }

  countReports(): number {
    return (this.s('SELECT COUNT(*) AS n FROM reports').get() as { n: number }).n;
  }

  tx(fn: () => void): void {
    this.db.exec('BEGIN');
    try {
      fn();
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  close(): void {
    this.db.close();
  }
}
