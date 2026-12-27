import { describe, expect, it } from 'vitest';
import { DISTRIBUTIONS, MIN_EARLY_SECONDS, TIMINGS, type RoleId } from '@lastlantern/content';
import { ABSTAIN, applyCommand, createMatch, tallyBallots, tick, validateRoster } from './engine';
import { defaultConfig, timingsFor } from './config';
import { Drbg, seedFromLabel } from './rng';
import { canSee } from './visibility';
import { Harness } from './testkit';

// Standard 10-seat layout used by most scenarios:
// p1,p2 = veil · p3 = warden · p4 = drifter · p5..p10 = guests
const TEN: RoleId[] = ['veil', 'veil', 'warden', 'drifter', 'guest', 'guest', 'guest', 'guest', 'guest', 'guest'];

function players(n: number) {
  return Array.from({ length: n }, (_, i) => ({ id: `p${i + 1}`, name: `P${i + 1}`, avatar: 'ember', isBot: i > 0 }));
}

describe('DRBG', () => {
  it('is deterministic per seed and differs across seeds', () => {
    const a = new Drbg(seedFromLabel('x'));
    const b = new Drbg(seedFromLabel('x'));
    const c = new Drbg(seedFromLabel('y'));
    const sa = Array.from({ length: 20 }, () => a.nextUint32());
    const sb = Array.from({ length: 20 }, () => b.nextUint32());
    const sc = Array.from({ length: 20 }, () => c.nextUint32());
    expect(sa).toEqual(sb);
    expect(sa).not.toEqual(sc);
  });

  it('rejects malformed seeds', () => {
    expect(() => new Drbg('abc')).toThrow();
  });

  it('nextInt is roughly uniform (no modulo bias)', () => {
    const r = new Drbg(seedFromLabel('uniform'));
    const counts = new Array(7).fill(0);
    const N = 70_000;
    for (let i = 0; i < N; i++) counts[r.nextInt(7)]++;
    for (const c of counts) expect(Math.abs(c - N / 7)).toBeLessThan(N / 7 * 0.05);
  });

  it('shuffle is a permutation', () => {
    const r = new Drbg(seedFromLabel('perm'));
    const s = r.shuffle([1, 2, 3, 4, 5, 6, 7, 8]);
    expect([...s].sort()).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });
});

describe('role assignment', () => {
  for (let n = 6; n <= 14; n++) {
    it(`assigns the exact distribution for ${n} seats`, () => {
      const { state, events } = createMatch({ matchId: 'm', seed: seedFromLabel(`dist${n}`), players: players(n), config: defaultConfig(), now: 0 });
      const counts: Record<string, number> = { veil: 0, warden: 0, drifter: 0, guest: 0 };
      for (const r of Object.values(state.roles)) counts[r]!++;
      expect(counts).toEqual(DISTRIBUTIONS[n]);
      expect(new Set(state.players.map((p) => p.id)).size).toBe(n);
      const assigned = events.filter((e) => e.type === 'role.assigned');
      expect(assigned).toHaveLength(n);
      for (const e of assigned) {
        expect(e.scope.kind).toBe('players');
        if (e.scope.kind === 'players') expect(e.scope.ids).toHaveLength(1);
      }
    });
  }

  it('rejects invalid rosters', () => {
    expect(validateRoster(players(5))).toMatch(/6 and 14/);
    expect(validateRoster(players(15))).toMatch(/6 and 14/);
    const dup = players(6);
    dup[1]!.id = 'p1';
    expect(validateRoster(dup)).toMatch(/Duplicate player ids/);
    const dupName = players(6);
    dupName[2]!.name = 'p1';
    expect(validateRoster(dupName)).toMatch(/Duplicate player names/);
    expect(() => createMatch({ matchId: 'm', seed: seedFromLabel('x'), players: players(4), config: defaultConfig(), now: 0 })).toThrow();
  });

  it('is reproducible with an injected seed and varies across seeds', () => {
    const mk = (label: string) => createMatch({ matchId: 'm', seed: seedFromLabel(label), players: players(10), config: defaultConfig(), now: 0 }).state.roles;
    expect(mk('a')).toEqual(mk('a'));
    const distinct = new Set(['a', 'b', 'c', 'd', 'e', 'f'].map((l) => JSON.stringify(mk(l))));
    expect(distinct.size).toBeGreaterThan(3);
  });

  it('gives Veil agents their teammates and nobody else', () => {
    const { state, events } = createMatch({ matchId: 'm', seed: seedFromLabel('team'), players: players(10), config: defaultConfig(), now: 0 });
    for (const e of events) {
      if (e.type !== 'role.assigned' || e.scope.kind !== 'players') continue;
      const id = e.scope.ids[0]!;
      if (state.roles[id] === 'veil') expect(e.data.teammates).toHaveLength(1);
      else expect(e.data.teammates).toHaveLength(0);
    }
  });
});

