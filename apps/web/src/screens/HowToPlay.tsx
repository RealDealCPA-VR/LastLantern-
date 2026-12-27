import { DISTRIBUTIONS, MAX_SEATS, MIN_SEATS, PHASE_LABELS, RESCUE_NIGHT, ROLES, ROLE_ORDER, TIMINGS, type TimedPhase } from '@lastlantern/content';
import { useStore } from '../store';
import { FactionBadge, Icon, RoleEmblem, TitleMark } from '../art/Emblems';
import { Scene } from '../art/Scene';
import { Button } from '../ui/primitives';

const PHASES: TimedPhase[] = ['role_reveal', 'intro', 'night', 'dawn', 'discussion', 'ballot', 'ballot_result'];

export function HowToPlay() {
  const set = useStore((s) => s.set);
  return (
    <div className="screen screen-doc">
      <Scene kind="lodge" grade="evening" intensity={0.3} reducedMotion lowPower className="scene-backdrop dim" />
      <main id="main" className="doc">
        <header className="doc-head">
          <Button variant="ghost" onClick={() => set({ homeView: 'home' })}>
            <Icon name="back" /> Back
          </Button>
          <TitleMark compact />
        </header>

        <h1>How to play</h1>
        <p className="lede">
          A storm has cut Blackpine Retreat off from the world. Somewhere among the guests are agents of <strong>the Veil</strong>, who want control of the gathering.
          Talk, watch, vote — and keep the lanterns lit until the rescue party arrives after night {RESCUE_NIGHT}.
        </p>

        <section className="doc-section">
          <h2>Who wins</h2>
          <div className="win-cards">
            <div className="win-card guests">
              <FactionBadge faction="guests" size={28} />
              <h3>Guests win</h3>
              <p>when every Veil agent has been removed, or when rescue arrives with at least one guest still standing.</p>
            </div>
            <div className="win-card veil">
              <FactionBadge faction="veil" size={28} />
              <h3>The Veil wins</h3>
              <p>the moment living Veil agents equal or outnumber the living guests.</p>
            </div>
          </div>
        </section>

        <section className="doc-section">
          <h2>The roles</h2>
          <div className="role-grid">
            {ROLE_ORDER.map((r) => {
              const def = ROLES[r];
              return (
                <article key={r} className={`role-tile role-${r}`}>
                  <RoleEmblem role={r} size={72} title={def.name} />
                  <div>
                    <h3>
                      {def.name} <FactionBadge faction={def.faction} />
                    </h3>
                    <p className="tagline">{def.tagline}</p>
                    <p>{def.ability}</p>
                    <ul>
                      {def.restrictions.map((x) => (
                        <li key={x}>{x}</li>
                      ))}
                    </ul>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        <section className="doc-section">
          <h2>A round at the retreat</h2>
          <ol className="phase-list">
            {PHASES.map((p) => (
              <li key={p}>
                <strong>{PHASE_LABELS[p]}</strong>
                <span className="dim"> · {TIMINGS.standard[p]}s standard</span>
                <p>{PHASE_COPY[p]}</p>
              </li>
            ))}
          </ol>
          <p className="hint">Every phase can end early once all living players mark themselves ready. Night and day repeat until one side wins.</p>
        </section>

        <section className="doc-section">
          <h2>The night, exactly</h2>
          <ol>
            <li>The Warden's shelter is applied.</li>
            <li>The Veil's target is the plurality of their votes. A tie, or no votes, means nobody disappears.</li>
            <li>If the target was sheltered, they survive — and the dawn says nothing about why.</li>
            <li>The Drifter learns only whether the person they watched took a night action.</li>
          </ol>
          <h2>The ballot, exactly</h2>
          <p>
            Ballots are secret until the count. A player is removed only with a unique top count of <strong>at least two votes</strong> that is also <strong>strictly more than the abstentions</strong>.
            Not voting counts as abstaining. Ties remove nobody. Removed players' roles are revealed.
          </p>
        </section>

        <section className="doc-section">
          <h2>Who is at the table</h2>
          <div className="table-scroll">
            <table className="dist-table">
              <thead>
                <tr>
                  <th scope="col">Players</th>
                  {ROLE_ORDER.map((r) => (
                    <th key={r} scope="col">
                      {ROLES[r].name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {Array.from({ length: MAX_SEATS - MIN_SEATS + 1 }, (_, i) => MIN_SEATS + i).map((n) => (
                  <tr key={n}>
                    <th scope="row">{n}</th>
                    {ROLE_ORDER.map((r) => (
                      <td key={r}>{DISTRIBUTIONS[n]![r]}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="doc-section">
          <h2>Table manners</h2>
          <ul>
            <li>Bots are always labelled. A disclosed bot may keep a seat warm for someone who lost connection — with the host's say-so.</li>
            <li>Don't share screenshots of your role card or private results during a match. Talking about what you saw is fair play; proof is not.</li>
            <li>Report anyone who harasses, spams, or shares personal information.</li>
          </ul>
        </section>

        <div className="doc-foot">
          <Button variant="primary" size="lg" onClick={() => set({ homeView: 'tutorial' })}>
            <Icon name="play" /> Try the guided first night
          </Button>
          <Button onClick={() => set({ homeView: 'home' })}>Back to the retreat</Button>
        </div>
      </main>
    </div>
  );
}

const PHASE_COPY: Record<TimedPhase, string> = {
  role_reveal: 'Your role card appears — for your eyes only. Veil agents also see each other.',
  intro: 'Everyone says hello. It is the only conversation with no deaths behind it.',
  night: 'The lodge sleeps. Veil agents choose a target; the Warden shelters someone; the Drifter watches a door.',
  dawn: 'The morning reveals who, if anyone, disappeared — and what role they held.',
  discussion: 'Open debate. Quote, accuse, defend, bluff. Pin evidence to your notebook.',
  ballot: 'A secret ballot: choose someone to send away, or abstain.',
  ballot_result: 'Every vote is revealed. Votes are evidence too.',
};
