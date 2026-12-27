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
- [ ] Workspace scaffold (pnpm, tsconfig base, vitest, lint-free strict TS)
- [ ] `packages/content`: ruleset `blackpine-1.0.0` — roles, distributions 6–14, timings (standard/fast), narration
- [ ] `packages/rules`: DRBG + shuffle, state model, role assignment, phase machine, ready gates
- [ ] Night resolution (Veil plurality/tie, Warden shelter rules, Drifter binary observation, atomic events)
- [ ] Ballot resolution (≥2 votes, beats abstention, unique top, public record)
- [ ] Terminal checks (no Veil / parity / rescue after night 8 ballot), exactly-once, no post-end commands
- [ ] Chat ACL rules (public / veil / afterlife / lobby) and per-phase permissions
- [ ] `packages/protocol`: zod command schemas, event + view types, projection engine
- [ ] Unit test matrix (rules + projections + ACL) — `docs/test-matrix.md`
- [ ] 10,000-game seeded simulation with stats report

### M1 — First playable
- [ ] `packages/bots`: deterministic personas, suspicion model, claim parsing, dialogue library, ability heuristics
- [ ] Server: sessions, room manager (codes + invite secrets), match coordinator & clock, chat service, bot scheduler
- [ ] Web: home, lobby, role reveal, match view (chat, roster, action strip), night/ballot panels, dawn overlay, results, rematch
- [ ] Solo match end-to-end; multi-client match end-to-end

### M2 — Polished game
- [ ] Four layered environments (Lodge, Boathouse, Watchtower, Trailhead) with parallax, rain, fog, fire, lightning
- [ ] 24 generative portraits, 4 role emblems, faction badges, title branding
- [ ] Procedural audio engine + volume buses + visual equivalents
- [ ] Notebook (suspicion markers, notes, pinned evidence, evidence board), history
- [ ] Settings: sound, motion, contrast, text size; How to Play + interactive tutorial
- [ ] Responsive layout 360px → 1440px+, keyboard-only pass, reduced motion

### M3 — Reliable release
- [ ] SQLite persistence: snapshots, append-only events, results; crash recovery on boot
- [ ] Reconnect grace (60s), token rotation, host migration, room TTL, disconnect abstentions
- [ ] Rate limits, sanitisation, origin checks, idempotency keys, report/mute/kick
- [ ] Integration tests: multi-client match, forged commands, leak tests, reconnect
- [ ] Dockerfile + compose + healthcheck, `.env.example`, runbook

### M4 — Smarter play
- [ ] OpenAI-compatible LLM adapter (bounded concurrency, timeouts, schema validation, fallback)
- [ ] Prompt-injection and malformed-output tests

### Release
- [ ] README, architecture/rules/runbook/content-pipeline docs, asset manifest
- [ ] Browser QA screenshots desktop + mobile, solo + multiplayer evidence
- [ ] Known limitations documented

## 4. Implementation ledger

Entries are appended per milestone: what changed, evidence, defects, blockers.