describe('phase machine', () => {
  it('walks the documented order with server deadlines', () => {
    const h = new Harness(10, { roles: TEN });
    const t = TIMINGS.standard;
    expect(h.phase.kind).toBe('role_reveal');
    expect(h.phase.deadline! - h.phase.startedAt).toBe(t.role_reveal * 1000);
    const order: string[] = [];
    for (let i = 0; i < 8; i++) {
      h.advance();
      order.push(`${h.phase.kind}:${h.phase.round}`);
    }
    expect(order).toEqual(['intro:0', 'night:1', 'dawn:1', 'discussion:1', 'ballot:1', 'ballot_result:1', 'night:2', 'dawn:2']);
  });

  it('does not advance before the deadline and resolves once per due tick', () => {
    const h = new Harness(10, { roles: TEN });
    const r1 = tick(h.state, h.phase.deadline! - 1);
    expect(r1.changed).toBe(false);
    const r2 = tick(h.state, h.phase.deadline!);
    expect(r2.changed).toBe(true);
    // A duplicate timer event at the same instant on the new state is a no-op.
    const r3 = tick(r2.state, h.phase.deadline!);
    expect(r3.changed).toBe(false);
    expect(r3.state.phase.id).toBe(r2.state.phase.id);
  });

  it('ends early only when every living participant is ready and the minimum elapsed', () => {
    const h = new Harness(6, { roles: ['veil', 'warden', 'guest', 'guest', 'guest', 'guest'] });
    h.advanceTo('discussion', 1);
    const start = h.phase.startedAt;
    for (const p of h.state.players.filter((x) => x.id !== 'p6')) h.mustCmd({ type: 'ready', actor: p.id, ready: true });
    expect(tick(h.state, start + 60_000).changed).toBe(false);
    h.mustCmd({ type: 'ready', actor: 'p6', ready: true });
    expect(tick(h.state, start + MIN_EARLY_SECONDS.discussion * 1000 - 1).changed).toBe(false);
    expect(tick(h.state, start + MIN_EARLY_SECONDS.discussion * 1000).changed).toBe(true);
    // un-ready withdraws
    h.mustCmd({ type: 'ready', actor: 'p6', ready: false });
    expect(tick(h.state, start + 60_000).changed).toBe(false);
  });

  it('ignores removed players for the ready gate and rejects their ready flag', () => {
    const h = new Harness(10, { roles: TEN });
    h.advanceTo('night', 1);
    h.night('p1', 'p5');
    h.night('p2', 'p5');
    h.advance(); // dawn, p5 removed
    expect(h.alive('p5')).toBe(false);
    expect(h.cmd({ type: 'ready', actor: 'p5', ready: true }).ok).toBe(false);
    for (const p of h.state.players.filter((x) => x.alive)) h.mustCmd({ type: 'ready', actor: p.id, ready: true });
    expect(tick(h.state, h.phase.startedAt + MIN_EARLY_SECONDS.dawn * 1000).changed).toBe(true);
  });

  it('rejects stale and wrong-phase commands', () => {
    const h = new Harness(10, { roles: TEN });
    h.advanceTo('night', 1);
    const stale = applyCommand(h.state, { type: 'night', actor: 'p1', targetId: 'p5', phaseId: h.phase.id - 1 }, h.now);
    expect(stale.ok).toBe(false);
    if (!stale.ok) expect(stale.code).toBe('stale_phase');
    const wrong = h.vote('p5', 'p1');
    expect(wrong.ok).toBe(false);
    if (!wrong.ok) expect(wrong.code).toBe('wrong_phase');
    const ghost = h.cmd({ type: 'night', actor: 'nobody', targetId: 'p5' });
    expect(ghost.ok).toBe(false);
    if (!ghost.ok) expect(ghost.code).toBe('not_in_match');
  });

  it('supports fast timings and clamps custom timings', () => {
    const h = new Harness(6, { speed: 'fast' });
    expect(h.phase.deadline! - h.phase.startedAt).toBe(TIMINGS.fast.role_reveal * 1000);
    const t = timingsFor('custom', { discussion: 9999, night: 1 });
    expect(t.discussion).toBe(300);
    expect(t.night).toBe(15);
  });
});

