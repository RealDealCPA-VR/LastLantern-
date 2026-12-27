# Runbook

How to run, configure, back up and troubleshoot a Last Lantern server.

## Run it

### Docker (recommended for hosting)

```bash
cp .env.example .env          # optional; every value has a default
docker compose -f infra/compose.yaml up -d --build
# → http://localhost:8787
```

The container runs as the unprivileged `node` user with a read-only root filesystem and all capabilities dropped. The SQLite database is kept in the `lantern-data` volume at `/data`. A healthcheck polls `/api/health`.

To host friends over the internet, put it behind a TLS reverse proxy (Caddy, nginx, Traefik) that forwards WebSockets. Set:

```ini
NODE_ENV=production
TRUST_PROXY=true
ALLOWED_ORIGINS=https://lantern.example.com
```

Example Caddyfile:

```
lantern.example.com {
  reverse_proxy 127.0.0.1:8787
}
```

### Bare Node (no Docker)

Needs Node **22.5+** (for `node:sqlite`) and pnpm 10.

```bash
pnpm install
pnpm build                    # vite build → apps/web/dist, esbuild → apps/server/dist
NODE_ENV=production pnpm start
```

### Development

```bash
pnpm install
pnpm dev                      # server :8787 (watch) + Vite :5173 (HMR)
```

## Configuration

Every setting is an environment variable. All of them are optional and documented in [`.env.example`](../.env.example). The server loads `.env` from its working directory (or the file named by `ENV_FILE`) when one exists; real environment variables take precedence. The most useful ones:

| Variable | Default | Meaning |
|---|---|---|
| `PORT` / `HOST` | `8787` / `127.0.0.1` (dev), `0.0.0.0` (prod) | Listen address |
| `DB_PATH` | `./data/last-lantern.sqlite` | SQLite file (created on first run) |
| `ALLOWED_ORIGINS` | same origin | Extra browser origins allowed to open sockets |
| `MAX_ROOMS` | `200` | Concurrent room cap |
| `ROOM_TTL_MINUTES` | `30` | Idle rooms close after this long |
| `RECONNECT_GRACE_SECONDS` | `60` | After this, the host may give a dropped seat to a disclosed bot |
| `BOT_DIFFICULTY` | `normal` | Default for new rooms (`easy`, `normal`, `hard`) |
| `BOT_MESSAGE_GAP_MS` | `1100` | Pacing between public bot lines |
| `CHAT_BURST` / `CHAT_PER_10S` | `4` / `6` | Chat rate limit per player |
| `PUBLIC_ROOMS` | `false` | Lets hosts list their room on **Open tables** (Home → Join a room), with quick join. Listed rooms are never link-only, solo or in progress; invite secrets are never listed. Hosts keep kick and report tools. |
| `SPECTATOR_DELAY_SECONDS` | `10` | How far the spectator feed lags the live table (0–300). Spectators get only what someone with no seat may see (no living roles, night actions, Veil or afterlife chat) and only after this delay, so a watcher can't relay timing to a player in real time |
| `MAX_SPECTATORS` | `20` | Watchers per room; `0` turns spectating off server-wide. Hosts can also close their own room to spectators in the lobby |
| `ROOM_CREATES_PER_MINUTE` | `6` | Rooms (solo games included) one IP may start per minute; raise it for a LAN party behind one shared IP |
| `CHAT_RETENTION_DAYS` | `7` | Finished match logs older than this are pruned |
| `LLM_*` | off | Optional AI-voiced bots, see below |

Per-room settings (seats, distribution, pace, custom timings, rescue night, bot difficulty, fill with bots, link-only, spectators, AI voices) are chosen by the host in the lobby. Validation is done on the server.

## Optional: AI-voiced bots

Bots always **decide** deterministically: suspicion, votes and night actions never come from a model. When enabled, a local model only **rephrases what a bot says**. If the model is slow, offline or says something unsafe, the bot uses its own line.

```ini
LLM_ENABLED=true
LLM_BASE_URL=http://localhost:11434/v1     # Ollama
LLM_MODEL=llama3.1
```

To run Ollama next to the game with Compose:

```bash
docker compose -f infra/compose.yaml --profile llm up -d
docker compose -f infra/compose.yaml exec ollama ollama pull llama3.1
# then in .env: LLM_ENABLED=true and LLM_BASE_URL=http://ollama:11434/v1
```

Any OpenAI-compatible `/chat/completions` endpoint works (LM Studio, vLLM, llama.cpp server). Safety rails:

