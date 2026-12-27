import { useMemo, useState } from 'react';
import { ROLES, type RoleId } from '@lastlantern/content';
import type { AnyClientEvent, ClientEvent, MatchStateView, PlayerView } from '@lastlantern/protocol';
import { useStore } from '../store';
import { act, send, stopWatching } from '../net/client';
import { FactionBadge, Icon, RoleEmblem } from '../art/Emblems';
import { Portrait } from '../art/Portrait';
import { Button } from '../ui/primitives';

const REASON: Record<string, string> = {
  veil_eliminated: 'Every Veil agent was found and sent away.',
  veil_control: 'The Veil matched the living guests and took the lodge.',
  rescue: 'The rescue party reached the lodge before the Veil could finish.',
};

interface Accolade {
  title: string;
  who: string;
  why: string;
  icon: 'eye' | 'shield' | 'chat' | 'candle' | 'moon' | 'ballot';
}

function accolades(m: MatchStateView, events: AnyClientEvent[], roles: Record<string, RoleId>): Accolade[] {
  const out: Accolade[] = [];
  const name = (id: string) => m.players.find((p) => p.id === id)?.name ?? '?';
  const ballots = events.filter((e): e is ClientEvent<'ballot.resolved'> => e.type === 'ballot.resolved');
  const nights = events.filter((e): e is ClientEvent<'night.record'> => e.type === 'night.record');

  const hits = new Map<string, number>();
  for (const b of ballots) for (const v of b.data.votes) if (v.choice !== 'abstain' && roles[v.choice] === 'veil' && roles[v.voter] !== 'veil') hits.set(v.voter, (hits.get(v.voter) ?? 0) + 1);
  const eye = [...hits.entries()].sort((a, b) => b[1] - a[1])[0];
  if (eye) out.push({ title: 'Sharpest eye', who: name(eye[0]), why: `Voted against the Veil ${eye[1]} time${eye[1] > 1 ? 's' : ''}.`, icon: 'ballot' });

  const saves = nights.filter((n) => n.data.saved);
  if (saves.length) {
    const warden = Object.keys(roles).find((id) => roles[id] === 'warden');
    if (warden) out.push({ title: 'Barred door', who: name(warden), why: `Sheltered the Veil's target ${saves.length} time${saves.length > 1 ? 's' : ''}.`, icon: 'shield' });
  }

  const caught = nights.filter((n) => n.data.observe && n.data.observe.acted && roles[n.data.observe.target] === 'veil');
  if (caught.length) out.push({ title: 'Night owl', who: name(caught[0]!.data.observe!.by), why: 'Watched a Veil agent slip out in the dark.', icon: 'eye' });

  const against = new Map<string, number>();
  for (const b of ballots) for (const v of b.data.votes) if (v.choice !== 'abstain') against.set(v.choice, (against.get(v.choice) ?? 0) + 1);
  const veil = m.players.filter((p) => roles[p.id] === 'veil');
  const smooth = veil.sort((a, b) => (against.get(a.id) ?? 0) - (against.get(b.id) ?? 0) || Number(b.alive) - Number(a.alive))[0];
  const drew = smooth ? (against.get(smooth.id) ?? 0) : 0;
  if (smooth && ballots.length) out.push({ title: 'Silver tongue', who: smooth.name, why: drew === 0 ? 'A Veil agent who never drew a single vote.' : `A Veil agent who drew only ${drew} vote${drew === 1 ? '' : 's'} all game.`, icon: 'moon' });

  const talk = new Map<string, number>();
  for (const e of events) if (e.type === 'chat.message' && e.data.channel === 'public') talk.set(e.data.from, (talk.get(e.data.from) ?? 0) + 1);
  const loud = [...talk.entries()].sort((a, b) => b[1] - a[1])[0];
  if (loud && loud[1] >= 3) out.push({ title: 'Voice of the lodge', who: name(loud[0]), why: `${loud[1]} messages by the fire.`, icon: 'chat' });

  if (m.outcome?.reason === 'rescue') {
    const keepers = m.players.filter((p) => p.alive && roles[p.id] !== 'veil');
    if (keepers.length) out.push({ title: 'Lantern keepers', who: keepers.map((p) => p.name).join(', '), why: 'Still standing when the rescue lights came through the trees.', icon: 'candle' });
  }
  return out;
}

