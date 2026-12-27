import { memo, useEffect, useMemo, useRef } from 'react';
import { H, W, pines, ridge, rng, stars } from './geo';
import { Weather, type WeatherKind } from './Weather';

export type SceneKind = 'boathouse' | 'lodge' | 'watchtower' | 'trailhead';
export type SceneGrade = 'dusk' | 'evening' | 'day' | 'night' | 'dawn' | 'rescue' | 'ominous';

export interface SceneProps {
  kind: SceneKind;
  grade: SceneGrade;
  /** 0..1 storm intensity — rain density, gusts, lightning frequency. */
  intensity?: number;
  /** Lanterns on the lodge mantle: lit = living guests, out = removed. */
  lanterns?: { lit: number; out: number };
  reducedMotion?: boolean;
  lowPower?: boolean;
  className?: string;
}

/**
 * A layered, parallax environment painting. The SVG holds the painted layers; a canvas on top
 * carries weather. Every layer is generated in code — there are no image assets.
 */
export const Scene = memo(function Scene({ kind, grade, intensity = 0.4, lanterns, reducedMotion = false, lowPower = false, className }: SceneProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || reducedMotion) return;
    let raf = 0;
    let tx = 0;
    let ty = 0;
    let cx = 0;
    let cy = 0;
    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      tx = ((e.clientX - r.left) / r.width - 0.5) * 2;
      ty = ((e.clientY - r.top) / r.height - 0.5) * 2;
      if (!raf) raf = requestAnimationFrame(loop);
    };
    const loop = () => {
      cx += (tx - cx) * 0.06;
      cy += (ty - cy) * 0.06;
      el.style.setProperty('--px', cx.toFixed(3));
      el.style.setProperty('--py', cy.toFixed(3));
      raf = Math.abs(tx - cx) + Math.abs(ty - cy) > 0.002 ? requestAnimationFrame(loop) : 0;
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => {
      window.removeEventListener('pointermove', onMove);
      cancelAnimationFrame(raf);
    };
  }, [reducedMotion]);

  const weather: WeatherKind = useMemo(() => {
    if (kind === 'lodge') return 'interior';
    if (kind === 'watchtower') return 'storm';
    if (kind === 'boathouse') return 'drizzle';
    return grade === 'ominous' ? 'storm' : 'fog';
  }, [kind, grade]);

  return (
    <div ref={ref} className={`scene scene-${kind} grade-${grade} ${reducedMotion ? 'still' : ''} ${className ?? ''}`} aria-hidden="true">
      <svg className="scene-svg" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice">
        {kind === 'boathouse' && <Boathouse />}
        {kind === 'lodge' && <Lodge grade={grade} lanterns={lanterns} />}
        {kind === 'watchtower' && <Watchtower />}
        {kind === 'trailhead' && <Trailhead grade={grade} />}
      </svg>
      <Weather kind={weather} intensity={intensity} reducedMotion={reducedMotion} lowPower={lowPower} />
      <div className="scene-grade" />
      <div className="scene-vignette" />
    </div>
  );
});

function Layer({ depth, children }: { depth: number; children: React.ReactNode }) {
  return (
    <g className="layer" style={{ '--d': depth } as React.CSSProperties}>
      {children}
    </g>
  );
}

// ------------------------------------------------------------- boathouse

