import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import Fastify, { type FastifyInstance } from 'fastify';
import fastifyStatic from '@fastify/static';
import { Server as IOServer, type Socket } from 'socket.io';
import type { ZodType } from 'zod';
import { RULESET_VERSION } from '@lastlantern/content';
import {
  AddBotSchema,
  BallotSubmitSchema,
  ChatSendSchema,
  KickSchema,
  LobbyChatSchema,
  NightSubmitSchema,
  PhaseReadySchema,
  ProfileSchema,
  QuickJoinSchema,
  ReadySchema,
  RemoveBotSchema,
  ReportSchema,
  RoomConfigureSchema,
  RoomCreateSchema,
  RoomJoinSchema,
  SpectateSchema,
  TakeoverSchema,
  type Ack,
  type OpenTableView,
  type ServerInfo,
} from '@lastlantern/protocol';
import type { Command } from '@lastlantern/rules';
import type { ServerConfig } from './config';
import { Store } from './db';
import { LlmGateway } from './llm';
import { RoomManager } from './manager';
import type { Room, RoomDeps } from './room';
import { LatencyWindow, Lru, RateLimiter, newId, safeEqual, secretToken, sha256Hex } from './util';

export const VERSION = '1.0.0';

interface SocketData {
  sessionId: string;
  token: string;
  ip: string;
}

type GameSocket = Socket<Record<string, (...args: unknown[]) => void>, Record<string, (...args: unknown[]) => void>, Record<string, never>, SocketData>;

export interface AppHandle {
  app: FastifyInstance;
  io: IOServer;
  manager: RoomManager;
  store: Store;
  metrics: RoomDeps['metrics'];
  llm: LlmGateway | null;
  listen: () => Promise<string>;
  close: () => Promise<void>;
}

const SESSION_IDLE_MS = 24 * 60 * 60 * 1000;