export function Results() {
  const m = useStore((s) => s.match)!;
  const room = useStore((s) => s.room);
  const spectating = useStore((s) => !!s.spectating);
  const events = useStore((s) => s.events);
  const [hidden, setHidden] = useState(false);
  const completed = events.find((e): e is ClientEvent<'match.completed'> => e.type === 'match.completed');
  const roles = useMemo<Record<string, RoleId>>(() => {
    if (completed) return completed.data.roles;
    const r: Record<string, RoleId> = {};
    for (const p of m.players) if (p.role) r[p.id] = p.role;
    return r;
  }, [completed, m.players]);
  const awards = useMemo(() => accolades(m, events, roles), [m, events, roles]);
  if (!m.outcome) return null;
  const won = m.me ? m.me.faction === m.outcome.winner : null;
  const isHost = room?.youId === room?.hostId;
  const meMember = room?.members.find((x) => x.id === room.youId);

  if (hidden)
    return (
      <button className="results-reopen btn btn-primary btn-md" onClick={() => setHidden(false)}>
        <Icon name="book" size={16} /> The truth
      </button>
    );

  return (
    <div className={`overlay results winner-${m.outcome.winner}`} role="dialog" aria-modal="true" aria-labelledby="results-title">
      <div className="results-card">
        <header className="results-head">
          <FactionBadge faction={m.outcome.winner} size={40} />
          <div>
            <div className="eyebrow">{won === null ? 'The morning after' : won ? 'Victory' : 'Defeat'}</div>
            <h1 id="results-title">{m.outcome.winner === 'guests' ? 'The guests prevail' : 'The Veil takes Blackpine'}</h1>
            <p className="results-reason">{REASON[m.outcome.reason]}</p>
            {completed && <p className="results-narration">{completed.data.narration}</p>}
          </div>
        </header>

        <section aria-label="Everyone's role">
          <h2>Who was who</h2>
          <ul className="truth-grid">
            {[...m.players]
              .sort((a, b) => a.seat - b.seat)
              .map((p) => {
                const r = roles[p.id];
                return (
                  <li key={p.id} className={`truth-card ${r ? `role-${r}` : ''} ${p.alive ? 'alive' : 'removed'} ${p.id === m.me?.id ? 'me' : ''}`}>
                    <Portrait avatar={p.avatar} size={60} removed={!p.alive} />
                    {r && (
                      <span className="truth-emblem">
                        <RoleEmblem role={r} size={28} title={ROLES[r].name} />
                      </span>
                    )}
                    <span className="truth-name">{p.name}</span>
                    <span className="truth-role">{r ? ROLES[r].name : '?'}</span>
                    <span className="truth-fate">{p.alive ? 'Survived' : p.removedBy === 'night' ? `Vanished · night ${p.removedRound}` : `Sent away · day ${p.removedRound}`}</span>
                  </li>
                );
              })}
          </ul>
        </section>

        {awards.length > 0 && (
          <section aria-label="Accolades">
            <h2>Accolades</h2>
            <ul className="accolades">
              {awards.map((a) => (
                <li key={a.title}>
                  <Icon name={a.icon} size={22} />
                  <div>
                    <strong>{a.title}</strong> — {a.who}
                    <p className="dim small">{a.why}</p>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}

        <Timeline m={m} events={events} roles={roles} />

        <footer className="results-actions">
          {spectating ? (
            <Button variant="primary" size="lg" onClick={() => void stopWatching()}>
              <Icon name="door" /> Stop watching
            </Button>
          ) : isHost ? (
            <Button variant="primary" size="lg" onClick={() => void act('match.rematch')}>
              <Icon name="candle" /> {room?.solo ? 'Play again' : 'Rematch — back to the lodge'}
            </Button>
          ) : (
            <Button variant={meMember?.ready ? 'ghost' : 'primary'} size="lg" onClick={() => void act('match.rematch')} disabled={meMember?.ready}>
              <Icon name="check" /> {meMember?.ready ? 'Waiting for the host…' : "I'm in for a rematch"}
            </Button>
          )}
          <Button variant="ghost" onClick={() => setHidden(true)}>
            Review the board
          </Button>
          {!spectating && (
            <Button variant="ghost" onClick={() => void send('room.leave')}>
              <Icon name="door" size={16} /> Leave
            </Button>
          )}
        </footer>
      </div>
    </div>
  );
}

function Timeline({ m, events, roles }: { m: MatchStateView; events: AnyClientEvent[]; roles: Record<string, RoleId> }) {
  const byId = new Map<string, PlayerView>(m.players.map((p) => [p.id, p]));
  const name = (id: string | null | undefined) => (id ? (byId.get(id)?.name ?? '?') : 'nobody');
  const nights = events.filter((e): e is ClientEvent<'night.record'> => e.type === 'night.record');
  const ballots = events.filter((e): e is ClientEvent<'ballot.resolved'> => e.type === 'ballot.resolved');
  const rounds = Math.max(0, ...nights.map((n) => n.data.round), ...ballots.map((b) => b.round));
  if (!rounds) return null;
  return (
    <section aria-label="The truth, night by night">
      <h2>The truth, night by night</h2>
      <ol className="timeline">
        {Array.from({ length: rounds }, (_, i) => i + 1).map((r) => {
          const n = nights.find((x) => x.data.round === r)?.data;
          const b = ballots.find((x) => x.round === r)?.data;
          return (
            <li key={r} className="tl-round">
              <div className="tl-marker">{r}</div>
              <div className="tl-body">
                {n && (
                  <div className="tl-night">
                    <h3>
                      <Icon name="moon" size={14} /> Night {r}
                    </h3>
                    <ul>
                      {Object.keys(n.veilVotes).length > 0 ? (
                        <li>
                          The Veil whispered:{' '}
                          {Object.entries(n.veilVotes)
                            .map(([a, t]) => `${name(a)} → ${name(t)}`)
                            .join(', ')}
                          . Target: <strong>{name(n.veilTarget)}</strong>
                          {!n.veilTarget && ' (no agreement)'}.
                        </li>
                      ) : (
                        <li>The Veil chose no one.</li>
                      )}
                      {n.shelter && (
                        <li>
                          The Warden sheltered <strong>{name(n.shelter)}</strong>
                          {n.saved ? ' — and saved them.' : '.'}
                        </li>
                      )}
                      {n.observe && (
                        <li>
                          The Drifter watched <strong>{name(n.observe.target)}</strong> ({roles[n.observe.target] ? ROLES[roles[n.observe.target]!].name : '?'}) — {n.observe.acted ? 'they went out.' : 'they stayed in.'}
                        </li>
                      )}
                      <li className={n.removed ? 'tl-loss' : ''}>{n.removed ? `${name(n.removed)} vanished.` : 'Nobody vanished.'}</li>
                    </ul>
                  </div>
                )}
                {b && (
                  <div className="tl-day">
                    <h3>
                      <Icon name="ballot" size={14} /> Day {r} ballot
                    </h3>
                    <p>
                      {b.votes
                        .filter((v) => v.choice !== 'abstain')
                        .map((v) => (
                          <span key={v.voter} className={`tl-vote ${roles[v.voter] === 'veil' ? 'by-veil' : ''} ${roles[v.choice] === 'veil' ? 'on-veil' : ''}`}>
                            {name(v.voter)} → {name(v.choice)}
                          </span>
                        ))}
                      {b.abstentions > 0 && <span className="tl-vote dim">{b.abstentions} abstained</span>}
                    </p>
                    <p className={b.removed ? 'tl-loss' : ''}>
                      {b.removed ? `${name(b.removed)} was sent away — ${roles[b.removed] ? ROLES[roles[b.removed]!].name : '?'}.` : 'No one was sent away.'}
                    </p>
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
