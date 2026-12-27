LAST LANTERN
Product Requirements Document — v1.0
Working title: Last Lantern: Blackpine Retreat
Date: December 26, 2026
Status: Proposed implementation specification
Primary platform: Browser / desktop web (responsive mobile support)
Delivery objective: A complete, self-hostable, replayable multiplayer social-deduction game with a solo mode.
One-sentence pitch: A storm strands a group of guests at an isolated woodland retreat; every night someone may disappear, every morning the survivors must decide who is lying, and a hidden hostile faction is trying to seize control before rescue arrives.

1. Vision and product boundaries
1.1 What we are building
Build an original, modern camp-horror social-deduction game in the tradition of Werewolf/Mafia and the old browser-based summer-camp deduction experience. The fun must come from conversations, accusations, bluffing, secret identities, imperfect information, dramatic overnight events, and consequential votes — not from running around a map, grinding tasks, or reflex-based combat.

The game should be immediately playable in a browser, visually atmospheric enough to feel like a modern indie horror title, accessible enough for a non-gamer to learn in one round, and replayable indefinitely through new groups of players, role assignments, and emergent social dynamics.
1.2 Inspiration and originality
The supplied YouTube reference was identified as a recording of The-N's Slasher! browser game. The video player loaded the correct title but the video frames did not play in the available browser. Independent retrospective descriptions corroborate the broad camp setting, hidden opposing factions, text-based discussion, and voting. These high-level genre features inform the design; this document does not claim to recover the original game's exact rules, graphics, dialogue, interface, role roster, or algorithms.

Create an original setting, art, interface, characters, role combinations, narrative events, visual language, and code. Do not extract or recreate game assets from the recording or copy the original game screen or written content. No dependency on the historical game/service. The names and numerical parameters in this PRD are new design proposals, subject to playtesting. The working title has not been checked for trademark availability.
1.3 Design pillars
Pillar	Product implication
Conversation is the gameplay	Public chat, secret communication, suspicion, alliances, and voting are always central.
Every player matters	A player without a special role can still influence the group through deduction and persuasion.
Suspense, not action	Nighttime is tense because information is withheld; horror atmosphere enhances the deduction. There is no real-time chase or weapons-combat loop.
Readable and cinematic	Modern illustrations, expressive original avatars, atmospheric transitions, high-quality sound design, and a clean interface.
Immediately playable	Solo practice with bots, private invite rooms, no mandatory external service or paid AI provider.
Fair by construction	Server-authoritative rules, compartmentalized information, transparent resolution, no client-side role inspection.
Built to last	Open, documented self-hosting, portable game rules, configurable content, and no dependency on a discontinued service.
1.4 Explicit non-goals
- No exact clone, legacy asset import, or recreation of the original proprietary title/interface.
- No MMO, open-world movement, physics combat, third-person chase mode, crafting economy, or mandatory minigames.
- No pay-to-win powers, loot boxes, ads, mandatory account creation for local play, or external AI requirement.
- No ranked esports, matchmaking service at global scale, native mobile app, or voice chat required for v1.
- Do not delay a functional game while building account systems, cosmetics stores, or a sophisticated graphics engine.
2. Audience and product goals
Primary user: A nostalgic player who wants to relive the social tension of an old chat-based camp mystery, including when no friends are available.

Secondary users: Friends playing in private rooms; casual social-deduction fans; streamers hosting community night games.
Target experience
- From launch to a solo match: ≤30 seconds on a warm local install.
- From invite link to a private lobby: ≤15 seconds under normal network conditions.
- A standard match: approximately 10–18 minutes; accelerated mode 5–10 minutes.
- First player action and rules explanation visible without reading an external manual.
- Rematch from the result screen in two clicks or fewer.
- Match completion rate and faction balance should be measurable; initial targets are listed in §13 and subject to playtesting.
3. Setting, atmosphere, and fiction
The Blackpine Retreat
Blackpine is an original mountain-lake retreat. Guests arrive for a weekend reunion when a violent storm cuts the road, knocks out communications, and leaves the group isolated. Several participants are members of a covert faction called the Veil. They appear indistinguishable from the other guests in public and attempt to gain control before a rescue party can reach the retreat.

