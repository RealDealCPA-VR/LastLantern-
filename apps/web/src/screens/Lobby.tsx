import { useEffect, useRef, useState } from 'react';
import { CHAT_MAX_LENGTH, MAX_SEATS, MIN_SEATS, PERSONAS, PHASE_LABELS, ROLES, ROLE_ORDER, TIMING_BOUNDS, type TimedPhase } from '@lastlantern/content';
import type { RoomConfigureInput, RoomMemberView } from '@lastlantern/protocol';
import { prefersReducedMotion, useStore } from '../store';
import { act, send } from '../net/client';
import { Scene } from '../art/Scene';
import { Icon, RoleEmblem, TitleMark } from '../art/Emblems';
import { Portrait } from '../art/Portrait';
import { Button, Segmented, Toggle, announce } from '../ui/primitives';
import { audio } from '../audio/engine';
import { fmtTime } from '../lib/match';

export function Lobby() {
  const room = useStore((s) => s.room)!;
  const prefs = useStore((s) => s.prefs);
  const set = useStore((s) => s.set);
  const reduced = prefersReducedMotion(prefs);
  const isHost = room.youId === room.hostId;
  const me = room.members.find((m) => m.id === room.youId);
  const lastCount = useRef(room.members.length);

  useEffect(() => {
    if (room.members.length > lastCount.current) audio.cue('join');
    lastCount.current = room.members.length;
  }, [room.members.length]);

  const planned = room.settings.fillWithBots ? Math.max(room.members.length, room.settings.seats) : room.members.length;

  return (
    <div className="screen screen-lobby">
      <Scene kind="lodge" grade="evening" intensity={0.3} reducedMotion={reduced} lowPower={prefs.lowPower} lanterns={{ lit: planned, out: 0 }} className="scene-backdrop dim" />
      <header className="lobby-top">
        <TitleMark compact />
        <div className="lobby-top-actions">
          <button className="icon-btn" onClick={() => set({ settingsOpen: true })} aria-label="Settings">
            <Icon name="settings" size={20} />
          </button>
          <Button variant="ghost" size="sm" onClick={() => void send('room.leave')}>
            <Icon name="back" size={16} /> Leave
          </Button>
        </div>
      </header>
      <main id="main" className="lobby">
        <h1 className="sr-only">Lobby, room {room.code}</h1>
        <section className="lobby-main">
          <InviteBar />
          <Roster isHost={isHost} planned={planned} />
          <StartBar isHost={isHost} ready={!!me?.ready} />
        </section>
        <aside className="lobby-side">
          <SettingsPanel isHost={isHost} />
          <LobbyChat />
        </aside>
      </main>
    </div>
  );
}

function InviteBar() {
  const room = useStore((s) => s.room)!;
  const toast = useStore((s) => s.toast);
  const link = `${location.origin}/r/${room.code}#${room.inviteSecret}`;
  const copy = async (text: string, what: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast(`${what} copied.`, 'success');
      announce(`${what} copied to clipboard.`);
    } catch {
      toast('Copy failed — select and copy it manually.', 'error');
    }
  };
  return (
    <div className="invite-bar panel">
      <div>
        <div className="eyebrow">Room code</div>
        <div className="room-code" aria-label={`Room code ${room.code.split('').join(' ')}`}>
          {room.code}
        </div>
      </div>
      <div className="invite-actions">
        <Button onClick={() => copy(link, 'Invite link')} variant="primary">
          <Icon name="link" /> Copy invite link
        </Button>
        <Button onClick={() => copy(room.code, 'Room code')} variant="ghost">
          <Icon name="copy" /> Code
        </Button>
      </div>
      <p className="hint">
        {room.settings.linkOnly ? 'Only people with the invite link can join.' : 'Anyone with the code can join.'} The secret part of the link never leaves your browser's address bar.
      </p>
    </div>
  );
}

function Roster({ isHost, planned }: { isHost: boolean; planned: number }) {
  const room = useStore((s) => s.room)!;
  const empty = Math.max(0, room.settings.seats - room.members.length);
  return (
    <section className="roster panel" aria-label="Guests">
      <header className="panel-head">
        <h2>
          At the lodge <span className="dim">{room.members.length}/{room.settings.seats}</span>
        </h2>
        {isHost && (
          <div className="row-gap">
            <Button size="sm" onClick={() => void act('room.addBot', {})} disabled={room.members.length >= MAX_SEATS}>
              <Icon name="bot" size={16} /> Add bot
            </Button>
            <Button size="sm" variant="ghost" onClick={() => void act('room.addBot', { count: Math.max(1, room.settings.seats - room.members.length) })} disabled={room.members.length >= room.settings.seats}>
              Fill seats
            </Button>
          </div>
        )}
      </header>
      <ul className="roster-grid">
        {room.members.map((m) => (
          <MemberCard key={m.id} m={m} isHost={isHost} you={m.id === room.youId} />
        ))}
        {Array.from({ length: empty }, (_, i) => (
          <li key={`e${i}`} className={`member-card empty ${room.settings.fillWithBots ? 'auto' : ''}`}>
            <div className="empty-seat" aria-hidden="true">
              <Icon name={room.settings.fillWithBots ? 'bot' : 'plus'} size={22} />
            </div>
            <span className="member-name dim">{room.settings.fillWithBots ? 'Bot at start' : 'Open seat'}</span>
          </li>
        ))}
      </ul>
      {planned < MIN_SEATS && <p className="hint warn">You need at least {MIN_SEATS} seats. Add bots or turn on “Fill empty seats with bots”.</p>}
    </section>
  );
}

