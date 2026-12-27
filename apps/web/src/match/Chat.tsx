import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { CHAT_MAX_LENGTH } from '@lastlantern/content';
import type { AnyClientEvent, ClientEvent } from '@lastlantern/protocol';
import { useStore } from '../store';
import { act, game } from '../net/client';
import { Portrait } from '../art/Portrait';
import { Icon } from '../art/Emblems';
import { Button, Modal } from '../ui/primitives';
import { useNotebook } from '../lib/notebook';
import { fmtTime, nameMap } from '../lib/match';

type Channel = 'public' | 'veil' | 'afterlife';

const CHANNEL_LABEL: Record<Channel, string> = { public: 'Lodge', veil: 'Veil', afterlife: 'Afterlife' };

type Line =
  | { kind: 'msg'; e: ClientEvent<'chat.message'> }
  | { kind: 'sys'; id: string; text: string; tone: 'phase' | 'removal' | 'quiet' };

function linesFor(events: AnyClientEvent[], channel: Channel): Line[] {
  const out: Line[] = [];
  for (const e of events) {
    if (e.type === 'chat.message') {
      if (e.data.channel === channel) out.push({ kind: 'msg', e: e as ClientEvent<'chat.message'> });
    } else if (channel === 'public') {
      if (e.type === 'phase.changed' && e.data.narration) out.push({ kind: 'sys', id: e.id, text: e.data.narration, tone: 'phase' });
      if (e.type === 'night.resolved') out.push({ kind: 'sys', id: e.id, text: e.data.narration, tone: e.data.removed ? 'removal' : 'quiet' });
      if (e.type === 'ballot.resolved') out.push({ kind: 'sys', id: e.id, text: e.data.narration, tone: e.data.removed ? 'removal' : 'quiet' });
      if (e.type === 'match.completed') out.push({ kind: 'sys', id: e.id, text: e.data.narration, tone: 'phase' });
    }
  }
  return out;
}

