import { ROLE_ORDER, ROLES } from '@lastlantern/content';
import { useStore, prefersReducedMotion } from '../store';
import { stopWatching } from '../net/client';
import { Icon, RoleEmblem } from '../art/Emblems';
import { Scene } from '../art/Scene';
import { Button } from '../ui/primitives';
import { TallyCard } from './Stage';

/** Side panel for spectators (FR-20): what they are seeing, and what stays hidden. */
export function GalleryPanel() {
  const m = useStore((s) => s.match)!;
  const spec = useStore((s) => s.spectating);
  const revealed = m.players.filter((p) => p.role).length;
  return (
    <section className="panel you-panel gallery-panel" aria-label="The gallery">
      <div className="you-head">
        <span className="you-emblem gallery-eye" aria-hidden="true">
          <Icon name="eye" size={34} />
        </span>
        <div>
          <div className="eyebrow">You are watching</div>
          <h2 className="you-role">{spec ? `${spec.hostName}’s table` : 'The gallery'}</h2>
          <p className="you-tag-line">
            {spec && spec.delaySeconds > 0 ? `The feed runs ${spec.delaySeconds} seconds behind the table.` : 'You see what the whole lodge sees.'}
          </p>
        </div>
      </div>
      <ul className="gallery-rules">
        <li>
          <Icon name="eye" size={14} /> Public chat, every revealed vote, and each role as its owner is removed.
        </li>
        <li>
          <Icon name="moon" size={14} /> Hidden from you: living players’ roles, night actions, and the Veil and afterlife channels.
        </li>
        <li>
          <Icon name="check" size={14} /> When the match ends, every role is revealed here too.
        </li>
      </ul>
      {m.phase.kind === 'ballot_result' && <TallyCard />}
      <div className="gallery-dist" aria-label="Roles at this table">
        {ROLE_ORDER.filter((r) => m.distribution[r] > 0).map((r) => (
          <span key={r} className="gallery-role">
            <RoleEmblem role={r} size={26} title={ROLES[r].name} />
            {m.distribution[r]} {ROLES[r].name}
          </span>
        ))}
      </div>
      <p className="hint">
        {revealed} of {m.players.length} roles known so far.
      </p>
      <Button variant="ghost" onClick={() => void stopWatching()}>
        <Icon name="door" size={16} /> Stop watching
      </Button>
    </section>
  );
}

/** Spectating a table that is between matches (or before the delayed feed's first frame). */
export function WatchWaiting() {
  const spec = useStore((s) => s.spectating)!;
  const prefs = useStore((s) => s.prefs);
  return (
    <div className="screen screen-loading">
      <Scene kind="lodge" grade="evening" intensity={0.3} reducedMotion={prefersReducedMotion(prefs)} lowPower={prefs.lowPower} className="scene-backdrop dim" />
      <main id="main" className="watch-waiting">
        <h1>{spec.hostName}’s table</h1>
        <p className="loading-line">
          <Icon name="eye" />{' '}
          {spec.status === 'lobby'
            ? 'The guests are gathering. The match appears here when it begins.'
            : spec.delaySeconds > 0
              ? `The feed runs ${spec.delaySeconds} seconds behind. The first frame is on its way…`
              : 'Catching up…'}
        </p>
        <p className="hint">
          {spec.watching} {spec.watching === 1 ? 'person' : 'people'} watching
        </p>
        <Button variant="ghost" onClick={() => void stopWatching()}>
          <Icon name="door" size={16} /> Stop watching
        </Button>
      </main>
    </div>
  );
}