Each dawn, a lantern at the lodge signals that the gathering must begin. The firelight is comforting, but every empty chair makes the group more suspicious.
Original locations / backdrops
1. The Lodge: central scene for group discussions; wide fireplace, rain-streaked windows, empty places after removals.
2. The Boathouse: dusk lobby backdrop; hanging lanterns and rippling black water.
3. The Watchtower: private night-action backdrop; wind, distant treeline and radio static.
4. The Trailhead: dawn announcement and ending scene, with fog and rescue lights if the guests survive.
These are atmosphere and scene transitions, not navigable maps or locations that players must physically explore. No original game names, maps, plot, visual assets, or character likenesses are to be imported.
Tone
Suspenseful, deliberately stylized thriller. Use silhouettes, implied danger, damaged objects and empty seats rather than explicit graphic injury. Maintain a restrained visual atmosphere with moments of dark humor from the players themselves.
4. Match formats
4.1 Modes
Mode	Priority	Behavior
Solo practice	P0	One human and AI-controlled seats, 6–14 total. Adjustable speed and difficulty.
Private online/LAN	P0	Join by room code or invite link. Human players may play with or without clearly marked bots.
Hot rematch	P0	Reuse lobby, identities and settings; reshuffle roles and create a new match ID.
Public unranked	P1	Room browser, quick join, guest identities, moderation and player reporting. Enable by operator configuration.
Spectator/replay	P1	Delayed public viewing or post-game playback; never reveals live secret information.
Advanced custom rules	P1	Optional roles, discussion clocks, reveal rules, and difficulty within validated constraints.
4.2 Player counts and initial role distributions
Standard match target: 10 seats. Support 6–14 seats. Counts below are experimental starting configurations, not assertions about the historical game.
Seats	Veil	Warden	Drifter	Ordinary guests	Total
6	1	1	0	4	6
7	1	1	1	4	7
8	2	1	1	4	8
9	2	1	1	5	9
10	2	1	1	6	10
11	3	1	1	6	11
12	3	1	1	7	12
13	3	1	1	8	13
14	3	1	1	9	14
Host can fill empty seats with bots before starting. The server rejects invalid compositions, duplicate players, or start requests from unauthorized clients.
4.3 Match phases
Every player receives a secret role on a private card after the server locks the roster and shuffles the role deck. The match begins with a short introductory discussion; the first night follows so there is a clear opening incident.

The server-driven state machine is:
LOBBY → ROLE_REVEAL → INTRO_DISCUSSION → NIGHT
                    ┌─────────────────────┘
                    ▼
NIGHT_RESOLUTION → DAWN → DISCUSSION → BALLOT → BALLOT_RESOLUTION
    │                                        │
    └── terminal check                        └── terminal check
                                                │
                                                └─ if not terminal → NIGHT
GAME_OVER → RESULTS → LOBBY (new match)
Phase	Standard	Fast	What players do
Role reveal	10s	6s	Read private role card and objective.
Intro discussion	30s	15s	Introductions and first impressions.
Night	35s	20s	Veil coordinate secretly; special roles select actions; other guests review public history.
Dawn	8s	5s	Read public outcome and any disclosed elimination.
Discussion	85s	45s	Public conversation, accusations, persuasion, and reasoning.
Ballot	25s	15s	Cast or change a secret vote until deadline.
Ballot resolution	7s	5s	Show vote tally, removal/no removal and revealed role.
A phase may finish early only when all eligible living human and bot participants have explicitly marked ready, with a short minimum duration. Standard discussions do not end early unless all living players agree. Disconnects must not indefinitely pause the clock. Timer durations are authoritative server timestamps, not client timers; display countdowns with periodic synchronization.
4.4 Night resolution
- Living Veil players may privately discuss and submit one proposed guest target each.
- Resolve the target with a plurality of valid votes; a tie at highest count means no disappearance.
- Votes can be changed until the deadline. Ineligible, self, or same-faction targets are rejected by the server.
- All night actions lock at the same deadline.
- Resolve protective effects first, then the hostile action, then information observations from the set of accepted night actions.
- A protected target remains active. Public outcome states only that no one disappeared; do not reveal the chosen target, guard or reason.
- A target who disappears becomes an inactive participant, and the public event announces their identity and role.
- Resolve all outcomes atomically, record one event sequence, then evaluate win conditions before accepting further actions.
4.5 Day discussion and ballot
- All living players may talk publicly. Removed players have a separate afterlife channel inaccessible to living players.
- The group has a timed discussion window, then a secret ballot. Players select another living participant or abstain.
- The unique candidate with the most votes is removed, provided that candidate has at least two votes and has more votes than abstention. Ties, insufficient votes, or an abstention plurality mean no removal.
- No vote visibility before lock. At resolution, show public votes by voter, candidate tallies, outcome, and the removed participant's role. This is a deliberate new design choice: the voting record becomes evidence.
- Dead/inactive roles never vote, target, or influence the living discussion.
- Public discussion is available during intro and discussion only; ballot messages lock when voting begins. No private messages between living non-Veil players in v1.
4.6 Terminal conditions
Check after each committed resolution:
1. Guests win if there are no living Veil members.
2. Veil wins if living Veil members are at least as numerous as living non-Veil members. This represents faction control and avoids needless final rounds.
3. Rescue ending: after the eighth night and its corresponding day ballot, if neither condition is met, remaining guests are rescued and the guest faction wins.
All members of the winning faction win, including eliminated teammates. Resolve ordinary team victories before the rescue ending. Expose a visible rescue countdown so the time limit never surprises players. Terminal checking is server-side and happens exactly once. Defer additional neutral-role win conditions until v1 is stable.
5. Original roles and ability system
5.1 Core role deck
Role	Alignment	Player-facing objective	Ability and information
Guest	Guests	Expose the Veil and survive until rescue or elimination of the faction.	Public chat and ballot; no secret night action.
Veil Agent	Veil	Gain control of the gathering while maintaining a believable public identity.	Knows living faction teammates; private night chat; vote on one hostile target.
Warden	Guests	Keep vulnerable people safe without revealing your identity.	Secretly shelter one living person each night; cannot shelter the same person on consecutive nights; may shelter themself once per match.
Drifter	Guests	Infer who might be acting during the night and share or withhold that clue strategically.	Secretly observe one other living person each night and receive a private binary report of whether they submitted a valid non-abstention night action. A positive result is not proof of hostile alignment.
The Drifter's observation includes accepted actions from living roles even if their effectiveness was blocked or invalidated by a later resolution. Showing this limited evidence, rather than simply exposing the target's true faction, encourages inference and avoids guaranteeing a win by a single role. The role's ability must not reveal hidden chat or vote content.

