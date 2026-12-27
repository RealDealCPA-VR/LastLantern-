# Test matrix

| Layer | Command | Where | What it proves |
|---|---|---|---|
| Rules unit | `pnpm test` | `packages/rules/src/engine.test.ts` (52) | DRBG determinism, role distributions 6–14, phase machine and ready gates, night resolution, Warden and Drifter rules, ballot thresholds, terminal conditions, chat ACL, end-of-match visibility. |
| Projection / protocol | `pnpm test` | `packages/protocol/src/project.test.ts` | No role, target, Veil chat or seed leaks to any seat, in any phase, across full matches; strict input schemas reject unknown fields and oversize payloads. |
| Bots | `pnpm test` | `packages/bots/src/bots.test.ts` | Claim parsing from free text; bot-only matches always terminate with zero rejected intents; bots never act on information they cannot see. |
| LLM adapter | `pnpm test` | `apps/server/src/llm.test.ts` (16) | Remote endpoints off unless allowed; timeouts; HTTP errors; malformed JSON; output filter (URLs, phone numbers, "as an AI", impersonation, Veil self-outing); prompt injection kept inside `<transcript>`; context isolation; concurrency cap; never rejects. |
| Server integration | `pnpm test` | `tests/integration/server.test.ts` | Real server on a random port with real socket clients: a full private match to the end, forged and replayed commands, acting out of turn, cross-room access, rate limits, leak scan of every received message, solo matches, reconnect with token rotation, crash recovery from SQLite. |
| Browser E2E | `pnpm test:e2e` | `tests/e2e/game.spec.ts` | Home is keyboard-reachable and has no overflow at 360 px; solo match (role card, council circle, chat, notebook shortcut, night); two-browser lobby → ready gate → match start with live chat; rules page and the complete tutorial. `showcase.spec.ts` plays a whole solo match unattended. Saves screenshots to `tests/e2e/.output/screens`. Set `E2E_BASE_URL` to run against a deployment. |
| AI voices end to end | `pnpm test` | `tests/integration/server.test.ts` | A real solo match against a local fake OpenAI-compatible server: model lines reach the player, every prompt wraps chat in `<transcript>`, a reply with a URL is filtered and replaced, the match finishes; servers without a model ignore the request. |
| Spectating (FR-20) | `pnpm test` + `pnpm test:e2e` | `tests/integration/spectate.test.ts`, `quality.spec.ts` | A watcher follows a whole match: every frame has `me = null`, no living player's role, no private event type (role, night action, observation, Veil proposal, night record), only public chat, no invite secret or seed; removed players' roles and the final reveal match the players' view. Frames arrive after the configured delay and carry capture time. Link-only rooms need the invite secret; the host can close the gallery (watchers are told); the cap and the server-wide switch hold; spectators' chat and lobby commands are refused. In the browser a listed match is watched from "Matches in progress", passes the WCAG audit, and fits 360 px. |
| Public rooms | `pnpm test` + `pnpm test:e2e` | `tests/integration/public-rooms.test.ts`, `quality.spec.ts` | Off unless `PUBLIC_ROOMS`; only host-listed lobbies appear (never link-only, solo, started or full rooms, never the invite secret); quick join picks the fullest table and skips tables you were kicked from; in the browser a second player finds the table and quick-joins, and the dialog passes the WCAG audit. |
| Soak | `pnpm test` (`SOAK_ROOMS=60` for more) | `tests/integration/soak.test.ts` | 30 (or more) matches at once on a real SQLite file, with a third of the players reconnecting mid-match: every match completes exactly once, health stays under 500 ms, command latency p95 < 20 ms (measured 1.2 ms at 60 matches). |
| Accessibility + quality E2E | `pnpm test:e2e` | `tests/e2e/quality.spec.ts`, `a11y.ts` | axe WCAG 2.1 A/AA audit with zero violations on every screen; keyboard-only play from the name field to a ballot vote; reload mid-match resumes without replaying the role card; reduced motion, high contrast and Larger text apply and persist; 200% browser zoom (720×450) keeps every seat on screen. The showcase runs a full match at 1440 px **and 360 px**, checks for no sideways scroll in every phase, audits the results screen and starts a rematch. |
| Balance report | `pnpm test` | `tests/integration/balance.test.ts` | One anonymous row per finished match (idempotent, unfinished and debug matches skipped, no names or chat columns), kept when chat retention prunes the logs, backfilled from older databases; grouping by bots only / mixed / human majority, cells under `MIN_GAMES` not judged, and the tuning advice points the right way (guest-heavy → later rescue). |
| Simulation | `pnpm simulate` | `tests/simulation/run.ts` | 10,000 seeded bot games across 6–14 seats: 0 rule violations, all terminate, every seat count inside the 35–65% band, balance table → `docs/simulation-report.md`. |
| Container | `docker compose -f infra/compose.yaml up -d --build`, then `E2E_BASE_URL=http://localhost:8787 pnpm test:e2e` | `Dockerfile`, `infra/compose.yaml` | Image builds; hardened container (non-root, read-only, no capabilities) passes its healthcheck and the full browser suite; the SQLite volume survives a restart and rooms are restored. |
| Types | `pnpm typecheck` | whole repo | Strict TS across packages, server, tests and web. |

## PRD acceptance mapping

| PRD requirement | Covered by |
|---|---|
| Roles, distributions 6–14 | rules: *role assignment* |
| Night: plurality, ties → nobody | rules: *night resolution* |
| Warden: no repeat, single self-shelter | rules: *Warden* |
| Drifter learns activity only | rules: *Drifter*; protocol leak tests |
| Ballot: ≥2 votes, beats abstentions, unique top | rules: *ballot resolution* |
| Rescue after night N, parity, elimination | rules: *terminal conditions*; simulation |
| Exactly-once end, no post-end commands | rules: *terminal conditions*; integration |
| Hidden information never leaks | protocol leak tests; integration leak scan |
| Server authoritative / forged commands | integration: *adversarial clients* |
| Reconnect and crash recovery | integration: *solo, reconnect and recovery* |
| Solo play with disclosed bots | integration; E2E solo; bots |
| Join by code / invite link | integration; E2E multiplayer |
| LLM optional, bounded, safe | LLM adapter suite |
| Accessibility (WCAG 2.1 AA, keyboard, 200% zoom, 360 px) | E2E quality + showcase specs |
| Stability under load | soak test |
| FR-19 public room browser (P1) | public rooms tests |

## Manual QA checklist (per release)

- [ ] Desktop 1440×900 and mobile 390×844: solo match to the results screen
- [ ] Two browsers: invite link with `#secret` joins a link-only room
- [ ] Keyboard only: create, start, vote, open the notebook (`N`), mute (`M`), ready (`R`)
- [ ] Settings: reduced motion stops weather and transitions; high contrast; Larger text
- [ ] Kill the server mid-night, restart: the match resumes, the clock continues
- [ ] Screen reader announces phase changes and dawn results
