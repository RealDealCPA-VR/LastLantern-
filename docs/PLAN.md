# Last Lantern — Build Plan & Task Ledger

This is the working plan for turning the PRD (`LAST LANTERN.MD`) into a shipped, self-hostable game.
It records the architecture decisions, the creative upgrades layered on top of the PRD, and a
task-by-task checklist that is ticked off as each milestone lands (each milestone is a pushed checkpoint).

---

## 1. Architecture decisions (and why)

| Concern | Decision | Rationale |
|---|---|---|
| Monorepo | pnpm workspace, internal TS-source packages (no per-package build) | One `pnpm install`, Vite/Vitest/esbuild consume TS directly; fastest iteration. |
| Rules | `packages/rules` — pure, deterministic reducer `(state, command, now) → {state, events}` | Portable, exhaustively testable, replayable against a pinned ruleset version. |
| Randomness | CSPRNG-generated 256-bit seed → SHA-256 counter-mode DRBG for shuffles | Cryptographically secure in production, deterministic for test fixtures that inject a seed. |
| Protocol | `packages/protocol` — zod schemas for every client command + typed server views | Server rejects malformed input at the edge; client and server share one contract. |
| Projections | Single `project(state, viewer)` function → the only path from state to a client | One audited choke point for hidden-information safety; leak tests target it. |
| Server | Node 22 + Fastify 5 + Socket.IO 4 | Static hosting, health/metrics endpoints and authenticated realtime in one process. |
| Persistence | `node:sqlite` (built into Node 22) — rooms, sessions, snapshots, append-only events, results, reports | Zero native build steps on Windows/Linux/Docker; durable crash recovery. |
| Bots | `packages/bots` — deterministic policy over the bot's *own projected view* | Bots cannot know anything a human in that seat wouldn't; same validator as humans. |
| LLM bots (optional) | Server-side OpenAI-compatible adapter, host opt-in, strict JSON schema, fallback to deterministic | Never required, never blocks a phase, never sees more than the bot's projection. |
| Client | React 19 + Vite + zustand | Accessible HTML UI; decorative scene layers in SVG + Canvas 2D (no heavy 3D runtime). |
| Art | 100% procedural, authored in code: layered SVG environments, Canvas weather/fire/fog, generative SVG portraits | Original by construction, resolution-independent, tiny payload, provenance trivially recorded. |
| Audio | Procedural Web Audio synthesis (rain, wind, fire, drones, chimes) | Original, no licensing risk, starts only after a user gesture, separate volume buses. |
| Fonts | Self-hosted via @fontsource (Fraunces, Inter — SIL OFL) | No external CDN at runtime. |
| Deploy | Multi-stage Dockerfile + `infra/compose.yaml`, volume for SQLite, healthcheck | `docker compose up -d --build` and play. |

## 2. Creative leverage (beyond the PRD)

1. **The Council Circle** — the Lodge scene seats every guest around the hearth. Each living guest has a
   lit candle; removals leave an empty chair and a snuffed wick (shape + label, never colour alone).
2. **Escalating storm** — rain density, wind gusts and lightning frequency scale with the round number;
   the rescue countdown is presented as a radio that crackles clearer each night.
3. **The Evidence Board** — notebook tab that draws every public ballot as red string between pinned
   portraits across days. The voting record (PRD §4.5) literally becomes a corkboard.
4. **Procedural narrator** — original dawn/dusk narration with dozens of variants keyed to location,
   storm intensity and round, so mornings never read the same.
5. **Bot personas** — publicly-labelled bots with visible temperaments (Cautious, Contrarian, Impulsive,
   Analytical, Conciliatory), a suspicion model fed only by what that seat could see, claim parsing of
   human chat, and Veil bots that coordinate, bluff and occasionally throw a teammate under the bus.
6. **"The Truth" reveal** — the results screen replays the match timeline with the now-unlocked secrets:
   each night's Veil target, Warden shelter, Drifter readings — plus accolades (Sharp Eye, Silver Tongue,
   Guardian, Last Light).
7. **Lantern UI** — phase clock rendered as a burning lantern wick; urgency glow in the last 10 seconds
   (with a visual + screen-reader equivalent).
8. **Quote & pin** — quote any public message into your reply; pin messages into your notebook as evidence.

## 3. Milestones & task checklist