describe('night resolution', () => {
  function atNight(roles: RoleId[] = TEN) {
    const h = new Harness(roles.length, { roles });
    h.advanceTo('night', 1);
    return h;
  }

  it('no submissions → nobody disappears', () => {
    const h = atNight();
    h.advance();
    const res = h.eventsOfType('night.resolved').at(-1)!;
    expect(res.data.removed).toBeNull();
    expect(h.state.players.every((p) => p.alive)).toBe(true);
  });

  it('plurality target disappears and their role is disclosed', () => {
    const h = atNight();
    h.night('p1', 'p6');
    h.night('p2', 'p6');
    h.advance();
    expect(h.alive('p6')).toBe(false);
    const res = h.eventsOfType('night.resolved').at(-1)!;
    expect(res.data.removed).toBe('p6');
    expect(res.data.role).toBe('guest');
    expect(res.scope.kind).toBe('public');
  });

  it('a tied Veil vote means no disappearance', () => {
    const h = atNight();
    h.night('p1', 'p6');
    h.night('p2', 'p7');
    h.advance();
    expect(h.state.players.every((p) => p.alive)).toBe(true);
  });

  it('a single Veil vote is a plurality', () => {
    const h = atNight();
    h.night('p1', 'p6');
    h.advance();
    expect(h.alive('p6')).toBe(false);
  });

  it('votes can be changed and withdrawn until the deadline', () => {
    const h = atNight();
    h.night('p1', 'p6');
    h.night('p2', 'p7');
    h.night('p2', 'p6'); // change
    h.night('p1', null); // withdraw — p2 alone decides
    h.advance();
    expect(h.alive('p6')).toBe(false);
  });

  it('rejects invalid Veil targets: self, teammate, removed, unknown', () => {
    const h = atNight();
    for (const t of ['p1', 'p2', 'zzz']) {
      const r = h.night('p1', t);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.code).toBe('invalid_target');
    }
  });

  it('rejects night actions from roles without one and from removed players', () => {
    const h = atNight();
    const g = h.night('p5', 'p6');
    expect(g.ok).toBe(false);
    if (!g.ok) expect(g.code).toBe('no_ability');
    h.night('p1', 'p4');
    h.night('p2', 'p4');
    h.advanceTo('night', 2);
    const dead = h.night('p4', 'p1');
    expect(dead.ok).toBe(false);
    if (!dead.ok) expect(dead.code).toBe('not_alive');
  });

  it('late actions after the deadline are rejected', () => {
    const h = atNight();
    const phaseId = h.phase.id;
    h.advance();
    const late = applyCommand(h.state, { type: 'night', actor: 'p1', targetId: 'p6', phaseId }, h.now);
    expect(late.ok).toBe(false);
  });

  describe('Warden', () => {
    it('shelter prevents the disappearance and the public outcome reveals nothing', () => {
      const h = atNight();
      h.night('p1', 'p6');
      h.night('p2', 'p6');
      h.night('p3', 'p6');
      h.advance();
      expect(h.alive('p6')).toBe(true);
      const res = h.eventsOfType('night.resolved').at(-1)!;
      expect(res.data.removed).toBeNull();
      expect(JSON.stringify(res.data)).not.toContain('p6');
      const record = h.eventsOfType('night.record').at(-1)!;
      expect(record.scope.kind).toBe('secret');
      expect(record.data.saved).toBe(true);
    });

    it('cannot shelter the same person on consecutive nights', () => {
      const h = atNight();
      h.night('p3', 'p6');
      h.advanceTo('night', 2);
      const r = h.night('p3', 'p6');
      expect(r.ok).toBe(false);
      expect(h.night('p3', 'p7').ok).toBe(true);
    });

    it('a missed night resets the consecutive restriction', () => {
      const h = atNight();
      h.night('p3', 'p6');
      h.advanceTo('night', 2);
      // skip night 2
      h.advanceTo('night', 3);
      expect(h.night('p3', 'p6').ok).toBe(true);
    });

    it('may shelter themself only once per match', () => {
      const h = atNight();
      expect(h.night('p3', 'p3').ok).toBe(true);
      h.advanceTo('night', 2);
      h.night('p3', 'p5');
      h.advanceTo('night', 3);
      const again = h.night('p3', 'p3');
      expect(again.ok).toBe(false);
      expect(h.state.warden.selfUsed).toBe(true);
    });

    it('withdrawing a shelter means no protection', () => {
      const h = atNight();
      h.night('p3', 'p6');
      h.night('p3', null);
      h.night('p1', 'p6');
      h.advance();
      expect(h.alive('p6')).toBe(false);
    });
  });

  describe('Drifter', () => {
    it('reports "acted" for a Veil agent who voted and "quiet" for a guest', () => {
      const h = atNight();
      h.night('p1', 'p6');
      h.night('p4', 'p1');
      h.advance();
      const obs = h.eventsOfType('observation.received').at(-1)!;
      expect(obs.data).toMatchObject({ target: 'p1', acted: true });
      expect(obs.scope).toMatchObject({ kind: 'players', ids: ['p4'] });

      h.advanceTo('night', 2);
      h.night('p4', 'p5');
      h.advance();
      expect(h.eventsOfType('observation.received').at(-1)!.data).toMatchObject({ target: 'p5', acted: false });
    });

    it('reports the Warden as acting — restless is not proof of guilt', () => {
      const h = atNight();
      h.night('p3', 'p7');
      h.night('p4', 'p3');
      h.advance();
      expect(h.eventsOfType('observation.received').at(-1)!.data.acted).toBe(true);
    });

    it('counts actions even when their effect was blocked', () => {
      const h = atNight();
      h.night('p1', 'p6');
      h.night('p2', 'p7'); // tie → blocked
      h.night('p4', 'p2');
      h.advance();
      expect(h.state.players.every((p) => p.alive)).toBe(true);
      expect(h.eventsOfType('observation.received').at(-1)!.data.acted).toBe(true);
    });

    it('a withdrawn action is not observed', () => {
      const h = atNight();
      h.night('p1', 'p6');
      h.night('p1', null);
      h.night('p4', 'p1');
      h.advance();
      expect(h.eventsOfType('observation.received').at(-1)!.data.acted).toBe(false);
    });

    it('cannot watch themself', () => {
      const h = atNight();
      expect(h.night('p4', 'p4').ok).toBe(false);
    });
  });
});

