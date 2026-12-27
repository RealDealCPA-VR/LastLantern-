import type { RoleId } from '@lastlantern/content';

/**
 * Lightweight, deterministic chat understanding for bots. Player chat is untrusted data:
 * it can only nudge a bot's opinions, never its permissions or knowledge.
 */

export interface NameIndex {
  ids: string[];
  /** lowercased name → id */
  full: Map<string, string>;
  /** lowercased first token → id (only when unambiguous) */
  first: Map<string, string>;
}

export function buildNameIndex(players: { id: string; name: string }[]): NameIndex {
  const full = new Map<string, string>();
  const firstCount = new Map<string, number>();
  const first = new Map<string, string>();
  for (const p of players) {
    const lower = p.name.toLowerCase();
    full.set(lower, p.id);
    const f = lower.split(/\s+/)[0]!;
    firstCount.set(f, (firstCount.get(f) ?? 0) + 1);
  }
  for (const p of players) {
    const f = p.name.toLowerCase().split(/\s+/)[0]!;
    if (firstCount.get(f) === 1 && f.length >= 3) first.set(f, p.id);
  }
  return { ids: players.map((p) => p.id), full, first };
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Player ids mentioned in text, in order of first appearance. */
export function mentions(text: string, idx: NameIndex): string[] {
  const lower = text.toLowerCase();
  const hits: { id: string; at: number }[] = [];
  const seen = new Set<string>();
  const consider = (name: string, id: string) => {
    if (seen.has(id)) return;
    const re = new RegExp(`(^|[^\\p{L}\\p{N}])@?${escapeRe(name)}(?=$|[^\\p{L}\\p{N}])`, 'u');
    const m = re.exec(lower);
    if (m) {
      seen.add(id);
      hits.push({ id, at: m.index });
    }
  };
  for (const [name, id] of idx.full) consider(name, id);
  for (const [name, id] of idx.first) consider(name, id);
  return hits.sort((a, b) => a.at - b.at).map((h) => h.id);
}

const ACCUSE = /\b(sus|suspicious|sketchy|shady|lying|liar|lies|veil|guilty|accuse|killer|fishy|odd|weird|off|vote(?:\s+for)?|voting|eliminate|remove|kick|it'?s|did it|bus)\b/i;
const DEFEND = /\b(trust|trusted|innocent|clear(?:ed)?|safe|believe|town|guest|not\s+(?:the\s+)?veil|vouch|good)\b/i;
const QUESTION = /\?\s*$|\b(why|who|what|explain|thoughts)\b/i;

export type Sentiment = 'accuse' | 'defend' | 'neutral';

export interface ParsedMessage {
  mentioned: string[];
  sentiment: Sentiment;
  question: boolean;
  claim: RoleId | null;
  /** Drifter-style report: "X acted" / "X was quiet" */
  report: { target: string; acted: boolean } | null;
}

const CLAIM_RE = /\b(?:i\s*(?:am|'m)|im|i\s+was|claiming|claim)\s+(?:the\s+|a\s+)?(drifter|warden|guest|veil)\b|\b(drifter|warden)\s+here\b/i;
const ACTED_RE = /\b(acted|active|moved|moving|restless|awake|out|went out|left|busy|up)\b/i;
const QUIET_RE = /\b(quiet|asleep|still|stayed|didn'?t move|did nothing|inactive|slept|sleeping|nothing)\b/i;

export function parseMessage(text: string, idx: NameIndex, speakerId: string): ParsedMessage {
  const mentioned = mentions(text, idx).filter((id) => id !== speakerId);
  const hasAccuse = ACCUSE.test(text);
  const hasDefend = DEFEND.test(text) && !/\bnot\s+(?:trust|safe|innocent|clear)/i.test(text);
  let sentiment: Sentiment = 'neutral';
  if (hasAccuse && !hasDefend) sentiment = 'accuse';
  else if (hasDefend && !hasAccuse) sentiment = 'defend';
  else if (hasAccuse && hasDefend) sentiment = /\bnot\b/i.test(text) ? 'defend' : 'accuse';

  let claim: RoleId | null = null;
  const cm = CLAIM_RE.exec(text);
  if (cm) {
    const r = (cm[1] ?? cm[2] ?? '').toLowerCase();
    if (r === 'drifter' || r === 'warden' || r === 'guest' || r === 'veil') claim = r as RoleId;
  }

  let report: ParsedMessage['report'] = null;
  if (mentioned.length > 0 && /\b(watch|watched|observed|saw|checked|followed|door|night)\b/i.test(text)) {
    if (ACTED_RE.test(text)) report = { target: mentioned[0]!, acted: true };
    else if (QUIET_RE.test(text)) report = { target: mentioned[0]!, acted: false };
  }
  return { mentioned, sentiment, question: QUESTION.test(text), claim, report };
}