function Boathouse() {
  const g = useMemo(
    () => ({
      far: ridge(11, 470, 90, 46),
      mid: ridge(23, 540, 60, 38),
      forest: pines(5, 600, 120, 40, 120, { jitterY: 8 }),
      forest2: pines(9, 618, 90, 24, 70, { jitterY: 6 }),
      stars: stars(4, 70, 260),
    }),
    [],
  );
  const lanternXs = [780, 850, 920, 990, 1060];
  return (
    <>
      <defs>
        <linearGradient id="bh-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#120f24" />
          <stop offset="0.38" stopColor="#3a2346" />
          <stop offset="0.6" stopColor="#8e3f3c" />
          <stop offset="0.7" stopColor="#e08a45" />
        </linearGradient>
        <radialGradient id="bh-sun" cx="38%" cy="66%" r="40%">
          <stop offset="0" stopColor="#ffd28a" stopOpacity="0.9" />
          <stop offset="0.4" stopColor="#f08a3c" stopOpacity="0.35" />
          <stop offset="1" stopColor="#f08a3c" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="bh-water" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3a2232" />
          <stop offset="0.25" stopColor="#1a1524" />
          <stop offset="1" stopColor="#07090f" />
        </linearGradient>
        <radialGradient id="bh-lantern" cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor="#ffe3a0" stopOpacity="0.95" />
          <stop offset="0.25" stopColor="#ffae4a" stopOpacity="0.5" />
          <stop offset="1" stopColor="#ff8a2a" stopOpacity="0" />
        </radialGradient>
        <filter id="bh-blur">
          <feGaussianBlur stdDeviation="3 1" />
        </filter>
        <linearGradient id="bh-mist" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#c9a6a0" stopOpacity="0" />
          <stop offset="0.5" stopColor="#c9a6a0" stopOpacity="0.22" />
          <stop offset="1" stopColor="#c9a6a0" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width={W} height={H} fill="url(#bh-sky)" />
      <rect width={W} height={H} fill="url(#bh-sun)" />
      {g.stars.map((s, i) => (
        <circle key={i} className="twinkle" style={{ animationDelay: `${(i % 9) * 0.7}s` }} cx={s.x} cy={s.y} r={s.r * 0.8} fill="#fff" opacity={s.o * 0.7} />
      ))}
      <Layer depth={0.2}>
        <g className="drift-slow" opacity="0.5">
          <ellipse cx="300" cy="200" rx="260" ry="26" fill="#5a3048" />
          <ellipse cx="1180" cy="150" rx="320" ry="30" fill="#4a2a42" />
          <ellipse cx="820" cy="300" rx="380" ry="22" fill="#7a3a40" opacity="0.7" />
        </g>
      </Layer>
      <Layer depth={0.35}>
        <path d={g.far} fill="#3b2f4d" />
      </Layer>
      <Layer depth={0.55}>
        <path d={g.mid} fill="#221d33" />
        <path d={g.forest} fill="#13121d" />
      </Layer>
      {/* lake + reflections */}
      <rect y="610" width={W} height={H - 610} fill="url(#bh-water)" />
      <g transform={`translate(0 ${610 * 2}) scale(1 -1)`} opacity="0.32" filter="url(#bh-blur)">
        <path d={g.far} fill="#4a3550" />
        <path d={g.mid} fill="#2a2038" />
        <path d={g.forest} fill="#1a1626" />
      </g>
      <rect y="590" width={W} height="60" fill="url(#bh-mist)" className="drift-slow" />
      <Layer depth={0.8}>
        <path d={g.forest2} fill="#0c0b12" />
        {/* dock */}
        <g>
          <path d="M 740 690 L 1110 690 L 1110 702 L 740 702 Z" fill="#1d1612" />
          {[760, 830, 900, 970, 1040].map((x) => (
            <rect key={x} x={x} y="696" width="7" height="70" fill="#120d0a" />
          ))}
          {lanternXs.map((x, i) => (
            <g key={x}>
              <line x1={x} y1="640" x2={x} y2="690" stroke="#1a1410" strokeWidth="3" />
              <circle className="flicker" style={{ animationDelay: `${i * 0.37}s` }} cx={x + 10} cy="652" r="46" fill="url(#bh-lantern)" />
              <rect x={x + 5} y="644" width="10" height="14" rx="2" fill="#ffcf74" />
              <rect x={x + 3} y="640" width="14" height="4" fill="#2a1c12" />
              <path d={`M ${x + 10} 712 l -3 0 l 2 ${80 + (i % 2) * 30} l 2 0 Z`} fill="#ffb24f" opacity="0.35" className="shimmer" />
            </g>
          ))}
        </g>
        {/* boathouse */}
        <g>
          {[1110, 1180, 1250, 1320, 1390].map((x) => (
            <rect key={x} x={x} y="640" width="10" height="130" fill="#0d0a08" />
          ))}
          <path d="M 1090 650 L 1430 650 L 1430 470 L 1260 380 L 1090 470 Z" fill="#1c1612" />
          <path d="M 1070 478 L 1260 370 L 1450 478 L 1440 486 L 1260 386 L 1080 486 Z" fill="#100c09" />
          {Array.from({ length: 12 }, (_, i) => (
            <line key={i} x1={1100 + i * 28} y1="480" x2={1100 + i * 28} y2="648" stroke="#140f0c" strokeWidth="2" />
          ))}
          <rect x="1200" y="530" width="120" height="120" fill="#0a0806" />
          <path d="M 1200 530 L 1260 500 L 1320 530" fill="none" stroke="#2a2018" strokeWidth="4" />
          <rect x="1350" y="510" width="46" height="40" fill="#ffc46b" className="flicker-soft" />
          <path d="M 1373 510 L 1373 550 M 1350 530 L 1396 530" stroke="#3a2a1a" strokeWidth="3" />
          <circle cx="1373" cy="530" r="70" fill="url(#bh-lantern)" opacity="0.5" />
          <rect x="1350" y="700" width="46" height="90" fill="#ffb24f" opacity="0.18" filter="url(#bh-blur)" />
        </g>
        {/* rowboat */}
        <path d="M 600 742 Q 660 762 730 742 L 722 752 Q 660 770 610 752 Z" fill="#0e0b09" />
        <path d="M 640 744 L 700 718" stroke="#0e0b09" strokeWidth="3" />
      </Layer>
      <rect y="760" width={W} height="140" fill="#04060a" opacity="0.4" />
    </>
  );
}