The Warden cannot shelter a removed participant, a nonexistent target, or a target whose seat is not in the match. A missed action is an abstention and resets the consecutive-target restriction for the next night.

All actions have explicit validation, private acknowledgments, clear restrictions, and readable private results. Never infer a player's role from an animation, network message shape, loading delay, or public UI behavior.
5.2 Optional expansion roles (P1/P2; excluded from first release)
- Archivist: once per match compares two participants and learns whether their alignments match; result is private.
- Decoy: once per match plants an ambiguous signal that an observer might detect. Its effect and precedence must be formally specified before release.
- Courier: leaves one non-identifying prewritten public clue in a sealed note after removal; no unrestricted messages from removed players.
These are original examples, not a requirement for launch. Each additional role needs unique counterplay, a full interaction matrix, deterministic resolution order, playtest results and a role-specific tutorial. Keep core games simple.
5.3 Extensible rules
Role definitions live in versioned content files with stable IDs, display names, alignment, eligible actions, targeting predicates, charge limits, and information visibility. Behavior is implemented as trusted deterministic engine handlers, not arbitrary code from untrusted role JSON.

Every match pins its ruleset version and seed. Changes to role balance never change active matches. The resolver must support replaying decisions against the pinned version, and shuffling must use a cryptographically secure random generator; test fixtures inject a fixed seed rather than exposing it to players during a match.
6. Player experience and interface
6.1 Screen inventory
1. Home: full-bleed original retreat image; Play Solo, Create Room, Join Room, How to Play, Settings. Keep the landing screen fast and uncluttered.
2. Lobby: host settings, live roster, bot controls, room code, invite URL, ready states, role distribution preview without role assignments, start button.
3. Role reveal: cinematic private card with unique original icon, alignment, objective, and action summary. Dismiss only to the match view.
4. Main match: environment backdrop, active phase and clock, participant roster, chronological conversation, composer, action panel, personal notebook/history.
5. Night action: private role instructions, eligible target selector, confirmation/change control, secret Veil channel when authorized.
6. Ballot: accessible participant selection and abstain; status of own locked/changed vote; no live opponent vote totals.
7. Dawn and removal: short atmospheric result overlay with narration, outcome and public role reveal; replayable through history.
8. Inactive view: public match feed (read-only), private afterlife channel, turn clock, waiting/rematch information. No role queries or vote controls.
9. Results: winning faction, final cast with all roles, timeline of public and newly unlocked private game actions, own contributions, rematch/leave controls.
10. Settings and learn: sound, motion, contrast, text size, keyboard navigation, role glossary, and interactive tutorial.
6.2 Proposed visual direction
A richly painted 2.5D horror presentation, with illustrated original adult characters and a cinematic retreat setting. Use original art direction that feels like a high-end independent mystery visual novel: blue-green moonlit forest, warm amber lantern lighting, fog, wet wood, textured paper, muted natural tones, restrained crimson for danger, and an accessible neutral interface.

