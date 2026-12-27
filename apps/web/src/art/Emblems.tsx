import { useId } from 'react';
import type { Faction, RoleId } from '@lastlantern/content';

/** Original role emblems: Lantern (Guest), Veiled Eye (Veil), Barred Door (Warden), Watching Compass (Drifter). */

const PALETTE: Record<RoleId, { a: string; b: string; glow: string }> = {
  guest: { a: '#f2c879', b: '#b9792c', glow: '#ffcf7a' },
  veil: { a: '#e26a73', b: '#7a1f33', glow: '#ff5f6d' },
  warden: { a: '#9fd6c3', b: '#2f6f62', glow: '#7ff0cf' },
  drifter: { a: '#b8c6ff', b: '#4553a3', glow: '#9fb1ff' },
};

export function RoleEmblem({ role, size = 96, title }: { role: RoleId; size?: number; title?: string }) {
  const id = `em${useId().replace(/:/g, '')}`;
  const p = PALETTE[role];
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" role="img" aria-label={title ?? role}>
      <defs>
        <radialGradient id={`${id}-glow`} cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor={p.glow} stopOpacity="0.45" />
          <stop offset="1" stopColor={p.glow} stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${id}-metal`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={p.a} />
          <stop offset="1" stopColor={p.b} />
        </linearGradient>
      </defs>
      <circle cx="50" cy="50" r="48" fill={`url(#${id}-glow)`} />
      <circle cx="50" cy="50" r="40" fill="#0c1316" stroke={`url(#${id}-metal)`} strokeWidth="2.5" />
      <circle cx="50" cy="50" r="35" fill="none" stroke={p.a} strokeOpacity="0.25" strokeWidth="0.8" strokeDasharray="2 3" />
      {role === 'guest' && (
        <g>
          <path d="M42 22h16l-2 5H44z" fill={`url(#${id}-metal)`} />
          <path d="M46 18a4 4 0 0 1 8 0" stroke={p.a} strokeWidth="2" fill="none" />
          <path d="M38 28h24l-2 34a5 5 0 0 1-5 4H45a5 5 0 0 1-5-4z" fill="#1a1308" stroke={`url(#${id}-metal)`} strokeWidth="2.5" />
          <path d="M50 37c6 7 7 13 0 21-7-8-6-14 0-21z" fill="#ffd27a" />
          <path d="M50 45c2.5 3 3 6 0 9-3-3-2.5-6 0-9z" fill="#fff4d6" />
          <path d="M40 46h20M40 55h20" stroke={p.b} strokeWidth="1" opacity="0.6" />
          <path d="M44 70h12l2 5H42z" fill={`url(#${id}-metal)`} />
        </g>
      )}
      {role === 'veil' && (
        <g>
          <path d="M24 50c8-12 18-18 26-18s18 6 26 18c-8 12-18 18-26 18S32 62 24 50z" fill="#14080b" stroke={`url(#${id}-metal)`} strokeWidth="2.5" />
          <circle cx="50" cy="50" r="9" fill={p.a} />
          <circle cx="50" cy="50" r="4" fill="#14080b" />
          <circle cx="47.5" cy="47.5" r="1.6" fill="#fff" opacity="0.8" />
          <path d="M22 38c10 4 18 3 28-4 10 7 18 8 28 4l-4 10c-8 1-16-2-24-8-8 6-16 9-24 8z" fill={p.b} opacity="0.95" />
          <path d="M30 60c6 10 13 14 20 22M70 60c-6 10-13 14-20 22M50 68v14" stroke={p.a} strokeWidth="1" opacity="0.6" />
        </g>
      )}
      {role === 'warden' && (
        <g>
          <path d="M30 44L50 26l20 18" fill="none" stroke={`url(#${id}-metal)`} strokeWidth="3" strokeLinejoin="round" />
          <rect x="35" y="44" width="30" height="30" rx="2" fill="#0f1a17" stroke={`url(#${id}-metal)`} strokeWidth="2.5" />
          <path d="M33 56h34" stroke={p.a} strokeWidth="4" strokeLinecap="round" />
          <circle cx="58" cy="64" r="1.8" fill={p.a} />
          <g transform="rotate(-35 50 50)">
            <circle cx="50" cy="30" r="5" fill="none" stroke={p.glow} strokeWidth="2" opacity="0.9" />
          </g>
        </g>
      )}
      {role === 'drifter' && (
        <g>
          <path d="M50 14v14M50 72v14M14 50h14M72 50h14" stroke={p.a} strokeWidth="1.5" />
          <path d="M50 20l4 26-4 4-4-4z" fill={`url(#${id}-metal)`} />
          <path d="M50 80l-4-26 4-4 4 4z" fill={p.b} />
          <path d="M28 50c6-8 14-12 22-12s16 4 22 12c-6 8-14 12-22 12s-16-4-22-12z" fill="none" stroke={p.a} strokeWidth="2" />
          <circle cx="50" cy="50" r="6" fill={p.glow} />
          <circle cx="50" cy="50" r="2.6" fill="#0c1316" />
          <path d="M66 30a12 12 0 1 0 6 18 10 10 0 1 1-6-18z" fill={p.a} opacity="0.75" />
        </g>
      )}
    </svg>
  );
}

