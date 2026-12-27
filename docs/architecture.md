# Architecture

Last Lantern is one Node process that serves the web client, a small HTTP API and a Socket.IO realtime channel, backed by one SQLite file. The rules live in a pure TypeScript package that the server, the bots, the simulator and the tests all share.

```mermaid
flowchart LR
  subgraph Browser
    UI[React 19 UI<br/>zustand store] --> NET[socket.io-client]
    ART[SVG scenes · Canvas weather<br/>WebAudio synth] --- UI
  end
  NET <-- "commands (zod-validated)<br/>projected snapshots + deltas" --> IO
  subgraph Server ["apps/server (Fastify 5 + Socket.IO 4)"]
    IO[Socket gateway<br/>auth · rate limits · origin check] --> MGR[RoomManager]
    MGR --> ROOM[Room<br/>single writer per match]
    ROOM --> RULES[[packages/rules<br/>pure reducer]]
    ROOM --> PROJ[[packages/protocol<br/>projection · the only path to a client]]
    ROOM --> BOTS[[packages/bots<br/>BotBrain on its own projection]]
    ROOM -. optional .-> LLM[LLM gateway<br/>OpenAI-compatible]
    MGR --> DB[(node:sqlite<br/>rooms · sessions · snapshots<br/>events · results · reports)]
  end
```

## Packages

| Package | Responsibility | Depends on |
|---|---|---|
| `packages/content` | Ruleset data: roles, distributions, timings and bounds, narration, avatars, bot names and personas. No logic. | — |
| `packages/rules` | Deterministic reducer `applyCommand(state, cmd, now)` / `tick(state, now)` → `{state, events}`; DRBG; visibility predicate `canSee`; testkit `Harness`. | content |
| `packages/protocol` | zod `.strict()` schemas for every client message; view types; `projectState` / `projectEvents` / `projectSnapshot`; opaque event ids. | rules, content |
| `packages/bots` | `BotBrain`: suspicion model, chat-claim parsing, personas, dialogue library, Veil coordination; headless `simulate()`. | rules, protocol, content |
| `apps/server` | Fastify + Socket.IO, sessions, rooms, match clock, persistence, moderation, metrics, LLM gateway. Bundled with esbuild. | all packages |
| `apps/web` | React client: screens, the match view, art, audio, notebook, settings, tutorial. Built with Vite. | protocol, content |

Internal packages are consumed as TypeScript source (`exports` points at `src/index.ts`), so there is no per-package build step. Vite, Vitest, tsx and esbuild all read TS directly.

## The hidden-information boundary

This is the most important property of the game, so it is enforced in exactly one place.

1. **State is never sent.** The server holds the full `MatchState` (roles, night actions, Veil votes, seed).
2. **One predicate.** Every event has a scope: `public`, `players(ids, revealOnEnd)`, `afterlife` or `secret`. `canSee(event, viewer, state)` is the only rule for who may receive it. Secret events (such as `night.record`) unlock for seated players only once the match has ended.
3. **One projection.** `projectState(state, viewer)` builds a viewer-specific view. Other players' roles appear only if they are revealed, if the viewer is a Veil teammate, or if the match is over. Night targets appear only for your own action. Ballots appear only at The Count.
4. **Opaque ids.** Event ids sent to clients are `sha256(seed‖seq)[0:16]`, so gaps in sequence numbers cannot reveal that hidden events happened.
5. **Bots are clients.** A `BotBrain` is fed the same projection as a human in that seat, and its intents go through the same `applyCommand` validator.
6. **The LLM is a client too.** Its prompt is built from the bot's own projection. Veil chat goes into a prompt only when the bot is speaking in the Veil channel.

Leak tests (`packages/protocol/src/project.test.ts`, `tests/integration/server.test.ts`) serialize every message each seat receives across whole matches and assert that no forbidden role, target or seed appears.

## Match lifecycle on the server

- **Single writer.** Each `Room` owns its match. Commands from sockets, bot intents and clock ticks all mutate state through `applyCommand` or `tick` on one event loop, so ordering is total.
- **Clock.** A 100 ms driver calls `room.step(now)`. It releases bot decisions, advances phases whose deadline has passed (or ends them early once every living player is ready, never before the minimum), and handles reconnect grace.
- **Fan-out.** After each commit, every member gets a `match.update` holding only the new events they can see, and only if their view changed. If a member's visibility class changes (they are removed, or the match ends), they get a fresh `match.snapshot` instead.
- **Persistence.** Each commit appends events and checkpoints the snapshot in SQLite. On boot, running matches are restored and the clocks resume. Session tokens are stored only as SHA-256 hashes and rotate on every resume.
- **Bot chat pacing.** Public bot lines are queued and released one at a time (`BOT_MESSAGE_GAP_MS`). Lines that echo something just said are dropped.

## Rooms and access

- A room has a human-friendly **code** (6 chars, no ambiguous glyphs) and a 144-bit **invite secret**.
- Invite links look like `/r/CODE#secret`. The secret is in the URL fragment, so it never reaches server logs or `Referer` headers.
- A `linkOnly` room needs the secret. An open room accepts the code alone.
- The host can kick players, add or remove bots, change settings, start the match and approve disclosed bot takeover. If the host leaves, host status passes to the longest-seated connected human.

## Web client

- **State.** A zustand store holds the session, the room and the match snapshot. Network events are reduced into it. UI components read narrow selectors.
- **Scenes.** There are four painted environments (Lodge, Boathouse, Watchtower, Trailhead) built from layered SVG with parallax, plus a Canvas 2D layer for rain, fog, embers and lightning. Their intensity follows `stormIntensity(round)`. Low-power mode and reduced motion turn the animation off.
- **Council circle.** Seats sit on an ellipse inside a CSS size container, so seat size follows the stage height (`cqh` units) from 360 px phones to ultrawide screens.
- **Audio.** WebAudio graph synthesises rain, wind, the hearth, drones and chimes. There are separate master/ambience/effects buses. Audio starts only after a user gesture, and every cue has a visual or screen-reader equivalent.
- **Notebook.** Per-match marks, notes, pins and mutes are kept in `localStorage` (the last 12 matches). The notebook holds the evidence board and the vote ledger.

## Why these choices

| Decision | Reason |
|---|---|
| `node:sqlite` | Built into Node 22. No native build on Windows, Linux or in Docker, and still durable. |
| Pure reducer | Replayable, exhaustively testable, shared by the server, the bots and a 10k-game simulator. |
| SHA-256 DRBG | Cryptographic seeds in production, reproducible fixtures in tests. |
| SVG + Canvas instead of WebGL | Original by construction, resolution-independent, about 130 KB gzipped JS for the whole client, and accessible HTML on top. |
| Socket.IO | Reconnection, rooms and acks out of the box, with HTTP long-polling fallback on hostile networks. |
