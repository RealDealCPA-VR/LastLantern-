import { memo, useId } from 'react';
import { avatarById, AVATARS, type AvatarDef, type FaceShape } from '@lastlantern/content';

/**
 * Generative painted portrait. Every avatar is authored entirely in code: a lit bust with
 * warm lantern key light from the lower left and cool moonlight from the upper right.
 */

interface FaceGeo {
  w: number;
  h: number;
  jaw: number;
  chin: number;
}

const FACE: Record<FaceShape, FaceGeo> = {
  oval: { w: 20.5, h: 25.5, jaw: 15, chin: 7 },
  round: { w: 22.5, h: 23.5, jaw: 18.5, chin: 9.5 },
  square: { w: 21.5, h: 24.5, jaw: 20, chin: 12 },
  long: { w: 19, h: 28, jaw: 14, chin: 7 },
  heart: { w: 22.5, h: 25.5, jaw: 13, chin: 4.5 },
};

const CX = 60;
const CY = 54;

function facePath(g: FaceGeo): string {
  const top = CY - g.h;
  const bottom = CY + g.h;
  const mid = CY - 2;
  return [
    `M ${CX} ${top}`,
    `C ${CX + g.w * 0.78} ${top} ${CX + g.w} ${top + g.h * 0.42} ${CX + g.w} ${mid}`,
    `C ${CX + g.w} ${mid + g.h * 0.48} ${CX + g.jaw} ${bottom - g.h * 0.22} ${CX + g.chin} ${bottom - 2}`,
    `Q ${CX} ${bottom + 1.5} ${CX - g.chin} ${bottom - 2}`,
    `C ${CX - g.jaw} ${bottom - g.h * 0.22} ${CX - g.w} ${mid + g.h * 0.48} ${CX - g.w} ${mid}`,
    `C ${CX - g.w} ${top + g.h * 0.42} ${CX - g.w * 0.78} ${top} ${CX} ${top} Z`,
  ].join(' ');
}

function shade(hex: string, amt: number): string {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, ((n >> 16) & 255) + amt));
  const g = Math.max(0, Math.min(255, ((n >> 8) & 255) + amt));
  const b = Math.max(0, Math.min(255, (n & 255) + amt));
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

// ---------------------------------------------------------------- body

