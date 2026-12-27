import type { RoleId } from '@lastlantern/content';
import { applyCommand, createMatch, tick } from './engine';
import { defaultConfig } from './config';
import { seedFromLabel } from './rng';
import type { AnyGameEvent, Command, MatchState, PlayerInit } from './types';

type CommandInput = Command extends infer C ? (C extends Command ? Omit<C, 'phaseId'> & { phaseId?: number } : never) : never;

/**
 * Test harness for deterministic scenarios. Not used by the server.
 */
export class Harness {
  state: MatchState;
  log: AnyGameEvent[] = [];
  now: number;

  constructor(seats: number, opts: { roles?: RoleId[]; seed?: string; rescueNight?: number; speed?: 'standard' | 'fast' } = {}) {
    this.now = 1_000_000;
    const players: PlayerInit[] = Array.from({ length: seats }, (_, i) => ({
      id: `p${i + 1}`,
      name: `Player ${i + 1}`,
      avatar: 'ember',
      isBot: false,
    }));
    const created = createMatch({
      matchId: 'm_test',
      seed: opts.seed ?? seedFromLabel(`harness-${seats}`),
      players,
      config: defaultConfig(opts.speed ?? 'standard', undefined, opts.rescueNight ?? 8),
      now: this.now,
    });
    this.state = created.state;
    this.log.push(...created.events);
    if (opts.roles) {
      if (opts.roles.length !== seats) throw new Error('roles length mismatch');
      this.state.roles = {};
      opts.roles.forEach((r, i) => (this.state.roles[`p${i + 1}`] = r));
    }
  }

  get phase() {
    return this.state.phase;
  }

  idsWithRole(role: RoleId): string[] {
    return Object.keys(this.state.roles).filter((id) => this.state.roles[id] === role);
  }

  /** Jump to the current phase deadline and tick once. */
  advance(): AnyGameEvent[] {
    if (this.state.phase.deadline === null) throw new Error('phase has no deadline');
    this.now = this.state.phase.deadline;
    const r = tick(this.state, this.now);
    this.state = r.state;
    this.log.push(...r.events);
    return r.events;
  }

  advanceTo(kind: MatchState['phase']['kind'], round?: number, guard = 100): void {
    while (!(this.state.phase.kind === kind && (round === undefined || this.state.phase.round === round))) {
      if (this.state.outcome) throw new Error(`match ended before reaching ${kind}`);
      this.advance();
      if (--guard <= 0) throw new Error(`never reached ${kind}`);
    }
  }

  cmd(c: CommandInput) {
    const full = { phaseId: this.state.phase.id, ...c } as Command;
    const r = applyCommand(this.state, full, this.now);
    if (r.ok) {
      this.state = r.state;
      this.log.push(...r.events);
    }
    return r;
  }

  mustCmd(c: CommandInput) {
    const r = this.cmd(c);
    if (!r.ok) throw new Error(`command rejected: ${r.code} ${r.message}`);
    return r;
  }

  night(actor: string, targetId: string | null) {
    return this.cmd({ type: 'night', actor, targetId });
  }

  vote(actor: string, targetId: string) {
    return this.cmd({ type: 'ballot', actor, targetId });
  }

  eventsOfType<T extends AnyGameEvent['type']>(type: T) {
    return this.log.filter((e) => e.type === type) as Extract<AnyGameEvent, { type: T }>[];
  }

  alive(id: string): boolean {
    return this.state.players.find((p) => p.id === id)!.alive;
  }
}
