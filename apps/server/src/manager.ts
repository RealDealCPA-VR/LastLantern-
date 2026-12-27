import type { Store } from './db';
import { Room, type RoomDeps, type RoomSnapshot } from './room';
import { roomCode } from './util';

/** Owns every room and the session → seat index. */
export class RoomManager {
  rooms = new Map<string, Room>();
  /** sessionId → { code, memberId } */
  seats = new Map<string, { code: string; memberId: string }>();

  constructor(private readonly deps: RoomDeps, private readonly store: Store) {}

  create(now: number): Room {
    let code = roomCode();
    while (this.rooms.has(code)) code = roomCode();
    const room = new Room(this.deps, code, now);
    this.rooms.set(code, room);
    return room;
  }

  get(code: string): Room | undefined {
    return this.rooms.get(code);
  }

  seatOf(sessionId: string): { room: Room; memberId: string } | null {
    const s = this.seats.get(sessionId);
    if (!s) return null;
    const room = this.rooms.get(s.code);
    if (!room || !room.member(s.memberId)) {
      this.seats.delete(sessionId);
      return null;
    }
    return { room, memberId: s.memberId };
  }

  bind(sessionId: string, room: Room, memberId: string): void {
    this.seats.set(sessionId, { code: room.code, memberId });
  }

  unbind(sessionId: string): void {
    this.seats.delete(sessionId);
  }

  delete(code: string): void {
    const room = this.rooms.get(code);
    if (!room) return;
    room.endSpectating('This room has closed.');
    for (const m of room.members) if (m.sessionId) this.seats.delete(m.sessionId);
    this.rooms.delete(code);
    this.store.deleteRoom(code);
  }

  /** Expire rooms with no connected humans past the TTL. */
  sweep(now: number, ttlMs: number): string[] {
    const expired: string[] = [];
    for (const [code, room] of this.rooms) {
      const anyone = room.connectedHumans().length > 0;
      const humans = room.humans().length;
      if (humans === 0 || (!anyone && now - room.lastActivity > ttlMs)) {
        expired.push(code);
        this.delete(code);
      }
    }
    return expired;
  }

  restoreAll(now: number): number {
    let n = 0;
    for (const row of this.store.loadRooms()) {
      try {
        const snap = JSON.parse(row.snapshot) as RoomSnapshot;
        const room = Room.restore(this.deps, snap, now);
        this.rooms.set(room.code, room);
        for (const m of room.members) if (m.sessionId) this.seats.set(m.sessionId, { code: room.code, memberId: m.id });
        n++;
      } catch (err) {
        this.deps.log('error', 'could not restore room', { code: row.code, err: String(err) });
        this.store.deleteRoom(row.code);
      }
    }
    return n;
  }

  stats() {
    let inMatch = 0;
    let humans = 0;
    let bots = 0;
    for (const r of this.rooms.values()) {
      if (r.status === 'in_match') inMatch++;
      humans += r.connectedHumans().length;
      bots += r.members.filter((m) => m.isBot).length;
    }
    return { rooms: this.rooms.size, matchesInProgress: inMatch, connectedHumans: humans, bots };
  }
}
