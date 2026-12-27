import { afterEach, describe, expect, it } from 'vitest';
import type { OpenTableView } from '@lastlantern/protocol';
import { PROFILE, TestClient, startServer, waitFor } from './helpers';

const handles: { close: () => Promise<void> }[] = [];
const clients: TestClient[] = [];
afterEach(async () => {
  for (const c of clients.splice(0)) c.close();
  for (const h of handles.splice(0)) await h.close();
});

async function server(publicRooms: boolean) {
  const s = await startServer({ publicRooms, roomCreatesPerMinute: 50 });
  handles.push(s.handle);
  return s.url;
}
async function client(url: string) {
  const c = new TestClient(url);
  clients.push(c);
  await c.connected();
  return c;
}
async function host(url: string, name: string, listed: boolean) {
  const h = await client(url);
  const r = await h.emit<{ code: string; secret: string }>('room.create', PROFILE(name));
  expect(r.ok, r.error).toBe(true);
  if (listed) expect((await h.emit('room.configure', { listed: true })).ok).toBe(true);
  return { h, code: r.data!.code, secret: r.data!.secret };
}
const list = async (c: TestClient) => {
  const r = await c.emit<{ tables: OpenTableView[] }>('rooms.list');
  return r;
};

describe('public rooms (FR-19)', () => {
  it('are off unless the operator enables them, and hosts cannot opt in', async () => {
    const url = await server(false);
    const { h } = await host(url, 'Closed', true);
    expect(h.room!.settings.listed).toBe(false);
    expect(h.room!.settings.publicRoomsAvailable).toBe(false);
    const visitor = await client(url);
    const r = await list(visitor);
    expect(r.ok).toBe(false);
    expect(r.code).toBe('disabled');
    expect((await visitor.emit('rooms.quickJoin', PROFILE('Q'))).code).toBe('disabled');
  });

  it('list only host-listed lobbies, never secrets, link-only, solo or started rooms', async () => {
    const url = await server(true);
    const a = await host(url, 'Listed', true);
    await host(url, 'Unlisted', false);
    const linkOnly = await host(url, 'Private', true);
    expect((await linkOnly.h.emit('room.configure', { linkOnly: true })).ok).toBe(true);
    expect(linkOnly.h.room!.settings.listed).toBe(false);
    const solo = await client(url);
    await solo.emit('room.create', { ...PROFILE('Solo'), solo: { seats: 6, speed: 'fast', difficulty: 'easy' } });
    expect(solo.room!.settings.listed).toBe(false);

    const visitor = await client(url);
    const r = await list(visitor);
    expect(r.ok, r.error).toBe(true);
    expect(r.data!.tables.map((t) => t.code)).toEqual([a.code]);
    const t = r.data!.tables[0]!;
    expect(t.hostName).toBe('Listed');
    expect(t.openSeats).toBeGreaterThan(0);
    expect(JSON.stringify(r.data)).not.toContain(a.secret);

    // Once the match starts the table disappears from the list.
    const started = await a.h.emit('match.start');
    expect(started.ok, started.error).toBe(true);
    await waitFor(() => a.h.room?.status === 'in_match', 3000, 'started');
    expect((await list(visitor)).data!.tables).toHaveLength(0);
  });

  it('quick join seats you at the fullest open table and respects kicks', async () => {
    const url = await server(true);
    const quiet = await host(url, 'Quiet', true);
    const busy = await host(url, 'Busy', true);
    const friend = await client(url);
    expect((await friend.emit('room.join', { code: busy.code, ...PROFILE('Friend') })).ok).toBe(true);

    const q = await client(url);
    const r = await q.emit<{ code: string }>('rooms.quickJoin', PROFILE('Quick'));
    expect(r.ok, r.error).toBe(true);
    expect(r.data!.code).toBe(busy.code);
    await waitFor(() => !!busy.h.room?.members.some((m) => m.name === 'Quick'), 3000, 'host sees quick joiner');

    // Kicked players are not dealt back into the same table.
    const quickId = busy.h.room!.members.find((m) => m.name === 'Quick')!.id;
    expect((await busy.h.emit('room.kick', { playerId: quickId })).ok).toBe(true);
    const again = await q.emit<{ code: string }>('rooms.quickJoin', PROFILE('Quick'));
    expect(again.ok, again.error).toBe(true);
    expect(again.data!.code).toBe(quiet.code);
  });

  it('a full table drops off the list', async () => {
    const url = await server(true);
    const t = await host(url, 'Tiny', true);
    expect((await t.h.emit('room.configure', { seats: 6, fillWithBots: false })).ok).toBe(true);
    for (let i = 0; i < 5; i++) {
      const c = await client(url);
      expect((await c.emit('room.join', { code: t.code, ...PROFILE(`Seat ${i}`) })).ok).toBe(true);
    }
    const visitor = await client(url);
    expect((await list(visitor)).data!.tables).toHaveLength(0);
    expect((await visitor.emit('rooms.quickJoin', PROFILE('Late'))).code).toBe('not_found');
  });
});
