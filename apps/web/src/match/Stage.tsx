import { useMemo } from 'react';
import { ROLES } from '@lastlantern/content';
import type { MatchStateView, PlayerView } from '@lastlantern/protocol';
import { useStore } from '../store';
import { Portrait } from '../art/Portrait';
import { FactionBadge, Icon, RoleEmblem } from '../art/Emblems';
import { useNotebook } from '../lib/notebook';
import { useNow } from '../ui/primitives';
import { ballotForRound, lastNight, useLastSpoke, useSelection } from './hooks';
import { withArticle } from '../lib/match';

/** The Council Circle: everyone seated around the hearth, with the phase's story in the middle. */
export function Stage() {
  const m = useStore((s) => s.match)!;
  const sel = useSelection();
  const spoke = useLastSpoke();
  const marks = useNotebook((s) => s.marks);
  const now = useNow(1000);
  const tally = useTallies(m);

  const seats = useMemo(() => {
    const sorted = [...m.players].sort((a, b) => a.seat - b.seat);
    const myIndex = Math.max(0, sorted.findIndex((p) => p.id === m.me?.id));
    const n = sorted.length;
    return sorted.map((p, i) => {
      // Put "me" at the bottom centre and walk clockwise.
      const a = Math.PI / 2 + ((i - myIndex) / n) * Math.PI * 2;
      return { p, x: 50 + Math.cos(a) * 43, y: 45 + Math.sin(a) * 36 };
    });
  }, [m.players, m.me?.id]);

  const teammates = new Set(m.me?.teammates ?? []);
  const veilVotes = m.me?.veilVotes ?? null;
  const proposals = new Map<string, string[]>();
  if (veilVotes) for (const [from, to] of Object.entries(veilVotes)) proposals.set(to, [...(proposals.get(to) ?? []), from]);

  return (
    <section className={`stage stage-${m.phase.kind} ${sel.mode ? 'selecting' : ''}`} aria-label="Council circle">
      <div className="circle-floor" aria-hidden="true" />
      <div className="stage-center">
        <CenterPiece m={m} />
      </div>
      <ul className="seats">
        {seats.map(({ p, x, y }) => {
          const eligible = sel.eligible.has(p.id);
          const chosen = sel.current === p.id;
          const speaking = (spoke.get(p.id) ?? 0) > now - 4000;
          const mark = marks[p.id] ?? 'none';
          const isMe = p.id === m.me?.id;
          const votes = tally.get(p.id);
          const label = [
            p.name,
            isMe ? '(you)' : '',
            p.isBot ? 'bot' : '',
            p.assisted ? 'assisted by a bot' : '',
            !p.alive ? `removed${p.role ? `, was ${ROLES[p.role].name}` : ''}` : '',
            teammates.has(p.id) ? 'Veil teammate' : '',
            chosen ? `your choice: ${sel.verb}` : eligible ? sel.verb : '',
            mark !== 'none' ? `notebook: ${mark}` : '',
          ]
            .filter(Boolean)
            .join(', ');
          return (
            <li key={p.id} className="seat-slot" style={{ left: `${x}%`, top: `${y}%` }}>
              <button
                className={`seat ${p.alive ? '' : 'removed'} ${eligible ? 'eligible' : ''} ${chosen ? 'chosen' : ''} ${speaking ? 'speaking' : ''} ${isMe ? 'me' : ''} mark-${mark} ${teammates.has(p.id) ? 'mate' : ''} ${sel.mode ? `mode-${sel.mode}` : ''}`}
                onClick={() => (eligible ? sel.choose(p.id) : useNotebook.getState().cycleMark(p.id))}
                aria-label={label}
                aria-pressed={eligible ? chosen : undefined}
                title={eligible ? `${sel.verb}: ${p.name}` : `${p.name} — click to change your private notebook mark`}
              >
                <span className="seat-portrait">
                  <Portrait avatar={p.avatar} size={64} removed={!p.alive} plain={m.players.length > 10} />
                  {!p.alive && p.role && (
                    <span className="seat-role">
                      <RoleEmblem role={p.role} size={26} title={ROLES[p.role].name} />
                    </span>
                  )}
                  {p.alive && teammates.has(p.id) && (
                    <span className="seat-mate" title="Veil teammate">
                      <FactionBadge faction="veil" size={14} />
                    </span>
                  )}
                  {(p.isBot || p.assisted) && (
                    <span className="seat-bot" title={p.assisted ? 'A disclosed bot is playing this seat' : 'Bot'}>
                      <Icon name="bot" size={11} />
                    </span>
                  )}
                  {!p.connected && !p.isBot && !p.assisted && p.alive && (
                    <span className="seat-off" title="Disconnected">
                      <Icon name="offline" size={11} />
                    </span>
                  )}
                  {chosen && (
                    <span className="seat-choice" aria-hidden="true">
                      <Icon name={sel.mode === 'shelter' ? 'shield' : sel.mode === 'observe' ? 'eye' : sel.mode === 'ballot' ? 'ballot' : 'moon'} size={14} />
                    </span>
                  )}
                  {proposals.get(p.id)?.length ? (
                    <span className="seat-proposals" title={`Veil proposals: ${proposals.get(p.id)!.length}`}>
                      {proposals.get(p.id)!.map((f) => (
                        <i key={f} />
                      ))}
                    </span>
                  ) : null}
                  {votes !== undefined && votes > 0 && <span className="seat-votes">{votes}</span>}
                </span>
                <span className="seat-name">{p.name}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function useTallies(m: MatchStateView): Map<string, number> {
  const events = useStore((s) => s.events);
  return useMemo(() => {
    if (m.phase.kind !== 'ballot_result') return new Map();
    const b = ballotForRound(events, m.phase.round);
    return new Map(Object.entries(b?.data.tally ?? {}));
  }, [events, m.phase.kind, m.phase.round]);
}

function CenterPiece({ m }: { m: MatchStateView }) {
  const events = useStore((s) => s.events);
  const byId = useMemo(() => new Map(m.players.map((p) => [p.id, p])), [m.players]);
  const k = m.phase.kind;

  if (k === 'ballot_result') {
    const b = ballotForRound(events, m.phase.round);
    if (!b) return <Hearth />;
    const removed = b.data.removed ? byId.get(b.data.removed) : null;
    return (
      <div className="center-card count">
        {removed ? <Portrait avatar={removed.avatar} size={72} removed /> : <Icon name="ballot" size={34} />}
        <h2>{removed ? `${removed.name} is sent away` : 'No one is sent away'}</h2>
        {removed && b.data.role && (
          <p className="center-role">
            <RoleEmblem role={b.data.role} size={26} /> They were {withArticle(b.data.role)}.
          </p>
        )}
      </div>
    );
  }

  if (k === 'dawn') {
    const n = lastNight(events, m.phase.round);
    const gone = n?.data.removed ? byId.get(n.data.removed) : null;
    return (
      <div className="center-card dawn">
        {gone ? (
          <>
            <Portrait avatar={gone.avatar} size={84} removed />
            <h2>{gone.name} is gone</h2>
            {n?.data.role && (
              <p className="center-role">
                <RoleEmblem role={n.data.role} size={26} /> {ROLES[n.data.role].name}
              </p>
            )}
          </>
        ) : (
          <>
            <Icon name="sun" size={40} />
            <h2>Everyone woke up</h2>
          </>
        )}
        {n && <p className="center-narration">{n.data.narration}</p>}
      </div>
    );
  }

  if (k === 'night') {
    return (
      <div className="center-card night">
        <Icon name="moon" size={34} />
        <p className="center-narration">{latestNarration(events) ?? 'The lodge sleeps.'}</p>
      </div>
    );
  }

  if (k === 'game_over' && m.outcome) {
    return (
      <div className={`center-card over ${m.outcome.winner}`}>
        <FactionBadge faction={m.outcome.winner} size={34} />
        <h2>{m.outcome.winner === 'guests' ? 'The guests prevail' : 'The Veil takes the lodge'}</h2>
      </div>
    );
  }

  const nar = latestNarration(events);
  return (
    <div className="center-card hearth-card">
      <Hearth />
      {nar && <p className="center-narration">{nar}</p>}
    </div>
  );
}

function latestNarration(events: ReturnType<typeof useStore.getState>['events']): string | null {
  for (let i = events.length - 1; i >= 0; i--) {
    const e = events[i]!;
    if (e.type === 'phase.changed') return e.data.narration;
  }
  return null;
}

function Hearth() {
  return (
    <svg className="hearth" viewBox="0 0 120 90" aria-hidden="true">
      <defs>
        <radialGradient id="hearth-g" cx="50%" cy="70%" r="60%">
          <stop offset="0" stopColor="#ffd27a" stopOpacity="0.9" />
          <stop offset="0.5" stopColor="#f2a541" stopOpacity="0.35" />
          <stop offset="1" stopColor="#f2a541" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="60" cy="62" rx="58" ry="30" fill="url(#hearth-g)" className="hearth-pulse" />
      <path d="M30 78l60-12M32 66l58 14" stroke="#4a2f1c" strokeWidth="7" strokeLinecap="round" />
      <path className="hf hf1" d="M60 22c14 16 16 30 0 48-16-18-14-32 0-48z" fill="#f2a541" />
      <path className="hf hf2" d="M60 36c9 10 10 20 0 32-10-12-9-22 0-32z" fill="#ffcf6e" />
      <path className="hf hf3" d="M60 48c5 6 6 12 0 19-6-7-5-13 0-19z" fill="#fff4d6" />
    </svg>
  );
}

export type { PlayerView };

/** Full vote breakdown for the count phase (shown in the side panel). */
export function TallyCard() {
  const m = useStore((s) => s.match)!;
  const events = useStore((s) => s.events);
  const byId = new Map(m.players.map((p) => [p.id, p]));
  const b = ballotForRound(events, m.phase.round);
  if (!b) return null;
  const rows = Object.entries(b.data.tally).sort((x, y) => y[1] - x[1]);
  const max = Math.max(1, ...rows.map((r) => r[1]), b.data.abstentions);
  return (
    <div className="tally" role="group" aria-label="Ballot count">
      <p className="action-prompt">The count</p>
      <ul className="tally-bars">
        {rows.map(([id, n]) => (
          <li key={id} className={b.data.removed === id ? 'top' : ''}>
            <span className="tally-name">{byId.get(id)?.name ?? '?'}</span>
            <span className="tally-bar" style={{ '--w': `${(n / max) * 100}%` } as React.CSSProperties} />
            <span className="tally-n">{n}</span>
            <span className="tally-voters">
              {b.data.votes
                .filter((v) => v.choice === id)
                .map((v) => (
                  <span key={v.voter} className="tally-voter">
                    <Portrait avatar={byId.get(v.voter)?.avatar ?? ''} size={20} plain /> {byId.get(v.voter)?.name}
                  </span>
                ))}
            </span>
          </li>
        ))}
        <li className="abstain">
          <span className="tally-name">Abstained</span>
          <span className="tally-bar" style={{ '--w': `${(b.data.abstentions / max) * 100}%` } as React.CSSProperties} />
          <span className="tally-n">{b.data.abstentions}</span>
          <span className="tally-voters" />
        </li>
      </ul>
      <p className="hint">A removal needs a unique top count of at least 2 that beats the abstentions.</p>
    </div>
  );
}
