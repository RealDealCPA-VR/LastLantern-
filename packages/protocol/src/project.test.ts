import { describe, expect, it } from 'vitest';
import type { RoleId } from '@lastlantern/content';
import { Harness } from '@lastlantern/rules';
import { projectSnapshot, projectState, visibilityKey } from './project';
import { ChatSendSchema, NightSubmitSchema, RoomConfigureSchema, RoomJoinSchema, displayName } from './schemas';

const TEN: RoleId[] = ['veil', 'veil', 'warden', 'drifter', 'guest', 'guest', 'guest', 'guest', 'guest', 'guest'];

function scenario() {
  const h = new Harness(10, { roles: TEN });
  h.advanceTo('night', 1);
  h.mustCmd({ type: 'chat', actor: 'p1', channel: 'veil', text: 'VEIL-SECRET-PLAN' });
  h.night('p1', 'p6');
  h.night('p2', 'p6');
  h.night('p3', 'p7');
  h.night('p4', 'p1');
  return h;
}

function json(x: unknown) {
  return JSON.stringify(x);
}

describe('projection: hidden information never leaks', () => {
  it('a guest sees no other roles, no night choices, no faction chat, no seed', () => {
    const h = scenario();
    const snap = projectSnapshot(h.state, h.log, 'p5', h.now);
    const s = json(snap);
    expect(s).not.toContain('VEIL-SECRET-PLAN');
    expect(s).not.toContain(h.state.seed);
    expect(s).not.toContain('"seq"');
    expect(s).not.toContain('"scope"');
    expect(s).not.toContain('"ids"');
    for (const p of snap.state.players) if (p.id !== 'p5') expect(p.role).toBeNull();
    expect(snap.state.me!.role).toBe('guest');
    expect(snap.state.me!.veilVotes).toBeNull();
    expect(snap.state.me!.teammates).toEqual([]);
    expect(snap.events.filter((e) => e.type === 'role.assigned')).toHaveLength(1);
    expect(snap.events.some((e) => e.type === 'veil.proposal' || e.type === 'observation.received' || e.type === 'night.record')).toBe(false);
    expect(snap.events.some((e) => e.type === 'action.accepted')).toBe(false);
  });

  it('a Veil agent sees teammates and their proposals, but not Warden/Drifter choices', () => {
    const h = scenario();
    const snap = projectSnapshot(h.state, h.log, 'p1', h.now);
    expect(snap.state.players.find((p) => p.id === 'p2')!.role).toBe('veil');
    expect(snap.state.players.find((p) => p.id === 'p3')!.role).toBeNull();
    expect(snap.state.me!.teammates).toEqual(['p2']);
    expect(snap.state.me!.veilVotes).toEqual({ p1: 'p6', p2: 'p6' });
    expect(json(snap)).toContain('VEIL-SECRET-PLAN');
    expect(snap.events.some((e) => e.type === 'action.accepted')).toBe(false);
  });

  it('the Warden sees only their own acknowledgement', () => {
    const h = scenario();
    const snap = projectSnapshot(h.state, h.log, 'p3', h.now);
    expect(snap.state.me!.nightTarget).toBe('p7');
    const acks = snap.events.filter((e) => e.type === 'action.accepted');
    expect(acks).toHaveLength(1);
    expect(json(snap)).not.toContain('VEIL-SECRET-PLAN');
  });

  it('the Drifter result is private to the Drifter', () => {
    const h = scenario();
    h.advance();
    const drifter = projectSnapshot(h.state, h.log, 'p4', h.now);
    expect(drifter.events.filter((e) => e.type === 'observation.received')).toHaveLength(1);
    for (const v of ['p1', 'p2', 'p3', 'p5', 'p6']) {
      const snap = projectSnapshot(h.state, h.log, v, h.now);
      expect(snap.events.some((e) => e.type === 'observation.received')).toBe(false);
    }
  });

  it('spectators get public information only — even after the match', () => {
    const h = scenario();
    const live = projectSnapshot(h.state, h.log, null, h.now);
    expect(live.state.me).toBeNull();
    expect(live.events.every((e) => !e.private)).toBe(true);
    let guard = 0;
    while (!h.state.outcome && guard++ < 100) h.advance();
    const after = projectSnapshot(h.state, h.log, null, h.now);
    expect(after.events.every((e) => !e.private)).toBe(true);
    expect(json(after)).not.toContain('VEIL-SECRET-PLAN');
  });

  it('removed players see roles of the removed, the afterlife, but not live secrets', () => {
    const h = scenario();
    h.advance(); // p6 removed at dawn
    h.advanceTo('discussion', 1);
    h.mustCmd({ type: 'chat', actor: 'p6', channel: 'afterlife', text: 'AFTERLIFE-NOTE' });
    const dead = projectSnapshot(h.state, h.log, 'p6', h.now);
    expect(json(dead)).toContain('AFTERLIFE-NOTE');
    expect(json(dead)).not.toContain('VEIL-SECRET-PLAN');
    expect(dead.state.players.find((p) => p.id === 'p1')!.role).toBeNull();
    expect(dead.state.me!.channels).toEqual(['afterlife']);
    const living = projectSnapshot(h.state, h.log, 'p5', h.now);
    expect(json(living)).not.toContain('AFTERLIFE-NOTE');
    expect(living.state.players.find((p) => p.id === 'p6')!.role).toBe('guest');
  });

  it('ballot choices of others are hidden until resolution', () => {
    const h = scenario();
    h.advanceTo('ballot', 1);
    h.vote('p5', 'p1');
    h.vote('p8', 'p2');
    const v = projectState(h.state, 'p8');
    expect(v.me!.ballot).toBe('p2');
    expect(json(projectSnapshot(h.state, h.log, 'p8', h.now))).not.toMatch(/"targetId":"p1"/);
  });

  it('everything is disclosed to seated players at the end', () => {
    const h = scenario();
    let guard = 0;
    while (!h.state.outcome && guard++ < 100) h.advance();
    const snap = projectSnapshot(h.state, h.log, 'p5', h.now);
    expect(snap.state.players.every((p) => p.role !== null)).toBe(true);
    expect(json(snap)).toContain('VEIL-SECRET-PLAN');
    expect(snap.events.some((e) => e.type === 'night.record')).toBe(true);
  });

  it('visibility key changes on removal and at the end', () => {
    const h = scenario();
    const before = visibilityKey(h.state, 'p6');
    h.advance();
    expect(visibilityKey(h.state, 'p6')).not.toBe(before);
    expect(visibilityKey(h.state, 'p5')).toBe(before);
  });

  it('event ids are opaque and do not reveal ordering gaps', () => {
    const h = scenario();
    const snap = projectSnapshot(h.state, h.log, 'p5', h.now);
    for (const e of snap.events) expect(e.id).toMatch(/^[0-9a-f]{16}$/);
    expect(new Set(snap.events.map((e) => e.id)).size).toBe(snap.events.length);
  });
});

