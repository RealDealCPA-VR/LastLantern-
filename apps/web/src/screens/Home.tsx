import { useEffect, useState } from 'react';
import { AVATARS, DISTRIBUTIONS, MAX_SEATS, MIN_SEATS, NAME_MAX_LENGTH } from '@lastlantern/content';
import type { Difficulty } from '@lastlantern/protocol';
import { prefersReducedMotion, useStore } from '../store';
import { act } from '../net/client';
import { Scene } from '../art/Scene';
import { Icon, TitleMark } from '../art/Emblems';
import { Portrait } from '../art/Portrait';
import { Button, Modal, Segmented, Toggle } from '../ui/primitives';
import { audio } from '../audio/engine';

type Speed = 'standard' | 'fast' | 'relaxed';

function useProfile() {
  const prefs = useStore((s) => s.prefs);
  const name = prefs.name.trim();
  return { name, avatar: prefs.avatar, valid: name.length > 0 };
}

export function Home() {
  const prefs = useStore((s) => s.prefs);
  const set = useStore((s) => s.set);
  const invite = useStore((s) => s.pendingInvite);
  const reduced = prefersReducedMotion(prefs);
  const [panel, setPanel] = useState<'none' | 'solo' | 'join'>(invite ? 'join' : 'none');

  useEffect(() => {
    if (invite) setPanel('join');
  }, [invite]);

  return (
    <div className="screen screen-home">
      <Scene kind="boathouse" grade="dusk" intensity={0.35} reducedMotion={reduced} lowPower={prefs.lowPower} className="scene-backdrop" />
      <header className="home-top">
        <button className="icon-btn" onClick={() => set({ settingsOpen: true })} aria-label="Settings">
          <Icon name="settings" size={20} />
        </button>
      </header>
      <main id="main" className="home">
        <section className="hero">
          <h1 className="sr-only">Last Lantern: Blackpine Retreat</h1>
          <TitleMark />
          <p className="hero-copy">
            Twelve old friends. One storm. Somewhere among them, the Veil is choosing who vanishes next. <strong>Keep the lanterns lit until rescue.</strong>
          </p>
        </section>

        <ProfileCard />

        <section className="home-actions" aria-label="Play">
          <ActionCard icon="candle" title="Play solo" body="A full match against labelled bots with their own personalities. No sign-up, no waiting." primary onClick={() => setPanel('solo')} />
          <CreateCard />
          <ActionCard icon="door" title="Join a room" body="Have a code or an invite link from a friend?" onClick={() => setPanel('join')} />
        </section>

        <nav className="home-links" aria-label="Learn">
          <Button variant="quiet" onClick={() => set({ homeView: 'tutorial' })}>
            <Icon name="play" /> Guided first night
          </Button>
          <Button variant="quiet" onClick={() => set({ homeView: 'howto' })}>
            <Icon name="book" /> How to play
          </Button>
          <Button variant="quiet" onClick={() => set({ settingsOpen: true })}>
            <Icon name="settings" /> Settings
          </Button>
        </nav>
        <footer className="home-foot">An original game · procedural art &amp; sound · made to be played with friends</footer>
      </main>

      {panel === 'solo' && <SoloModal onClose={() => setPanel('none')} />}
      {panel === 'join' && <JoinModal onClose={() => setPanel('none')} />}
    </div>
  );
}

function ActionCard({ icon, title, body, onClick, primary, busy }: { icon: 'candle' | 'door' | 'users'; title: string; body: string; onClick: () => void; primary?: boolean; busy?: boolean }) {
  return (
    <button
      className={`action-card ${primary ? 'primary' : ''}`}
      onClick={() => {
        audio.unlock();
        audio.cue('select');
        onClick();
      }}
      disabled={busy}
    >
      <span className="action-icon">
        <Icon name={icon} size={26} />
      </span>
      <span className="action-title">{title}</span>
      <span className="action-body">{body}</span>
    </button>
  );
}

function CreateCard() {
  const profile = useProfile();
  const toast = useStore((s) => s.toast);
  const [busy, setBusy] = useState(false);
  return (
    <ActionCard
      icon="users"
      title="Host a room"
      body="Invite friends with a link. Fill empty seats with bots, tune the timers, then light the first lantern."
      busy={busy}
      onClick={async () => {
        if (!profile.valid) return toast('Choose a name first.', 'error');
        setBusy(true);
        await act('room.create', { name: profile.name, avatar: profile.avatar });
        setBusy(false);
      }}
    />
  );
}