### M0 — Foundations
- [x] Workspace scaffold (pnpm, tsconfig base, vitest, lint-free strict TS)
- [x] `packages/content`: ruleset `blackpine-1.0.0` — roles, distributions 6–14, timings (standard/fast), narration
- [x] `packages/rules`: DRBG + shuffle, state model, role assignment, phase machine, ready gates
- [x] Night resolution (Veil plurality/tie, Warden shelter rules, Drifter binary observation, atomic events)
- [x] Ballot resolution (≥2 votes, beats abstention, unique top, public record)
- [x] Terminal checks (no Veil / parity / rescue after night 8 ballot), exactly-once, no post-end commands
- [x] Chat ACL rules (public / veil / afterlife / lobby) and per-phase permissions
- [x] `packages/protocol`: zod command schemas, event + view types, projection engine
- [x] Unit test matrix (rules + projections + ACL) — `docs/test-matrix.md`
- [x] 10,000-game seeded simulation with stats report

### M1 — First playable
- [x] `packages/bots`: deterministic personas, suspicion model, claim parsing, dialogue library, ability heuristics
- [x] Server: sessions, room manager (codes + invite secrets), match coordinator & clock, chat service, bot scheduler
- [x] Web: home, lobby, role reveal, match view (chat, roster, action strip), night/ballot panels, dawn overlay, results, rematch
- [x] Solo match end-to-end; multi-client match end-to-end

### M2 — Polished game
- [x] Four layered environments (Lodge, Boathouse, Watchtower, Trailhead) with parallax, rain, fog, fire, lightning
- [x] 24 generative portraits, 4 role emblems, faction badges, title branding
- [x] Procedural audio engine + volume buses + visual equivalents
- [x] Notebook (suspicion markers, notes, pinned evidence, evidence board), history
- [x] Settings: sound, motion, contrast, text size; How to Play + interactive tutorial
- [x] Responsive layout 360px → 1440px+, keyboard-only pass, reduced motion

### M3 — Reliable release
- [x] SQLite persistence: snapshots, append-only events, results; crash recovery on boot
- [x] Reconnect grace (60s), token rotation, host migration, room TTL, disconnect abstentions
- [x] Rate limits, sanitisation, origin checks, idempotency keys, report/mute/kick
- [x] Integration tests: multi-client match, forged commands, leak tests, reconnect
- [x] Dockerfile + compose + healthcheck, `.env.example`, runbook

### M4 — Smarter play
- [x] OpenAI-compatible LLM adapter (bounded concurrency, timeouts, schema validation, fallback)
- [x] Prompt-injection and malformed-output tests

### Release
- [x] README, architecture/rules/runbook/content-pipeline docs, asset manifest
- [x] Browser QA screenshots desktop + mobile, solo + multiplayer evidence
- [x] Known limitations documented (see ledger below)

## 4. Implementation ledger

Entries are appended per milestone: what changed, evidence, defects, blockers.

### M0 — Foundations · `dafce9b`
- Workspace, content ruleset `blackpine-1.0.0`, rules engine, protocol + projection, 10k simulation.
- Evidence: 60 rules tests, 13 protocol leak/schema tests, simulation 10,000 games / 0 violations.
- Defects fixed: distributive `CommandInput` type; seq side-channel closed with opaque event ids.

### M1 — Server + bots · `cfc1762`
- Fastify + Socket.IO server, sessions with rotating hashed tokens, rooms with code + invite secret, SQLite persistence and crash recovery, moderation, metrics; BotBrain personas, claim parsing, Veil coordination; LLM gateway.
- Evidence: 8 real-socket integration tests (full match, adversarial clients, reconnect, recovery), 7 bot tests.
- Defects fixed: bot repeat lines; injected clock for bots; Windows EBUSY on DB close; non-host start → `forbidden`.

### M1/M2 — Web client · `0cbba04`
- Home, lobby, council circle, painted scenes + weather, synthesised audio, chat with quote/pin/report, notebook, role card, results with The Truth timeline and accolades, tutorial, how-to-play, settings, mobile tabs.
- Evidence: solo match played to the end in the browser pane; server-restart recovery verified; mobile 390×844 verified.
- Defects fixed: SPA fallback served HTML for missing assets (blank page after rebuild); role card replayed on refresh; seats overlapping chat on short screens; tally overlapping seats; cramped mobile top bar.

### M3/M4 — Tests, evidence board, docs · `this checkpoint`
- 16 LLM adapter tests (timeouts, malformed output, injection containment, filtering, concurrency, isolation) + Veil self-outing filter.
- Playwright E2E: home/360px, solo, two-browser multiplayer, tutorial, and a full unattended match to the results screen (3.1 min).
- Evidence Board (corkboard + red string) in the notebook; room-level guard against bots echoing each other; server reads `.env`.
- Rescue narration pluralised (and a dedicated final-night line); docs: rules, architecture, runbook, test matrix, content pipeline, README with captured screenshots.
- Evidence: `pnpm typecheck` clean, `pnpm test` 104/104, `pnpm test:e2e` 5/5.

