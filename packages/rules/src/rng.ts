import { sha256 } from '@noble/hashes/sha2.js';
import { hexToBytes, bytesToHex } from '@noble/hashes/utils.js';

/**
 * Deterministic random bit generator: SHA-256 in counter mode over a 256-bit seed.
 *
 * In production the seed comes from the server's CSPRNG (crypto.randomBytes(32)), which
 * makes the output stream cryptographically unpredictable to players. Tests inject a fixed
 * seed to get reproducible fixtures. The seed is never sent to clients during a match.
 */
export class Drbg {
  private readonly key: Uint8Array;
  private counter = 0;
  private buf = new Uint8Array(0);
  private pos = 0;

  constructor(seedHex: string, domain = '') {
    if (!/^[0-9a-f]{64}$/i.test(seedHex)) throw new Error('seed must be 64 hex characters');
    const seed = hexToBytes(seedHex.toLowerCase());
    const dom = new TextEncoder().encode(domain);
    const mixed = new Uint8Array(seed.length + dom.length);
    mixed.set(seed, 0);
    mixed.set(dom, seed.length);
    this.key = sha256(mixed);
  }

  private refill(): void {
    const block = new Uint8Array(this.key.length + 8);
    block.set(this.key, 0);
    const view = new DataView(block.buffer);
    view.setUint32(this.key.length, Math.floor(this.counter / 0x1_0000_0000));
    view.setUint32(this.key.length + 4, this.counter >>> 0);
    this.counter++;
    this.buf = sha256(block);
    this.pos = 0;
  }

  nextUint32(): number {
    if (this.pos + 4 > this.buf.length) this.refill();
    const b = this.buf;
    const v = ((b[this.pos]! << 24) | (b[this.pos + 1]! << 16) | (b[this.pos + 2]! << 8) | b[this.pos + 3]!) >>> 0;
    this.pos += 4;
    return v;
  }

  /** Uniform integer in [0, n) using rejection sampling (no modulo bias). */
  nextInt(n: number): number {
    if (!Number.isInteger(n) || n <= 0) throw new Error('n must be a positive integer');
    const limit = Math.floor(0x1_0000_0000 / n) * n;
    for (;;) {
      const v = this.nextUint32();
      if (v < limit) return v % n;
    }
  }

  /** Fisher–Yates shuffle, returns a new array. */
  shuffle<T>(items: readonly T[]): T[] {
    const out = items.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = this.nextInt(i + 1);
      const tmp = out[i]!;
      out[i] = out[j]!;
      out[j] = tmp;
    }
    return out;
  }
}

export function isSeedHex(s: string): boolean {
  return /^[0-9a-f]{64}$/i.test(s);
}

/** Deterministic seed from a label — for tests and simulations only. */
export function seedFromLabel(label: string): string {
  return bytesToHex(sha256(new TextEncoder().encode(`last-lantern-test:${label}`)));
}
