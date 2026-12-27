import { useEffect } from 'react';
import { prefersReducedMotion, useStore } from './store';
import { audio } from './audio/engine';
import { Announcer, ConnectionBadge, Toasts } from './ui/primitives';
import { Home } from './screens/Home';
import { Lobby } from './screens/Lobby';
import { MatchScreen } from './match/MatchScreen';
import { WatchWaiting } from './match/Gallery';
import { HowToPlay } from './screens/HowToPlay';
import { Tutorial } from './screens/Tutorial';
import { SettingsModal } from './screens/Settings';

export function App() {
  const room = useStore((s) => s.room);
  const spectating = useStore((s) => s.spectating);
  const match = useStore((s) => s.match);
  const homeView = useStore((s) => s.homeView);
  const prefs = useStore((s) => s.prefs);

  useEffect(() => {
    const root = document.documentElement;
    root.style.fontSize = `${prefs.textScale * 100}%`;
    root.classList.toggle('high-contrast', prefs.contrast === 'high');
    root.classList.toggle('reduced-motion', prefersReducedMotion(prefs));
    root.classList.toggle('low-power', prefs.lowPower);
  }, [prefs]);

  useEffect(() => {
    audio.setVolumes({ master: prefs.master, ambience: prefs.ambience, music: prefs.music, sfx: prefs.sfx, muted: prefs.muted });
  }, [prefs.master, prefs.ambience, prefs.music, prefs.sfx, prefs.muted]);

  useEffect(() => {
    const unlock = () => audio.unlock();
    window.addEventListener('pointerdown', unlock, { once: false, passive: true });
    window.addEventListener('keydown', unlock, { once: false });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  useEffect(() => {
    if (!room) audio.setScene('home', 0.35);
    else if (room.status === 'lobby') audio.setScene('lobby', 0.35);
  }, [room?.status, room]);

  let screen;
  if (spectating) screen = match && spectating.status !== 'lobby' ? <MatchScreen /> : <WatchWaiting />;
  else if (room?.status === 'lobby') screen = <Lobby />;
  else if (room && (room.status === 'in_match' || room.status === 'results')) screen = <MatchScreen />;
  else if (homeView === 'howto') screen = <HowToPlay />;
  else if (homeView === 'tutorial') screen = <Tutorial />;
  else screen = <Home />;

  return (
    <>
      <a className="skip-link" href="#main">
        Skip to main content
      </a>
      {screen}
      <SettingsModal />
      <Toasts />
      <Announcer />
      <ConnectionBadge />
    </>
  );
}
