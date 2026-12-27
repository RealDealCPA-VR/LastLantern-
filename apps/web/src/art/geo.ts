/** Deterministic procedural geometry for the environment paintings. */

export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const W = 1600;
export const H = 900;

/** A mountain ridge as a closed polygon path from x=-50 to W+50, filled down to bottom. */
export function ridge(seed: number, baseY: number, amp: number, step = 40, bottom = H + 20): string {
  const r = rng(seed);
  const pts: [number, number][] = [];
  let y = baseY;
  let drift = 0;
  for (let x = -60; x <= W + 60; x += step) {
    drift += (r() - 0.5) * amp * 0.5;
    drift *= 0.82;
    const peak = Math.sin(x / (step * 7.3) + seed) * amp * 0.6 + Math.sin(x / (step * 2.1) + seed * 3) * amp * 0.25;
    y = baseY - Math.abs(peak) - drift - r() * amp * 0.25;
    pts.push([x, y]);
  }
  let d = `M ${-60} ${bottom} L ${pts[0]![0]} ${pts[0]![1]}`;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1]!;
    const [x1, y1] = pts[i]!;
    d += ` Q ${x0} ${y0} ${(x0 + x1) / 2} ${(y0 + y1) / 2}`;
  }
  d += ` L ${W + 60} ${bottom} Z`;
  return d;
}

/** A forest of layered pine silhouettes standing on a gently rolling ground line. */
export function pines(seed: number, baseY: number, count: number, minH: number, maxH: number, opts: { x0?: number; x1?: number; jitterY?: number; lean?: number } = {}): string {
  const r = rng(seed);
  const x0 = opts.x0 ?? -40;
  const x1 = opts.x1 ?? W + 40;
  let d = '';
  for (let i = 0; i < count; i++) {
    const x = x0 + ((i + r() * 0.9) / count) * (x1 - x0);
    const h = minH + Math.pow(r(), 1.4) * (maxH - minH);
    const ground = baseY + Math.sin(x / 210 + seed) * (opts.jitterY ?? 14) + r() * 6;
    const w = h * (0.28 + r() * 0.1);
    const lean = (opts.lean ?? 0) * h * 0.05;
    const tiers = 4 + Math.floor(r() * 3);
    d += `M ${x - 1.5} ${ground} L ${x - 1.5} ${ground - h * 0.12} L ${x + 1.5} ${ground - h * 0.12} L ${x + 1.5} ${ground} Z `;
    for (let t = 0; t < tiers; t++) {
      const f0 = t / tiers;
      const tierBase = ground - h * 0.08 - f0 * h * 0.82;
      const tierTop = tierBase - h * (0.34 - f0 * 0.12);
      const tw = w * (1 - f0 * 0.72) * (0.85 + r() * 0.3);
      const tl = lean * (f0 + 0.3);
      d += `M ${x - tw / 2 + tl * 0.5} ${tierBase} Q ${x - tw * 0.2 + tl} ${tierBase - (tierBase - tierTop) * 0.35} ${x + tl * 1.4} ${tierTop} Q ${x + tw * 0.2 + tl} ${tierBase - (tierBase - tierTop) * 0.35} ${x + tw / 2 + tl * 0.5} ${tierBase} Q ${x + tl * 0.4} ${tierBase - 3} ${x - tw / 2 + tl * 0.5} ${tierBase} Z `;
    }
  }
  return d;
}

export function stars(seed: number, count: number, maxY: number): { x: number; y: number; r: number; o: number }[] {
  const r = rng(seed);
  return Array.from({ length: count }, () => ({ x: r() * W, y: r() * maxY, r: 0.4 + r() * 1.3, o: 0.25 + r() * 0.75 }));
}