### Release verification · ruleset `blackpine-1.1.0`
- **Docker verified:** `docker compose build` succeeds (374 MB image). A hardened container (non-root `node`, read-only root, `cap_drop ALL`, `no-new-privileges`) reports healthy, serves `/`, SPA routes and 404s for missing assets, passes **all 5 browser tests including a full match** via `E2E_BASE_URL`, and restores its rooms from the `/data` volume after `docker restart`.
- **Balance fixed:** 14 seats compared three options (900 games each): current 70.9% guests, 4 Veil 35.9%, no Drifter 61.3%. Shipped no Drifter at 14 as ruleset 1.1.0. Full 10k run: 14 seats 58.9%, overall 49.4% / 50.6%, **no balance flags**, 0 violations.

### Quality pass: accessibility, keyboard, phone, AI voices, load
- **Accessibility:** axe WCAG 2.1 A/AA audit on every screen, desktop and phone, with **0 violations** after fixes.
  - The chat list's `role="log"` was hiding its list semantics; it is now a log container wrapping a real list.
  - The tutorial's role-card button had an accessible name that didn't match its visible text.
- **Keyboard and settings:** keyboard-only play from the name field to a ballot vote; reload mid-match resumes without replaying the role card; Settings (reduced motion, high contrast, Larger text) apply and persist; 200% browser zoom keeps every seat on screen.
- **Full matches:** played unattended at 1440 px and 360 px, with no sideways scroll in any phase, the results screen audited, and rematch started.
- **AI voices:**
  - The solo setup now offers the toggle (before, only multiplayer lobbies had it).
  - End-to-end test against a local fake model: lines reach the player, chat is wrapped as untrusted data, a reply with a URL is filtered, and the match never stalls.
- **Load:** 60 matches at once with reconnects, all completed exactly once, command p95 1.2 ms.
- **Config:** `ROOM_CREATES_PER_MINUTE` is now a setting (it was hard-coded at 6/min per IP, which would block a LAN party behind one NAT).
- **Docs:** corrected the text-size claim (in-game setting goes to 130%; 200% is browser zoom, which is tested).

### PRD audit and FR-19 public rooms
- Walked FR-01…FR-20 against code and tests. Every P0 requirement has a passing test.
- Built **FR-19 (P1) open tables**:
  - `PUBLIC_ROOMS` operator switch; per-room host opt-in ("List on open tables").
  - `rooms.list` (rate-limited, fullest first, no secrets) and `rooms.quickJoin`, plus the Open tables panel in the Join dialog.
  - Capacity: tables leave the list once full, started, link-only or hostless. Kicked players are not dealt back in.
- Screen readers now hear one "10 seconds left" warning before a secret choice closes.

### FR-20 spectating
- **Gallery mode:** watchers hold no seat. The server sends them the no-seat projection (`me = null`) on a separate channel, so they never receive the member room view (invite secret, lobby chat).
- **Delay:** frames are captured live and delivered after `SPECTATOR_DELAY_SECONDS` (default 10), stamped with capture time so the lantern clock reads as it did then.
- **Access:** link-only and solo rooms need the invite secret; hosts can turn spectators off (watchers are told and returned home); `MAX_SPECTATORS` caps each room and `0` disables it server-wide.
- **Finding a match:** Join → enter a code → **Watch**, or pick from "Matches in progress" when the room is listed on open tables.
- **Gallery panel:** replaces "You" with what the watcher can and cannot see, the role distribution and how many roles are known. Players see "N watching" in the top bar.
- **Tests:** a full match watched end to end with leak checks on every frame, delay timing, access rules, and a browser test at 1440 and 360 px with an accessibility audit.

### Playtest instrumentation
- `match_results`: one anonymous row per finished match, kept past chat retention and backfilled on startup.
- `pnpm balance`: guest win rate by ruleset and table size, split into human-majority, mixed and bot-only tables, judged against the 35–65% band, with tuning advice.
- README: the rescue-night setting now says which side each direction favours (earlier → guests, later → Veil).

### Known limitations
- Balance numbers come from bot-vs-bot simulation; human playtests should confirm them (13–14 seats sit near 59% guests). The server now records every real game, so `pnpm balance` measures this after a few game nights.
- One server process: rooms are not shared across instances, so scale vertically.
