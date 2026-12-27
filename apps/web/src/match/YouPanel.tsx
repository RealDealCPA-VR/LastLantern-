import { useMemo, useState } from 'react';
import { ROLES } from '@lastlantern/content';
import { useStore } from '../store';
import { game } from '../net/client';
import { FactionBadge, Icon, RoleEmblem } from '../art/Emblems';
import { Portrait } from '../art/Portrait';
import { Button } from '../ui/primitives';
import { nameMap, phaseHint } from '../lib/match';
import { useSelection } from './hooks';
import { RoleCard } from './Overlays';
import { TallyCard } from './Stage';
import { GalleryPanel } from './Gallery';

/** Your secret: role, what only you know, and what you can do right now. */
export function YouPanel() {
  const m = useStore((s) => s.match)!;
  const events = useStore((s) => s.events);
  const [showCard, setShowCard] = useState(false);
  const me = m.me;
  const players = useMemo(() => nameMap(m), [m]);
  const privateLog = useMemo(() => {
    const out: { id: string; round: number; text: string; icon: 'eye' | 'shield' | 'moon' | 'ballot' }[] = [];
    for (const e of events) {
      if (!e.private) continue;
      if (e.type === 'observation.received') {
        const who = players.get(e.data.target)?.name ?? 'Someone';
        out.push({ id: e.id, round: e.data.round, icon: 'eye', text: e.data.acted ? `Night ${e.data.round}: ${who} left their room.` : `Night ${e.data.round}: ${who} stayed in their room.` });
      }
    }
    return out.reverse();
  }, [events, players]);
  if (!me) return <GalleryPanel />;
  const def = ROLES[me.role];
  return (
    <section className={`panel you-panel role-${me.role}`} aria-label="Your role">
      <div className="you-head">
        <button className="you-emblem" onClick={() => setShowCard(true)} aria-label="Show your role card" title="Role card">
          <RoleEmblem role={me.role} size={64} title={def.name} />
        </button>
        <div>
          <div className="eyebrow">You are {me.role === 'warden' || me.role === 'drifter' ? 'the' : 'a'}</div>
          <h2 className="you-role">
            {def.name} <FactionBadge faction={me.faction} />
          </h2>
          <p className="you-tag-line">{def.tagline}</p>
        </div>
      </div>
      {!me.alive && !m.outcome && <p className="you-removed">You have been removed. Your role is public; you can still watch and talk in the afterlife.</p>}
      {me.teammates.length > 0 && (
        <div className="you-mates">
          <span className="eyebrow">Your Veil</span>
          <div className="mates-row">
            {me.teammates.map((id) => {
              const p = players.get(id);
              return p ? (
                <span key={id} className={`mate ${p.alive ? '' : 'removed'}`}>
                  <Portrait avatar={p.avatar} size={28} plain removed={!p.alive} /> {p.name}
                </span>
              ) : null;
            })}
          </div>
        </div>
      )}
      <ActionBox />
      {me.warden && (
        <p className="hint">
          {me.warden.lastShelter ? `You cannot shelter ${players.get(me.warden.lastShelter)?.name ?? 'the same person'} again tonight. ` : ''}
          {me.warden.selfUsed ? 'You have used your self-shelter.' : 'You may shelter yourself once.'}
        </p>
      )}
      {privateLog.length > 0 && (
        <div className="private-log">
          <span className="eyebrow">What only you know</span>
          <ul>
            {privateLog.map((l) => (
              <li key={l.id}>
                <Icon name={l.icon} size={14} /> {l.text}
              </li>
            ))}
          </ul>
        </div>
      )}
      {showCard && <RoleCard onClose={() => setShowCard(false)} />}
    </section>
  );
}

function ActionBox() {
  const m = useStore((s) => s.match)!;
  const sel = useSelection();
  const me = m.me!;
  const players = nameMap(m);
  const k = m.phase.kind;
  if (m.outcome) return null;
  if (sel.mode && sel.mode !== 'ballot') {
    const current = sel.current ? players.get(sel.current) : null;
    return (
      <div className={`action-box night mode-${sel.mode}`}>
        <p className="action-prompt">{ROLES[me.role].nightPrompt}</p>
        {current ? (
          <p className="action-current">
            <Portrait avatar={current.avatar} size={28} plain /> {sel.verb}: <strong>{current.name}</strong>
          </p>
        ) : (
          <p className="action-current dim">Pick someone in the circle or the guest list.</p>
        )}
        {me.veilVotes && Object.keys(me.veilVotes).length > 0 && (
          <ul className="veil-votes">
            {Object.entries(me.veilVotes).map(([from, to]) => (
              <li key={from}>
                {players.get(from)?.name ?? '?'} → <strong>{players.get(to)?.name ?? '?'}</strong>
              </li>
            ))}
          </ul>
        )}
        {current && (
          <Button size="sm" variant="ghost" onClick={() => sel.choose(current.id)}>
            Hold back tonight
          </Button>
        )}
      </div>
    );
  }
  if (sel.mode === 'ballot') {
    const current = me.ballot;
    const p = current && current !== 'abstain' ? players.get(current) : null;
    return (
      <div className="action-box ballot">
        <p className="action-prompt">Secret ballot</p>
        <p className="action-current">
          {p ? (
            <>
              <Portrait avatar={p.avatar} size={28} plain /> Sending away: <strong>{p.name}</strong>
            </>
          ) : current === 'abstain' ? (
            'You are abstaining.'
          ) : (
            <span className="dim">Pick someone, or abstain. No vote counts as abstaining.</span>
          )}
        </p>
        <Button size="sm" variant={current === 'abstain' ? 'primary' : 'ghost'} onClick={() => sel.choose('abstain')} ariaPressed={current === 'abstain'}>
          Abstain
        </Button>
      </div>
    );
  }
  if (k === 'ballot_result') return <TallyCard />;
  return <p className="action-hint">{phaseHint(m)}</p>;
}

/** Bottom strip: phase hint + "ready to move on". */
export function ActionStrip() {
  const m = useStore((s) => s.match)!;
  const me = m.me;
  if (!me || m.outcome) return null;
  const canReady = me.alive && m.phase.kind !== 'game_over';
  return (
    <div className="action-strip">
      <p className="strip-hint">{phaseHint(m)}</p>
      {canReady && (
        <Button variant={me.ready ? 'primary' : 'default'} onClick={() => void game('phase.ready', { ready: !me.ready })} ariaPressed={me.ready} title="Mark yourself ready to end this phase early (R)">
          <Icon name="check" size={16} /> {me.ready ? 'Ready — waiting on others' : 'Ready to move on'}
        </Button>
      )}
    </div>
  );
}
