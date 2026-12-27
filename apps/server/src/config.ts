import { resolve } from 'node:path';

/**
 * All operator configuration comes from environment variables (see .env.example).
 * Every value has a safe default so `pnpm dev` and `docker compose up` work with no setup.
 */

function str(name: string, fallback: string): string {
  const v = process.env[name];
  return v === undefined || v === '' ? fallback : v;
}

function num(name: string, fallback: number, min = -Infinity, max = Infinity): number {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n)) throw new Error(`${name} must be a number (got "${raw}")`);
  return Math.min(max, Math.max(min, n));
}

function bool(name: string, fallback: boolean): boolean {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  return /^(1|true|yes|on)$/i.test(raw);
}

export interface ServerConfig {
  production: boolean;
  host: string;
  port: number;
  /** Comma-separated origins allowed to open sockets. Empty = same-origin only (plus localhost in dev). */
  allowedOrigins: string[];
  dbPath: string;
  staticDir: string;
  logLevel: string;
  serverName: string;
  roomTtlMinutes: number;
  maxRooms: number;
  reconnectGraceSeconds: number;
  chatBurst: number;
  chatPerTenSeconds: number;
  /** Seconds the public spectator feed lags the live match (FR-20). */
  spectatorDelaySeconds: number;
  /** Spectators per room; 0 turns spectating off server-wide. */
  maxSpectators: number;
  /** Rooms one IP address may create per minute (solo matches count). */
  roomCreatesPerMinute: number;
  chatRetentionDays: number;
  defaultDifficulty: 'easy' | 'normal' | 'hard';
  botMessageGapMs: number;
  publicRooms: boolean;
  debugMatches: boolean;
  trustProxy: boolean;
  llm: {
    enabled: boolean;
    baseUrl: string;
    model: string;
    apiKey: string;
    headers: Record<string, string>;
    timeoutMs: number;
    maxConcurrency: number;
    maxTokens: number;
    allowRemote: boolean;
  };
}

function parseHeaders(raw: string): Record<string, string> {
  if (!raw.trim()) return {};
  try {
    const obj = JSON.parse(raw) as unknown;
    if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
      return Object.fromEntries(Object.entries(obj).filter(([, v]) => typeof v === 'string')) as Record<string, string>;
    }
  } catch {
    /* fall through */
  }
  throw new Error('LLM_HEADERS must be a JSON object of string values');
}

export function loadConfig(): ServerConfig {
  const production = process.env.NODE_ENV === 'production';
  const debugMatches = bool('DEBUG_MATCHES', !production);
  if (production && debugMatches) {
    throw new Error('DEBUG_MATCHES cannot be enabled when NODE_ENV=production.');
  }
  const baseUrl = str('LLM_BASE_URL', '');
  return {
    production,
    host: str('HOST', production ? '0.0.0.0' : '127.0.0.1'),
    port: num('PORT', 8787, 1, 65535),
    allowedOrigins: str('ALLOWED_ORIGINS', '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
    dbPath: resolve(str('DB_PATH', './data/last-lantern.sqlite')),
    staticDir: resolve(str('STATIC_DIR', resolve(import.meta.dirname ?? '.', '../../web/dist'))),
    logLevel: str('LOG_LEVEL', production ? 'info' : 'info'),
    serverName: str('SERVER_NAME', 'Blackpine Retreat'),
    roomTtlMinutes: num('ROOM_TTL_MINUTES', 30, 1, 24 * 60),
    maxRooms: num('MAX_ROOMS', 200, 1, 10_000),
    reconnectGraceSeconds: num('RECONNECT_GRACE_SECONDS', 60, 5, 3600),
    chatBurst: num('CHAT_BURST', 4, 1, 50),
    chatPerTenSeconds: num('CHAT_PER_10S', 6, 1, 100),
    roomCreatesPerMinute: num('ROOM_CREATES_PER_MINUTE', 6, 1, 1000),
    spectatorDelaySeconds: num('SPECTATOR_DELAY_SECONDS', 10, 0, 300),
    maxSpectators: num('MAX_SPECTATORS', 20, 0, 500),
    chatRetentionDays: num('CHAT_RETENTION_DAYS', 7, 0, 3650),
    defaultDifficulty: (['easy', 'normal', 'hard'] as const).find((d) => d === str('BOT_DIFFICULTY', 'normal')) ?? 'normal',
    botMessageGapMs: num('BOT_MESSAGE_GAP_MS', 1100, 0, 10_000),
    publicRooms: bool('PUBLIC_ROOMS', false),
    debugMatches,
    trustProxy: bool('TRUST_PROXY', false),
    llm: {
      enabled: bool('LLM_ENABLED', false) && baseUrl !== '',
      baseUrl,
      model: str('LLM_MODEL', 'llama3.1'),
      apiKey: str('LLM_API_KEY', ''),
      headers: parseHeaders(str('LLM_HEADERS', '')),
      timeoutMs: num('LLM_TIMEOUT_MS', 6000, 500, 60_000),
      maxConcurrency: num('LLM_MAX_CONCURRENCY', 2, 1, 32),
      maxTokens: num('LLM_MAX_TOKENS', 160, 16, 2048),
      allowRemote: bool('LLM_ALLOW_REMOTE', false),
    },
  };
}