// ------------------------------------------------------------------ lodge

function Stones() {
  const out = useMemo(() => {
    const r = rng(77);
    const items: { x: number; y: number; w: number; h: number; c: string }[] = [];
    for (let y = 130; y < 780; y += 34) {
      let x = 620 + (Math.floor(y / 34) % 2) * 18;
      while (x < 980) {
        const w = 44 + r() * 40;
        const c = ['#3b3632', '#45403a', '#332e2b', '#4d463e', '#2c2825'][Math.floor(r() * 5)]!;
        items.push({ x, y, w: Math.min(w, 984 - x), h: 30 + r() * 4, c });
        x += w + 4;
      }
    }
    return items;
  }, []);
  return (
    <g>
      {out.map((s, i) => (
        <rect key={i} x={s.x} y={s.y} width={s.w} height={s.h} rx="10" fill={s.c} />
      ))}
    </g>
  );
}

function LodgeWindow({ x, grade }: { x: number; grade: SceneGrade }) {
  const forest = useMemo(() => pines(x, 520, 14, 60, 190, { x0: x - 20, x1: x + 360 }), [x]);
  const drops = useMemo(() => {
    const r = rng(x + 3);
    return Array.from({ length: 26 }, () => ({ cx: x + 10 + r() * 320, cy: 180 + r() * 370, r: 1 + r() * 2.6 }));
  }, [x]);
  const outside = grade === 'day' ? 'url(#lg-out-day)' : 'url(#lg-out-eve)';
  return (
    <g>
      <rect x={x - 14} y="160" width="368" height="420" fill="#20150e" />
      <clipPath id={`lgw-${x}`}>
        <rect x={x} y="174" width="340" height="392" />
      </clipPath>
      <g clipPath={`url(#lgw-${x})`}>
        <rect x={x} y="174" width="340" height="392" fill={outside} />
        <path d={forest} fill={grade === 'day' ? '#2c3d40' : '#121a22'} />
        <g className="rain-lines" stroke="#c4d6e0" strokeOpacity="0.28" strokeWidth="1.2">
          {Array.from({ length: 30 }, (_, i) => (
            <line key={i} x1={x + i * 12} y1={120 + (i % 5) * 40} x2={x + i * 12 - 18} y2={200 + (i % 5) * 40} />
          ))}
        </g>
        {drops.map((d, i) => (
          <circle key={i} cx={d.cx} cy={d.cy} r={d.r} fill="#d8e8f0" opacity="0.32" />
        ))}
        <rect x={x} y="174" width="340" height="392" fill="#fff" opacity="0" className="lightning-window" />
      </g>
      <path d={`M ${x + 170} 174 V 566 M ${x} 370 H ${x + 340}`} stroke="#20150e" strokeWidth="12" />
      <rect x={x - 22} y="574" width="384" height="16" fill="#2c1d12" />
    </g>
  );
}