describe('input schemas', () => {
  it('normalises names and rejects junk', () => {
    expect(displayName.parse('  Ada   <script>  ')).toBe('Ada script');
    expect(displayName.safeParse('<<>>').success).toBe(false);
    expect(displayName.safeParse('x'.repeat(40)).success).toBe(false);
  });

  it('validates join payloads', () => {
    expect(RoomJoinSchema.safeParse({ code: 'ab-c12d', name: 'Ada', avatar: 'ember' }).success).toBe(true);
    expect(RoomJoinSchema.safeParse({ code: 'abc', name: 'Ada', avatar: 'ember' }).success).toBe(false);
    expect(RoomJoinSchema.safeParse({ code: 'ABCDEF', name: 'Ada', avatar: 'not-real' }).success).toBe(false);
  });

  it('rejects unexpected fields and bad configuration', () => {
    expect(RoomConfigureSchema.safeParse({ seats: 20 }).success).toBe(false);
    expect(RoomConfigureSchema.safeParse({ role: 'veil' }).success).toBe(false);
    expect(RoomConfigureSchema.safeParse({ seats: 8, speed: 'fast' }).success).toBe(true);
    expect(NightSubmitSchema.safeParse({ matchId: 'm_1234', phaseId: 3, key: 'abcdefgh12', targetId: 'p1', role: 'veil' }).success).toBe(false);
    expect(ChatSendSchema.safeParse({ matchId: 'm_1234', phaseId: 3, key: 'abcdefgh12', channel: 'admin', text: 'x' }).success).toBe(false);
  });
});