export function FactionBadge({ faction, size = 18 }: { faction: Faction; size?: number }) {
  return faction === 'veil' ? (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M3 9c4 2 6 1.5 9-1.5 3 3 5 3.5 9 1.5l-2 4c-3 .5-5-.5-7-2.5-2 2-4 3-7 2.5z" fill="#e26a73" />
      <circle cx="12" cy="15" r="3" fill="#e26a73" />
    </svg>
  ) : (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M8 6h8l-1 2H9z" fill="#f2c879" />
      <path d="M7.5 8h9l-1 10a2 2 0 0 1-2 2h-3a2 2 0 0 1-2-2z" fill="none" stroke="#f2c879" strokeWidth="1.6" />
      <path d="M12 11c2 2.4 2.4 4 0 6.4-2.4-2.4-2-4 0-6.4z" fill="#ffd27a" />
    </svg>
  );
}

export function TitleMark({ compact = false }: { compact?: boolean }) {
  const id = `tm${useId().replace(/:/g, '')}`;
  return (
    <div className={`title-mark ${compact ? 'compact' : ''}`}>
      <svg className="title-lantern" viewBox="0 0 64 80" aria-hidden="true">
        <defs>
          <radialGradient id={`${id}-g`} cx="50%" cy="58%" r="55%">
            <stop offset="0" stopColor="#ffe6a8" />
            <stop offset="0.35" stopColor="#f6a33c" stopOpacity="0.8" />
            <stop offset="1" stopColor="#f6a33c" stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle cx="32" cy="46" r="30" fill={`url(#${id}-g)`} className="title-glow" />
        <path d="M26 6a6 6 0 0 1 12 0" stroke="#d6a95c" strokeWidth="2.5" fill="none" />
        <path d="M22 12h20l-3 6H25z" fill="#d6a95c" />
        <path d="M19 18h26l-2 38a6 6 0 0 1-6 5H27a6 6 0 0 1-6-5z" fill="none" stroke="#d6a95c" strokeWidth="3" />
        <path className="title-flame" d="M32 28c7 8 8 15 0 24-8-9-7-16 0-24z" fill="#ffcf6e" />
        <path d="M32 38c3 3.5 3.4 7 0 10.5-3.4-3.5-3-7 0-10.5z" fill="#fff6dc" />
        <path d="M25 61h14l2 6H23z" fill="#d6a95c" />
      </svg>
      <div className="title-words">
        <span className="title-main">Last Lantern</span>
        {!compact && <span className="title-sub">Blackpine Retreat</span>}
      </div>
    </div>
  );
}

type IconName =
  | 'moon'
  | 'sun'
  | 'ballot'
  | 'eye'
  | 'shield'
  | 'bot'
  | 'offline'
  | 'note'
  | 'pin'
  | 'quote'
  | 'settings'
  | 'volume'
  | 'mute'
  | 'close'
  | 'check'
  | 'crown'
  | 'candle'
  | 'send'
  | 'copy'
  | 'users'
  | 'book'
  | 'flag'
  | 'radio'
  | 'door'
  | 'chat'
  | 'back'
  | 'play'
  | 'plus'
  | 'minus'
  | 'link';

const PATHS: Record<IconName, string> = {
  moon: 'M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z',
  sun: 'M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM12 1v3M12 20v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M1 12h3M20 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1',
  ballot: 'M4 10h16v10H4zM8 10V4h8v6M9 7h6M8 15h8',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  shield: 'M12 2l8 3v6c0 5-3.5 9-8 11-4.5-2-8-6-8-11V5z',
  bot: 'M6 8h12a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2zM12 4v4M9 13h.01M15 13h.01M9 16h6',
  offline: 'M2 2l20 20M8.5 16.5a5 5 0 0 1 7 0M5 12.5a10 10 0 0 1 5-2.7M19 12.5a10 10 0 0 0-2.4-1.7M2 8.8a15 15 0 0 1 4.2-2.7M22 8.8A15 15 0 0 0 11 5M12 20h.01',
  note: 'M4 4h12l4 4v12H4zM15 4v5h5M8 13h8M8 17h5',
  pin: 'M12 17v5M8 3h8l-1 6 3 4H6l3-4z',
  quote: 'M7 7h4v4c0 3-1.5 5-4 6M14 7h4v4c0 3-1.5 5-4 6',
  settings: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
  volume: 'M11 5L6 9H2v6h4l5 4zM15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14',
  mute: 'M11 5L6 9H2v6h4l5 4zM23 9l-6 6M17 9l6 6',
  close: 'M18 6L6 18M6 6l12 12',
  check: 'M20 6L9 17l-5-5',
  crown: 'M3 8l4 4 5-7 5 7 4-4-2 11H5z',
  candle: 'M9 10h6v11H9zM12 10V7M10.5 4.5c0 .9.7 1.5 1.5 1.5s1.5-.6 1.5-1.5S12 2 12 2s-1.5 1.6-1.5 2.5z',
  send: 'M22 2L11 13M22 2l-7 20-4-9-9-4z',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  users: 'M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM23 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8',
  book: 'M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5zM4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5',
  flag: 'M4 22V4M4 4h13l-2 4 2 4H4',
  radio: 'M4 9h16v12H4zM7 9l10-6M8 15a2 2 0 1 0 0 .01M14 13h3M14 17h3',
  door: 'M5 21V4a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v17M3 21h18M15 12h.01',
  chat: 'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z',
  back: 'M15 18l-6-6 6-6',
  play: 'M6 4l14 8-14 8z',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  link: 'M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7',
};

export function Icon({ name, size = 18, label, filled = false }: { name: IconName; size?: number; label?: string; filled?: boolean }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={label ? undefined : true}
      role={label ? 'img' : undefined}
      aria-label={label}
      className="icon"
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