function Fire() {
  return (
    <g className="fire">
      <ellipse cx="800" cy="745" rx="120" ry="12" fill="#000" opacity="0.6" />
      <path d="M 720 742 L 880 726 L 884 740 L 724 756 Z" fill="#3a2414" />
      <path d="M 716 730 L 870 750 L 866 762 L 712 744 Z" fill="#2e1c10" />
      <g className="flame f1">
        <path d="M 800 740 C 740 700 760 640 790 600 C 792 640 812 650 820 620 C 850 660 860 710 800 740 Z" fill="#f2762a" />
      </g>
      <g className="flame f2">
        <path d="M 798 742 C 765 715 775 670 800 640 C 806 668 822 676 826 660 C 840 690 834 724 798 742 Z" fill="#ffb347" />
      </g>
      <g className="flame f3">
        <path d="M 800 742 C 784 728 788 700 802 684 C 808 702 818 706 818 696 C 826 716 818 734 800 742 Z" fill="#ffe7a3" />
      </g>
      <g className="flame f2" style={{ animationDelay: '-0.4s' }}>
        <path d="M 752 744 C 732 726 740 700 756 684 C 758 704 770 708 772 700 C 782 720 776 738 752 744 Z" fill="#ff9a3c" />
      </g>
      <g className="flame f1" style={{ animationDelay: '-0.7s' }}>
        <path d="M 850 744 C 830 728 834 700 848 680 C 852 700 864 704 866 694 C 876 716 870 736 850 744 Z" fill="#ff9a3c" />
      </g>
    </g>
  );
}

function Lodge({ grade, lanterns }: { grade: SceneGrade; lanterns?: { lit: number; out: number } }) {
  const lit = lanterns?.lit ?? 8;
  const out = lanterns?.out ?? 0;
  const total = Math.max(1, lit + out);
  const span = Math.min(330, total * 26);
  return (
    <>
      <defs>
        <linearGradient id="lg-wall" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1e140e" />
          <stop offset="1" stopColor="#2c1c12" />
        </linearGradient>
        <radialGradient id="lg-warm" cx="50%" cy="80%" r="65%">
          <stop offset="0" stopColor="#ff9a3c" stopOpacity="0.55" />
          <stop offset="0.45" stopColor="#c8571e" stopOpacity="0.18" />
          <stop offset="1" stopColor="#000" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="lg-out-day" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#5b7177" />
          <stop offset="1" stopColor="#8fa3a3" />
        </linearGradient>
        <linearGradient id="lg-out-eve" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#141b2c" />
          <stop offset="1" stopColor="#38344c" />
        </linearGradient>
        <pattern id="lg-planks" width="64" height="900" patternUnits="userSpaceOnUse">
          <rect width="64" height="900" fill="none" />
          <line x1="0.5" y1="0" x2="0.5" y2="900" stroke="#000" strokeOpacity="0.35" />
          <line x1="30" y1="0" x2="30" y2="900" stroke="#fff" strokeOpacity="0.025" strokeWidth="6" />
        </pattern>
        <radialGradient id="lg-hearth" cx="50%" cy="85%" r="60%">
          <stop offset="0" stopColor="#ffb347" stopOpacity="0.9" />
          <stop offset="0.4" stopColor="#b8441a" stopOpacity="0.5" />
          <stop offset="1" stopColor="#090504" />
        </radialGradient>
        <radialGradient id="lg-lantern" cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor="#ffe3a0" stopOpacity="0.9" />
          <stop offset="1" stopColor="#ff8a2a" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width={W} height={H} fill="url(#lg-wall)" />
      <rect width={W} height={H} fill="url(#lg-planks)" />
      <Layer depth={0.25}>
        <LodgeWindow x={110} grade={grade} />
        <LodgeWindow x={1150} grade={grade} />
      </Layer>
      {/* beams */}
      <path d="M 0 0 L 1600 0 L 1600 70 L 0 70 Z" fill="#120b07" />
      <path d="M 0 70 L 1600 70 L 1600 96 L 0 96 Z" fill="#1a110b" />
      {[200, 600, 1000, 1400].map((x) => (
        <path key={x} d={`M ${x - 30} 0 L ${x + 30} 0 L ${x + 22} 100 L ${x - 22} 100 Z`} fill="#160e09" />
      ))}
      <Layer depth={0.45}>
        <Stones />
        <path d="M 690 760 L 690 560 Q 800 500 910 560 L 910 760 Z" fill="url(#lg-hearth)" />
        <path d="M 690 760 L 690 560 Q 800 500 910 560 L 910 760" fill="none" stroke="#211c18" strokeWidth="10" />
        <Fire />
        {/* mantle */}
        <rect x="580" y="452" width="440" height="34" rx="3" fill="#3a2414" />
        <rect x="580" y="452" width="440" height="7" fill="#5a3a20" />
        {Array.from({ length: total }, (_, i) => {
          const x = 800 - span / 2 + (total === 1 ? span / 2 : (i * span) / (total - 1));
          const on = i < lit;
          return (
            <g key={i}>
              {on && <circle cx={x} cy="430" r="26" fill="url(#lg-lantern)" className="flicker" style={{ animationDelay: `${i * 0.21}s` }} />}
              <rect x={x - 6} y="426" width="12" height="26" rx="2" fill={on ? '#e8d5b0' : '#4a4540'} />
              {on ? <path d={`M ${x} 412 q 4 7 0 13 q -4 -6 0 -13 z`} fill="#ffcf6e" className="flame-tiny" /> : <path d={`M ${x} 424 q 3 -10 -2 -18`} stroke="#8a8580" strokeOpacity="0.4" strokeWidth="1.5" fill="none" className="smoke" />}
            </g>
          );
        })}
      </Layer>
      {/* floor + rug */}
      <path d="M 0 760 L 1600 760 L 1600 900 L 0 900 Z" fill="#1a110b" />
      {Array.from({ length: 9 }, (_, i) => (
        <line key={i} x1="0" y1={772 + i * 15} x2="1600" y2={772 + i * 15} stroke="#000" strokeOpacity="0.25" />
      ))}
      <ellipse cx="800" cy="850" rx="560" ry="70" fill="#4a1f1a" opacity="0.8" />
      <ellipse cx="800" cy="850" rx="520" ry="58" fill="none" stroke="#b98a4a" strokeOpacity="0.35" strokeWidth="3" strokeDasharray="14 10" />
      <rect width={W} height={H} fill="url(#lg-warm)" className="hearth-glow" />
    </>
  );
}

