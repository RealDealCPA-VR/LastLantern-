import { useState } from 'react';
import { ROLES } from '@lastlantern/content';
import { prefersReducedMotion, useStore } from '../store';
import { Scene, type SceneGrade, type SceneKind } from '../art/Scene';
import { FactionBadge, Icon, RoleEmblem } from '../art/Emblems';
import { Portrait } from '../art/Portrait';
import { Button } from '../ui/primitives';
import { audio } from '../audio/engine';

/** A scripted, client-only first night. No server involved — it teaches the loop in about two minutes. */

const CAST = [
  { id: 'odessa', name: 'Odessa', avatar: 'heron' },
  { id: 'linus', name: 'Linus', avatar: 'cobalt' },
  { id: 'priya', name: 'Priya', avatar: 'sable' },
  { id: 'teodor', name: 'Teodor', avatar: 'marrow' },
  { id: 'marisol', name: 'Marisol', avatar: 'juniper' },
];
const VEIL = 'teodor';
const VEIL_TARGET = 'odessa';

const CHAT: { from: string; text: string; tell?: boolean }[] = [
  { from: 'odessa', text: 'I could swear someone was in the hallway last night.' },
  { from: 'teodor', text: 'I slept like a stone. Didn’t hear a thing — didn’t leave my room at all.', tell: true },
  { from: 'priya', text: 'Linus was very quiet at introductions. Just saying.' },
  { from: 'linus', text: 'Quiet isn’t guilty. Teodor, why so sure nobody walked around?' },
  { from: 'marisol', text: 'Let’s not rush. Who has something concrete?' },
];

type Step = 0 | 1 | 2 | 3 | 4 | 5;

const SCENES: Record<Step, { kind: SceneKind; grade: SceneGrade }> = {
  0: { kind: 'lodge', grade: 'evening' },
  1: { kind: 'watchtower', grade: 'night' },
  2: { kind: 'trailhead', grade: 'dawn' },
  3: { kind: 'lodge', grade: 'day' },
  4: { kind: 'lodge', grade: 'day' },
  5: { kind: 'trailhead', grade: 'rescue' },
};

function avatarFor(id: string) {
  return CAST.find((c) => c.id === id)!;
}