function ProfileCard() {
  const prefs = useStore((s) => s.prefs);
  const setPrefs = useStore((s) => s.setPrefs);
  const [picking, setPicking] = useState(false);
  const empty = prefs.name.trim().length === 0;
  return (
    <section className="profile-card" aria-label="Your guest">
      <button className="profile-portrait" onClick={() => setPicking(true)} aria-label="Change your portrait">
        <Portrait avatar={prefs.avatar} size={84} />
        <span className="profile-edit">Change</span>
      </button>
      <div className="profile-fields">
        <label htmlFor="display-name">Your name at the retreat</label>
        <input
          id="display-name"
          className={`text-input ${empty ? 'needs' : ''}`}
          value={prefs.name}
          maxLength={NAME_MAX_LENGTH}
          autoComplete="nickname"
          placeholder="e.g. Rowan"
          onChange={(e) => setPrefs({ name: e.target.value })}
          aria-describedby="name-hint"
        />
        <p id="name-hint" className="hint">
          Shown to other players. No account needed — your name and portrait stay on this device.
        </p>
      </div>
      {picking && (
        <Modal title="Choose your portrait" onClose={() => setPicking(false)} wide>
          <div className="avatar-grid" role="listbox" aria-label="Portraits">
            {AVATARS.map((a) => (
              <button
                key={a.id}
                role="option"
                aria-selected={a.id === prefs.avatar}
                className={`avatar-option ${a.id === prefs.avatar ? 'on' : ''}`}
                onClick={() => {
                  setPrefs({ avatar: a.id });
                  audio.cue('select');
                  setPicking(false);
                }}
                aria-label={a.title}
                title={a.title}
              >
                <Portrait avatar={a.id} size={76} plain />
              </button>
            ))}
          </div>
        </Modal>
      )}
    </section>
  );
}

function SoloModal({ onClose }: { onClose: () => void }) {
  const profile = useProfile();
  const toast = useStore((s) => s.toast);
  const [seats, setSeats] = useState(8);
  const [speed, setSpeed] = useState<Speed>('standard');
  const [difficulty, setDifficulty] = useState<Difficulty>('normal');
  const llmAvailable = useStore((s) => !!s.info?.llmAvailable);
  const [llmBots, setLlmBots] = useState(true);
  const [busy, setBusy] = useState(false);
  const d = DISTRIBUTIONS[seats]!;
  const start = async () => {
    if (!profile.valid) return toast('Choose a name first.', 'error');
    setBusy(true);
    const ack = await act('room.create', { name: profile.name, avatar: profile.avatar, solo: { seats, speed, difficulty, ...(llmAvailable ? { llmBots } : {}) } });
    setBusy(false);
    if (ack.ok) audio.cue('reveal');
  };
  return (
    <Modal title="Play solo" onClose={onClose}>
      <div className="field">
        <div className="field-label">
          Table size <span className="value">{seats} players</span>
        </div>
        <input type="range" min={MIN_SEATS} max={MAX_SEATS} value={seats} onChange={(e) => setSeats(Number(e.target.value))} aria-label="Table size" />
        <p className="hint">
          {d.veil} Veil · {d.warden} Warden{d.drifter ? ` · ${d.drifter} Drifter` : ''} · {d.guest} Guests — you plus {seats - 1} bots.
        </p>
      </div>
      <Segmented
        label="Pace"
        value={speed}
        onChange={setSpeed}
        options={[
          { value: 'relaxed', label: 'Relaxed' },
          { value: 'standard', label: 'Standard' },
          { value: 'fast', label: 'Fast' },
        ]}
      />
      <Segmented
        label="Bot cunning"
        value={difficulty}
        onChange={setDifficulty}
        options={[
          { value: 'easy', label: 'Gentle' },
          { value: 'normal', label: 'Sharp' },
          { value: 'hard', label: 'Ruthless' },
        ]}
        hint="Sharper bots track votes, coordinate better, and bluff with more conviction."
      />
      {llmAvailable && (
        <Toggle label="AI-voiced bots" hint="Bots phrase their chat with this server's language model. Their decisions stay the same." checked={llmBots} onChange={setLlmBots} />
      )}
      <div className="modal-actions">
        <Button variant="primary" size="lg" onClick={start} disabled={busy || !profile.valid}>
          <Icon name="candle" /> {busy ? 'Lighting the lanterns…' : 'Begin the night'}
        </Button>
        {!profile.valid && <p className="hint warn">Enter your name on the main screen first.</p>}
      </div>
    </Modal>
  );
}

function JoinModal({ onClose }: { onClose: () => void }) {
  const profile = useProfile();
  const invite = useStore((s) => s.pendingInvite);
  const set = useStore((s) => s.set);
  const [code, setCode] = useState(invite?.code ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const join = async () => {
    if (!profile.valid) return setError('Choose a name first.');
    const clean = code.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (clean.length !== 6) return setError('Room codes are six letters and numbers.');
    setBusy(true);
    setError(null);
    const secret = invite && invite.code === clean ? invite.secret : undefined;
    const ack = await act('room.join', { name: profile.name, avatar: profile.avatar, code: clean, ...(secret ? { secret } : {}) });
    setBusy(false);
    if (ack.ok) set({ pendingInvite: null });
    else setError(ack.error ?? 'Could not join.');
  };
  return (
    <Modal title={invite ? 'You have been invited' : 'Join a room'} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void join();
        }}
      >
        <div className="field">
          <label htmlFor="room-code">Room code</label>
          <input
            id="room-code"
            className="text-input code-input"
            value={code}
            maxLength={7}
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder="ABC123"
            aria-invalid={!!error}
            aria-describedby="join-err"
          />
        </div>
        {!profile.valid && <p className="hint warn">Enter your name on the main screen first.</p>}
        <p id="join-err" className="form-error" role="alert">
          {error}
        </p>
        <div className="modal-actions">
          <Button variant="primary" size="lg" type="submit" disabled={busy}>
            <Icon name="door" /> {busy ? 'Knocking…' : 'Join'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