function MemberCard({ m, isHost, you }: { m: RoomMemberView; isHost: boolean; you: boolean }) {
  return (
    <li className={`member-card ${m.ready ? 'ready' : ''} ${m.connected ? '' : 'away'}`}>
      <div className="member-portrait">
        <Portrait avatar={m.avatar} size={72} />
        {m.isHost && (
          <span className="badge host" title="Host">
            <Icon name="crown" size={12} />
          </span>
        )}
        {m.isBot && (
          <span className="badge bot" title="Bot">
            <Icon name="bot" size={12} />
          </span>
        )}
      </div>
      <span className="member-name">
        {m.name}
        {you && <span className="you-tag"> (you)</span>}
      </span>
      <span className="member-sub">
        {m.isBot ? `Bot · ${m.persona ? PERSONAS[m.persona].label : 'Guest'}` : !m.connected ? 'Away' : m.isHost ? 'Host' : m.ready ? 'Ready' : 'Not ready'}
      </span>
      {isHost && !you && (
        <div className="member-actions">
          {m.isBot ? (
            <button className="icon-btn sm" onClick={() => void act('room.removeBot', { playerId: m.id })} aria-label={`Remove bot ${m.name}`}>
              <Icon name="minus" size={14} />
            </button>
          ) : (
            <button
              className="icon-btn sm danger"
              onClick={() => {
                if (confirm(`Remove ${m.name} from the room? They will not be able to rejoin.`)) void act('room.kick', { playerId: m.id });
              }}
              aria-label={`Remove ${m.name} from the room`}
            >
              <Icon name="close" size={14} />
            </button>
          )}
        </div>
      )}
    </li>
  );
}

function StartBar({ isHost, ready }: { isHost: boolean; ready: boolean }) {
  const room = useStore((s) => s.room)!;
  const [busy, setBusy] = useState(false);
  const waiting = room.members.filter((m) => !m.isBot && !m.isHost && m.connected && !m.ready);
  return (
    <div className="start-bar panel">
      {isHost ? (
        <>
          <p className="start-status" aria-live="polite">
            {waiting.length ? `Waiting for ${waiting.map((m) => m.name).join(', ')}…` : 'Everyone is settled by the fire.'}
          </p>
          <Button
            variant="primary"
            size="lg"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              const ack = await act('match.start');
              setBusy(false);
              if (ack.ok) audio.cue('reveal');
            }}
          >
            <Icon name="candle" /> Light the first lantern
          </Button>
        </>
      ) : (
        <>
          <p className="start-status">{ready ? 'You are ready. The host will start soon.' : 'Mark yourself ready when you are settled.'}</p>
          <Button variant={ready ? 'ghost' : 'primary'} size="lg" onClick={() => void act('room.ready', { ready: !ready })} ariaPressed={ready}>
            <Icon name="check" /> {ready ? 'Not ready yet' : "I'm ready"}
          </Button>
        </>
      )}
    </div>
  );
}

const TIMED: TimedPhase[] = ['role_reveal', 'intro', 'night', 'dawn', 'discussion', 'ballot', 'ballot_result'];