function Body({ a, id }: { a: AvatarDef; id: string }) {
  const c = a.outfitColor;
  const acc = a.outfitAccent;
  const shoulders = 'M 8 122 C 10 100 30 89 60 88 C 90 89 110 100 112 122 Z';
  return (
    <g>
      {/* neck */}
      <path d={`M ${CX - 8} 70 L ${CX - 8.5} 90 Q ${CX} 95 ${CX + 8.5} 90 L ${CX + 8} 70 Z`} fill={a.skinShadow} />
      <path d={`M ${CX - 8} 78 Q ${CX} 84 ${CX + 8} 78 L ${CX + 8} 74 Q ${CX} 80 ${CX - 8} 74 Z`} fill="#000" opacity="0.18" />
      <path d={shoulders} fill={c} />
      {a.outfit === 'flannel' && (
        <>
          <path d={shoulders} fill={`url(#${id}-plaid)`} opacity="0.55" />
          <path d={`M ${CX - 12} 89 L ${CX} 104 L ${CX + 12} 89 L ${CX + 7} 88 L ${CX} 96 L ${CX - 7} 88 Z`} fill={acc} />
          <path d={`M ${CX} 104 L ${CX} 122`} stroke={acc} strokeWidth="1.4" />
          {[108, 115].map((y) => (
            <circle key={y} cx={CX + 2.2} cy={y} r="1" fill={shade(acc, 60)} />
          ))}
        </>
      )}
      {a.outfit === 'raincoat' && (
        <>
          <path d={`M ${CX - 16} 88 C ${CX - 18} 96 ${CX - 12} 100 ${CX - 4} 101 L ${CX} 96 L ${CX + 4} 101 C ${CX + 12} 100 ${CX + 18} 96 ${CX + 16} 88 Z`} fill={shade(c, -25)} />
          <path d="M 22 110 C 26 101 32 96 38 94" stroke="#fff" strokeOpacity="0.28" strokeWidth="2.2" fill="none" strokeLinecap="round" />
          <path d="M 92 104 C 96 108 99 113 100 120" stroke="#fff" strokeOpacity="0.12" strokeWidth="2" fill="none" />
          <path d={`M ${CX} 101 L ${CX} 122`} stroke={acc} strokeWidth="1.2" />
          {[106, 113, 120].map((y) => (
            <rect key={y} x={CX + 1.5} y={y} width="2.4" height="1.4" rx="0.6" fill={shade(c, 70)} />
          ))}
        </>
      )}
      {a.outfit === 'sweater' && (
        <>
          <path d={`M ${CX - 13} 89 Q ${CX} 99 ${CX + 13} 89`} stroke={acc} strokeWidth="4" fill="none" />
          <path d={shoulders} fill={`url(#${id}-knit)`} opacity="0.35" />
        </>
      )}
      {a.outfit === 'denim' && (
        <>
          <path d={`M ${CX - 9} 88 L ${CX} 104 L ${CX + 9} 88 Z`} fill={shade(a.skinShadow, -10)} />
          <path d={`M ${CX - 9} 88 L ${CX - 22} 92 L ${CX - 6} 110 L ${CX} 104 Z`} fill={shade(c, 18)} />
          <path d={`M ${CX + 9} 88 L ${CX + 22} 92 L ${CX + 6} 110 L ${CX} 104 Z`} fill={shade(c, 8)} />
          <path d="M 30 106 L 44 108 M 90 106 L 76 108" stroke={shade(c, 45)} strokeWidth="0.8" strokeDasharray="1.5 1.2" />
        </>
      )}
      {a.outfit === 'parka' && (
        <>
          {Array.from({ length: 11 }, (_, i) => {
            const t = i / 10;
            const x = CX - 24 + t * 48;
            const y = 90 - Math.sin(t * Math.PI) * 4;
            return <circle key={i} cx={x} cy={y} r={4.2} fill={i % 2 ? '#d8cdb8' : '#c7b99f'} />;
          })}
          <path d={`M ${CX} 95 L ${CX} 122`} stroke={acc} strokeWidth="1.6" />
          <path d="M 18 112 C 24 104 30 100 36 98" stroke="#fff" strokeOpacity="0.12" strokeWidth="2" fill="none" />
        </>
      )}
      {a.outfit === 'vest' && (
        <>
          <path d={`M ${CX - 10} 88 L ${CX} 100 L ${CX + 10} 88 L ${CX + 6} 122 L ${CX - 6} 122 Z`} fill="#d9d2c4" />
          <path d={`M ${CX - 10} 88 L ${CX} 100 L ${CX + 10} 88`} stroke="#9c958a" strokeWidth="1" fill="none" />
          <path d={`M 22 106 L 30 104 M 98 106 L 90 104`} stroke={acc} strokeWidth="1.4" />
          <rect x="34" y="106" width="10" height="6" rx="1" fill={acc} opacity="0.7" />
        </>
      )}
      {a.outfit === 'turtleneck' && (
        <>
          <path d={`M ${CX - 10} 78 L ${CX - 11} 92 Q ${CX} 96 ${CX + 11} 92 L ${CX + 10} 78 Q ${CX} 81 ${CX - 10} 78 Z`} fill={shade(c, 12)} />
          {[-7, -3.5, 0, 3.5, 7].map((dx) => (
            <path key={dx} d={`M ${CX + dx} 80 L ${CX + dx} 93`} stroke={acc} strokeWidth="0.7" opacity="0.6" />
          ))}
        </>
      )}
      {a.outfit === 'hoodie' && (
        <>
          <path d={`M ${CX - 22} 90 C ${CX - 20} 82 ${CX + 20} 82 ${CX + 22} 90 C ${CX + 14} 96 ${CX - 14} 96 ${CX - 22} 90 Z`} fill={shade(c, -22)} />
          <path d={`M ${CX - 5} 94 L ${CX - 6} 110 M ${CX + 5} 94 L ${CX + 6} 110`} stroke={shade(c, 70)} strokeWidth="1.1" strokeLinecap="round" />
          <circle cx={CX - 6} cy={111} r="1.1" fill={shade(c, 70)} />
          <circle cx={CX + 6} cy={111} r="1.1" fill={shade(c, 70)} />
        </>
      )}
      {/* lantern rim light on the shoulder, moon on the other */}
      <path d="M 10 120 C 12 104 24 94 40 90" stroke="#ffb45e" strokeOpacity="0.35" strokeWidth="2" fill="none" />
      <path d={shoulders} fill={`url(#${id}-bodyshade)`} />
    </g>
  );
}

// ---------------------------------------------------------------- hair