describe('ballot resolution', () => {
  function atBallot() {
    const h = new Harness(10, { roles: TEN });
    h.advanceTo('ballot', 1);
    return h;
  }

  it('removes the unique top candidate with ≥2 votes beating abstentions, and reveals role', () => {
    const h = atBallot();
    for (const v of ['p3', 'p4', 'p5', 'p6', 'p7', 'p8']) h.vote(v, 'p1');
    for (const v of ['p1', 'p2', 'p9', 'p10']) h.vote(v, ABSTAIN);
    h.advance();
    expect(h.alive('p1')).toBe(false);
    const res = h.eventsOfType('ballot.resolved').at(-1)!;
    expect(res.data.removed).toBe('p1');
    expect(res.data.role).toBe('veil');
    expect(res.data.votes).toHaveLength(10);
  });

  it('a tie removes nobody', () => {
    const h = atBallot();
    for (const v of ['p3', 'p4', 'p5']) h.vote(v, 'p1');
    for (const v of ['p6', 'p7', 'p8']) h.vote(v, 'p2');
    h.vote('p1', 'p9');
    h.vote('p2', 'p9');
    h.vote('p9', 'p10');
    h.vote('p10', 'p9');
    h.advance();
    expect(h.state.players.every((p) => p.alive)).toBe(true);
  });

  it('a single vote is not enough', () => {
    const h = atBallot();
    h.vote('p5', 'p1');
    for (const v of ['p1', 'p2', 'p3', 'p4', 'p6', 'p7', 'p8', 'p9', 'p10']) h.vote(v, ABSTAIN);
    h.advance();
    expect(h.alive('p1')).toBe(true);
  });

  it('an abstention plurality (or equal count) removes nobody', () => {
    const h = atBallot();
    for (const v of ['p5', 'p6', 'p7']) h.vote(v, 'p1');
    // 7 missed ballots count as abstentions
    h.advance();
    expect(h.alive('p1')).toBe(true);
    const res = h.eventsOfType('ballot.resolved').at(-1)!;
    expect(res.data.abstentions).toBe(7);
    expect(res.data.votes.filter((v) => v.missed)).toHaveLength(7);

    const h2 = atBallot();
    for (const v of ['p5', 'p6', 'p7', 'p8', 'p9']) h2.vote(v, 'p1');
    for (const v of ['p1', 'p2', 'p3', 'p4', 'p10']) h2.vote(v, ABSTAIN);
    h2.advance();
    expect(h2.alive('p1')).toBe(true); // 5 vs 5 abstentions → must be strictly more
  });

  it('ballots can be changed; the last one counts', () => {
    const h = atBallot();
    for (const v of ['p3', 'p4', 'p5', 'p6', 'p7', 'p8']) h.vote(v, 'p9');
    for (const v of ['p3', 'p4', 'p5', 'p6', 'p7', 'p8']) h.vote(v, 'p1');
    h.advance();
    expect(h.alive('p1')).toBe(false);
    expect(h.alive('p9')).toBe(true);
  });

  it('rejects self-votes, votes for removed players and votes from removed players', () => {
    const h = new Harness(10, { roles: TEN });
    h.advanceTo('night', 1);
    h.night('p1', 'p6');
    h.advanceTo('ballot', 1);
    expect(h.vote('p5', 'p5').ok).toBe(false);
    expect(h.vote('p5', 'p6').ok).toBe(false);
    const fromDead = h.vote('p6', 'p1');
    expect(fromDead.ok).toBe(false);
    if (!fromDead.ok) expect(fromDead.code).toBe('not_alive');
  });

  it('keeps individual ballots private until the lock', () => {
    const h = atBallot();
    h.vote('p5', 'p1');
    const ack = h.log.at(-1)!;
    expect(ack.type).toBe('action.accepted');
    expect(ack.scope).toMatchObject({ kind: 'players', ids: ['p5'], revealOnEnd: false });
    expect(canSee(ack, 'p6', h.state)).toBe(false);
    expect(canSee(ack, 'p1', h.state)).toBe(false);
  });

  it('tallyBallots treats invalid stored choices as abstentions', () => {
    const h = atBallot();
    h.state.ballots['p5'] = 'ghost';
    const t = tallyBallots(h.state);
    expect(t.votes.find((v) => v.voter === 'p5')!.choice).toBe(ABSTAIN);
  });
});

