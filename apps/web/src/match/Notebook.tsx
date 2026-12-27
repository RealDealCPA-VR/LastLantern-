import { useEffect, useMemo, useRef } from 'react';
import type { ClientEvent } from '@lastlantern/protocol';
import { useStore } from '../store';
import { Portrait } from '../art/Portrait';
import { Icon } from '../art/Emblems';
import { MARK_LABEL, useNotebook } from '../lib/notebook';
import { nameMap } from '../lib/match';
import { EvidenceBoard } from './EvidenceBoard';

/** Private notebook: marks, free notes, pinned evidence and the vote ledger. Local only. */
export function NotebookDrawer() {
  const open = useStore((s) => s.notebookOpen);
  const set = useStore((s) => s.set);
  const m = useStore((s) => s.match)!;
  const events = useStore((s) => s.events);
  const { marks, notes, pins, setNotes, togglePin, cycleMark } = useNotebook();
  const players = useMemo(() => nameMap(m), [m]);
  const panel = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!open) return;
    panel.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && set({ notebookOpen: false });
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, set]);

  const ballots = useMemo(() => events.filter((e): e is ClientEvent<'ballot.resolved'> => e.type === 'ballot.resolved'), [events]);
  const pinned = useMemo(() => events.filter((e): e is ClientEvent<'chat.message'> => e.type === 'chat.message' && pins.includes(e.id)), [events, pins]);
  const order = useMemo(() => [...m.players].sort((a, b) => a.seat - b.seat), [m.players]);

  if (!open) return null;
  return (
    <aside ref={panel} className="notebook" tabIndex={-1} aria-label="Notebook">
      <header className="panel-head">
        <h2>
          <Icon name="note" /> Notebook
        </h2>
        <button className="icon-btn" onClick={() => set({ notebookOpen: false })} aria-label="Close notebook">
          <Icon name="close" />
        </button>
      </header>
      <p className="hint">Only you can see this. It stays on this device.</p>

      {ballots.length > 0 && (
        <section className="nb-section">
          <h3>Evidence board</h3>
          <EvidenceBoard players={m.players} ballots={ballots} />
        </section>
      )}

      <section className="nb-section">
        <h3>Vote ledger</h3>
        {ballots.length === 0 ? (
          <p className="dim small">After each ballot, every vote lands here. Patterns are evidence.</p>
        ) : (
          <div className="table-scroll">
            <table className="ledger">
              <thead>
                <tr>
                  <th scope="col">Voter</th>
                  {ballots.map((b) => (
                    <th key={b.id} scope="col">
                      Day {b.round}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {order.map((p) => (
                  <tr key={p.id} className={`mark-${marks[p.id] ?? 'none'} ${p.alive ? '' : 'removed'}`}>
                    <th scope="row">
                      <button className="link-btn" onClick={() => cycleMark(p.id)} title={`Mark: ${MARK_LABEL[marks[p.id] ?? 'none']} — click to change`}>
                        <span className={`mark-dot mark-${marks[p.id] ?? 'none'} on`} aria-hidden="true" /> {p.name}
                      </button>
                    </th>
                    {ballots.map((b) => {
                      const v = b.data.votes.find((x) => x.voter === p.id);
                      const target = v && v.choice !== 'abstain' ? players.get(v.choice) : null;
                      const hit = target && b.data.removed === target.id;
                      return (
                        <td key={b.id} className={hit ? 'hit' : ''}>
                          {!v ? <span className="dim">—</span> : target ? target.name : <span className="dim">{v.missed ? 'missed' : 'abstain'}</span>}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="nb-section">
        <h3>Pinned evidence</h3>
        {pinned.length === 0 ? (
          <p className="dim small">Pin chat messages with the pin button to keep claims and contradictions in one place.</p>
        ) : (
          <ul className="pinned-list">
            {pinned.map((e) => {
              const p = players.get(e.data.from);
              return (
                <li key={e.id}>
                  <Portrait avatar={p?.avatar ?? ''} size={24} plain />
                  <div>
                    <span className="chat-name">{p?.name}</span> <span className="dim small">day {e.round}</span>
                    <p>{e.data.text}</p>
                  </div>
                  <button className="icon-btn xs" onClick={() => togglePin(e.id)} aria-label="Unpin">
                    <Icon name="close" size={12} />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="nb-section">
        <h3>
          <label htmlFor="nb-notes">Notes</label>
        </h3>
        <textarea id="nb-notes" className="text-input nb-notes" rows={6} value={notes} maxLength={4000} onChange={(e) => setNotes(e.target.value)} placeholder="Who claimed what? Who defended whom? Who went quiet after the vote?" />
      </section>
    </aside>
  );
}