function HairBack({ a, g }: { a: AvatarDef; g: FaceGeo }) {
  const c = a.hairColor;
  const top = CY - g.h;
  switch (a.hair) {
    case 'long':
      return <path d={`M ${CX - g.w - 5} ${CY - 4} C ${CX - g.w - 10} ${top - 4} ${CX + g.w + 10} ${top - 4} ${CX + g.w + 5} ${CY - 4} C ${CX + g.w + 9} ${CY + 18} ${CX + g.w + 10} ${CY + 34} ${CX + g.w + 3} ${CY + 44} L ${CX - g.w - 3} ${CY + 44} C ${CX - g.w - 10} ${CY + 34} ${CX - g.w - 9} ${CY + 18} ${CX - g.w - 5} ${CY - 4} Z`} fill={c} />;
    case 'bob':
      return <path d={`M ${CX - g.w - 6} ${CY - 2} C ${CX - g.w - 10} ${top - 6} ${CX + g.w + 10} ${top - 6} ${CX + g.w + 6} ${CY - 2} C ${CX + g.w + 8} ${CY + 10} ${CX + g.w + 7} ${CY + 18} ${CX + g.w + 3} ${CY + 21} L ${CX - g.w - 3} ${CY + 21} C ${CX - g.w - 7} ${CY + 18} ${CX - g.w - 8} ${CY + 10} ${CX - g.w - 6} ${CY - 2} Z`} fill={c} />;
    case 'afro':
      return (
        <g fill={c}>
          <ellipse cx={CX} cy={CY - 10} rx={g.w + 15} ry={g.h + 9} />
          {Array.from({ length: 16 }, (_, i) => {
            const ang = (i / 16) * Math.PI * 2;
            return <circle key={i} cx={CX + Math.cos(ang) * (g.w + 13)} cy={CY - 10 + Math.sin(ang) * (g.h + 7)} r="6" />;
          })}
        </g>
      );
    case 'locs':
      return (
        <g stroke={c} strokeWidth="4.2" strokeLinecap="round" fill="none">
          <ellipse cx={CX} cy={CY - 12} rx={g.w + 6} ry={g.h - 2} fill={c} stroke="none" />
          {Array.from({ length: 12 }, (_, i) => {
            const x = CX - g.w - 4 + (i / 11) * (2 * g.w + 8);
            const len = 32 + ((i * 7) % 9);
            const sway = (i % 3) - 1;
            return <path key={i} d={`M ${x} ${CY - 18} q ${sway * 3} ${len / 2} ${sway * 2} ${len}`} />;
          })}
        </g>
      );
    case 'ponytail':
      return <path d={`M ${CX + g.w - 2} ${CY - 14} C ${CX + g.w + 14} ${CY - 10} ${CX + g.w + 12} ${CY + 18} ${CX + g.w + 4} ${CY + 30} C ${CX + g.w + 2} ${CY + 18} ${CX + g.w - 2} ${CY + 2} ${CX + g.w - 6} ${CY - 6} Z`} fill={c} />;
    case 'braid':
      return null;
    case 'curly':
      return (
        <g fill={c}>
          {Array.from({ length: 13 }, (_, i) => {
            const ang = Math.PI + (i / 12) * Math.PI;
            return <circle key={i} cx={CX + Math.cos(ang) * (g.w + 4)} cy={CY - 6 + Math.sin(ang) * (g.h + 1)} r="7" />;
          })}
          <circle cx={CX - g.w - 3} cy={CY + 2} r="6" />
          <circle cx={CX + g.w + 3} cy={CY + 2} r="6" />
        </g>
      );
    default:
      return null;
  }
}