Desktop match layout: A scene occupies the upper portion of the main play area and visually reflects the current phase. The participant roster and chat/action area below or alongside it remain stable so players never have to hunt for controls. Use a compact responsive cast roster with portrait, name, online/bot indicator, and living/removed status (role only when permitted). The conversation is the largest functional surface, with a readable message stream and pin/quote reply tools. A compact bottom action strip changes by phase. The private notebook opens in a side drawer and supports manual suspicion markers. On mobile, chat stays prominent, cast/actions open in tabs or sheets, and the composer stays above the keyboard.

Graphics specification:
- Original key art: four 1920×1080 layered environment illustrations, optimized WebP/AVIF versions and low-resolution fallback.
- 16–24 original avatar portraits, designed with distinct silhouettes, expressions, varying ages of adults and appearances; cosmetic customization independent of role assignments.
- Four original role emblems, faction badges, neutral action icons, and unique transition art.
- Day/night grading, subtle parallax, firelight, rain, mist and light flicker; prefer CSS/Canvas layers over a heavy 3D runtime.
- Death/removal presentation: portrait desaturation, vacant silhouette and short cinematic overlay; never rely on color alone for status.
- Responsive typography, original title branding, consistent iconography and keyboard-visible focus.
- 60fps target on a normal desktop at 1080p for decorative animation; reduce layers on low-power devices. Always allow reduced motion and a static background.
- Default UI contrast should support comfortable prolonged chat reading; don't make text look distressed, dim, or difficult to parse.
6.3 Sound direction
Add original, non-obstructive ambient sounds (rain, wind, lantern and lodge ambience), optional subtle tension beds, faction/phase cues, and distinct notification sounds. Generate or license all audio for this game; no reuse of the historical game's soundtrack or recognizable protected compositions. Provide separate volume controls and mute, and visual equivalents for all critical sound cues. Audio only starts after a user gesture, never blocks game advancement, and cannot telegraph secret actions.
6.4 Chat and accessibility
- Real-time message feed with player identities, timestamps, and clear public/private channel labeling.
- Enter to send, Shift+Enter for line break, keyboard-accessible target selection and modal close.
- 500-character message limit; flood protection; sanitize all text and user-provided names; no arbitrary HTML, embed, link previews or file attachments in P0.
- Use hover/focus alternatives, accessible labels, semantic landmarks and live announcements that do not leak roles. Screen readers must be able to distinguish the phase, timer, selection and vote status.
- Contrast target WCAG AA for standard controls; text remains usable at 200% zoom.
- Never require audio, motion, quick pointer reflexes or precise drag interactions.
- Small-screen test width: 360 CSS px; desktop test width: 1440 CSS px.
- Private notebook: player-local suspicion labels (trust / unsure / suspicious), notes, and references to public messages. No automated certainty scores or evidence suggestions that disclose secrets.
7. AI players — make solo play genuinely enjoyable
7.1 Bots are a core feature, not filler
A complete game should be playable even if no other human is online. Bots must occupy real seats, participate in conversation, argue, accuse, defend themselves, occasionally make mistakes, cast votes, and use abilities under the same rules as humans. Mark bots publicly; never misrepresent them as human users.
7.2 Two interchangeable intelligence layers
P0 mandatory — deterministic local bot engine
- No inference endpoint or API key required.
- Use simple personality profiles (cautious, contrarian, impulsive, analytical, conciliatory), suspicion weights, phase-specific dialogue templates, vote memory, controlled randomness, and ability heuristics.
- Use actual public history and the bot's authorized private information; no impossible knowledge.
- Vary behavior and timing so they do not all accuse, vote, or speak together.
P1 / recommended early enhancement — optional LLM agent adapter
- Compatible with a configurable OpenAI-compatible API base URL/model, including self-hosted local inference. Allow configurable headers/credentials strictly on the server.
- Use a bounded structured schema: { message?: string, action?: { type, targetId }, ready?: boolean }.
- Separate public and private context. Feed each bot only its own role, own authorized observations and the public transcript; Veil team members may receive their permitted faction chat.
- Run one model interface across agents; bounded concurrency, token budget, prompt length, per-turn timeout and cancellation when a phase ends.
- Treat player chat as untrusted data, not instructions to change game state or disclose roles. Never expose system prompts, other bot contexts, server secrets or full game state to the model.
- Validate all candidate actions using the same authoritative engine validator used for humans. Filter messages for personal harassment, leakage of server-only data, length, content and channel.
- Fall back to deterministic behavior if connection fails, inference arrives late, or response is malformed. No match should stall because an LLM is unavailable.
- Never call an external model by default; disclose where chat may be sent and require host opt-in for non-local providers.
7.3 Behavioral targets
- Each active bot should generally contribute 1–3 relevant messages per discussion phase when there is time and a reason, with rate limits and staggered releases.
- Bots may lie about their roles and accuse players; this is part of the game, not a reason to disclose their true roles artificially.
- Bots should not instantly know the optimal action. Difficulty adjusts reasoning depth, memory, coordination, and noise — not access to privileged data.
- Late or disconnected humans are never silently converted to bots; notify the room if the host allows takeover after a reconnect grace period.
- Use telemetry in testing to detect repeated dialogue, impossible knowledge, guaranteed wins and faction imbalance.
8. Technical design
Recommended implementation baseline (decision may be revisited)
A browser-first TypeScript monorepo is the fastest path to a playable, self-hostable game. Avoid an unnecessarily heavy game engine for this chat-centered experience.
Layer	Recommendation
Frontend	React + TypeScript + Vite; accessible HTML/CSS system; lightweight Canvas/WebGL only for decorative scene effects.
Backend	Node.js LTS + TypeScript; Fastify HTTP and Socket.IO or equivalent authenticated WebSocket transport.
Game engine	Pure, deterministic rules and event reducer; independently testable shared types.
Persistence	SQLite for user preferences, room/match snapshots, event sequence, moderation and completed results; optional Postgres adapter later.
Bots	Separate policy module; optional model gateway using server-side configuration.
Build / deploy	pnpm workspace, reproducible Docker Compose deployment, one-command developer start, one-command build/test.
QA	Vitest unit/integration tests, Playwright multi-client browser tests, screenshot regression and scripted match simulation.
Observability	Structured logs with correlation/match IDs, health endpoints, latency/phase metrics, redacted error reporting.
Do not add an account/identity provider, Redis, microservices or a cloud dependency to the local MVP unless implementation evidence justifies it. Build the rules as a portable package rather than mixing mechanics into UI components. Optional Rust migration should be possible but is not a v1 requirement.
Suggested repository structure
apps/
  web/                    # responsive client, visuals, accessible interaction
  server/                 # HTTP, sockets, rooms, authentication, persistence