export function ChatPanel() {
  const m = useStore((s) => s.match)!;
  const events = useStore((s) => s.events);
  const timestamps = useStore((s) => s.prefs.timestamps);
  const me = m.me;
  const tabs: Channel[] = ['public'];
  if (me?.role === 'veil') tabs.push('veil');
  if (me && (!me.alive || m.outcome)) tabs.push('afterlife');
  const [channel, setChannel] = useState<Channel>('public');
  const [seen, setSeen] = useState<Record<Channel, number>>({ public: 0, veil: 0, afterlife: 0 });
  const [quote, setQuote] = useState<ClientEvent<'chat.message'> | null>(null);
  const [reporting, setReporting] = useState<ClientEvent<'chat.message'> | null>(null);
  const players = useMemo(() => nameMap(m), [m]);
  const { pins, muted, togglePin, toggleMute } = useNotebook();

  // Follow the action: Veil agents land in the Veil channel at night, the removed in the afterlife.
  const auto = me?.channels.length === 1 ? me.channels[0] : null;
  useEffect(() => {
    if (auto && tabs.includes(auto)) setChannel(auto);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auto, m.phase.id]);

  const lines = useMemo(() => linesFor(events, channel), [events, channel]);
  const counts = useMemo(() => {
    const c: Record<Channel, number> = { public: 0, veil: 0, afterlife: 0 };
    for (const e of events) if (e.type === 'chat.message') c[e.data.channel]++;
    return c;
  }, [events]);
  useEffect(() => {
    setSeen((s) => ({ ...s, [channel]: counts[channel] }));
  }, [channel, counts]);

  const list = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  useLayoutEffect(() => {
    const el = list.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [lines.length, channel]);

  const canSend = !!me && me.channels.includes(channel);
  const closedReason = !me
    ? 'Spectating.'
    : m.outcome
      ? 'The match is over.'
      : !me.alive && channel !== 'afterlife'
        ? 'The removed can only speak in the afterlife.'
        : channel === 'veil'
          ? 'The Veil can only whisper at night.'
          : m.phase.kind === 'night'
            ? 'The lodge sleeps. No talking at night.'
            : m.phase.kind === 'ballot'
              ? 'Silence while the ballots are cast.'
              : 'The floor opens during introductions and discussion.';

  return (
    <section className={`panel chat-panel channel-${channel}`} aria-label="Chat">
      <div className="chat-tabs" role="tablist" aria-label="Channels">
        {tabs.map((t) => {
          const unread = Math.max(0, counts[t] - seen[t]);
          return (
            <button key={t} role="tab" aria-selected={channel === t} className={`chat-tab tab-${t} ${channel === t ? 'on' : ''}`} onClick={() => setChannel(t)}>
              {CHANNEL_LABEL[t]}
              {unread > 0 && channel !== t && <span className="unread">{unread}</span>}
            </button>
          );
        })}
      </div>
      <div
        ref={list}
        className="chat-list"
        role="log"
        aria-live="polite"
        aria-relevant="additions"
        onScroll={(e) => {
          const el = e.currentTarget;
          stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
        }}
      >
        <ol className="chat-items">
        {lines.length === 0 && <li className="chat-empty">{channel === 'veil' ? 'Your faction channel. Only the Veil can read this.' : channel === 'afterlife' ? 'The removed speak freely here. The living cannot hear you.' : 'The fire crackles. No one has spoken yet.'}</li>}
        {lines.map((l) => {
          if (l.kind === 'sys')
            return (
              <li key={l.id} className={`chat-line system tone-${l.tone}`}>
                <span className="chat-text">{l.text}</span>
              </li>
            );
          const e = l.e;
          const from = players.get(e.data.from);
          const mine = e.data.from === me?.id;
          if (muted.includes(e.data.from))
            return (
              <li key={e.id} className="chat-line muted-line">
                <span className="chat-text dim">Message from a muted player hidden.</span>
              </li>
            );
          const pinned = pins.includes(e.id);
          return (
            <li key={e.id} className={`chat-line msg ${mine ? 'mine' : ''} ${pinned ? 'pinned' : ''}`}>
              <Portrait avatar={from?.avatar ?? ''} size={30} plain removed={from ? !from.alive && channel === 'public' : false} />
              <div className="chat-body">
                <div className="chat-meta">
                  <span className="chat-name">{from?.name ?? 'Someone'}</span>
                  {from?.isBot && <span className="tag bot">bot</span>}
                  {from?.assisted && <span className="tag bot">assisted</span>}
                  {timestamps && <span className="chat-time">{fmtTime(e.at)}</span>}
                </div>
                {e.data.quote && (
                  <blockquote className="chat-quote">
                    <span className="chat-name">{players.get(e.data.quote.from)?.name ?? 'Someone'}:</span> {e.data.quote.text}
                  </blockquote>
                )}
                <p className="chat-text">{e.data.text}</p>
              </div>
              <div className="chat-actions">
                {canSend && (
                  <button className="icon-btn xs" onClick={() => setQuote(e)} aria-label={`Quote ${from?.name}`} title="Quote">
                    <Icon name="quote" size={14} />
                  </button>
                )}
                <button className={`icon-btn xs ${pinned ? 'on' : ''}`} onClick={() => togglePin(e.id)} aria-label={pinned ? 'Unpin from notebook' : 'Pin to notebook'} aria-pressed={pinned} title="Pin as evidence">
                  <Icon name="pin" size={14} />
                </button>
                {!mine && !from?.isBot && (
                  <>
                    <button className="icon-btn xs" onClick={() => toggleMute(e.data.from)} aria-label={`Mute ${from?.name}`} title="Mute">
                      <Icon name="mute" size={14} />
                    </button>
                    <button className="icon-btn xs" onClick={() => setReporting(e)} aria-label={`Report ${from?.name}`} title="Report">
                      <Icon name="flag" size={14} />
                    </button>
                  </>
                )}
              </div>
            </li>
          );
        })}
        </ol>
      </div>
      <Composer channel={channel} canSend={canSend} closedReason={closedReason} quote={quote} clearQuote={() => setQuote(null)} quoteName={quote ? (players.get(quote.data.from)?.name ?? '') : ''} />
      {muted.length > 0 && (
        <div className="muted-bar">
          Muted: {muted.map((id) => players.get(id)?.name ?? '?').join(', ')}{' '}
          <button className="link-btn" onClick={() => muted.forEach((id) => toggleMute(id))}>
            Unmute all
          </button>
        </div>
      )}
      {reporting && <ReportModal e={reporting} name={players.get(reporting.data.from)?.name ?? ''} onClose={() => setReporting(null)} />}
    </section>
  );
}

function Composer({ channel, canSend, closedReason, quote, clearQuote, quoteName }: { channel: Channel; canSend: boolean; closedReason: string; quote: ClientEvent<'chat.message'> | null; clearQuote: () => void; quoteName: string }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (quote) input.current?.focus();
  }, [quote]);
  const submit = async () => {
    const t = text.trim();
    if (!t || busy) return;
    setBusy(true);
    const ack = await game('chat.send', { channel, text: t, ...(quote ? { quoteId: quote.id } : {}) });
    setBusy(false);
    if (ack.ok) {
      setText('');
      clearQuote();
    }
  };
  if (!canSend)
    return (
      <div className="chat-closed" role="note">
        <Icon name="candle" size={14} /> {closedReason}
      </div>
    );
  return (
    <form
      className="chat-form"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      {quote && (
        <div className="quote-preview">
          <Icon name="quote" size={14} />
          <span>
            <strong>{quoteName}:</strong> {quote.data.text.slice(0, 120)}
          </span>
          <button type="button" className="icon-btn xs" onClick={clearQuote} aria-label="Remove quote">
            <Icon name="close" size={12} />
          </button>
        </div>
      )}
      <div className="chat-input-row">
        <textarea
          ref={input}
          className="text-input chat-input"
          rows={1}
          value={text}
          maxLength={CHAT_MAX_LENGTH}
          placeholder={channel === 'veil' ? 'Whisper to the Veil…' : channel === 'afterlife' ? 'Speak with the departed…' : 'Speak to the lodge…'}
          aria-label={`Message ${CHANNEL_LABEL[channel]}`}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              void submit();
            }
            if (e.key === 'Escape' && quote) clearQuote();
          }}
        />
        <Button type="submit" variant={channel === 'veil' ? 'veil' : 'primary'} disabled={busy || !text.trim()} ariaLabel="Send">
          <Icon name="send" size={16} />
        </Button>
      </div>
      {text.length > CHAT_MAX_LENGTH * 0.8 && (
        <span className="char-count">
          {text.length}/{CHAT_MAX_LENGTH}
        </span>
      )}
    </form>
  );
}