describe('terminal conditions', () => {
  it('guests win when the last Veil agent is removed — exactly once', () => {
    const h = new Harness(6, { roles: ['veil', 'warden', 'guest', 'guest', 'guest', 'guest'] });
    h.advanceTo('ballot', 1);
    for (const v of ['p2', 'p3', 'p4', 'p5', 'p6']) h.vote(v, 'p1');
    h.advance();
    expect(h.state.outcome).toMatchObject({ winner: 'guests', reason: 'veil_eliminated' });
    expect(h.phase.kind).toBe('game_over');
    expect(h.eventsOfType('match.completed')).toHaveLength(1);
    expect(tick(h.state, h.now + 1e9).changed).toBe(false);
    const after = h.cmd({ type: 'chat', actor: 'p2', channel: 'public', text: 'hi' });
    expect(after.ok).toBe(false);
    if (!after.ok) expect(after.code).toBe('game_over');
  });

  it('Veil wins on parity after a night', () => {
    // 6 seats: 1 veil vs 5. Remove guests until 1v1.
    const h = new Harness(6, { roles: ['veil', 'warden', 'guest', 'guest', 'guest', 'guest'] });
    let round = 1;
    const victims = ['p3', 'p4', 'p5', 'p6'];
    for (const v of victims) {
      h.advanceTo('night', round);
      h.night('p1', v);
      h.advance();
      if (h.state.outcome) break;
      round++;
    }
    // After 4 nights: p1 (veil) + p2 (warden) alive → parity
    expect(h.state.outcome).toMatchObject({ winner: 'veil', reason: 'veil_control' });
    expect(h.eventsOfType('match.completed')).toHaveLength(1);
  });

  it('parity can also be reached by ballot', () => {
    const h = new Harness(6, { roles: ['veil', 'warden', 'guest', 'guest', 'guest', 'guest'] });
    h.advanceTo('night', 1);
    h.night('p1', 'p3');
    h.advanceTo('ballot', 1);
    for (const v of ['p1', 'p2', 'p5', 'p6']) h.vote(v, 'p4');
    h.advance();
    // 4 alive: p1 veil, p2, p5, p6 — no parity yet
    expect(h.state.outcome).toBeNull();
    h.advanceTo('night', 2);
    h.night('p1', 'p5');
    h.advance();
    // p1, p2, p6 → 1 vs 2, still no parity
    expect(h.state.outcome).toBeNull();
    h.advanceTo('ballot', 2);
    h.vote('p1', 'p6');
    h.vote('p2', 'p6');
    h.advance();
    expect(h.state.outcome).toMatchObject({ winner: 'veil', reason: 'veil_control' });
  });

  it('rescue arrives after the final night’s ballot when nothing else ended it', () => {
    const h = new Harness(10, { roles: TEN, rescueNight: 3 });
    h.advanceTo('ballot', 3);
    expect(h.state.outcome).toBeNull();
    h.advance();
    expect(h.state.outcome).toMatchObject({ winner: 'guests', reason: 'rescue', round: 3 });
    expect(h.eventsOfType('match.completed')).toHaveLength(1);
  });

  it('team victories take precedence over the rescue ending', () => {
    const h = new Harness(6, { roles: ['veil', 'warden', 'guest', 'guest', 'guest', 'guest'], rescueNight: 3 });
    h.advanceTo('ballot', 3);
    for (const v of ['p2', 'p3', 'p4', 'p5', 'p6']) h.vote(v, 'p1');
    h.advance();
    expect(h.state.outcome).toMatchObject({ winner: 'guests', reason: 'veil_eliminated' });
  });

  it('standard games are bounded by the eighth cycle', () => {
    const h = new Harness(10, { roles: TEN });
    let guard = 0;
    while (!h.state.outcome && guard++ < 200) h.advance();
    expect(h.state.outcome?.reason).toBe('rescue');
    expect(h.state.outcome?.round).toBe(8);
  });
});