function SettingsPanel({ isHost }: { isHost: boolean }) {
  const room = useStore((s) => s.room)!;
  const s = room.settings;
  const conf = (patch: RoomConfigureInput) => void act('room.configure', patch);
  const dist = room.distribution;
  return (
    <section className="panel settings-panel" aria-label="Match settings">
      <header className="panel-head">
        <h2>The rules tonight</h2>
        {!isHost && <span className="dim small">Host controls</span>}
      </header>
      <fieldset disabled={!isHost} className="settings-fields">
        <div className="field">
          <div className="field-label">
            Seats <span className="value">{s.seats}</span>
          </div>
          <input type="range" min={MIN_SEATS} max={MAX_SEATS} value={s.seats} onChange={(e) => conf({ seats: Number(e.target.value) })} aria-label="Seats" />
        </div>
        {dist && (
          <div className="dist-row" aria-label="Roles in this match">
            {ROLE_ORDER.filter((r) => dist[r] > 0).map((r) => (
              <span key={r} className={`dist-chip role-${r}`} title={ROLES[r].name}>
                <RoleEmblem role={r} size={22} title={ROLES[r].name} /> {dist[r]} {ROLES[r].name}
                {dist[r] > 1 && r !== 'veil' ? 's' : ''}
              </span>
            ))}
          </div>
        )}
        <Segmented
          label="Pace"
          value={s.speed}
          onChange={(speed) => conf({ speed })}
          options={[
            { value: 'relaxed', label: 'Relaxed' },
            { value: 'standard', label: 'Standard' },
            { value: 'fast', label: 'Fast' },
            { value: 'custom', label: 'Custom' },
          ]}
        />
        {s.speed === 'custom' && (
          <div className="timing-grid">
            {TIMED.map((k) => (
              <label key={k} className="timing-field">
                <span>{PHASE_LABELS[k]}</span>
                <input
                  type="number"
                  min={TIMING_BOUNDS[k][0]}
                  max={TIMING_BOUNDS[k][1]}
                  value={s.timings[k]}
                  onChange={(e) => {
                    const v = Math.round(Number(e.target.value));
                    const [lo, hi] = TIMING_BOUNDS[k];
                    if (v >= lo && v <= hi) conf({ customTimings: { ...s.customTimings, [k]: v } });
                  }}
                />
                <span className="dim">s</span>
              </label>
            ))}
          </div>
        )}
        <div className="field">
          <div className="field-label">
            Rescue arrives after night <span className="value">{s.rescueNight}</span>
          </div>
          <input type="range" min={3} max={12} value={s.rescueNight} onChange={(e) => conf({ rescueNight: Number(e.target.value) })} aria-label="Rescue night" />
        </div>
        <Segmented
          label="Bot cunning"
          value={s.difficulty}
          onChange={(difficulty) => conf({ difficulty })}
          options={[
            { value: 'easy', label: 'Gentle' },
            { value: 'normal', label: 'Sharp' },
            { value: 'hard', label: 'Ruthless' },
          ]}
        />
        <Toggle label="Fill empty seats with bots" checked={s.fillWithBots} onChange={(fillWithBots) => conf({ fillWithBots })} />
        <Toggle label="Invite link required" hint="Off lets anyone with the six-letter code join." checked={s.linkOnly} onChange={(linkOnly) => conf({ linkOnly })} />
        <Toggle label="Allow spectators" hint="People with the code (or link, if required) can watch a delayed, public-only view. They never see hidden roles or private channels." checked={s.allowSpectators} onChange={(allowSpectators) => conf({ allowSpectators })} />
        {s.publicRoomsAvailable && (
          <Toggle label="List on open tables" hint="Anyone on this server can find and join from the home screen. Turns off the invite-link requirement." checked={s.listed} onChange={(listed) => conf({ listed })} />
        )}
        {s.llmAvailable && <Toggle label="AI-voiced bots" hint="Bots phrase their chat with the server's language model. Their decisions stay deterministic." checked={s.llmBots} onChange={(llmBots) => conf({ llmBots })} />}
      </fieldset>
    </section>
  );
}

function LobbyChat() {
  const room = useStore((s) => s.room)!;
  const [text, setText] = useState('');
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [room.lobbyChat.length]);
  return (
    <section className="panel lobby-chat" aria-label="Lobby chat">
      <header className="panel-head">
        <h2>By the fire</h2>
      </header>
      <ol ref={list} className="chat-list" aria-live="polite" aria-relevant="additions">
        {room.lobbyChat.length === 0 && <li className="chat-empty">Say hello while everyone arrives.</li>}
        {room.lobbyChat.map((m) => (
          <li key={m.id} className={`chat-line ${m.system ? 'system' : ''}`}>
            {m.system ? (
              <span className="chat-text">{m.text}</span>
            ) : (
              <>
                <span className="chat-name">{m.name}</span>
                <span className="chat-text">{m.text}</span>
                <span className="chat-time">{fmtTime(m.at)}</span>
              </>
            )}
          </li>
        ))}
      </ol>
      <form
        className="chat-form"
        onSubmit={async (e) => {
          e.preventDefault();
          const t = text.trim();
          if (!t) return;
          const ack = await act('lobby.chat', { text: t });
          if (ack.ok) setText('');
        }}
      >
        <input className="text-input" value={text} maxLength={CHAT_MAX_LENGTH} onChange={(e) => setText(e.target.value)} placeholder="Message the lobby" aria-label="Message the lobby" />
        <Button type="submit" variant="primary" ariaLabel="Send">
          <Icon name="send" size={16} />
        </Button>
      </form>
    </section>
  );
}
