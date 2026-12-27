<div align="center">

# 🏮 Last Lantern: Blackpine Retreat

### *Twelve old friends. One storm. Somewhere among them, the Veil is choosing who vanishes next.*

**A browser social-deduction game you can host yourself.** Talk, bluff, accuse and vote to find the hidden agents before they take the lodge, or survive until the rescue party arrives.

Play solo against labelled bots with real personalities in under ten seconds, or send friends a link. Every pixel and every sound is generated in code.

[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white)](#)
[![Tests](https://img.shields.io/badge/tests-111%20unit%20%2B%20integration%20·%2012%20e2e-2ea043)](docs/test-matrix.md)
[![WCAG](https://img.shields.io/badge/axe-WCAG%202.1%20AA%20·%200%20violations-7cc79a)](docs/test-matrix.md)
[![Simulated](https://img.shields.io/badge/simulated-10%2C000%20games%20·%200%20violations-f2a541)](docs/simulation-report.md)
[![Node](https://img.shields.io/badge/node-22%2B-339933?logo=node.js&logoColor=white)](#)
[![Docker](https://img.shields.io/badge/docker-compose%20up-2496ed?logo=docker&logoColor=white)](docs/runbook.md)
[![License: MIT](https://img.shields.io/badge/license-MIT-lightgrey)](LICENSE)

<img src="docs/media/home-1440.png" alt="Title screen: Last Lantern over a rainy lakeside boathouse at dusk, with Play solo, Host a room and Join a room cards" width="100%">

</div>

---

## ✨ Why it's different

| | |
|---|---|
| 🔥 **The Council Circle** | Every guest sits around a living hearth. A removed player leaves a snuffed candle and an empty chair. Votes land as badges on the seats, and the Veil's night proposals glow only for the Veil. |
| 🌧️ **A storm that escalates** | Four painted environments (Lodge, Boathouse, Watchtower, Trailhead) with parallax, rain, fog, embers and lightning that build night by night. The rescue radio crackles clearer each dawn. |
| 🧵 **The Evidence Board** | Your private notebook turns the public voting record into a corkboard: pinned polaroids joined by red string, one strand per vote, filterable by day. Mark suspects, pin quotes and take notes. |
| 🤖 **Bots with temperaments** | Cautious, Contrarian, Impulsive, Analytical and Conciliatory. They read *your* chat ("I'm the Warden", "I watched Odessa"), form suspicions only from what their own seat can see, and Veil bots coordinate and bluff. Bots are always labelled. |
| 🕯️ **The Truth, night by night** | When it ends, every secret unlocks: who the Veil targeted, who the Warden sheltered, what the Drifter saw. You also get accolades (Sharpest eye, Barred door, Night owl, Silver tongue…) and one-click rematch. |
| 🎻 **Synthesised soundscape** | Rain, wind, hearth crackle, night drones and bells, all synthesised live with WebAudio. Separate volume buses, and every cue has a visual equivalent. |
| 🧠 **Optional AI voices** | Point it at a local model (Ollama, LM Studio, vLLM…) and bots *phrase* their lines with it. Decisions stay deterministic, and output is bounded, filtered and falls back instantly. |
| 👁️ **The Gallery** | Watch any match you have the code for, on a short delay and with only what the whole lodge can see: no living roles, no night actions, no private channels. When it ends, the roles flip for watchers too. |
| 🚪 **Open tables** | Optional public lobby: hosts list their room, and players browse live tables or hit **Quick join** to land at the fullest one. It's off by default and switched on per server. |
| 🔒 **Leak-proof by design** | The server is authoritative, and each seat receives only its own projection of the game, so nothing can be "inspect-elemented". Tests scan every message every seat receives. |

## 📸 Screens

<table>
<tr>
<td width="50%"><img src="docs/media/role-card-1440.png" alt="Private role card reading Guest, For your eyes only"><br><sub><b>Your secret role</b>: a flip card only you can see.</sub></td>
<td width="50%"><img src="docs/media/match-night-1440.png" alt="Night in the lodge: council circle of portraits under a crescent moon, chat closed"><br><sub><b>Night falls</b>: the lodge sleeps; the Veil chooses.</sub></td>
</tr>
<tr>
<td><img src="docs/media/match-count-1440.png" alt="The Count: Desmond is sent away; vote bars and voters listed in the side panel"><br><sub><b>The Count</b>: every ballot revealed, with who voted for whom.</sub></td>
<td><img src="docs/media/evidence-board-1440.png" alt="Notebook with a corkboard of pinned portraits joined by red string, and a vote ledger"><br><sub><b>The Evidence Board</b>: the vote record as red string.</sub></td>
</tr>
<tr>
<td><img src="docs/media/results-1440.png" alt="Results: The Veil takes Blackpine, every role revealed, accolades"><br><sub><b>The truth</b>: roles, fates, accolades and a night-by-night replay.</sub></td>
<td><img src="docs/media/lobby-1440.png" alt="Lobby with room code, invite link, roster with bots and match settings"><br><sub><b>Host a room</b>: invite link, bots, pace and table rules.</sub></td>
</tr>
</table>

<p align="center">
<img src="docs/media/match-night-390.png" alt="Mobile: council circle and chat on a phone" width="24%">
<img src="docs/media/match-you-390.png" alt="Mobile: your role panel" width="24%">
<img src="docs/media/home-390.png" alt="Mobile: title screen" width="24%">
<img src="docs/media/results-360.png" alt="Mobile: results screen with every role revealed" width="24%">
</p>

## 🚀 Quick start

**Play locally (Node 22.5+ and pnpm 10):**

```bash
pnpm install
pnpm dev            # → http://127.0.0.1:5173   (game server on :8787)
```

Choose **Play solo**, pick a pace and you're at the fire. New to the genre? **Guided first night** teaches the rules in two minutes.

**Host it for friends (Docker):**

```bash
docker compose -f infra/compose.yaml up -d --build      # → http://localhost:8787
```

Then put it behind any TLS reverse proxy and share the room link. See the [runbook](docs/runbook.md).

**Production build without Docker:**

```bash
pnpm install && pnpm build
NODE_ENV=production pnpm start                           # serves the client + API on :8787
```

## 🎭 How to play (60-second version)

| Role | Side | At night |
|---|---|---|
| 🏮 **Guest** | Guests | Sleeps. Wins with voice and vote. |
| 👁️ **Veil Agent** | Veil | Votes with fellow agents on who vanishes. A tie means nobody does. |
| 🛡️ **Warden** | Guests | Shelters one person. Not the same person twice in a row; can shelter self once. |
| 🧭 **Drifter** | Guests | Watches someone and learns only *whether they left their room*. |

**Night** (secret actions) → **Dawn** (who vanished) → **Discussion** → **Secret ballot** → **The Count** (every vote revealed) → repeat.

- **Guests win** by removing every Veil agent, or by surviving until rescue (after night 8 by default).
- **The Veil wins** once agents equal or outnumber the guests.
- A ballot removes someone only with a unique top count of at least 2 that also beats the abstentions.

Full rules: [docs/rules.md](docs/rules.md) · in-game: **How to play** and **Guided first night**.

## 🎛️ Make it yours

### In the lobby (host, no restart)

| Setting | Options |
|---|---|
| Seats | 6–14 (distribution table shown live) |
| Pace | Fast · Standard · Relaxed · **Custom** (every phase timer, within safe bounds) |
| Rescue night | 3–12. Earlier favours the guests (less time for the Veil); later favours the Veil |
| Bots | Fill empty seats, add or remove individually, difficulty Easy / Normal / Hard |
| Privacy | Link-only rooms (the code alone isn't enough) |
| Open tables | List the room for anyone on the server, when the operator enables `PUBLIC_ROOMS` |
| Spectators | On by default: anyone with the code (or the link, for link-only rooms) can **Watch** a delayed, public-only feed. Listed matches appear under "Matches in progress" |
| AI voices | Per-room toggle, also in the solo setup, when the server has a model configured |

### For each player (stored on their device)

Sound (master / ambience / effects), reduced motion, high contrast, text size up to 130% (and the layout holds at 200% browser zoom), low-power mode (lighter weather), chat timestamps. Shortcuts: **N** notebook · **M** mute · **R** ready · **Esc** close.

### On the server (`.env`, every value optional)

```ini
PORT=8787
MAX_ROOMS=200
ROOM_TTL_MINUTES=30
RECONNECT_GRACE_SECONDS=60
BOT_DIFFICULTY=normal
BOT_MESSAGE_GAP_MS=1100
CHAT_RETENTION_DAYS=7
PUBLIC_ROOMS=true          # hosts can list rooms; players browse "Open tables" or quick-join
SPECTATOR_DELAY_SECONDS=10 # the watch feed lags the table by this much
MAX_SPECTATORS=20          # per room; 0 turns spectating off

# Optional AI-voiced bots, any OpenAI-compatible endpoint
LLM_ENABLED=true
LLM_BASE_URL=http://localhost:11434/v1
LLM_MODEL=llama3.1
```

Every variable is documented in [`.env.example`](.env.example). Copy it to `.env` and the server picks it up. Want different content? Narration, avatars, bot lines and the ruleset are plain data. See the [content pipeline](docs/content-pipeline.md).

## 🏗️ Under the hood

```
packages/
  content/    ruleset data, narration, 24 avatars, bot personas         (no logic)
  rules/      pure deterministic reducer · SHA-256 DRBG · visibility    (the game)
  protocol/   zod schemas · per-seat projection · opaque event ids      (the boundary)
  bots/       BotBrain: suspicion model, claim parsing, dialogue        (plays from its own seat)
apps/
  server/     Fastify 5 + Socket.IO 4 · node:sqlite · LLM gateway       (authoritative)
  web/        React 19 + Vite · zustand · SVG scenes · Canvas weather · WebAudio
tests/        integration (real sockets) · e2e (Playwright) · 10k-game simulation
```

- **One rules engine everywhere.** The server, the bots, the simulator and the tests all run the same pure `applyCommand(state, cmd, now)` and `tick(state, now)`.
- **One door for secrets.** `projectState(state, viewer)` is the only path from game state to a client.
- **Survives crashes.** Events are appended and snapshots checkpointed in SQLite. Restart the server mid-night and the match picks up where it was, clock included.
- **Small and fast.** The whole client is about 130 KB of gzipped JS with no images. A simulated game takes about 56 ms.

Deep dive: [docs/architecture.md](docs/architecture.md)

## 🧪 Quality

```bash
pnpm typecheck      # strict TS across every package
pnpm test           # 117 unit + integration tests (rules, leaks, bots, LLM, spectating, real sockets, 30-match soak)
pnpm test:e2e       # Playwright: WCAG audits, keyboard-only play, 200% zoom, multiplayer, full matches on desktop + phone
pnpm simulate       # 10,000 seeded bot games → docs/simulation-report.md
pnpm balance        # win rates from real games on your server, split by bots / mixed / human-majority tables
```

**Playtesting.** Bots set the starting balance; people settle it. Every finished match adds one anonymous row (table size, how many humans, who won and how; no names or chat) that outlives chat retention. After a few game nights, `pnpm balance` shows each table size against the 35–65% target and says which way to turn the rescue night if one drifts. See [docs/runbook.md](docs/runbook.md#playtesting-and-balance).

> No browser for E2E? `pnpm exec playwright install chromium`, or use one you already have with `E2E_CHANNEL=msedge pnpm test:e2e`. To test a running deployment (for example the Docker container), set `E2E_BASE_URL=http://host:port`.

Highlights:

- **Simulation:** 10,000 games, **0 rule violations**, 0 hangs, and an overall split of 49.4% guests / 50.6% Veil, and every table size from 6 to 14 inside the PRD's 35–65% balance band.
- **Leak tests:** every message every seat receives is serialised and scanned for roles, targets and seeds. A spectator watching a whole match is checked frame by frame the same way.
- **Adversarial clients:** forged commands, replays, acting out of turn and cross-room access are all rejected.
- **LLM adapter:** timeouts, malformed output, prompt injection and unsafe text all fall back cleanly, both in unit tests and in a real match against a local fake model.
- **Load:** 60 matches at once (about 600 bots) with 20 mid-match reconnects. All finished exactly once, with command latency at the 95th percentile of 1.2 ms (`SOAK_ROOMS=60 pnpm test`).

See [docs/test-matrix.md](docs/test-matrix.md) and [docs/simulation-report.md](docs/simulation-report.md).

## ♿ Accessibility

- Fully keyboard playable, with a skip link and visible focus.
- Screen-reader announcements for phases, dawn results and The Count.
- Reduced-motion and high-contrast modes, text up to 130%, and tested at 200% browser zoom.
- Every screen (home, dialogs, rules, tutorial, lobby, role card, day, night, notebook, results on desktop and phone) passes an automated axe WCAG 2.1 AA audit with zero violations.
- Responsive from 360 px phones to ultrawide.
- Meaning is never carried by colour or sound alone.

## 🔐 Security and privacy

- **Accounts:** none. Session tokens are stored hashed and rotate on resume.
- **Invites:** invite secrets travel in the URL `#fragment`, so they never reach server logs.
- **Input and network:** strict schemas, rate limits, origin checks, CSP, and log redaction.
- **Debug:** debug matches are refused in production.
- **Bots:** always disclosed. A disconnected player's seat goes to a bot only with the host's approval, and that bot is labelled *assisted*.

## 🎨 Originality

Last Lantern is an original game. The world, characters, writing, 24 portraits, four environments, emblems and every sound were created for this project, procedurally in code. It uses no third-party art or audio. Fonts are Fraunces and Inter (SIL OFL), bundled locally. See the [asset manifest](docs/content-pipeline.md).

## 📚 Docs

| | |
|---|---|
| [Rules](docs/rules.md) | Ruleset `blackpine-1.1.0` in full |
| [Architecture](docs/architecture.md) | Packages, the hidden-information boundary, match lifecycle |
| [Runbook](docs/runbook.md) | Hosting, config, AI voices, backups, troubleshooting |
| [Test matrix](docs/test-matrix.md) | What is tested where, mapped to the PRD |
| [Content pipeline](docs/content-pipeline.md) | Asset provenance and how to add content |
| [Build plan](docs/PLAN.md) | Decisions, creative upgrades, milestone ledger |

## 📝 License

[MIT](LICENSE). Light a lantern, invite your friends, and trust no one.
