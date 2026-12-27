import { useEffect, useRef, useState } from 'react';
import { prefersReducedMotion, useStore } from '../store';
import { game, send } from '../net/client';
import { Scene } from '../art/Scene';
import { Icon } from '../art/Emblems';
import { announce } from '../ui/primitives';
import { audio } from '../audio/engine';
import { audioSceneFor, phaseTitle, sceneFor, stormIntensity } from '../lib/match';
import { useNotebook } from '../lib/notebook';
import { TopBar } from './TopBar';
import { Stage } from './Stage';
import { CastPanel } from './Cast';
import { ChatPanel } from './Chat';
import { ActionStrip, YouPanel } from './YouPanel';
import { NoticeTicker, PhaseBanner, RoleReveal, TakeoverOffers } from './Overlays';
import { NotebookDrawer } from './Notebook';
import { Results } from './Results';

type Tab = 'chat' | 'cast' | 'you';

export function MatchScreen() {
  const m = useStore((s) => s.match);
  const room = useStore((s) => s.room);
  const prefs = useStore((s) => s.prefs);
  const reduced = prefersReducedMotion(prefs);
  const [tab, setTab] = useState<Tab>('chat');

  useEffect(() => {
    if (!m && room) void send('match.sync');
  }, [m, room]);

  useEffect(() => {
    if (m) useNotebook.getState().load(m.matchId);
  }, [m?.matchId, m]);

  usePhaseEffects();
  useShortcuts();

  if (!m) {
    return (
      <div className="screen screen-loading">
        <Scene kind="lodge" grade="evening" intensity={0.3} reducedMotion={reduced} lowPower={prefs.lowPower} className="scene-backdrop dim" />
        <p className="loading-line">
          <Icon name="candle" /> Lighting the lanterns…
        </p>
      </div>
    );
  }

  const scene = sceneFor(m);
  const living = m.players.filter((p) => p.alive).length;
  return (
    <div className={`screen screen-match phase-${m.phase.kind} ${m.me?.alive === false ? 'is-removed' : ''}`}>
      <Scene kind={scene.kind} grade={scene.grade} intensity={stormIntensity(m)} reducedMotion={reduced} lowPower={prefs.lowPower} lanterns={{ lit: living, out: m.players.length - living }} className="scene-backdrop" />
      <TopBar />
      <main id="main" className={`match-grid tab-${tab}`}>
        <div className="col-cast">
          <CastPanel />
        </div>
        <div className="col-center">
          <Stage />
          <ChatPanel />
        </div>
        <div className="col-you">
          <YouPanel />
        </div>
      </main>
      <ActionStrip />
      <nav className="mobile-tabs" aria-label="Panels">
        {(['chat', 'cast', 'you'] as Tab[]).map((t) => (
          <button key={t} className={tab === t ? 'on' : ''} aria-pressed={tab === t} onClick={() => setTab(t)}>
            <Icon name={t === 'chat' ? 'chat' : t === 'cast' ? 'users' : 'candle'} size={18} />
            {t === 'chat' ? 'Chat' : t === 'cast' ? 'Guests' : m.me ? 'You' : 'Gallery'}
          </button>
        ))}
      </nav>
      <NotebookDrawer />
      <NoticeTicker />
      <TakeoverOffers />
      <PhaseBanner />
      <RoleReveal />
      <Results />
    </div>
  );
}

/** Audio scene, one-shot cues and screen-reader announcements on public phase changes. */
function usePhaseEffects() {
  const m = useStore((s) => s.match);
  const events = useStore((s) => s.events);
  const lastPhase = useRef<number | null>(null);
  const lastEvents = useRef(0);

  useEffect(() => {
    if (!m) return;
    audio.setScene(audioSceneFor(m), stormIntensity(m));
  }, [m?.phase.kind, m?.outcome, m]);

  useEffect(() => {
    if (!m) return;
    if (lastPhase.current === m.phase.id) return;
    const first = lastPhase.current === null;
    lastPhase.current = m.phase.id;
    if (first) return;
    const k = m.phase.kind;
    if (k === 'night') audio.cue('night');
    else if (k === 'dawn') audio.cue('dawn');
    else if (k === 'ballot') audio.cue('chime');
    else if (k === 'game_over' && m.outcome && m.me) audio.cue(m.outcome.winner === m.me.faction ? 'win' : 'loss');
    else audio.cue('chime');
    announce(`${phaseTitle(k, m.phase.round)} begins.`);
  }, [m?.phase.id, m]);

  useEffect(() => {
    const fresh = events.slice(lastEvents.current);
    const initial = lastEvents.current === 0;
    lastEvents.current = events.length;
    if (initial) return;
    for (const e of fresh) {
      if ((e.type === 'night.resolved' || e.type === 'ballot.resolved') && e.data.removed) {
        audio.cue('removal');
        announce(e.data.narration);
      } else if (e.type === 'night.resolved' || e.type === 'ballot.resolved') {
        announce(e.data.narration);
      } else if (e.type === 'match.completed') {
        announce(`${e.data.winner === 'guests' ? 'The guests win.' : 'The Veil wins.'} ${e.data.narration}`);
      } else if (e.type === 'observation.received') {
        audio.cue('reveal');
      }
    }
  }, [events]);
}

function useShortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const st = useStore.getState();
      if (e.key === 'n' || e.key === 'N') st.set({ notebookOpen: !st.notebookOpen });
      else if (e.key === 'm' || e.key === 'M') st.setPrefs({ muted: !st.prefs.muted });
      else if ((e.key === 'r' || e.key === 'R') && st.match?.me?.alive && !st.match.outcome) void game('phase.ready', { ready: !st.match.me.ready });
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