- Non-local endpoints are refused unless `LLM_ALLOW_REMOTE=true`, because bot prompts include match chat.
- `LLM_API_KEY` stays on the server. It is never sent to browsers and is redacted from logs.
- Every request is bounded by a timeout (`LLM_TIMEOUT_MS`), a concurrency cap (`LLM_MAX_CONCURRENCY`) and a token cap (`LLM_MAX_TOKENS`).
- Output must be JSON `{"message": "..."}`. It passes a filter that blocks URLs, contact details, impersonation, out-of-fiction text and Veil self-outing.
- The host turns AI voices on per room. Bots stay labelled as bots.

Watch `/api/metrics` → `llm` for `ok / fallbacks / timeouts / malformed / filtered`.

## Operations

| Endpoint | Purpose |
|---|---|
| `GET /api/health` | Liveness, version, uptime, room and match counts. Used by the Docker healthcheck. |
| `GET /api/info` | Public server info for the client (name, limits, LLM availability). |
| `GET /api/metrics` | Counters and latency percentiles (commands, phase commits, sockets, LLM). |

- **Graceful shutdown.** SIGINT and SIGTERM stop accepting connections, checkpoint every running match and close the database.
- **Crash recovery.** On boot, unfinished matches are restored from their last snapshot and event log, and the clocks resume. Players reconnect automatically with their rotated session token.
- **Logs.** Pino JSON on stdout. Cookies, authorization headers, tokens, secrets and API keys are redacted. Chat text is not logged.

### Backups

The database runs in WAL mode. For a consistent copy while the server is running:

```bash
sqlite3 data/last-lantern.sqlite ".backup 'backup-$(date +%F).sqlite'"
# Docker volume:
docker run --rm -v infra_lantern-data:/data -v "$PWD":/out alpine \
  sh -c "apk add -q sqlite && sqlite3 /data/last-lantern.sqlite \".backup '/out/lantern-$(date +%F).sqlite'\""
```

To restore: stop the server, replace the file (and delete any `-wal`/`-shm` files next to it), then start it again.

## Playtesting and balance

The shipped ruleset was tuned on 10,000 simulated bot games (`pnpm simulate`). Real players bluff and vote differently, so treat human games as the final word.

1. **Play.** Every finished, non-debug match writes one row to `match_results`: ruleset, seats, number of humans and of human Veil agents, rescue night, rounds, winner and reason. It holds no names, ids or chat and is not removed by `CHAT_RETENTION_DAYS`. Matches finished before this table existed are backfilled on startup while their logs are still retained.
2. **Report.** `pnpm balance` (or `DB_PATH=/path/to/copy.sqlite pnpm balance`, for a backup taken as above; `--json` for tooling). Tables are grouped as *human majority* (at least half the seats are people), *mixed* and *bots only*. A cell is judged against the 35–65% guest band only once it has `MIN_GAMES` (default 20) games.
3. **Tune.** Guests win by unmasking the Veil **or by surviving to the rescue night**:
   - Guests winning too often → a **later** rescue night (lobby setting, no restart), or one more Veil agent for that size in `packages/content/src/roles.ts`.
   - The Veil winning too often → an **earlier** rescue night, or one fewer Veil agent.
   - A change to `roles.ts` is a new ruleset: bump `RULESET_VERSION` so the report keeps old and new results apart, add a line to the changelog in `docs/rules.md`, and re-run `pnpm simulate`.

## Troubleshooting

| Symptom | Fix |
|---|---|
| Blank page, MIME-type errors for `/assets/*.js` | The client was rebuilt while an old tab was open; reload. If it persists, check that `STATIC_DIR` points at a fresh `apps/web/dist`. |
| Friends cannot connect | Their browser origin must match, or be listed in `ALLOWED_ORIGINS`. Behind a proxy, make sure WebSocket upgrade headers are forwarded. |
| "Room not found" from an invite link | The room closed after `ROOM_TTL_MINUTES` idle, or the server's database was reset. |
| `ExperimentalWarning: SQLite` | Harmless on Node 22. The scripts pass `--disable-warning=ExperimentalWarning`. |
| AI voices never appear | Check `/api/info` → `llm.available`. A non-local URL needs `LLM_ALLOW_REMOTE=true`. Check `/api/metrics` → `llm.timeouts`. |
| `DEBUG_MATCHES` ignored | Intended: debug and seeded matches are refused when `NODE_ENV=production`. |
| Test a live deployment | `E2E_BASE_URL=http://host:port pnpm test:e2e` runs the browser suite against it (no local server is started). |
| E2E tests cannot find a browser | Run `pnpm exec playwright install chromium`, or use an installed browser with `E2E_CHANNEL=msedge` or `chrome`. |
