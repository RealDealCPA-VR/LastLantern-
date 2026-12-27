import { useMemo, useState } from 'react';
import type { ClientEvent, PlayerView } from '@lastlantern/protocol';
import { Portrait } from '../art/Portrait';
import { useNotebook } from '../lib/notebook';

/**
 * The corkboard: every public ballot drawn as red string from voter to target, between pinned
 * portraits. Only public information (revealed votes) is ever drawn here.
 */
export function EvidenceBoard({ players, ballots }: { players: PlayerView[]; ballots: ClientEvent<'ballot.resolved'>[] }) {
  const [day, setDay] = useState<number | 'all'>('all');
  const marks = useNotebook((s) => s.marks);
  const order = useMemo(() => [...players].sort((a, b) => a.seat - b.seat), [players]);
  const pos = useMemo(() => {
    const n = order.length;
    return new Map(order.map((p, i) => {
      const a = -Math.PI / 2 + (i / n) * Math.PI * 2;
      return [p.id, { x: 50 + Math.cos(a) * 38, y: 50 + Math.sin(a) * 38 }];
    }));
  }, [order]);

  const shown = day === 'all' ? ballots : ballots.filter((b) => b.round === day);
  const strings = shown.flatMap((b) =>
    b.data.votes
      .filter((v) => v.choice !== 'abstain')
      .map((v) => ({ key: `${b.id}-${v.voter}`, from: v.voter, to: v.choice, round: b.round, hit: b.data.removed === v.choice })),
  );
  // Several strings between the same pair bend apart so they stay readable.
  const pairCount = new Map<string, number>();

  return (
    <div className="evidence">
      <div className="segmented small-seg" role="radiogroup" aria-label="Which ballots to show">
        <button role="radio" aria-checked={day === 'all'} className={day === 'all' ? 'on' : ''} onClick={() => setDay('all')}>
          All days
        </button>
        {ballots.map((b) => (
          <button key={b.id} role="radio" aria-checked={day === b.round} className={day === b.round ? 'on' : ''} onClick={() => setDay(b.round)}>
            Day {b.round}
          </button>
        ))}
      </div>
      <div className="corkboard" role="img" aria-label={`Evidence board: ${strings.length} votes drawn as string between players.`}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <marker id="eb-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
              <path d="M0 0 L10 5 L0 10 z" fill="#d94b43" />
            </marker>
          </defs>
          {strings.map((s) => {
            const a = pos.get(s.from);
            const b = pos.get(s.to);
            if (!a || !b) return null;
            const pair = [s.from, s.to].sort().join('|');
            const k = pairCount.get(pair) ?? 0;
            pairCount.set(pair, k + 1);
            // Shorten the string so it ends at the pin, not under the portrait.
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const len = Math.hypot(dx, dy) || 1;
            const ux = dx / len;
            const uy = dy / len;
            const sx = a.x + ux * 7;
            const sy = a.y + uy * 7;
            const ex = b.x - ux * 7.5;
            const ey = b.y - uy * 7.5;
            const bend = 6 + k * 4;
            const cx = (sx + ex) / 2 - uy * bend;
            const cy = (sy + ey) / 2 + ux * bend;
            return (
              <path
                key={s.key}
                d={`M ${sx} ${sy} Q ${cx} ${cy} ${ex} ${ey}`}
                className={`string ${s.hit ? 'hit' : ''}`}
                markerEnd="url(#eb-arrow)"
                vectorEffect="non-scaling-stroke"
              />
            );
          })}
        </svg>
        {order.map((p) => {
          const at = pos.get(p.id)!;
          const received = strings.filter((s) => s.to === p.id).length;
          return (
            <div key={p.id} className={`eb-card ${p.alive ? '' : 'removed'} mark-${marks[p.id] ?? 'none'}`} style={{ left: `${at.x}%`, top: `${at.y}%` }}>
              <span className="eb-pin" aria-hidden="true" />
              <Portrait avatar={p.avatar} size={40} plain removed={!p.alive} />
              <span className="eb-name">
                {p.name}
                {received > 0 && <b> · {received}</b>}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