describe('chat ACL', () => {
  it('public talk is open in intro and discussion only', () => {
    const h = new Harness(10, { roles: TEN });
    const say = () => h.cmd({ type: 'chat', actor: 'p5', channel: 'public', text: 'hello' });
    expect(say().ok).toBe(false); // role reveal
    h.advanceTo('intro');
    expect(say().ok).toBe(true);
    h.advanceTo('night', 1);
    expect(say().ok).toBe(false);
    h.advanceTo('discussion', 1);
    expect(say().ok).toBe(true);
    h.advanceTo('ballot', 1);
    const locked = say();
    expect(locked.ok).toBe(false);
    if (!locked.ok) expect(locked.code).toBe('channel_forbidden');
  });

  it('Veil channel: living agents at night only; delivered only to living agents', () => {
    const h = new Harness(10, { roles: TEN });
    h.advanceTo('night', 1);
    expect(h.cmd({ type: 'chat', actor: 'p5', channel: 'veil', text: 'let me in' }).ok).toBe(false);
    expect(h.cmd({ type: 'chat', actor: 'p1', channel: 'veil', text: 'take p6' }).ok).toBe(true);
    const msg = h.log.at(-1)!;
    expect(canSee(msg, 'p2', h.state)).toBe(true);
    expect(canSee(msg, 'p5', h.state)).toBe(false);
    expect(canSee(msg, 'p3', h.state)).toBe(false);
    expect(canSee(msg, null, h.state)).toBe(false);
    h.advanceTo('discussion', 1);
    expect(h.cmd({ type: 'chat', actor: 'p1', channel: 'veil', text: 'day chat' }).ok).toBe(false);
  });

  it('a removed Veil agent loses faction chat', () => {
    const h = new Harness(10, { roles: TEN });
    h.advanceTo('ballot', 1);
    for (const v of ['p3', 'p4', 'p5', 'p6', 'p7', 'p8']) h.vote(v, 'p1');
    h.advanceTo('night', 2);
    expect(h.alive('p1')).toBe(false);
    expect(h.cmd({ type: 'chat', actor: 'p1', channel: 'veil', text: 'still here' }).ok).toBe(false);
    h.mustCmd({ type: 'chat', actor: 'p2', channel: 'veil', text: 'alone now' });
    expect(canSee(h.log.at(-1)!, 'p1', h.state)).toBe(false);
  });

  it('afterlife is for removed players only and invisible to the living', () => {
    const h = new Harness(10, { roles: TEN });
    h.advanceTo('night', 1);
    h.night('p1', 'p6');
    h.advanceTo('discussion', 1);
    expect(h.cmd({ type: 'chat', actor: 'p6', channel: 'public', text: 'it was p1!' }).ok).toBe(false);
    expect(h.cmd({ type: 'chat', actor: 'p5', channel: 'afterlife', text: 'boo' }).ok).toBe(false);
    h.mustCmd({ type: 'chat', actor: 'p6', channel: 'afterlife', text: 'it was p1' });
    const m = h.log.at(-1)!;
    expect(canSee(m, 'p5', h.state)).toBe(false);
    expect(canSee(m, 'p1', h.state)).toBe(false);
    expect(canSee(m, 'p6', h.state)).toBe(true);
  });

  it('sanitises and bounds message text', () => {
    const h = new Harness(10, { roles: TEN });
    h.advanceTo('intro');
    expect(h.cmd({ type: 'chat', actor: 'p5', channel: 'public', text: '   \n\n ' }).ok).toBe(false);
    expect(h.cmd({ type: 'chat', actor: 'p5', channel: 'public', text: 'x'.repeat(501) }).ok).toBe(false);
    h.mustCmd({ type: 'chat', actor: 'p5', channel: 'public', text: 'a\u0000b\u202Ec\n\n\n\nd <b>x</b>' });
    const m = h.eventsOfType('chat.message').at(-1)!;
    expect(m.data.text).toBe('abc\n\nd <b>x</b>');
  });
});