const REASONS = [
  { value: 'harassment', label: 'Harassment or hate' },
  { value: 'spam', label: 'Spam or flooding' },
  { value: 'personal_info', label: 'Sharing personal information' },
  { value: 'cheating', label: 'Cheating (sharing screenshots, ghosting)' },
  { value: 'other', label: 'Something else' },
] as const;

function ReportModal({ e, name, onClose }: { e: ClientEvent<'chat.message'>; name: string; onClose: () => void }) {
  const [reason, setReason] = useState<(typeof REASONS)[number]['value']>('harassment');
  const [note, setNote] = useState('');
  const toast = useStore((s) => s.toast);
  return (
    <Modal title={`Report ${name}`} onClose={onClose}>
      <blockquote className="chat-quote">{e.data.text}</blockquote>
      <fieldset className="radio-list">
        <legend>What is wrong?</legend>
        {REASONS.map((r) => (
          <label key={r.value}>
            <input type="radio" name="reason" checked={reason === r.value} onChange={() => setReason(r.value)} /> {r.label}
          </label>
        ))}
      </fieldset>
      <label className="field">
        <span className="field-label">Anything else (optional)</span>
        <textarea className="text-input" maxLength={300} value={note} onChange={(ev) => setNote(ev.target.value)} rows={3} />
      </label>
      <div className="modal-actions">
        <Button
          variant="danger"
          onClick={async () => {
            const ack = await act('moderation.report', { playerId: e.data.from, eventId: e.id, reason, ...(note.trim() ? { note: note.trim() } : {}) });
            if (ack.ok) {
              toast('Report sent. Thank you — you can also mute them.', 'success');
              onClose();
            }
          }}
        >
          <Icon name="flag" /> Send report
        </Button>
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
      </div>
    </Modal>
  );
}