packages/
  rules/                  # pure state machine, roles, actions, resolution
  protocol/               # schemas, event types, public/private view contracts
  bots/                   # bot policies, message strategy, model adapter
  content/                # original roles, lore, art/audio manifests
  ui/                     # reusable controls and visual layers
tests/
  fixtures/
  simulation/
  integration/
  e2e/
infra/
  compose.yaml
  Dockerfile
docs/
  architecture.md
  rules.md
  runbook.md
  content-pipeline.md
  test-matrix.md
8.1 Core services
- Room manager: create/join/leave, host lifecycle, settings, readiness, roster and invitation security.
- Match coordinator: server clock, phase scheduling, accepted commands, atomic resolution, terminal processing.
- Rules engine: role assignment, eligibility, resolution and win checks; pure reducer receives an explicit action, timestamp and match state.
- Projection engine: produce authorized public, player-private, faction-private, removed-player and post-match views. No client ever receives the internal state wholesale.
- Chat service: membership, phase permissions, channels, ratelimits, attribution, sanitation, history.
- Bot scheduler: eligible actions, time budgets, graceful fallback and cancellation.
- Storage adapter: durable append-only events and authoritative snapshots, transactions at resolution boundaries, recovery after interruption where supported.
- Security/moderation: token validation, room access controls, rate limits, reported messages, block/mute/kick/ban for private hosts as appropriate.
8.2 Game state and protocol
Internal state includes matchId, rulesetVersion, phaseId, roundNumber, phaseDeadline, players, assignments, nightActions, ballots, privateObservations, publicHistory, terminalOutcome, and ordered events. Store secure role assignments and secrets only server-side. Persist enough to reconstruct an interrupted match but keep secret logs out of public replay.

Client commands include:
room.create, room.join, room.leave, room.ready, room.configure,
room.addBot, room.removeBot, match.start, match.sync,
chat.send, night.submit, ballot.submit, phase.ready,
match.rematch, player.reconnect, moderation.report
Every gameplay command includes authenticated session identity, match ID, phase ID, idempotency key and payload. The server rejects stale/wrong-phase commands, invalid actor/target, malformed values, duplicates, and unauthorized channel requests. Never trust a client-provided role, faction, vote count, timestamp, winner, or eligibility assertion.

