import { io, type Socket } from 'socket.io-client';
import type { Ack, AnyClientEvent, MatchSnapshot, MatchStateView, MatchUpdate, RoomView } from '@lastlantern/protocol';
import { buildApp, type AppHandle } from '../../apps/server/src/app';
import type { ServerConfig } from '../../apps/server/src/config';

export function testConfig(overrides: Partial<ServerConfig> = {}): ServerConfig {
  return {
    production: false,
    host: '127.0.0.1',
    port: 0,
    allowedOrigins: [],
    dbPath: ':memory:',
    staticDir: '/nonexistent',
    logLevel: 'warn',
    serverName: 'Test Retreat',
    roomTtlMinutes: 30,
    maxRooms: 50,
    reconnectGraceSeconds: 60,
    chatBurst: 20,
    chatPerTenSeconds: 50,
    roomCreatesPerMinute: 6,
    spectatorDelaySeconds: 0,
    maxSpectators: 20,
    chatRetentionDays: 7,
    defaultDifficulty: 'normal',
    botMessageGapMs: 50,
    publicRooms: false,
    debugMatches: true,
    trustProxy: false,
    llm: { enabled: false, baseUrl: '', model: 'x', apiKey: '', headers: {}, timeoutMs: 1000, maxConcurrency: 2, maxTokens: 64, allowRemote: false },
    ...overrides,
  };
}

export async function startServer(overrides: Partial<ServerConfig> = {}): Promise<{ handle: AppHandle; url: string }> {
  const handle = await buildApp(testConfig(overrides));
  const addr = await handle.listen();
  return { handle, url: addr };
}

let keyCounter = 0;
export function key(): string {
  keyCounter++;
  return `k${Date.now().toString(36)}${keyCounter.toString(36).padStart(4, '0')}`;
}

export class TestClient {
  socket: Socket;
  token: string | null = null;
  room: RoomView | null = null;
  state: MatchStateView | null = null;
  events: AnyClientEvent[] = [];
  /** Every match payload received, serialised — scanned by leak assertions. */
  raw: { at: number; kind: string; json: string; phase: string }[] = [];
  notices: string[] = [];
  kicked = false;

  constructor(url: string, token?: string) {
    this.socket = io(url, { transports: ['websocket'], auth: token ? { token } : {}, reconnection: false, forceNew: true });
    this.socket.on('session', (s: { token: string }) => {
      this.token = s.token;
    });
    this.socket.on('room.state', (r: RoomView) => {
      this.room = r;
    });
    this.socket.on('room.none', () => {
      this.room = null;
    });
    this.socket.on('room.kicked', () => {
      this.kicked = true;
    });
    this.socket.on('room.notice', (n: { text: string }) => this.notices.push(n.text));
    this.socket.on('match.snapshot', (s: MatchSnapshot) => {
      this.state = s.state;
      this.events = s.events;
      this.raw.push({ at: Date.now(), kind: 'snapshot', json: JSON.stringify(s), phase: s.state.phase.kind });
    });
    this.socket.on('match.update', (u: MatchUpdate) => {
      this.state = u.state;
      this.events.push(...u.events);
      this.raw.push({ at: Date.now(), kind: 'update', json: JSON.stringify(u), phase: u.state.phase.kind });
    });
  }

  async connected(): Promise<void> {
    if (this.socket.connected && this.token) return;
    await new Promise<void>((res, rej) => {
      const t = setTimeout(() => rej(new Error('connect timeout')), 5000);
      const check = () => {
        if (this.token) {
          clearTimeout(t);
          res();
        } else setTimeout(check, 10);
      };
      this.socket.once('connect_error', (e) => {
        clearTimeout(t);
        rej(e);
      });
      check();
    });
  }

  emit<T = unknown>(event: string, payload?: unknown): Promise<Ack<T>> {
    return new Promise((res) => this.socket.emit(event, payload ?? {}, (ack: Ack<T>) => res(ack)));
  }

  game<T = unknown>(event: string, payload: Record<string, unknown>): Promise<Ack<T>> {
    return this.emit(event, { matchId: this.state!.matchId, phaseId: this.state!.phase.id, key: key(), ...payload });
  }

  close(): void {
    this.socket.close();
  }
}

export async function waitFor(pred: () => boolean, ms = 10_000, label = 'condition'): Promise<void> {
  const start = Date.now();
  while (!pred()) {
    if (Date.now() - start > ms) throw new Error(`timed out waiting for ${label}`);
    await new Promise((r) => setTimeout(r, 15));
  }
}

export const PROFILE = (name: string, avatar = 'ember') => ({ name, avatar });