function HairFront({ a, g, id }: { a: AvatarDef; g: FaceGeo; id: string }) {
  const c = a.hairColor;
  const top = CY - g.h;
  const L = CX - g.w;
  const R = CX + g.w;
  const sheen = <path d={`M ${CX - 10} ${top + 3} Q ${CX - 2} ${top - 1} ${CX + 8} ${top + 3}`} stroke="#fff" strokeOpacity="0.16" strokeWidth="2" fill="none" />;
  switch (a.hair) {
    case 'bald':
      return <ellipse cx={CX - 6} cy={top + 6} rx="7" ry="3" fill="#fff" opacity="0.14" />;
    case 'buzz':
      return <path d={`M ${L - 0.5} ${CY - 6} C ${L - 1} ${top - 3} ${R + 1} ${top - 3} ${R + 0.5} ${CY - 6} C ${R - 3} ${top + 6} ${L + 3} ${top + 6} ${L - 0.5} ${CY - 6} Z`} fill={c} opacity="0.82" />;
    case 'short':
      return (
        <g>
          <path d={`M ${L - 2} ${CY - 2} C ${L - 4} ${top - 6} ${R + 4} ${top - 6} ${R + 2} ${CY - 2} C ${R - 2} ${top + 10} ${CX + 4} ${top + 5} ${CX - 4} ${top + 9} C ${L + 6} ${top + 12} ${L + 1} ${CY - 12} ${L - 2} ${CY - 2} Z`} fill={c} />
          {sheen}
        </g>
      );
    case 'sidepart':
      return (
        <g>
          <path d={`M ${L - 2} ${CY - 1} C ${L - 5} ${top - 7} ${R + 5} ${top - 7} ${R + 2} ${CY - 3} C ${R} ${top + 9} ${CX + 2} ${top + 2} ${CX - 8} ${top + 4} L ${CX - 7} ${top - 2} C ${L + 3} ${top + 6} ${L} ${CY - 12} ${L - 2} ${CY - 1} Z`} fill={c} />
          <path d={`M ${CX - 7} ${top - 2} C ${CX + 4} ${top + 1} ${R - 2} ${top + 6} ${R + 1} ${CY - 6}`} stroke="#000" strokeOpacity="0.2" strokeWidth="1" fill="none" />
          {sheen}
        </g>
      );
    case 'swept':
      return (
        <g>
          <path d={`M ${L - 3} ${CY - 3} C ${L - 6} ${top - 12} ${R + 8} ${top - 12} ${R + 3} ${CY - 4} C ${R} ${top + 4} ${CX + 6} ${top - 2} ${CX - 6} ${top + 8} C ${L + 4} ${top + 10} ${L + 1} ${CY - 14} ${L - 3} ${CY - 3} Z`} fill={c} />
          <path d={`M ${CX - 14} ${top} Q ${CX} ${top - 9} ${CX + 16} ${top - 2}`} stroke="#fff" strokeOpacity="0.18" strokeWidth="1.6" fill="none" />
        </g>
      );
    case 'wavy':
    case 'long':
      return (
        <g>
          <path d={`M ${L - 4} ${CY + 6} C ${L - 7} ${top - 8} ${R + 7} ${top - 8} ${R + 4} ${CY + 6} C ${R + 1} ${CY - 6} ${R - 4} ${top + 8} ${CX + 2} ${top + 6} C ${CX - 6} ${top + 14} ${L + 2} ${top + 10} ${L - 4} ${CY + 6} Z`} fill={c} />
          {a.hair === 'wavy' && <path d={`M ${L - 3} ${CY + 4} q 3 6 0 12 q -3 6 0 12`} stroke={c} strokeWidth="5" fill="none" strokeLinecap="round" />}
          {a.hair === 'wavy' && <path d={`M ${R + 3} ${CY + 4} q -3 6 0 12 q 3 6 0 12`} stroke={c} strokeWidth="5" fill="none" strokeLinecap="round" />}
          {sheen}
        </g>
      );
    case 'bob':
      return (
        <g>
          <path d={`M ${L - 5} ${CY + 12} C ${L - 7} ${top - 7} ${R + 7} ${top - 7} ${R + 5} ${CY + 12} L ${R + 1} ${CY + 12} C ${R - 1} ${top + 12} ${CX + 8} ${top + 9} ${CX} ${top + 10} C ${CX - 9} ${top + 10} ${L + 1} ${top + 12} ${L - 1} ${CY + 12} Z`} fill={c} />
          <path d={`M ${L + 2} ${top + 13} L ${R - 2} ${top + 13}`} stroke={c} strokeWidth="3" />
          {sheen}
        </g>
      );
    case 'bun':
      return (
        <g>
          <circle cx={CX + 2} cy={top - 5} r="9.5" fill={c} />
          <path d={`M ${CX - 5} ${top - 7} q 7 -4 14 0`} stroke="#fff" strokeOpacity="0.15" strokeWidth="1.4" fill="none" />
          <path d={`M ${L - 1.5} ${CY - 3} C ${L - 4} ${top - 5} ${R + 4} ${top - 5} ${R + 1.5} ${CY - 3} C ${R - 4} ${top + 8} ${L + 4} ${top + 8} ${L - 1.5} ${CY - 3} Z`} fill={c} />
          {sheen}
        </g>
      );
    case 'ponytail':
      return (
        <g>
          <path d={`M ${L - 1.5} ${CY - 3} C ${L - 4} ${top - 6} ${R + 4} ${top - 6} ${R + 1.5} ${CY - 3} C ${R - 3} ${top + 7} ${L + 3} ${top + 9} ${L - 1.5} ${CY - 3} Z`} fill={c} />
          <circle cx={R + 1} cy={CY - 12} r="2.4" fill={shade(c, 40)} />
          {sheen}
        </g>
      );
    case 'braid':
      return (
        <g>
          <path d={`M ${L - 1.5} ${CY - 3} C ${L - 4} ${top - 6} ${R + 4} ${top - 6} ${R + 1.5} ${CY - 3} C ${R - 3} ${top + 8} ${L + 3} ${top + 8} ${L - 1.5} ${CY - 3} Z`} fill={c} />
          {Array.from({ length: 6 }, (_, i) => (
            <ellipse key={i} cx={L - 1 + (i % 2 ? 2 : 0)} cy={CY - 2 + i * 6.5} rx="4.6" ry="4" fill={i % 2 ? shade(c, 18) : c} />
          ))}
          <path d={`M ${L} ${CY + 36} l -2 6 M ${L} ${CY + 36} l 2 6`} stroke={c} strokeWidth="1.6" />
          {sheen}
        </g>
      );
    case 'curly':
      return (
        <g fill={c}>
          {Array.from({ length: 9 }, (_, i) => {
            const t = i / 8;
            return <circle key={i} cx={L + 1 + t * (2 * g.w - 2)} cy={top + 6 - Math.sin(t * Math.PI) * 5} r={6.2} />;
          })}
        </g>
      );
    case 'afro':
      return <path d={`M ${L - 2} ${CY - 4} C ${L - 3} ${top - 2} ${R + 3} ${top - 2} ${R + 2} ${CY - 4} C ${R - 3} ${top + 9} ${L + 3} ${top + 9} ${L - 2} ${CY - 4} Z`} fill={c} />;
    case 'locs':
      return (
        <g>
          <path d={`M ${L - 2} ${CY - 2} C ${L - 4} ${top - 6} ${R + 4} ${top - 6} ${R + 2} ${CY - 2} C ${R - 4} ${top + 9} ${L + 4} ${top + 9} ${L - 2} ${CY - 2} Z`} fill={c} />
          {[-12, -4, 4, 12].map((dx) => (
            <path key={dx} d={`M ${CX + dx} ${top + 2} q ${dx > 0 ? 3 : -3} 8 ${dx > 0 ? 5 : -5} 14`} stroke={shade(c, 25)} strokeWidth="2.4" fill="none" strokeLinecap="round" />
          ))}
        </g>
      );
    default:
      void id;
      return null;
  }
}

// ---------------------------------------------------------------- face