export function Tutorial() {
  const set = useStore((s) => s.set);
  const prefs = useStore((s) => s.prefs);
  const reduced = prefersReducedMotion(prefs);
  const [step, setStep] = useState<Step>(0);
  const [shelter, setShelter] = useState<string | null>(null);
  const [pinned, setPinned] = useState<number | null>(null);
  const [vote, setVote] = useState<string | null>(null);
  const [flipped, setFlipped] = useState(false);
  const next = () => {
    audio.cue(step === 0 ? 'night' : step === 1 ? 'dawn' : 'chime');
    setStep((s) => Math.min(5, s + 1) as Step);
  };
  const saved = shelter === VEIL_TARGET;
  const sc = SCENES[step];
  const me = { name: prefs.name.trim() || 'You', avatar: prefs.avatar };

  return (
    <div className="screen screen-tutorial">
      <Scene kind={sc.kind} grade={sc.grade} intensity={0.25 + step * 0.1} reducedMotion={reduced} lowPower={prefs.lowPower} lanterns={{ lit: 6, out: 0 }} className="scene-backdrop" />
      <header className="doc-head tut-head">
        <Button variant="ghost" onClick={() => set({ homeView: 'home' })}>
          <Icon name="back" /> Exit tutorial
        </Button>
        <ol className="tut-progress" aria-label="Tutorial progress">
          {['Role', 'Night', 'Dawn', 'Discuss', 'Ballot', 'Done'].map((l, i) => (
            <li key={l} className={i === step ? 'on' : i < step ? 'done' : ''} aria-current={i === step ? 'step' : undefined}>
              {l}
            </li>
          ))}
        </ol>
      </header>
      <main id="main" className="tutorial">
        {step === 0 && (
          <section className="tut-card">
            <h1>Your role is secret</h1>
            <p>Every match deals hidden roles. Tonight you are the Warden — a guest with one barred door to offer each night.</p>
            <button className={`mini-role ${flipped ? 'flipped' : ''}`} onClick={() => (setFlipped(true), audio.cue('reveal'))} aria-label={flipped ? undefined : 'Tap to reveal your role card'}>
              {flipped ? (
                <>
                  <RoleEmblem role="warden" size={88} />
                  <strong>{ROLES.warden.name}</strong>
                  <span>
                    <FactionBadge faction="guests" /> Guests
                  </span>
                  <small>{ROLES.warden.ability}</small>
                </>
              ) : (
                <>
                  <Icon name="candle" size={48} />
                  <span>Tap to reveal</span>
                </>
              )}
            </button>
            <p className="hint">Somewhere in this lodge is one Veil agent. Their goal: equal the number of living guests before rescue.</p>
            <Button variant="primary" size="lg" onClick={next} disabled={!flipped}>
              Night falls <Icon name="moon" />
            </Button>
          </section>
        )}

        {step === 1 && (
          <section className="tut-card">
            <h1>Night 1 · shelter someone</h1>
            <p>The Veil is choosing a target in secret. Choose one guest to shelter. If the Veil picks them, they survive.</p>
            <div className="tut-cast">
              {CAST.map((c) => (
                <button key={c.id} className={`tut-seat ${shelter === c.id ? 'chosen' : ''}`} onClick={() => (setShelter(c.id), audio.cue('select'))} aria-pressed={shelter === c.id}>
                  <Portrait avatar={c.avatar} size={72} />
                  <span>{c.name}</span>
                  {shelter === c.id && (
                    <span className="seat-choice">
                      <Icon name="shield" size={14} />
                    </span>
                  )}
                </button>
              ))}
            </div>
            <p className="hint">Hint: Odessa said earlier she heard footsteps. Someone might want her quiet.</p>
            <Button variant="primary" size="lg" onClick={next} disabled={!shelter}>
              Wait for dawn <Icon name="sun" />
            </Button>
          </section>
        )}

        {step === 2 && (
          <section className="tut-card">
            <h1>Dawn 1</h1>
            {saved ? (
              <>
                <div className="tut-dawn">
                  <Portrait avatar={avatarFor(VEIL_TARGET).avatar} size={88} />
                </div>
                <p>
                  <strong>Everyone woke up.</strong> The Veil went for Odessa — and your door held. Nobody else knows why the night was quiet. That secret is yours to keep, or to spend.
                </p>
              </>
            ) : (
              <>
                <div className="tut-dawn">
                  <Portrait avatar={avatarFor(VEIL_TARGET).avatar} size={88} removed />
                </div>
                <p>
                  <strong>Odessa is gone.</strong> You sheltered {avatarFor(shelter!).name}, but the Veil chose Odessa. A removed player's role is revealed — she was a Guest. In a real match you can keep sheltering a new person each night.
                </p>
              </>
            )}
            <Button variant="primary" size="lg" onClick={next}>
              Gather in the lodge <Icon name="chat" />
            </Button>
          </section>
        )}

        {step === 3 && (
          <section className="tut-card">
            <h1>Discussion · find the tell</h1>
            <p>Talk is evidence. Pin the message you find most suspicious — pins land in your private notebook.</p>
            <ol className="tut-chat">
              {CHAT.filter((c) => saved || c.from !== 'odessa').map((c, i) => {
                const who = avatarFor(c.from);
                return (
                  <li key={i} className={pinned === i ? 'pinned' : ''}>
                    <Portrait avatar={who.avatar} size={32} plain />
                    <div>
                      <strong>{who.name}</strong>
                      <p>{c.text}</p>
                    </div>
                    <button className={`icon-btn xs ${pinned === i ? 'on' : ''}`} onClick={() => (setPinned(i), audio.cue('select'))} aria-label={`Pin ${who.name}'s message`} aria-pressed={pinned === i}>
                      <Icon name="pin" size={14} />
                    </button>
                  </li>
                );
              })}
            </ol>
            {pinned !== null && (
              <p className="tut-feedback">
                {CHAT.filter((c) => saved || c.from !== 'odessa')[pinned]?.tell
                  ? 'Good eye. Teodor is very sure nobody moved at night — but someone did. Over-explaining is a classic tell.'
                  : 'Pinned. Worth keeping — but notice Teodor insisting nobody moved at night, when someone clearly did.'}
              </p>
            )}
            <Button variant="primary" size="lg" onClick={next} disabled={pinned === null}>
              To the ballot <Icon name="ballot" />
            </Button>
          </section>
        )}

        {step === 4 && (
          <section className="tut-card">
            <h1>The ballot</h1>
            <p>
              Votes are secret until the count. Someone is removed only with a unique top count of <strong>at least two</strong> that also beats the abstentions.
            </p>
            <div className="tut-cast">
              {CAST.filter((c) => saved || c.id !== VEIL_TARGET).map((c) => (
                <button key={c.id} className={`tut-seat ${vote === c.id ? 'chosen' : ''}`} onClick={() => (setVote(c.id), audio.cue('vote'))} aria-pressed={vote === c.id}>
                  <Portrait avatar={c.avatar} size={64} />
                  <span>{c.name}</span>
                </button>
              ))}
            </div>
            {vote && (
              <p className="tut-feedback">
                {vote === VEIL
                  ? 'Linus and Priya vote with you: 3 votes for Teodor, 1 abstention. Teodor is sent away — he was the Veil agent! Guests win.'
                  : `Only you and one other voted for ${avatarFor(vote).name}; Linus and Priya went for Teodor. A tie removes nobody — and the Veil survives another night.`}
              </p>
            )}
            <Button variant="primary" size="lg" onClick={next} disabled={!vote}>
              See the truth <Icon name="book" />
            </Button>
          </section>
        )}

        {step === 5 && (
          <section className="tut-card">
            <h1>{vote === VEIL ? 'The guests prevail' : 'The night goes on…'}</h1>
            <div className="tut-truth">
              {[...CAST, { id: 'me', name: me.name, avatar: me.avatar }].map((c) => (
                <div key={c.id} className="truth-card">
                  <Portrait avatar={c.avatar} size={56} />
                  <span className="truth-name">{c.name}</span>
                  <span className="truth-role">{c.id === VEIL ? 'Veil Agent' : c.id === 'me' ? 'Warden' : 'Guest'}</span>
                </div>
              ))}
            </div>
            <p>That is the whole loop: night actions, a dawn reveal, open talk, a secret ballot. Real matches add a Drifter who watches doors, more Veil agents, and a storm that lasts {8} nights.</p>
            <div className="row-gap center">
              <Button variant="primary" size="lg" onClick={() => set({ homeView: 'home' })}>
                <Icon name="candle" /> Play a real match
              </Button>
              <Button onClick={() => set({ homeView: 'howto' })}>
                <Icon name="book" /> Full rules
              </Button>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