// ------------------------------------------------------------- watchtower

function Watchtower() {
  const g = useMemo(
    () => ({
      far: ridge(41, 520, 80, 50),
      mid: ridge(57, 600, 50, 40),
      forest: pines(13, 640, 110, 30, 100, { jitterY: 10 }),
      near: pines(71, 900, 9, 260, 520, { x0: -80, x1: 520, lean: 2.2 }),
      hill: 'M 900 900 C 1000 700 1200 620 1400 640 C 1500 650 1580 700 1650 760 L 1650 900 Z',
      stars: stars(8, 160, 480),
    }),
    [],
  );
  return (
    <>
      <defs>
        <linearGradient id="wt-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#03060d" />
          <stop offset="0.5" stopColor="#0a1626" />
          <stop offset="0.8" stopColor="#16283a" />
        </linearGradient>
        <radialGradient id="wt-moon" cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor="#dfe9ff" stopOpacity="0.45" />
          <stop offset="1" stopColor="#dfe9ff" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="wt-red" cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor="#ff4b4b" stopOpacity="0.9" />
          <stop offset="1" stopColor="#ff4b4b" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="wt-window" cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor="#ffbf69" stopOpacity="0.8" />
          <stop offset="1" stopColor="#ffbf69" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width={W} height={H} fill="url(#wt-sky)" />
      {g.stars.map((s, i) => (
        <circle key={i} className="twinkle" style={{ animationDelay: `${(i % 11) * 0.5}s` }} cx={s.x} cy={s.y} r={s.r} fill="#e8f0ff" opacity={s.o} />
      ))}
      <Layer depth={0.1}>
        <circle cx="1180" cy="170" r="160" fill="url(#wt-moon)" />
        <circle cx="1180" cy="170" r="46" fill="#e8eefc" />
        <circle cx="1166" cy="160" r="9" fill="#cfd8ea" />
        <circle cx="1194" cy="186" r="6" fill="#cfd8ea" />
        <circle cx="1190" cy="152" r="4" fill="#d6deee" />
      </Layer>
      <Layer depth={0.2}>
        <g className="drift-slow">
          <ellipse cx="1100" cy="200" rx="300" ry="34" fill="#0e1a2a" opacity="0.85" />
          <ellipse cx="420" cy="140" rx="340" ry="40" fill="#0c1724" opacity="0.8" />
          <ellipse cx="1420" cy="260" rx="260" ry="26" fill="#0f1c2c" opacity="0.7" />
        </g>
      </Layer>
      <Layer depth={0.3}>
        <path d={g.far} fill="#0f1c2b" />
      </Layer>
      <Layer depth={0.5}>
        <path d={g.mid} fill="#0a1420" />
        <path d={g.forest} fill="#060c14" />
        {/* the lodge far below — a handful of warm windows */}
        <g>
          <path d="M 640 646 L 760 646 L 760 616 L 700 590 L 640 616 Z" fill="#05080d" />
          {[656, 686, 716].map((x, i) => (
            <g key={x}>
              <circle cx={x + 5} cy="628" r="16" fill="url(#wt-window)" className="flicker-soft" style={{ animationDelay: `${i * 0.8}s` }} />
              <rect x={x} y="622" width="10" height="10" fill="#ffc46b" />
            </g>
          ))}
          <path d="M 560 668 Q 700 660 860 670" stroke="#7f9ab5" strokeOpacity="0.25" strokeWidth="2" fill="none" />
        </g>
      </Layer>
      <Layer depth={0.85}>
        <path d={g.hill} fill="#04070c" />
        {/* tower */}
        <g transform="translate(1260 300)">
          <path d="M 20 360 L 60 120 M 160 360 L 120 120 M 30 300 L 150 240 M 150 300 L 30 240 M 40 240 L 140 180 M 140 240 L 40 180" stroke="#05090e" strokeWidth="9" />
          <rect x="40" y="60" width="100" height="70" fill="#060a10" />
          <rect x="52" y="74" width="76" height="34" fill="#0e1826" />
          <path d="M 28 64 L 90 20 L 152 64 Z" fill="#05080d" />
          <line x1="90" y1="20" x2="90" y2="-40" stroke="#05080d" strokeWidth="4" />
          <circle cx="90" cy="-42" r="22" fill="url(#wt-red)" className="blink" />
          <circle cx="90" cy="-42" r="4" fill="#ff6a6a" className="blink" />
        </g>
        <path d={g.near} fill="#020408" className="sway" />
      </Layer>
    </>
  );
}

