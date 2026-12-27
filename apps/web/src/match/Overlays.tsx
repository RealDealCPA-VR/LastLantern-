import { useEffect, useRef, useState } from 'react';
import { ROLES } from '@lastlantern/content';
import { useStore } from '../store';
import { act, game } from '../net/client';
import { FactionBadge, Icon, RoleEmblem } from '../art/Emblems';
import { Portrait } from '../art/Portrait';
import { Button } from '../ui/primitives';
import { nameMap, phaseTitle } from '../lib/match';
import { lastNight } from './hooks';
import { audio } from '../audio/engine';

/** The secret role card. Flips over on first reveal. */
export function RoleCard({ onClose, reveal = false }: { onClose: () => void; reveal?: boolean }) {
  const m = useStore((s) => s.match)!;
  const me = m.me!;
  const def = ROLES[me.role];
  const players = nameMap(m);
  const [flipped, setFlipped] = useState(!reveal);
  const btn = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!reveal) return;
    const t = setTimeout(() => {
      setFlipped(true);
      audio.cue('reveal');
    }, 650);
    return () => clearTimeout(t);
  }, [reveal]);
  useEffect(() => {
    if (flipped) btn.current?.focus();
  }, [flipped]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="overlay role-overlay" role="dialog" aria-modal="true" aria-label="Your role card" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`role-card-3d ${flipped ? 'flipped' : ''}`}>
        <div className="role-card-face back" aria-hidden={flipped}>
          <div className="card-back-mark">
            <Icon name="candle" size={56} />
          </div>
          <span>Blackpine Retreat</span>
        </div>
        <div className={`role-card-face front role-${me.role}`} aria-hidden={!flipped}>
          <div className="card-eyebrow">For your eyes only</div>
          <RoleEmblem role={me.role} size={120} title={def.name} />
          <h2 className="card-title">{def.name}</h2>
          <div className="card-faction">
            <FactionBadge faction={def.faction} size={16} /> {def.faction === 'veil' ? 'The Veil' : 'The Guests'}
          </div>
          <p className="card-tagline">{def.tagline}</p>
          <dl className="card-rules">
            <dt>Goal</dt>
            <dd>{def.objective}</dd>
            <dt>Ability</dt>
            <dd>{def.ability}</dd>
          </dl>
          {me.teammates.length > 0 && (
            <div className="card-mates">
              <span>Your fellow agents:</span>
              {me.teammates.map((id) => {
                const p = players.get(id);
                return p ? (
                  <span key={id} className="mate">
                    <Portrait avatar={p.avatar} size={30} plain /> {p.name}
                  </span>
                ) : null;
              })}
            </div>
          )}
          <button ref={btn} type="button" className={`btn btn-${me.role === 'veil' ? 'veil' : 'primary'} btn-md card-ok`} onClick={onClose} tabIndex={flipped ? 0 : -1}>
            I understand
          </button>
        </div>
      </div>
    </div>
  );
}

/** Plays the role card automatically once per match. */
export function RoleReveal() {
  const m = useStore((s) => s.match)!;
  const seen = useStore((s) => s.revealSeenFor);
  const set = useStore((s) => s.set);
  if (!m.me || seen === m.matchId || m.outcome) return null;
  if (m.phase.kind !== 'role_reveal' && m.phase.kind !== 'intro') return null;
  return (
    <RoleCard
      reveal
      onClose={() => {
        set({ revealSeenFor: m.matchId });
        if (m.phase.kind === 'role_reveal' && !m.me?.ready) void game('phase.ready', { ready: true }, { quiet: true });
      }}
    />
  );
}