describe('visibility after the match', () => {
  it('reveals secrets and faction chat to seated players, never to spectators', () => {
    const h = new Harness(6, { roles: ['veil', 'warden', 'guest', 'guest', 'guest', 'guest'] });
    h.advanceTo('night', 1);
    h.mustCmd({ type: 'chat', actor: 'p1', channel: 'veil', text: 'secret plan' });
    const veilMsg = h.log.at(-1)!;
    h.night('p1', 'p3');
    h.advanceTo('ballot', 1);
    for (const v of ['p2', 'p4', 'p5', 'p6']) h.vote(v, 'p1');
    h.advance();
    expect(h.state.outcome).not.toBeNull();
    const record = h.eventsOfType('night.record')[0]!;
    expect(canSee(record, 'p4', h.state)).toBe(true);
    expect(canSee(record, null, h.state)).toBe(false);
    expect(canSee(veilMsg, 'p4', h.state)).toBe(true);
    expect(canSee(veilMsg, null, h.state)).toBe(false);
    const ballotAck = h.log.find((e) => e.type === 'action.accepted' && e.data.kind === 'ballot' && e.scope.kind === 'players' && e.scope.ids[0] === 'p4')!;
    expect(canSee(ballotAck, 'p2', h.state)).toBe(false);
    expect(canSee(ballotAck, 'p4', h.state)).toBe(true);
  });
});
