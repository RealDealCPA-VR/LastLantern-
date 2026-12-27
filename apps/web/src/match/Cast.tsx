import { ROLES } from '@lastlantern/content';
import { useStore } from '../store';
import { Portrait } from '../art/Portrait';
import { Icon, RoleEmblem } from '../art/Emblems';
import { MARK_LABEL, useNotebook, type Mark } from '../lib/notebook';
import { useSelection } from './hooks';

const MARKS: Mark[] = ['trust', 'unsure', 'suspect'];

export function CastPanel() {
  const m = useStore((s) => s.match)!;
  const sel = useSelection();
  const { marks, setMark } = useNotebook();
  const teammates = new Set(m.me?.teammates ?? []);
  const living = m.players.filter((p) => p.alive).length;
  const sorted = [...m.players].sort((a, b) => Number(b.alive) - Number(a.alive) || a.seat - b.seat);
  return (
    <section className="panel cast-panel" aria-label="Players">
      <header className="panel-head">
        <h2>
          The guests <span className="dim">{living} standing</span>
        </h2>
      </header>
      <ul className="cast-list">
        {sorted.map((p) => {
          const mark = marks[p.id] ?? 'none';
          const eligible = sel.eligible.has(p.id);
          const chosen = sel.current === p.id;
          return (
            <li key={p.id} className={`cast-row ${p.alive ? '' : 'removed'} mark-${mark} ${chosen ? 'chosen' : ''}`}>
              <Portrait avatar={p.avatar} size={40} removed={!p.alive} plain />
              <div className="cast-info">
                <span className="cast-name">
                  {p.name}
                  {p.id === m.me?.id && <span className="you-tag"> (you)</span>}
                  {p.isBot && <span className="tag bot">bot</span>}
                  {p.assisted && <span className="tag bot">assisted</span>}
                  {!p.connected && !p.isBot && p.alive && <span className="tag off">away</span>}
                </span>
                <span className="cast-sub">
                  {!p.alive && p.role ? (
                    <>
                      <RoleEmblem role={p.role} size={16} /> {ROLES[p.role].name} · {p.removedBy === 'night' ? `vanished night ${p.removedRound}` : `sent away day ${p.removedRound}`}
                    </>
                  ) : teammates.has(p.id) ? (
                    <span className="veil-text">Veil teammate</span>
                  ) : p.id === m.me?.id ? (
                    ROLES[m.me.role].name
                  ) : (
                    MARK_LABEL[mark]
                  )}
                </span>
              </div>
              <div className="cast-actions">
                {eligible && (
                  <button className={`btn btn-sm ${chosen ? 'btn-primary' : 'btn-default'} ${sel.mode === 'veil_target' ? 'btn-veil' : ''}`} onClick={() => sel.choose(p.id)} aria-pressed={chosen} aria-label={`${sel.verb}: ${p.name}`}>
                    <Icon name={sel.mode === 'shelter' ? 'shield' : sel.mode === 'observe' ? 'eye' : sel.mode === 'ballot' ? 'ballot' : 'moon'} size={14} />
                  </button>
                )}
                {p.id !== m.me?.id && (
                  <div className="mark-group" role="group" aria-label={`Notebook mark for ${p.name}`}>
                    {MARKS.map((k) => (
                      <button key={k} className={`mark-dot mark-${k} ${mark === k ? 'on' : ''}`} onClick={() => setMark(p.id, mark === k ? 'none' : k)} aria-pressed={mark === k} aria-label={`${MARK_LABEL[k]}: ${p.name}`} title={MARK_LABEL[k]} />
                    ))}
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