/** A cinematic title card on every phase change. */
export function PhaseBanner() {
  const m = useStore((s) => s.match)!;
  const events = useStore((s) => s.events);
  const [shown, setShown] = useState<{ id: number; title: string; sub: string | null; removed: { name: string; avatar: string; role: string | null } | null } | null>(null);
  const lastId = useRef(m.phase.id);
  useEffect(() => {
    if (m.phase.id === lastId.current) return;
    lastId.current = m.phase.id;
    const k = m.phase.kind;
    if (k === 'role_reveal' || k === 'ballot_result' || k === 'game_over') return;
    let sub: string | null = null;
    let removed = null;
    if (k === 'dawn') {
      const n = lastNight(events, m.phase.round);
      sub = n?.data.narration ?? null;
      const p = n?.data.removed ? m.players.find((x) => x.id === n.data.removed) : null;
      if (p) removed = { name: p.name, avatar: p.avatar, role: n?.data.role ? ROLES[n.data.role].name : null };
    } else {
      for (let i = events.length - 1; i >= 0; i--) {
        const e = events[i]!;
        if (e.type === 'phase.changed') {
          sub = e.data.narration;
          break;
        }
      }
    }
    setShown({ id: m.phase.id, title: phaseTitle(k, m.phase.round), sub, removed });
    const t = setTimeout(() => setShown((s) => (s?.id === m.phase.id ? null : s)), removed ? 4200 : 2800);
    return () => clearTimeout(t);
  }, [m.phase.id, m.phase.kind, m.phase.round, m.players, events]);
  if (!shown) return null;
  return (
    <div className={`phase-banner kind-${m.phase.kind}`} onClick={() => setShown(null)} aria-hidden="true">
      <div className="banner-inner">
        {shown.removed && <Portrait avatar={shown.removed.avatar} size={96} removed />}
        <h2>{shown.title}</h2>
        {shown.removed && (
          <p className="banner-removed">
            {shown.removed.name} is gone{shown.removed.role ? ` — ${shown.removed.role}` : ''}
          </p>
        )}
        {shown.sub && <p>{shown.sub}</p>}
      </div>
    </div>
  );
}

/** Host-only prompt: let a disclosed bot keep a disconnected player's seat warm. */
export function TakeoverOffers() {
  const room = useStore((s) => s.room);
  if (!room || room.youId !== room.hostId || room.takeoverOffers.length === 0) return null;
  return (
    <div className="takeover-stack" role="region" aria-label="Disconnected players">
      {room.takeoverOffers.map((o) => (
        <div key={o.playerId} className="takeover panel">
          <Icon name="offline" />
          <p>
            <strong>{o.name}</strong> lost connection. Let a disclosed bot play their seat until they return?
          </p>
          <div className="row-gap">
            <Button size="sm" variant="primary" onClick={() => void act('room.takeover', { playerId: o.playerId, allow: true })}>
              Allow bot
            </Button>
            <Button size="sm" variant="ghost" onClick={() => void act('room.takeover', { playerId: o.playerId, allow: false })}>
              Keep waiting
            </Button>
          </div>
        </div>
      ))}
    </div>
  );
}

/** Recent room notices (joins, reconnects, takeovers) as a quiet ticker. */
export function NoticeTicker() {
  const notices = useStore((s) => s.notices);
  const [visible, setVisible] = useState<number[]>([]);
  const seen = useRef(new Set<number>(notices.map((n) => n.id)));
  useEffect(() => {
    const fresh = notices.filter((n) => !seen.current.has(n.id));
    if (!fresh.length) return;
    for (const n of fresh) seen.current.add(n.id);
    setVisible((v) => [...v, ...fresh.map((n) => n.id)].slice(-3));
    const t = setTimeout(() => setVisible((v) => v.filter((id) => !fresh.some((f) => f.id === id))), 6000);
    return () => clearTimeout(t);
  }, [notices]);
  const show = notices.filter((n) => visible.includes(n.id));
  if (!show.length) return null;
  return (
    <div className="notice-ticker" role="status">
      {show.map((n) => (
        <div key={n.id} className="notice">
          {n.text}
        </div>
      ))}
    </div>
  );
}