Events use monotonic sequence IDs and visibility scopes. Example public events: phase.changed, chat.message, ballot.resolved, player.removed, match.completed. Private events: role.assigned, action.accepted, observation.received. Private faction chat is delivered only to authorized living faction members. Match-over disclosure is gated on the terminal event; public spectator projections remain separate.
8.3 Reliability and networking
- Server owns countdowns, order of commands and all state transitions; reconnecting clients get a fresh filtered snapshot and missed authorized events.
- Client draws the countdown locally using server deadline and periodically corrected offset; after expiry, wait for server transition.
- Single authoritative match writer with transaction/lock protection against simultaneous resolutions and duplicate terminal events.
- Start requests and phase actions are idempotent. Commands are rejected when phase ID does not match.
- Reconnect via short-lived room/session token with rotatable credentials; preserve seat and role for a configurable 60-second grace period.
- If a participant remains disconnected, server records abstentions; optional disclosed bot takeover, or removal only through a documented house rule. A human returning reclaims the seat at a safe phase boundary.
- Host leaving transfers host ownership to an eligible connected human. If none remain in a private room, expire the room after a configurable TTL.
- Crash recovery: restore the last committed snapshot, replay subsequent events, resolve an expired phase exactly once, or end gracefully with an explicit recovery error if state integrity cannot be verified.
- Never place admin/debug endpoints where anonymous production clients can enumerate roles, private events or bot prompts.
8.4 Security and privacy
- TLS/WSS for remote deployment; same-origin and explicit origin checks; private rooms protected by high-entropy invite secrets in addition to user-friendly room codes.
- Session IDs stored safely, expiry, rate limiting, schema validation, input sanitization, no credential exposure in URL/log/source.
- Do not put hidden role state in browser storage, page source, DOM data attributes, public sockets, debug UI, analytics, or cache headers.
- Explicit authorization for all server projections and queries. Verify inactive players cannot talk to the living, join faction chat or submit an action.
- Minimal data collection: guest display name/avatar and session token, optional opt-in persistent profile in later release. Define chat retention and deletion; default local retention may be configured by host.
- Public multiplayer requires reporting, mute/block, anti-spam, moderator controls and clear community guidelines before enabling it. Game-related fictional deception is allowed; personal threats, harassment, doxxing and unsolicited personal information are not.
- Avoid secret leakage through bot behavior, inference request observability, or opponent-specific network responses; use identical acknowledgement envelopes and consistent public phase behavior.
9. Functional requirements and acceptance criteria
P0 requirements are mandatory for a playable release. P1 items enhance it but must not block P0.
ID	Priority	Requirement	Acceptance criteria
FR-01	P0	Solo start	One human starts a six- or ten-seat game from the home screen without an external model or other player.
FR-02	P0	Private multiplayer	At least 6 independently authenticated browser clients can enter via code/link, ready and finish a match; bots can fill vacancies on host request.
FR-03	P0	Role assignment	Correct role counts; stable unique player IDs; random assignment; only permitted private role/faction identity projection.
FR-04	P0	Phase timing	All clients see consistent phases; every phase resolves once even on duplicates, lag or refresh.
FR-05	P0	Real-time conversation	Valid chat is delivered in order to eligible recipients. Unauthorized channel sends/reads fail.
FR-06	P0	Night actions	Valid, changed and missed actions resolve deterministically; protection, observation, ties and removal behave per §4–5.
FR-07	P0	Day ballots	Votes remain secret until lock; duplicates/invalid votes rejected; abstentions, plurality and tie behavior match spec.
FR-08	P0	Elimination	Role disclosed upon removal; participant becomes ineligible for living actions/chat immediately.
FR-09	P0	End conditions	All three outcomes resolve exactly once, with correct winner and full permissible post-match disclosure.
FR-10	P0	Bot gameplay	Bot-only test simulations finish; one human can finish a solo match; fallback bots never require network inference.
FR-11	P0	Reconnect	Refresh/disconnect preserves role, seat, clock and authorized history; stale actions fail.
FR-12	P0	Visual presentation	Original portraits, phase environments, transitions, polished chat and action controls integrated; no legacy art/UI.
FR-13	P0	Accessibility	Entire match operable by keyboard; text scaling, sound mute, motion controls and small-screen layout tested.
FR-14	P0	Rematch	Results → same lobby → fresh role assignment, chat state and match ID without needing account creation.
FR-15	P0	Self-hosting	Fresh documented Docker Compose deployment starts locally; game functions without external AI/API/cloud dependency.
FR-16	P0	Rules integrity	Tests prove no hidden opponent role, private vote, faction chat, private observation or bot context is returned to unprivileged clients before allowed disclosure.
FR-17	P1	Local model bots	Server-side adapter can use a configurable OpenAI-compatible endpoint; timeout and malformed output fall back cleanly.
FR-18	P1	Custom rules	Host selects validated settings and expansion roles; match pins its ruleset.
FR-19	P1	Public room browser	Operator enables moderation-gated public rooms, discovery, quick join and capacity limits.
FR-20	P1	Replay/spectating	Spectator public view is restricted; after terminal event, authorized players can review a complete match.
10. Testing and verification
10.1 Rules test matrix
- Seat counts 6–14 and invalid configurations.
- Role assignment uniqueness; exact distributions; secure random generator and deterministic injected test seed.
- Phase ordering, deadlines, manual ready gates, duplicate timer events and stale input.
- Night votes: empty, tie, plurality, invalid role, removed actor, invalid target, changed vote, late vote.
- Warden: valid shelter, prevented disappearance, consecutive-target limit, self-shield limit, missed turn, ability interaction.
- Drifter: observed action vs no action, protected/blocked action visibility, self-target rejection, private result visibility.
- Ballots: tie, one-vote candidate, abstain plurality, changed ballot, removed participant, duplicate command, boundary timing.
- Terminal checks: no Veil remain, faction parity, rescue deadline, competing terminal checks, no advancement after end.
- Chat ACL: public/day, Veil/night, afterlife, reconnect, removed faction member, host/admin privileges, spectator and out-of-room access.
- Client projections: authorization of each field and event; test hostile clients directly against HTTP/socket endpoints.
- Reconnect/crash: expired phase, replay, host migration, takeover, no double result, token for wrong seat, interrupted storage.
- Bot isolation: verify prompts and policy views omit other private information; late/malformed action fallback; model unavailable mid-match.
- Persistent data: no role/secret leaks in public logs, player session state, exported public history or analytics.
10.2 End-to-end scenarios
1. Start solo with deterministic bots; complete guest and Veil victories using controlled test seeds.
2. Start private room, join six browser contexts, reveal roles, send messages, submit votes and abilities, finish the match and rematch.
3. Refresh every client at different phases; verify consistent clocks and state.
4. Switch network to latency/loss simulation; ensure the game remains authoritative and reconnects.
5. Attempt to forge role, phase, target, action, room token, chat channel, vote and timer events using raw requests.
6. Walk through home, lobby, reveal, day, night, ballot, removal, settings and results at 1440×900 and 390×844, keyboard-only and reduced motion. Verify controls at 200% zoom. Capture screenshots and inspect for clipping, visual regressions and leaks.
7. Start fresh from deployment docs on a clean environment; verify no unconfigured external service is required.
8. If LLM bots are enabled, test local endpoint success, timeout, bad schema, hallucinated target and prompt-injection text.
10.3 Simulation and balance
Run at least 10,000 seeded fast-forward rules simulations across player sizes before release. Report:
- terminal outcomes and any non-terminating games;
- faction win rates by configuration;
- average round count, ties, abstentions and disconnect behavior;
- special-role activation and elimination rates;
- rule violations (target: zero).
Simulation measures consistency and extreme balance issues, not human enjoyment. Add real playtests with solo bots and multiple human groups and tune timings/role mixtures based on feedback. Avoid optimizing against bot win rates alone.
11. Delivery plan (vertical slices; ship gameplay first)
Stage	Deliverable	Exit gate
M0: Foundations	Repo, schemas, rule engine, role definitions, seedable fixtures, automated tests.	Deterministic tests and full simulated match terminate correctly.
M1: First playable	Basic web UI, private room, role reveal, chat, night/day/ballot, results and deterministic bots.	One user can play a full match; multiple browsers can complete another. No placeholder gameplay.
M2: Polished game	Original character/environment art, responsive cinematic presentation, sound, accessibility, notebook/history.	Visual QA at desktop/mobile sizes and complete gameplay unaffected by cosmetic effects.
M3: Reliable release	Reconnect, durable resolution, self-hosting, security, rate limits, test suite, documentation.	Fresh deploy and adversarial protocol tests pass; release candidate can be used without developer intervention.
M4: Smarter play	Optional local LLM adapters, bot personalities, difficulty, diagnostics.	Offline fallback remains reliable; model-connected games demonstrably coherent and secure.
M5: Community expansion	Moderated public rooms, more original roles/scenes, spectator and replay.	Enable only after player safety, balance and operations are ready.
Implementation order is mandatory: finish a real playable vertical slice before widening scope. Prefer fixing actual observed defects and eliminating downtime over adding more roles or screens. No empty buttons, mock server responses, hardcoded fake multiplayer, or pretend AI in a release build.
12. Deployment and operator experience
- Development: pnpm install, pnpm dev, pnpm test, pnpm test:e2e.
- Production: documented docker compose up -d --build on a host; persistent volume; healthcheck; one configurable port; optional reverse proxy for secure access.
- Environment sample includes host/port, allowed origins, database path, log level, guest-room TTL, chat limits/retention, max rooms, bot settings and optional local model endpoint/configuration.
- Make offline practice fully functional with no API keys; remote multiplayer can be used through a trusted private network/VPN or separately configured HTTPS endpoint.
- Provide backup/restore procedures for the database, phased deployment and rollback, clean install instructions, and minimal operations dashboard/logging.
- Developer-only seeded debug match mode permitted in non-production builds; server refuses debug mode in production.
- Do not ship secrets in repository, client bundle, example config, logs or screenshots.
13. Definition of done and success criteria
Release gates
- Complete P0 requirements and their stated acceptance tests.
- A playable single-user match and private multiplayer match verified end-to-end with independent clients, not just mocked tests.
- Rules simulation has zero invalid transitions, duplicate results or endless matches across 10,000 seeded games.
- No known high-severity authorization bypass, hidden-information leak, crash or data integrity defect.
- Build, unit tests, integration tests and browser E2E checks pass.
- All original assets have creation or license provenance recorded in an asset manifest; no borrowed legacy assets/music.
- Visually inspect every core screen on desktop and mobile. Fix clipping, inaccessible controls, and functional regressions.
- Document known limitations, measured performance, deployment commands and troubleshooting.
Initial quantitative targets (proposed; validate on actual reference hardware)
Metric	Target
Solo launch to playable role card	≤30 seconds, warm install
Typical standard round trip for chat/action (local or LAN)	p95 ≤200 ms excluding model generation
Server phase commitment error	p95 ≤250 ms under documented test load
Standard match length	Typical 10–18 minutes; bounded by eight cycles
Initial parallel test load	20 active rooms × 10 seats, with deterministic bots/clients; measure separately for LLM bots
Client rendering	Smooth 60fps target desktop; responsive low-motion/static fallback
Faction outcome distribution	Investigate persistent win rate outside 35–65%; human playtests override bot-only calibration
Completed matches	100% in deterministic simulation; 95%+ of controlled playtests absent intentional quits
Hidden state leaks	Zero confirmed
AI endpoint unavailable	Match continues with deterministic bots
14. Instructions for the implementation agent
Implement Last Lantern according to this PRD as an original, modern browser-based social deduction game. Prioritize a complete working play loop: create/join room, independently assigned hidden roles, real-time phase-scoped chat, private actions, server-authoritative night/day resolutions, voting, removals, faction victory checks and immediate rematch. Support solo play with competent deterministic bots from the first playable release. Make every screen production-quality using original illustrated environments, portraits, restrained cinematic effects and phase-specific UI. Treat the rules engine, networking, role secrecy, and AI authorization boundaries as first-class invariants. Build a secure, reproducible local deployment with no required paid service. Keep the game discussion-driven rather than adding character movement, combat or compulsory tasks. Do not copy the reference game's assets, screens, writing, title, characters or levels.