export async function buildApp(config: ServerConfig, opts: { fetchImpl?: typeof fetch } = {}): Promise<AppHandle> {
  const app = Fastify({
    logger: {
      level: config.logLevel,
      redact: { paths: ['req.headers.cookie', 'req.headers.authorization', '*.token', '*.secret', '*.apiKey'], censor: '[redacted]' },
    },
    trustProxy: config.trustProxy,
    bodyLimit: 16 * 1024,
  });
  const log: RoomDeps['log'] = (level, msg, extra) => app.log[level](extra ?? {}, msg);
  const store = new Store(config.dbPath);
  const llm = config.llm.enabled ? new LlmGateway(config.llm, (l, m, e) => log(l, m, e), opts.fetchImpl) : null;
  const metrics: RoomDeps['metrics'] = {
    commandLatency: new LatencyWindow(),
    phaseCommitLatency: new LatencyWindow(),
    commands: 0,
    matchesStarted: 0,
    matchesCompleted: 0,
  };

  // --------------------------------------------------------------- HTTP

  app.addHook('onSend', async (req, reply, payload) => {
    reply.header('x-content-type-options', 'nosniff');
    reply.header('referrer-policy', 'no-referrer');
    reply.header('x-frame-options', 'DENY');
    reply.header('permissions-policy', 'camera=(), microphone=(), geolocation=()');
    reply.header(
      'content-security-policy',
      "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' ws: wss:; media-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
    );
    if (req.url.startsWith('/api/')) reply.header('cache-control', 'no-store');
    return payload;
  });

  const startedAt = Date.now();
  app.get('/api/health', async () => ({ ok: true, version: VERSION, uptimeSeconds: Math.round((Date.now() - startedAt) / 1000), ...manager.stats() }));
  app.get('/api/info', async (): Promise<ServerInfo> => ({
    name: config.serverName,
    version: VERSION,
    rulesetVersion: RULESET_VERSION,
    llmAvailable: !!llm?.available,
    publicRooms: config.publicRooms,
    spectators: config.maxSpectators > 0,
    spectatorDelaySeconds: config.spectatorDelaySeconds,
    production: config.production,
  }));
  app.get('/api/metrics', async () => ({
    ...manager.stats(),
    commands: metrics.commands,
    matchesStarted: metrics.matchesStarted,
    matchesCompleted: metrics.matchesCompleted,
    commandLatencyMs: { p50: metrics.commandLatency.p(0.5), p95: metrics.commandLatency.p(0.95), samples: metrics.commandLatency.count },
    phaseCommitLatencyMs: { p50: metrics.phaseCommitLatency.p(0.5), p95: metrics.phaseCommitLatency.p(0.95), samples: metrics.phaseCommitLatency.count },
    reports: store.countReports(),
    history: store.matchStats(),
    llm: llm ? { available: llm.available, ...llm.stats } : { available: false },
  }));

  const indexPath = join(config.staticDir, 'index.html');
  const hasStatic = existsSync(indexPath);
  if (hasStatic) {
    await app.register(fastifyStatic, {
      root: config.staticDir,
      wildcard: true,
      setHeaders: (res, path) => {
        if (/\/assets\//.test(path.replace(/\\/g, '/'))) res.header('cache-control', 'public, max-age=31536000, immutable');
        else res.header('cache-control', 'no-cache');
      },
    });
  }
  // index.html is re-read per request so a rebuilt client is picked up without a restart.
  const readIndex = (): string | null => {
    try {
      return readFileSync(indexPath, 'utf8');
    } catch {
      return null;
    }
  };
  app.setNotFoundHandler((req, reply) => {
    const path = req.url.split('?')[0] ?? '';
    // Never answer a missing script/style/font with HTML — that only hides the real error.
    const looksLikeFile = path.startsWith('/assets/') || /\.[a-z0-9]{1,8}$/i.test(path);
    const html = req.method === 'GET' && hasStatic && !looksLikeFile && !path.startsWith('/api/') && !path.startsWith('/socket.io') ? readIndex() : null;
    if (html) {
      return reply.type('text/html').header('cache-control', 'no-cache').send(html);
    }
    return reply.code(404).send({ ok: false, error: 'Not found' });
  });

  // ------------------------------------------------------------- sockets

  const io = new IOServer(app.server, {
    path: '/socket.io',
    maxHttpBufferSize: 16 * 1024,
    pingInterval: 10_000,
    pingTimeout: 8_000,
    serveClient: false,
    cors: config.allowedOrigins.length ? { origin: config.allowedOrigins, credentials: false } : undefined,
    allowRequest: (req, cb) => {
      const origin = req.headers.origin;
      if (!origin) return cb(null, true); // non-browser clients (tests, CLI) cannot ride a user's session
      try {
        const o = new URL(origin);
        const host = req.headers.host ?? '';
        const sameHost = o.host === host;
        const listed = config.allowedOrigins.includes(origin);
        const devLocal = !config.production && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(o.hostname);
        cb(null, sameHost || listed || devLocal);
      } catch {
        cb(null, false);
      }
    },
  });

  const deps: RoomDeps = {
    config,
    store,
    emit: (channel, event, payload) => io.to(channel).emit(event, payload),
    llm,
    metrics,
    log,
  };
  const manager = new RoomManager(deps, store);
  const restored = manager.restoreAll(Date.now());
  if (restored) log('info', 'restored rooms after restart', { rooms: restored });

  const generalLimiter = new RateLimiter(30, 15 / 1000);
  const chatLimiter = new RateLimiter(config.chatBurst, config.chatPerTenSeconds / 10_000);
  const joinLimiter = new RateLimiter(12, 12 / 60_000);
  const listLimiter = new RateLimiter(30, 30 / 60_000);

  /** Open tables, fullest first so players gather instead of scattering. */
  const openTables = (): OpenTableView[] =>
    [...manager.rooms.values()]
      .filter((r) => r.isDiscoverable())
      .map((r) => {
        const host = r.member(r.hostId);
        return {
          code: r.code,
          hostName: host?.name ?? 'Host',
          hostAvatar: host?.avatar ?? 'ember',
          humans: r.humans().length,
          bots: r.members.filter((m) => m.isBot).length,
          seats: r.settings.seats,
          openSeats: r.openHumanSeats(),
          speed: r.settings.speed,
          difficulty: r.settings.difficulty,
          llmBots: r.settings.llmBots,
          createdAt: r.createdAt,
        };
      })
      .sort((a, b) => b.humans - a.humans || a.createdAt - b.createdAt)
      .slice(0, 50);
  const createLimiter = new RateLimiter(config.roomCreatesPerMinute, config.roomCreatesPerMinute / 60_000);
  const idempotency = new Map<string, Lru<Ack>>();

  io.use((socket: GameSocket, next) => {
    const now = Date.now();
    const raw = (socket.handshake.auth as { token?: unknown } | undefined)?.token;
    let sessionId: string | null = null;
    if (typeof raw === 'string' && raw.length >= 20 && raw.length <= 100) {
      const found = store.findSession(sha256Hex(raw));
      if (found && now - found.last_seen < SESSION_IDLE_MS) sessionId = found.session_id;
    }
    sessionId ??= newId('s', 12);
    const token = secretToken(32);
    store.rotateSession(sessionId, sha256Hex(token), now);
    socket.data.sessionId = sessionId;
    socket.data.token = token;
    socket.data.ip = socket.handshake.address;
    next();
  });

  const ok = (data?: unknown): Ack => (data === undefined ? { ok: true } : { ok: true, data });
  const err = (code: string, error: string): Ack => ({ ok: false, code, error });

  function parse<T>(schema: ZodType<T>, payload: unknown): { ok: true; value: T } | { ok: false; ack: Ack } {
    const r = schema.safeParse(payload);
    if (r.success) return { ok: true, value: r.data };
    const first = r.error.issues[0];
    return { ok: false, ack: err('bad_input', first ? `${first.path.join('.') || 'input'}: ${first.message}` : 'Invalid input.') };
  }

  function attach(socket: GameSocket, room: Room, memberId: string): void {
    for (const ch of socket.rooms) if (ch !== socket.id) void socket.leave(ch);
    void socket.join(room.channel());
    void socket.join(room.memberChannel(memberId));
    room.setConnected(memberId, true, Date.now());
    socket.emit('room.state', room.view(memberId));
    if (room.match) room.sendSnapshot(memberId, Date.now());
  }

  function leaveCurrent(socket: GameSocket): void {
    const seat = manager.seatOf(socket.data.sessionId);
    if (!seat) return;
    seat.room.removeMember(seat.memberId, Date.now(), 'left');
    manager.unbind(socket.data.sessionId);
    for (const ch of socket.rooms) if (ch !== socket.id) void socket.leave(ch);
    if (seat.room.humans().length === 0) manager.delete(seat.room.code);
  }

  io.on('connection', (raw) => {
    const socket = raw as GameSocket;
    const sid = socket.data.sessionId;
    socket.emit('session', { token: socket.data.token });
    const existing = manager.seatOf(sid);
    if (existing) attach(socket, existing.room, existing.memberId);
    else socket.emit('room.none', {});

    type Handler = (payload: unknown, seat: { room: Room; memberId: string } | null) => Ack | Promise<Ack>;
    const on = (event: string, needsSeat: boolean, handler: Handler) => {
      socket.on(event, async (payload: unknown, cb?: unknown) => {
        const reply = typeof cb === 'function' ? (cb as (a: Ack) => void) : () => {};
        try {
          if (!generalLimiter.take(sid)) return reply(err('rate_limited', 'Slow down a little.'));
          const seat = manager.seatOf(sid);
          if (needsSeat && !seat) return reply(err('not_in_room', 'You are not in a room.'));
          const result = await handler(payload, seat);
          reply(result);
          seat?.room.flush();
        } catch (e) {
          log('error', 'handler failed', { event, err: String(e) });
          reply(err('server_error', 'Something went wrong. Try again.'));
        }
      });
    };

    on('room.create', false, (payload) => {
      if (!createLimiter.take(socket.data.ip)) return err('rate_limited', 'Too many rooms created. Wait a minute.');
      const p = parse(RoomCreateSchema, payload);
      if (!p.ok) return p.ack;
      if (p.value.debug && !config.debugMatches) return err('forbidden', 'Debug matches are disabled on this server.');
      if (manager.rooms.size >= config.maxRooms) return err('capacity', 'The retreat is full right now. Try again soon.');
      stopWatching();
      leaveCurrent(socket);
      const now = Date.now();
      const room = manager.create(now);
      if (p.value.debug) {
        room.debugSeed = p.value.debug.seed ?? null;
        room.debugTimeScale = p.value.debug.timeScale ?? 1;
      }
      const m = room.addHuman(sid, p.value.name, p.value.avatar, now);
      manager.bind(sid, room, m.id);
      if (p.value.solo) {
        room.solo = true;
        room.settings.linkOnly = true;
        room.settings.seats = p.value.solo.seats;
        room.settings.speed = p.value.solo.speed;
        room.settings.difficulty = p.value.solo.difficulty;
        room.settings.fillWithBots = true;
        room.settings.llmBots = !!p.value.solo.llmBots && !!llm?.available;
      }
      attach(socket, room, m.id);
      if (room.solo) {
        const started = room.startMatch(m.id, now);
        if (!started.ok) return started;
      }
      room.flush();
      return ok({ code: room.code, secret: room.inviteSecret, memberId: m.id });
    });

    on('room.join', false, (payload) => {
      const p = parse(RoomJoinSchema, payload);
      if (!p.ok) return p.ack;
      const ipKey = `${socket.data.ip}`;
      if (!joinLimiter.take(ipKey, Date.now(), 0)) return err('rate_limited', 'Too many attempts. Wait a minute.');
      const room = manager.get(p.value.code);
      const fail = (code: string, msg: string) => {
        joinLimiter.take(ipKey);
        return err(code, msg);
      };
      if (!room) return fail('not_found', 'No room with that code.');
      const current = manager.seatOf(sid);
      if (current?.room === room) {
        attach(socket, room, current.memberId);
        return ok({ code: room.code, memberId: current.memberId, rejoined: true });
      }
      if (room.banned.has(sid)) return fail('forbidden', 'You cannot rejoin this room.');
      const secretOk = !!p.value.secret && safeEqual(p.value.secret, room.inviteSecret);
      if (p.value.secret && !secretOk) return fail('bad_invite', 'That invite link is not valid.');
      if (room.settings.linkOnly && !secretOk) return fail('invite_required', 'This room only accepts its invite link.');
      return seat(room, p.value.name, p.value.avatar);
    });

    /** Shared by join and quick join: the room has already passed its access checks. */
    function seat(room: Room, name: string, avatar: string) {
      if (room.status !== 'lobby') return err('in_progress', 'A match is in progress. Ask the host to let you in for the rematch.');
      if (room.isFull()) return err('full', 'That room is full.');
      stopWatching();
      leaveCurrent(socket);
      const now = Date.now();
      const m = room.addHuman(sid, name, avatar, now);
      manager.bind(sid, room, m.id);
      attach(socket, room, m.id);
      room.flush();
      return ok({ code: room.code, memberId: m.id });
    }

    // ------------------------------------------------------------ spectating (FR-20)
    let watching: Room | null = null;
    const stopWatching = () => {
      if (!watching) return;
      watching.removeSpectator(socket.id, Date.now());
      void socket.leave(watching.specChannel());
      watching.flush();
      watching = null;
    };

    on('room.spectate', false, (payload) => {
      const p = parse(SpectateSchema, payload);
      if (!p.ok) return p.ack;
      const ipKey = `${socket.data.ip}`;
      if (!joinLimiter.take(ipKey, Date.now(), 0)) return err('rate_limited', 'Too many attempts. Wait a minute.');
      const room = manager.get(p.value.code);
      if (!room) {
        joinLimiter.take(ipKey);
        return err('not_found', 'No room with that code.');
      }
      if (config.maxSpectators === 0) return err('disabled', 'This server does not allow spectators.');
      if (!room.settings.allowSpectators) return err('forbidden', 'This table is not open to spectators.');
      if (room.banned.has(sid)) return err('forbidden', 'You cannot watch this room.');
      const secretOk = !!p.value.secret && safeEqual(p.value.secret, room.inviteSecret);
      if (p.value.secret && !secretOk) {
        joinLimiter.take(ipKey);
        return err('bad_invite', 'That invite link is not valid.');
      }
      if ((room.settings.linkOnly || room.solo) && !secretOk) return err('invite_required', 'This room only accepts its invite link.');
      if (manager.seatOf(sid)) return err('seated', 'Leave your current room before watching another.');
      if (watching !== room && room.spectators.size >= config.maxSpectators) return err('full', 'The gallery is full.');
      stopWatching();
      watching = room;
      void socket.join(room.specChannel());
      room.addSpectator(socket.id, Date.now());
      room.flush();
      return ok({ code: room.code, delaySeconds: config.spectatorDelaySeconds });
    });

    on('spectate.leave', false, () => {
      stopWatching();
      return ok();
    });

    on('rooms.list', false, () => {
      if (!config.publicRooms) return err('disabled', 'This server does not list public rooms.');
      if (!listLimiter.take(`${socket.data.ip}`)) return err('rate_limited', 'Slow down a little.');
      const live = [...manager.rooms.values()]
        .filter((r) => r.settings.listed && r.settings.allowSpectators && config.maxSpectators > 0 && r.status === 'in_match' && r.spectators.size < config.maxSpectators)
        .slice(0, 20)
        .map((r) => ({ code: r.code, hostName: r.member(r.hostId)?.name ?? 'Host', hostAvatar: r.member(r.hostId)?.avatar ?? 'ember', players: r.match?.state.players.length ?? 0, round: r.match?.state.phase.round ?? 0, watching: r.spectators.size }));
      return ok({ tables: openTables(), live });
    });

    on('rooms.quickJoin', false, (payload) => {
      if (!config.publicRooms) return err('disabled', 'This server does not list public rooms.');
      const p = parse(QuickJoinSchema, payload);
      if (!p.ok) return p.ack;
      if (!joinLimiter.take(`${socket.data.ip}`, Date.now(), 0)) return err('rate_limited', 'Too many attempts. Wait a minute.');
      const current = manager.seatOf(sid);
      const pick = openTables()
        .map((t) => manager.get(t.code)!)
        .find((r) => r !== current?.room && !r.banned.has(sid));
      if (!pick) return err('not_found', 'No open tables right now. Host one and list it.');
      return seat(pick, p.value.name, p.value.avatar);
    });

    on('room.leave', false, () => {
      const seat = manager.seatOf(sid);
      leaveCurrent(socket);
      seat?.room.flush();
      socket.emit('room.none', {});
      return ok();
    });

    on('room.profile', true, (payload, seat) => {
      const p = parse(ProfileSchema, payload);
      if (!p.ok) return p.ack;
      const { room, memberId } = seat!;
      if (room.status === 'in_match') return err('wrong_phase', 'You cannot change identity mid-match.');
      const m = room.member(memberId)!;
      m.name = room.uniqueName(p.value.name, memberId);
      m.avatar = p.value.avatar;
      room.touch(Date.now());
      return ok();
    });

    on('room.ready', true, (payload, seat) => {
      const p = parse(ReadySchema, payload);
      if (!p.ok) return p.ack;
      const m = seat!.room.member(seat!.memberId)!;
      m.ready = p.value.ready;
      seat!.room.touch(Date.now());
      return ok();
    });

    const hostOnly = (seat: { room: Room; memberId: string } | null): Ack | null =>
      seat!.room.hostId === seat!.memberId ? null : err('forbidden', 'Only the host can do that.');

    on('room.configure', true, (payload, seat) => {
      const denied = hostOnly(seat);
      if (denied) return denied;
      const p = parse(RoomConfigureSchema, payload);
      if (!p.ok) return p.ack;
      return seat!.room.configure(p.value, Date.now());
    });

    on('room.addBot', true, (payload, seat) => {
      const denied = hostOnly(seat);
      if (denied) return denied;
      const p = parse(AddBotSchema, payload ?? {});
      if (!p.ok) return p.ack;
      const { room } = seat!;
      if (room.status === 'in_match') return err('wrong_phase', 'Bots can only be added in the lobby.');
      let added = 0;
      for (let i = 0; i < (p.value.count ?? 1); i++) if (room.addBot(Date.now())) added++;
      if (!added) return err('full', 'The table is full.');
      room.touch(Date.now());
      return ok({ added });
    });

    on('room.removeBot', true, (payload, seat) => {
      const denied = hostOnly(seat);
      if (denied) return denied;
      const p = parse(RemoveBotSchema, payload);
      if (!p.ok) return p.ack;
      const { room } = seat!;
      const m = room.member(p.value.playerId);
      if (!m?.isBot) return err('bad_input', 'That seat is not a bot.');
      if (room.status === 'in_match') return err('wrong_phase', 'Bots can only be removed in the lobby.');
      room.removeMember(m.id, Date.now(), 'bot');
      return ok();
    });

    on('room.kick', true, (payload, seat) => {
      const denied = hostOnly(seat);
      if (denied) return denied;
      const p = parse(KickSchema, payload);
      if (!p.ok) return p.ack;
      const { room } = seat!;
      const m = room.member(p.value.playerId);
      if (!m || m.isBot || m.id === seat!.memberId) return err('bad_input', 'You cannot remove that seat.');
      if (room.status === 'in_match') return err('wrong_phase', 'Players can only be removed in the lobby.');
      if (m.sessionId) {
        room.banned.add(m.sessionId);
        manager.unbind(m.sessionId);
        io.to(room.memberChannel(m.id)).emit('room.kicked', {});
        io.in(room.memberChannel(m.id)).socketsLeave([room.channel(), room.memberChannel(m.id)]);
      }
      room.removeMember(m.id, Date.now(), 'kicked');
      return ok();
    });

    on('room.takeover', true, (payload, seat) => {
      const p = parse(TakeoverSchema, payload);
      if (!p.ok) return p.ack;
      return seat!.room.allowTakeover(seat!.memberId, p.value.playerId, p.value.allow, Date.now());
    });

    on('lobby.chat', true, (payload, seat) => {
      if (!chatLimiter.take(sid)) return err('rate_limited', 'You are sending messages too quickly.');
      const p = parse(LobbyChatSchema, payload);
      if (!p.ok) return p.ack;
      return seat!.room.lobbySay(seat!.memberId, p.value.text, Date.now());
    });

    on('match.start', true, (_payload, seat) => seat!.room.startMatch(seat!.memberId, Date.now()));

    on('match.sync', true, (_payload, seat) => {
      socket.emit('room.state', seat!.room.view(seat!.memberId));
      seat!.room.sendSnapshot(seat!.memberId, Date.now());
      return ok();
    });

    on('match.rematch', true, (_payload, seat) => seat!.room.rematch(seat!.memberId, Date.now()));

    on('moderation.report', true, (payload, seat) => {
      const p = parse(ReportSchema, payload);
      if (!p.ok) return p.ack;
      const { room, memberId } = seat!;
      if (!room.member(p.value.playerId) || p.value.playerId === memberId) return err('bad_input', 'Unknown player.');
      store.addReport({
        room: room.code,
        match: room.match?.state.matchId ?? null,
        reporter: memberId,
        target: p.value.playerId,
        eventId: p.value.eventId ?? null,
        reason: p.value.reason,
        note: p.value.note ?? null,
        at: Date.now(),
      });
      log('warn', 'player report filed', { room: room.code, reason: p.value.reason });
      return ok();
    });

    // Gameplay commands: identical acknowledgement envelopes regardless of role.
    const gameplay = (event: string, schema: ZodType<{ matchId: string; phaseId: number; key: string }>, build: (v: never, memberId: string, room: Room) => Command | Ack) => {
      on(event, true, (payload, seat) => {
        const p = parse(schema, payload);
        if (!p.ok) return p.ack;
        const { room, memberId } = seat!;
        const cacheKey = `${sid}`;
        let cache = idempotency.get(cacheKey);
        if (!cache) {
          cache = new Lru<Ack>(256);
          idempotency.set(cacheKey, cache);
        }
        const prior = cache.get(p.value.key);
        if (prior) return prior;
        const rt = room.match;
        if (!rt || rt.state.matchId !== p.value.matchId) return err('stale_match', 'That match is no longer running.');
        const m = room.member(memberId);
        if (m?.botControlled && !m.reclaimPending) return err('assisted', 'A bot is holding your seat until the next phase.');
        const built = build(p.value as never, memberId, room);
        if ('ok' in built) return built;
        const r = room.command(built, Date.now());
        const ack: Ack = r.ok ? { ok: true } : { ok: false, code: r.code, error: r.message };
        cache.set(p.value.key, ack);
        return ack;
      });
    };

    gameplay('chat.send', ChatSendSchema, (v: { phaseId: number; channel: 'public' | 'veil' | 'afterlife'; text: string; quoteId?: string }, memberId, room) => {
      if (!chatLimiter.take(sid)) return err('rate_limited', 'You are sending messages too quickly.');
      const quote = v.quoteId ? room.resolveQuote(memberId, v.quoteId) : null;
      if (v.quoteId && !quote) return err('bad_input', 'That message cannot be quoted.');
      return { type: 'chat', actor: memberId, phaseId: v.phaseId, channel: v.channel, text: v.text, quote };
    });
    gameplay('night.submit', NightSubmitSchema, (v: { phaseId: number; targetId: string | null }, memberId) => ({ type: 'night', actor: memberId, phaseId: v.phaseId, targetId: v.targetId }));
    gameplay('ballot.submit', BallotSubmitSchema, (v: { phaseId: number; targetId: string }, memberId) => ({ type: 'ballot', actor: memberId, phaseId: v.phaseId, targetId: v.targetId }));
    gameplay('phase.ready', PhaseReadySchema, (v: { phaseId: number; ready: boolean }, memberId) => ({ type: 'ready', actor: memberId, phaseId: v.phaseId, ready: v.ready }));

    socket.on('disconnect', () => {
      stopWatching();
      const seat = manager.seatOf(sid);
      if (!seat) return;
      void (async () => {
        const sockets = await io.in(seat.room.memberChannel(seat.memberId)).fetchSockets();
        if (sockets.length === 0) {
          seat.room.setConnected(seat.memberId, false, Date.now());
          seat.room.flush();
          seat.room.broadcastMatch(Date.now());
        }
      })();
    });
  });

  // -------------------------------------------------------------- driver

  const ticker = setInterval(() => {
    const now = Date.now();
    for (const room of manager.rooms.values()) {
      try {
        room.step(now);
        room.flush();
      } catch (e) {
        log('error', 'room step failed', { room: room.code, err: String(e) });
      }
    }
  }, 100);

  const janitor = setInterval(() => {
    const now = Date.now();
    const expired = manager.sweep(now, config.roomTtlMinutes * 60_000);
    if (expired.length) log('info', 'rooms expired', { count: expired.length });
    generalLimiter.sweep(now);
    chatLimiter.sweep(now);
    joinLimiter.sweep(now);
    createLimiter.sweep(now);
    store.pruneSessions(now - SESSION_IDLE_MS);
    if (config.chatRetentionDays > 0) store.pruneMatches(now - config.chatRetentionDays * 86_400_000);
    if (idempotency.size > 5000) idempotency.clear();
  }, 30_000);

  let closed = false;
  return {
    app,
    io,
    manager,
    store,
    metrics,
    llm,
    listen: async () => {
      const addr = await app.listen({ host: config.host, port: config.port });
      return addr;
    },
    close: async () => {
      if (closed) return;
      closed = true;
      clearInterval(ticker);
      clearInterval(janitor);
      for (const r of manager.rooms.values()) r.flush();
      io.close();
      await app.close();
      store.close();
    },
  };
}