// -------------------------------------------------------------- trailhead

function Trailhead({ grade }: { grade: SceneGrade }) {
  const g = useMemo(
    () => ({
      far: ridge(91, 480, 70, 50),
      left: pines(31, 620, 16, 120, 330, { x0: -60, x1: 520 }),
      right: pines(37, 620, 16, 120, 330, { x0: 1080, x1: 1680 }),
      backLeft: pines(43, 560, 30, 60, 150, { x0: -40, x1: 700 }),
      backRight: pines(47, 560, 30, 60, 150, { x0: 900, x1: 1640 }),
    }),
    [],
  );
  const sky =
    grade === 'ominous'
      ? ['#12070b', '#3c0f18', '#8c2b22', '#c9562e']
      : grade === 'rescue'
        ? ['#1c2a3a', '#4f6676', '#a8b4b0', '#f3d29a']
        : ['#1f2c3a', '#5a6f7c', '#9fb0ae', '#e9c993'];
  return (
    <>
      <defs>
        <linearGradient id="th-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={sky[0]} />
          <stop offset="0.35" stopColor={sky[1]} />
          <stop offset="0.6" stopColor={sky[2]} />
          <stop offset="0.72" stopColor={sky[3]} />
        </linearGradient>
        <linearGradient id="th-road" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#5a5f60" />
          <stop offset="1" stopColor="#1e2122" />
        </linearGradient>
        <radialGradient id="th-head" cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor="#fff8e0" />
          <stop offset="0.3" stopColor="#ffe9b0" stopOpacity="0.6" />
          <stop offset="1" stopColor="#ffe9b0" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="th-red" cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor="#ff4040" stopOpacity="0.9" />
          <stop offset="1" stopColor="#ff4040" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="th-blue" cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor="#4a8cff" stopOpacity="0.9" />
          <stop offset="1" stopColor="#4a8cff" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="th-fog" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#dfe6e2" stopOpacity="0" />
          <stop offset="0.5" stopColor="#dfe6e2" stopOpacity={grade === 'ominous' ? 0.1 : 0.45} />
          <stop offset="1" stopColor="#dfe6e2" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width={W} height={H} fill="url(#th-sky)" />
      {grade !== 'ominous' && <circle cx="800" cy="560" r="220" fill="#ffe2a8" opacity="0.22" />}
      {grade === 'ominous' && <circle cx="800" cy="560" r="260" fill="#ff5a3a" opacity="0.18" />}
      <Layer depth={0.25}>
        <path d={g.far} fill={grade === 'ominous' ? '#2a0e14' : '#55666e'} opacity="0.85" />
      </Layer>
      <Layer depth={0.45}>
        <path d={g.backLeft} fill={grade === 'ominous' ? '#1a0a0e' : '#34444a'} />
        <path d={g.backRight} fill={grade === 'ominous' ? '#1a0a0e' : '#34444a'} />
        <rect y="470" width={W} height="160" fill="url(#th-fog)" className="drift-slow" />
      </Layer>
      {/* road */}
      <path d="M 740 560 L 860 560 L 1260 900 L 340 900 Z" fill="url(#th-road)" />
      <path d="M 800 566 L 800 900" stroke="#d8c890" strokeOpacity="0.5" strokeWidth="5" strokeDasharray="26 30" />
      {/* washout */}
      <path d="M 560 760 Q 700 730 800 770 Q 930 810 1080 770 L 1120 800 Q 960 850 800 810 Q 680 780 520 800 Z" fill="#20282c" />
      <path d="M 580 778 Q 700 756 800 790 Q 920 826 1060 790" stroke="#9fb6c4" strokeOpacity="0.35" strokeWidth="3" fill="none" className="shimmer" />
      {grade === 'rescue' && (
        <g>
          <path d="M 790 560 L 300 900 L 760 900 Z" fill="#fff4d0" opacity="0.08" />
          <path d="M 812 560 L 1300 900 L 840 900 Z" fill="#fff4d0" opacity="0.08" />
          <circle cx="784" cy="566" r="60" fill="url(#th-head)" />
          <circle cx="818" cy="566" r="60" fill="url(#th-head)" />
          <circle cx="770" cy="548" r="40" fill="url(#th-red)" className="beacon-a" />
          <circle cx="832" cy="548" r="40" fill="url(#th-blue)" className="beacon-b" />
        </g>
      )}
      <Layer depth={0.8}>
        <path d={g.left} fill={grade === 'ominous' ? '#0a0406' : '#141c1f'} />
        <path d={g.right} fill={grade === 'ominous' ? '#0a0406' : '#141c1f'} />
        {/* barrier */}
        <g>
          <rect x="560" y="700" width="480" height="22" fill="#e8e0d0" />
          {Array.from({ length: 8 }, (_, i) => (
            <path key={i} d={`M ${570 + i * 60} 700 l 26 0 l -14 22 l -26 0 z`} fill="#b8322a" />
          ))}
          <rect x="580" y="722" width="10" height="50" fill="#2a2a2a" />
          <rect x="1010" y="722" width="10" height="50" fill="#2a2a2a" />
        </g>
        {/* signpost */}
        <g transform="translate(250 560)">
          <rect x="0" y="0" width="14" height="300" fill="#2a1c12" />
          <rect x="-90" y="18" width="250" height="74" rx="4" fill="#4a3220" stroke="#2a1c12" strokeWidth="4" />
          <text x="35" y="50" textAnchor="middle" fill="#e8d8b8" fontFamily="Fraunces Variable, Georgia, serif" fontSize="26" letterSpacing="3">
            BLACKPINE
          </text>
          <text x="35" y="78" textAnchor="middle" fill="#cdb894" fontFamily="Fraunces Variable, Georgia, serif" fontSize="15" letterSpacing="4">
            TRAILHEAD · 2 MI
          </text>
        </g>
      </Layer>
      <rect y="640" width={W} height="140" fill="url(#th-fog)" className="drift-slow-rev" />
    </>
  );
}