function Features({ a, g }: { a: AvatarDef; g: FaceGeo }) {
  const eyeY = CY - 3;
  const dx = 8.6;
  const browY = eyeY - 7.5;
  const mouthY = CY + g.h * 0.5;
  const e = a.expression;
  const hair = a.hairColor === '#000' ? '#1a1410' : a.hairColor;
  const browColor = a.age === 'older' ? shade(hair, 20) : shade(hair, -10);
  const brow = (side: -1 | 1) => {
    const x0 = CX + side * 4;
    const x1 = CX + side * 13.5;
    let inner = browY;
    let outer = browY - 0.6;
    if (e === 'stern') {
      inner = browY + 2.2;
      outer = browY - 1;
    } else if (e === 'worried') {
      inner = browY - 2.2;
      outer = browY + 1;
    } else if (e === 'wary') {
      inner = browY + 1.2;
      outer = browY + 0.4;
    } else if (e === 'smirk' && side === 1) {
      inner = browY - 1.5;
      outer = browY - 2.4;
    } else if (e === 'warm') {
      inner = browY - 0.6;
      outer = browY - 0.2;
    }
    const peak = (inner + outer) / 2 - (e === 'warm' ? 1.4 : 0.8);
    return <path d={`M ${x0} ${inner} Q ${(x0 + x1) / 2} ${peak} ${x1} ${outer}`} stroke={browColor} strokeWidth={a.age === 'older' ? 2.3 : 2.1} strokeLinecap="round" fill="none" />;
  };
  const eye = (side: -1 | 1) => {
    const x = CX + side * dx;
    const lid = e === 'wary' || e === 'stern' ? 1.6 : e === 'warm' ? 0.8 : 0;
    return (
      <g>
        <ellipse cx={x} cy={eyeY} rx="4.3" ry="2.6" fill="#f1ebe1" />
        <circle cx={x + 0.3} cy={eyeY + 0.2} r="2.1" fill={a.eyes} />
        <circle cx={x + 0.3} cy={eyeY + 0.2} r="1.05" fill="#0d0907" />
        <circle cx={x - 0.6} cy={eyeY - 0.7} r="0.62" fill="#fff" opacity="0.95" />
        {/* upper lid */}
        <path d={`M ${x - 4.6} ${eyeY - 0.4 + lid * 0.3} Q ${x} ${eyeY - 3.4 + lid} ${x + 4.6} ${eyeY - 0.4 + lid * 0.3} L ${x + 4.6} ${eyeY - 4} L ${x - 4.6} ${eyeY - 4} Z`} fill={a.skin} />
        <path d={`M ${x - 4.6} ${eyeY - 0.2 + lid * 0.3} Q ${x} ${eyeY - 3.2 + lid} ${x + 4.6} ${eyeY - 0.2 + lid * 0.3}`} stroke="#2a1a12" strokeWidth="1.1" fill="none" strokeLinecap="round" />
        {e === 'warm' && <path d={`M ${x - 3.6} ${eyeY + 2.4} Q ${x} ${eyeY + 1.2} ${x + 3.6} ${eyeY + 2.4}`} stroke={a.skinShadow} strokeWidth="0.9" fill="none" />}
        {a.age === 'older' && <path d={`M ${x + side * 5} ${eyeY - 0.5} l ${side * 2.4} -1.2 M ${x + side * 5} ${eyeY + 0.8} l ${side * 2.6} 0.6`} stroke={a.skinShadow} strokeWidth="0.6" />}
        <path d={`M ${x - 3.4} ${eyeY + 3.4} Q ${x} ${eyeY + 4.4} ${x + 3.4} ${eyeY + 3.4}`} stroke={a.skinShadow} strokeWidth="0.7" fill="none" opacity="0.7" />
      </g>
    );
  };
  let mouth: string;
  switch (e) {
    case 'warm':
      mouth = `M ${CX - 6.5} ${mouthY - 1} Q ${CX} ${mouthY + 4.2} ${CX + 6.5} ${mouthY - 1}`;
      break;
    case 'smirk':
      mouth = `M ${CX - 5.5} ${mouthY + 0.6} Q ${CX + 1} ${mouthY + 1.6} ${CX + 6.5} ${mouthY - 2}`;
      break;
    case 'stern':
      mouth = `M ${CX - 6} ${mouthY + 1} Q ${CX} ${mouthY - 0.6} ${CX + 6} ${mouthY + 1}`;
      break;
    case 'worried':
      mouth = `M ${CX - 5} ${mouthY + 0.8} Q ${CX - 2} ${mouthY - 0.6} ${CX} ${mouthY + 0.4} Q ${CX + 2} ${mouthY + 1.2} ${CX + 5} ${mouthY}`;
      break;
    case 'wary':
      mouth = `M ${CX - 5} ${mouthY} L ${CX + 5} ${mouthY + 0.3}`;
      break;
    default:
      mouth = `M ${CX - 5.5} ${mouthY} Q ${CX} ${mouthY + 1.4} ${CX + 5.5} ${mouthY}`;
  }
  const lip = shade(a.skinShadow, -14);
  return (
    <g>
      {eye(-1)}
      {eye(1)}
      {brow(-1)}
      {brow(1)}
      {/* nose: shadow plane + nostril hint */}
      <path d={`M ${CX + 1} ${eyeY + 2} Q ${CX + 3.2} ${eyeY + 10} ${CX + 3.6} ${eyeY + 13} Q ${CX + 1} ${eyeY + 15.2} ${CX - 2.4} ${eyeY + 14}`} stroke={a.skinShadow} strokeWidth="1.3" fill="none" strokeLinecap="round" />
      <ellipse cx={CX - 3} cy={eyeY + 12.6} rx="2.6" ry="1.4" fill="#ffd9a8" opacity="0.18" />
      {/* lips */}
      <path d={mouth} stroke={lip} strokeWidth="1.8" fill="none" strokeLinecap="round" />
      <path d={`M ${CX - 3} ${mouthY + 3.2} Q ${CX} ${mouthY + 4.4} ${CX + 3} ${mouthY + 3.2}`} stroke={a.skinShadow} strokeWidth="0.9" fill="none" opacity="0.6" />
      {/* cheeks */}
      <ellipse cx={CX - 12} cy={mouthY - 5} rx="4.5" ry="2.6" fill="#e0705a" opacity={e === 'warm' ? 0.2 : 0.1} />
      <ellipse cx={CX + 12} cy={mouthY - 5} rx="4.5" ry="2.6" fill="#e0705a" opacity={e === 'warm' ? 0.14 : 0.06} />
      {a.age === 'older' && (
        <g stroke={a.skinShadow} strokeWidth="0.7" fill="none" opacity="0.8">
          <path d={`M ${CX - 8} ${browY - 5} Q ${CX} ${browY - 6.2} ${CX + 8} ${browY - 5}`} />
          <path d={`M ${CX - 6} ${browY - 8} Q ${CX} ${browY - 9} ${CX + 6} ${browY - 8}`} />
          <path d={`M ${CX - 7.5} ${mouthY - 6} Q ${CX - 9.5} ${mouthY - 1} ${CX - 7.5} ${mouthY + 2}`} />
          <path d={`M ${CX + 7.5} ${mouthY - 6} Q ${CX + 9.5} ${mouthY - 1} ${CX + 7.5} ${mouthY + 2}`} />
        </g>
      )}
    </g>
  );
}

