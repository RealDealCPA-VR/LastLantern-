import { useEffect, useRef } from 'react';
import { useStore, serverNow } from '../store';
import { send, stopWatching } from '../net/client';
import { Icon, TitleMark } from '../art/Emblems';
import { useNow, announce } from '../ui/primitives';
import { phaseTitle, secondsLeft } from '../lib/match';
import { audio } from '../audio/engine';

/** A lantern whose flame and ring burn down with the phase timer. */
export function LanternClock() {
  const m = useStore((s) => s.match)!;
  useNow(200);
  const now = serverNow();
  const { deadline, startedAt } = m.phase;
  const total = deadline ? Math.max(1, deadline - startedAt) : 1;
  const left = deadline ? Math.max(0, deadline - now) : 0;
  const frac = deadline ? left / total : 0;
  const secs = secondsLeft(deadline, now);
  const urgent = deadline !== null && secs <= 5 && secs > 0;
  const last = useRef(-1);
  useEffect(() => {
    if (urgent && secs !== last.current) {
      last.current = secs;
      if (m.phase.kind === 'ballot' || m.phase.kind === 'night') audio.cue('tick');
    }
  }, [urgent, secs, m.phase.kind]);
  // Screen readers hear one warning before a secret choice closes (the visual equivalent is the glowing clock).
  const warned = useRef(-1);
  useEffect(() => {
    const hasChoice = m.phase.kind === 'ballot' ? !!m.me?.alive : m.phase.kind === 'night' && !!m.me?.alive && (m.me?.eligibleNight.length ?? 0) > 0;
    if (hasChoice && secs === 10 && warned.current !== m.phase.id) {
      warned.current = m.phase.id;
      announce(`10 seconds left to ${m.phase.kind === 'ballot' ? 'cast your vote' : 'choose tonight'}.`);
    }
  }, [secs, m.phase.kind, m.phase.id, m.me]);
  const r = 26;
  const c = 2 * Math.PI * r;
  return (
    <div className={`lantern-clock ${urgent ? 'urgent' : ''}`} role="timer" aria-label={deadline ? `${secs} seconds left in ${phaseTitle(m.phase.kind, m.phase.round)}` : 'Match over'}>
      <svg viewBox="0 0 64 64" width="56" height="56" aria-hidden="true">
        <circle cx="32" cy="32" r={r} className="clock-track" />
        <circle cx="32" cy="32" r={r} className="clock-ring" strokeDasharray={c} strokeDashoffset={c * (1 - frac)} transform="rotate(-90 32 32)" />
        <g transform={`translate(32 34) scale(${0.45 + frac * 0.55}) translate(-32 -34)`}>
          <path className="clock-flame" d="M32 18c8 9 9 17 0 27-9-10-8-18 0-27z" />
          <path d="M32 29c3.5 4 4 8 0 12-4-4-3.5-8 0-12z" fill="#fff6dc" />
        </g>
      </svg>
      <span className="clock-secs">{deadline ? `${secs}s` : '—'}</span>
    </div>
  );
}

export function TopBar() {
  const m = useStore((s) => s.match)!;
  const set = useStore((s) => s.set);
  const prefs = useStore((s) => s.prefs);
  const setPrefs = useStore((s) => s.setPrefs);
  const nb = useStore((s) => s.notebookOpen);
  const rescueSoon = m.rescueIn <= 2 && !m.outcome;
  const spectating = useStore((s) => s.spectating);
  const roomSpectators = useStore((s) => s.room?.spectators ?? 0);
  const watchingCount = spectating ? spectating.watching : roomSpectators;
  return (
    <header className="match-top">
      <div className="top-left">
        <TitleMark compact />
      </div>
      <div className="top-center">
        <LanternClock />
        <div className="phase-block">
          <h1 className="phase-title" aria-live="polite">
            {phaseTitle(m.phase.kind, m.phase.round)}
          </h1>
          <div className="phase-sub">
            <span className={`rescue ${rescueSoon ? 'soon' : ''}`} title="The rescue party arrives when this reaches zero">
              <Icon name="radio" size={14} /> {m.outcome ? 'The storm has passed' : m.rescueIn <= 0 ? 'Rescue after this vote' : `Rescue in ${m.rescueIn} night${m.rescueIn === 1 ? '' : 's'}`}
            </span>
            {watchingCount > 0 && (
              <span className="ready-count watching-count" title="People watching the delayed public feed">
                <Icon name="eye" size={14} /> {watchingCount} watching
              </span>
            )}
            {!m.outcome && (
              <span className="ready-count" title="Living players ready to move on">
                <Icon name="check" size={14} /> {m.readyCount.ready}/{m.readyCount.total}
              </span>
            )}
          </div>
        </div>
      </div>
      <div className="top-right">
        <button className={`icon-btn ${nb ? 'on' : ''}`} onClick={() => set({ notebookOpen: !nb })} aria-label="Notebook" aria-pressed={nb} title="Notebook (N)">
          <Icon name="note" size={20} />
        </button>
        <button className="icon-btn" onClick={() => setPrefs({ muted: !prefs.muted })} aria-label={prefs.muted ? 'Unmute' : 'Mute'} aria-pressed={prefs.muted} title="Sound (M)">
          <Icon name={prefs.muted ? 'mute' : 'volume'} size={20} />
        </button>
        <button className="icon-btn" onClick={() => set({ settingsOpen: true })} aria-label="Settings">
          <Icon name="settings" size={20} />
        </button>
        <button
          className="icon-btn"
          onClick={() => {
            if (spectating) void stopWatching();
            else if (m.outcome || confirm('Leave the match? A bot will not take your seat unless the host allows it.')) void send('room.leave');
          }}
          aria-label={spectating ? 'Stop watching' : 'Leave match'}
          title={spectating ? 'Stop watching' : 'Leave'}
        >
          <Icon name="door" size={20} />
        </button>
      </div>
    </header>
  );
}