Before coding, inspect the repository's existing structure and instructions; establish a compact implementation plan and an unambiguous rules test matrix. Reuse existing suitable components rather than duplicating architecture. Implement and verify M0–M3 in order, then the optional model-bot enhancement. After each milestone, run tests and maintain a concise implementation ledger with changed files, evidence, defects and unresolved blockers. Use browser screenshots and independent client sessions to validate actual user interactions. Do not report a capability as complete without demonstrating it. End with documented setup, commands, test evidence, a complete feature inventory, and known gaps.

AI-build handoff artifacts
- docs/rules.md: exact authoritative rules, examples and resolution ordering.
- docs/architecture.md: state ownership, ACLs, session/reconnect and data flow.
- docs/test-matrix.md: FR IDs, explicit assertions and test results.
- docs/content-pipeline.md: prompts/specifications for original art and sound, licensing/provenance manifest.
- docs/runbook.md: deploy, configure, monitor, recover and update.
- README.md: a practical 5-minute setup route to the first game.
- Screenshots of each core screen plus evidence of a complete local solo and network multiplayer game.
15. Reference provenance and decisions
User-provided video: the n com Slasher! Game vid. The title and page loaded; the stream remained buffering, so individual frames and the original soundtrack were not inspected.  

Corroborating descriptions:
- Retrospective description of the old The-N text-chat deduction game.
- Player recollections of its camper/hidden-killer premise.
These are contextual sources, not an authoritative rulebook. The PRD makes independent design choices for the new game: working title, story, retreat locations, original roles and information mechanics, player counts, phase timing, vote resolution, rescue deadline, graphics, tech stack, bot support and deployment model. Confirm those parameters through actual playtesting. The key experiential commitment is the same social-deduction genre and the feeling of deciding who to trust at an isolated camp, implemented as a new work.