function FacialHair({ a, g, id }: { a: AvatarDef; g: FaceGeo; id: string }) {
  const c = a.hairColor === '#000' ? '#15100c' : a.hairColor;
  const mouthY = CY + g.h * 0.5;
  const bottom = CY + g.h;
  if (a.facial === 'none') return null;
  const beard = `M ${CX - g.w + 0.5} ${CY + 1} C ${CX - g.w} ${CY + g.h * 0.55} ${CX - g.jaw + 1} ${bottom - 1} ${CX} ${bottom + 3.5} C ${CX + g.jaw - 1} ${bottom - 1} ${CX + g.w} ${CY + g.h * 0.55} ${CX + g.w - 0.5} ${CY + 1} C ${CX + g.w - 4} ${CY + 12} ${CX + 9} ${mouthY - 3} ${CX} ${mouthY - 3.5} C ${CX - 9} ${mouthY - 3} ${CX - g.w + 4} ${CY + 12} ${CX - g.w + 0.5} ${CY + 1} Z`;
  const mustache = `M ${CX - 8} ${mouthY - 0.8} C ${CX - 6} ${mouthY - 5} ${CX - 1} ${mouthY - 4.5} ${CX} ${mouthY - 3} C ${CX + 1} ${mouthY - 4.5} ${CX + 6} ${mouthY - 5} ${CX + 8} ${mouthY - 0.8} C ${CX + 4} ${mouthY - 2} ${CX - 4} ${mouthY - 2} ${CX - 8} ${mouthY - 0.8} Z`;
  if (a.facial === 'stubble') return <path d={beard} fill={`url(#${id}-stubble)`} opacity="0.75" />;
  if (a.facial === 'mustache') return <path d={mustache} fill={c} />;
  if (a.facial === 'goatee')
    return (
      <g fill={c}>
        <path d={mustache} />
        <path d={`M ${CX - 5} ${mouthY + 3} Q ${CX} ${mouthY + 2} ${CX + 5} ${mouthY + 3} Q ${CX + 4} ${bottom + 1} ${CX} ${bottom + 2.5} Q ${CX - 4} ${bottom + 1} ${CX - 5} ${mouthY + 3} Z`} />
      </g>
    );
  return (
    <g>
      <path d={beard} fill={c} />
      <path d={mustache} fill={shade(c, -8)} />
      <path d={`M ${CX - 5} ${mouthY + 1.2} Q ${CX} ${mouthY + 2.6} ${CX + 5} ${mouthY + 1.2}`} stroke={shade(a.skinShadow, -20)} strokeWidth="1.6" fill="none" strokeLinecap="round" />
      <path d={`M ${CX - 10} ${bottom - 6} q 4 4 10 5`} stroke="#fff" strokeOpacity="0.1" strokeWidth="1.2" fill="none" />
    </g>
  );
}

function Accessory({ a, g }: { a: AvatarDef; g: FaceGeo }) {
  const c = a.accessoryColor;
  const eyeY = CY - 3;
  const top = CY - g.h;
  const L = CX - g.w;
  const R = CX + g.w;
  switch (a.accessory) {
    case 'glasses':
      return (
        <g stroke={c} strokeWidth="1.4" fill="#cfe4ff" fillOpacity="0.08">
          <rect x={CX - 14.5} y={eyeY - 4.5} width="11.5" height="8.5" rx="2.2" />
          <rect x={CX + 3} y={eyeY - 4.5} width="11.5" height="8.5" rx="2.2" />
          <path d={`M ${CX - 3} ${eyeY - 1} Q ${CX} ${eyeY - 2.5} ${CX + 3} ${eyeY - 1}`} fill="none" />
          <path d={`M ${CX - 14.5} ${eyeY - 2} L ${L} ${eyeY - 3}`} />
          <path d={`M ${CX + 14.5} ${eyeY - 2} L ${R} ${eyeY - 3}`} />
          <path d={`M ${CX - 12} ${eyeY - 3} l 3 2`} stroke="#fff" strokeOpacity="0.5" strokeWidth="0.8" />
        </g>
      );
    case 'round_glasses':
      return (
        <g stroke={c} strokeWidth="1.3" fill="#cfe4ff" fillOpacity="0.08">
          <circle cx={CX - 8.6} cy={eyeY} r="5.6" />
          <circle cx={CX + 8.6} cy={eyeY} r="5.6" />
          <path d={`M ${CX - 3} ${eyeY - 1} Q ${CX} ${eyeY - 3} ${CX + 3} ${eyeY - 1}`} fill="none" />
          <path d={`M ${CX - 14.2} ${eyeY - 1} L ${L} ${eyeY - 2.5} M ${CX + 14.2} ${eyeY - 1} L ${R} ${eyeY - 2.5}`} />
        </g>
      );
    case 'beanie':
      return (
        <g>
          <path d={`M ${L - 3} ${top + 12} C ${L - 4} ${top - 14} ${R + 4} ${top - 14} ${R + 3} ${top + 12} Z`} fill={c} />
          <rect x={L - 4} y={top + 8} width={2 * g.w + 8} height="8" rx="3" fill={shade(c, -18)} />
          {Array.from({ length: 9 }, (_, i) => (
            <path key={i} d={`M ${L - 1 + i * ((2 * g.w + 2) / 8)} ${top + 9} l 0 6`} stroke={shade(c, -40)} strokeWidth="0.8" />
          ))}
          <circle cx={CX} cy={top - 9} r="4" fill={shade(c, 25)} />
        </g>
      );
    case 'cap':
      return (
        <g>
          <path d={`M ${L - 2} ${top + 9} C ${L - 2} ${top - 10} ${R + 2} ${top - 10} ${R + 2} ${top + 9} Z`} fill={c} />
          <path d={`M ${L - 2} ${top + 9} Q ${CX - 18} ${top + 15} ${CX - 30} ${top + 12} Q ${CX - 20} ${top + 6} ${L} ${top + 6} Z`} fill={shade(c, -25)} />
          <circle cx={CX} cy={top - 4} r="1.6" fill={shade(c, -35)} />
          <path d={`M ${CX + 4} ${top - 4} Q ${CX + 12} ${top - 2} ${R} ${top + 6}`} stroke="#fff" strokeOpacity="0.15" strokeWidth="1.4" fill="none" />
        </g>
      );
    case 'headband':
      return <path d={`M ${L - 1} ${top + 12} C ${L} ${top + 2} ${R} ${top + 2} ${R + 1} ${top + 12} L ${R + 1} ${top + 16} C ${R} ${top + 7} ${L} ${top + 7} ${L - 1} ${top + 16} Z`} fill={c} />;
    case 'bandana':
      return (
        <g fill={c}>
          <path d={`M ${L - 2} ${top + 12} C ${L} ${top - 2} ${R} ${top - 2} ${R + 2} ${top + 12} C ${R} ${top + 7} ${L} ${top + 7} ${L - 2} ${top + 12} Z`} />
          <path d={`M ${R} ${top + 9} l 7 -2 l -2 6 z M ${R} ${top + 10} l 6 6 l -5 1 z`} />
          {[0.25, 0.5, 0.75].map((t) => (
            <circle key={t} cx={L + t * 2 * g.w} cy={top + 6.5} r="0.9" fill="#fff" opacity="0.6" />
          ))}
        </g>
      );
    case 'hood':
      return <path d={`M ${L - 9} ${CY + 24} C ${L - 14} ${top - 14} ${R + 14} ${top - 14} ${R + 9} ${CY + 24} L ${R + 3} ${CY + 18} C ${R + 6} ${top - 2} ${L - 6} ${top - 2} ${L - 3} ${CY + 18} Z`} fill={c} />;
    case 'earrings':
      return (
        <g fill={c}>
          <circle cx={L - 1} cy={CY + 7} r="1.6" />
          <circle cx={R + 1} cy={CY + 7} r="1.6" />
          <circle cx={L - 1} cy={CY + 11} r="2.2" fill="none" stroke={c} strokeWidth="1" />
          <circle cx={R + 1} cy={CY + 11} r="2.2" fill="none" stroke={c} strokeWidth="1" />
        </g>
      );
    case 'scarf':
      return (
        <g>
          <path d={`M ${CX - 20} 84 C ${CX - 10} 94 ${CX + 10} 94 ${CX + 20} 84 L ${CX + 21} 91 C ${CX + 10} 100 ${CX - 10} 100 ${CX - 21} 91 Z`} fill={c} />
          <path d={`M ${CX + 8} 94 L ${CX + 13} 118 L ${CX + 4} 118 L ${CX + 2} 96 Z`} fill={shade(c, -15)} />
          {[0, 1, 2].map((i) => (
            <path key={i} d={`M ${CX - 16 + i * 6} 88 l 1 6`} stroke={shade(c, -30)} strokeWidth="0.8" />
          ))}
        </g>
      );
    default:
      return null;
  }
}

export interface PortraitProps {
  avatar: string;
  size?: number;
  removed?: boolean;
  title?: string;
  className?: string;
  /** Use a plain, cheaper rendering (no painterly grain). */
  plain?: boolean;
}

function PortraitImpl({ avatar, size = 64, removed = false, title, className, plain = false }: PortraitProps) {
  const a = avatarById(avatar) ?? AVATARS[0]!;
  const rid = useId().replace(/:/g, '');
  const id = `pt${rid}`;
  const g = FACE[a.face];
  const face = facePath(g);
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 120 120"
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
      style={removed ? { filter: 'grayscale(1) brightness(0.55) contrast(0.9)' } : undefined}
    >
      <defs>
        <radialGradient id={`${id}-bg`} cx="32%" cy="78%" r="85%">
          <stop offset="0" stopColor="#5a3a1e" />
          <stop offset="0.45" stopColor="#1d2a2c" />
          <stop offset="1" stopColor="#0b1214" />
        </radialGradient>
        <linearGradient id={`${id}-shade`} x1="0" y1="0" x2="1" y2="0.3">
          <stop offset="0.35" stopColor={a.skinShadow} stopOpacity="0" />
          <stop offset="1" stopColor={a.skinShadow} stopOpacity="0.85" />
        </linearGradient>
        <radialGradient id={`${id}-warm`} cx="22%" cy="85%" r="70%">
          <stop offset="0" stopColor="#ffb46a" stopOpacity="0.38" />
          <stop offset="1" stopColor="#ffb46a" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${id}-moon`} x1="1" y1="0" x2="0.4" y2="0.6">
          <stop offset="0" stopColor="#9fd1ff" stopOpacity="0.22" />
          <stop offset="0.5" stopColor="#9fd1ff" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={`${id}-bodyshade`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0.4" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.45" />
        </linearGradient>
        <pattern id={`${id}-plaid`} width="10" height="10" patternUnits="userSpaceOnUse">
          <rect width="10" height="10" fill="none" />
          <path d="M0 3h10M0 7h10" stroke="#000" strokeOpacity="0.5" strokeWidth="1.4" />
          <path d="M3 0v10M7 0v10" stroke="#000" strokeOpacity="0.35" strokeWidth="1.4" />
          <path d="M0 5h10M5 0v10" stroke="#fff" strokeOpacity="0.18" strokeWidth="0.6" />
        </pattern>
        <pattern id={`${id}-knit`} width="4" height="6" patternUnits="userSpaceOnUse">
          <path d="M0 0 L2 3 L4 0 M0 3 L2 6 L4 3" stroke="#000" strokeOpacity="0.5" strokeWidth="0.6" fill="none" />
        </pattern>
        <pattern id={`${id}-stubble`} width="2.2" height="2.2" patternUnits="userSpaceOnUse">
          <circle cx="1.1" cy="1.1" r="0.45" fill={a.hairColor === '#000' ? '#15100c' : a.hairColor} />
        </pattern>
        <clipPath id={`${id}-clip`}>
          <circle cx="60" cy="60" r="60" />
        </clipPath>
        {!plain && (
          <filter id={`${id}-grain`} x="0" y="0" width="100%" height="100%">
            <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="3" result="n" />
            <feColorMatrix type="saturate" values="0" />
            <feComponentTransfer>
              <feFuncA type="table" tableValues="0 0.09" />
            </feComponentTransfer>
          </filter>
        )}
      </defs>
      {title && <title>{title}</title>}
      <g clipPath={`url(#${id}-clip)`}>
        <rect width="120" height="120" fill={`url(#${id}-bg)`} />
        <circle cx="96" cy="22" r="26" fill="#9fd1ff" opacity="0.05" />
        <HairBack a={a} g={g} />
        <Body a={a} id={id} />
        {a.accessory === 'scarf' && <Accessory a={a} g={g} />}
        {/* ears */}
        <ellipse cx={CX - g.w - 0.5} cy={CY + 1} rx="3.4" ry="5.6" fill={a.skin} />
        <ellipse cx={CX + g.w + 0.5} cy={CY + 1} rx="3.4" ry="5.6" fill={a.skinShadow} />
        <path d={face} fill={a.skin} />
        <path d={face} fill={`url(#${id}-shade)`} />
        <path d={face} fill={`url(#${id}-warm)`} />
        <path d={face} fill={`url(#${id}-moon)`} />
        <path d={face} fill="none" stroke="#ffb45e" strokeOpacity="0.22" strokeWidth="1.2" strokeDasharray="0 46 60 200" />
        <FacialHair a={a} g={g} id={id} />
        <Features a={a} g={g} />
        {a.accessory !== 'hood' && a.accessory !== 'scarf' && a.accessory !== 'beanie' && a.accessory !== 'cap' && <HairFront a={a} g={g} id={id} />}
        {(a.accessory === 'beanie' || a.accessory === 'cap') && <HairFront a={{ ...a, hair: a.hair === 'bun' ? 'short' : a.hair }} g={g} id={id} />}
        {a.accessory === 'hood' && <HairFront a={a} g={g} id={id} />}
        {a.accessory !== 'scarf' && <Accessory a={a} g={g} />}
        {!plain && <rect width="120" height="120" filter={`url(#${id}-grain)`} />}
        <circle cx="60" cy="60" r="59" fill="none" stroke="#000" strokeOpacity="0.4" strokeWidth="2" />
      </g>
    </svg>
  );
}

export const Portrait = memo(PortraitImpl);
