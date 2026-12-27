# Rules — ruleset `blackpine-1.1.0`

Every match pins its ruleset version. Balance changes ship as a new version and never touch a match already in progress. The source of truth is `packages/content/src/roles.ts` (data) and `packages/rules/src/engine.ts` (behaviour). This page describes what they do.

## Setting

A storm has cut Blackpine Retreat off from the world. Old friends are stuck in the lodge. Among them are agents of **the Veil**, who want to take over the gathering. The rescue party arrives after night **8** (hosts can set 3–12).

## Factions and victory

| Faction | Wins when |
|---|---|
| **Guests** (Guest, Warden, Drifter) | Every Veil agent has been removed, **or** rescue arrives (checked after the ballot of round ≥ rescue night) with the Veil still short of parity. |
| **The Veil** | Living Veil agents **equal or outnumber** living guests. |

The game checks for a winner after every night and every ballot. A match ends exactly once; commands after the end are rejected (`game_over`).

## Roles

| Role | Faction | Night action | Restrictions |
|---|---|---|---|
| **Guest** | Guests | — | Uses voice and vote only. |
| **Veil Agent** | Veil | Votes on a target in secret; sees and talks with fellow agents at night. | Cannot target self or another agent. Plurality wins; **a tie or no votes means nobody disappears.** |
| **Warden** | Guests | Shelters one living player. A sheltered target survives, and dawn reveals nothing about why. | Not the same person two nights in a row. Self-shelter **once** per match. Skipping a night resets the consecutive-night rule. |
| **Drifter** | Guests | Watches one other living player. At dawn learns **only** whether they took a night action. | Never learns *what* they did or their faction. The Warden walks at night too — restless is not guilty. |

## Table sizes

| Players | Veil | Warden | Drifter | Guests |
|---|---|---|---|---|
| 6 | 1 | 1 | 0 | 4 |
| 7 | 1 | 1 | 1 | 4 |
| 8 | 2 | 1 | 1 | 4 |
| 9 | 2 | 1 | 1 | 5 |
| 10 | 2 | 1 | 1 | 6 |
| 11 | 3 | 1 | 1 | 6 |
| 12 | 3 | 1 | 1 | 7 |
| 13 | 3 | 1 | 1 | 8 |
| 14 | 3 | 1 | 0 | 10 |

Roles and seats are shuffled with a SHA-256 counter-mode DRBG seeded from 32 bytes of CSPRNG output.

## Phase cycle

`role_reveal → intro → night → dawn → discussion → ballot → ballot_result → night → …` until someone wins (`game_over`).

| Phase | Standard | Fast | Relaxed | What happens |
|---|---|---|---|---|
| Role reveal | 10 s | 6 s | 12 s | Private role card. Veil agents also see each other. |
| Introductions | 30 s | 15 s | 45 s | Public chat. |
| Night | 35 s | 20 s | 45 s | Secret actions. Only the Veil may talk (in the Veil channel). |
| Dawn | 8 s | 5 s | 9 s | Night result revealed. |
| Discussion | 85 s | 45 s | 120 s | Public chat. |
| Ballot | 25 s | 15 s | 30 s | Secret ballot. Chat closed. |
| The Count | 7 s | 5 s | 8 s | Every vote revealed. |

Hosts may pick **Custom** timings within validated bounds (e.g. discussion 30–300 s). A phase ends early once **every living player is ready**, but never before a minimum (e.g. discussion ≥ 15 s).

## Night resolution (atomic, in this order)

1. The Warden's shelter is recorded.
2. The Veil's target = the unique plurality of living agents' votes. A tie or no votes → no target.
3. If the target was sheltered → they survive (no public hint).
4. The Drifter's observation is computed: *did the watched player submit a night action?*
5. All results commit together; a removed player's role is revealed at dawn.
6. Win check.

## Ballot resolution

- Ballots are secret until **The Count**, then every vote is public, including abstentions.
- Not voting counts as **abstaining**.
- A player is removed only with a **unique top count of at least 2 votes** that is also **strictly greater than the number of abstentions**. Otherwise nobody is removed.
- The removed player's role is revealed. Then the win check runs, including rescue.

## Chat channels

| Channel | Who can read | Who can write |
|---|---|---|
| Lodge (public) | Everyone | Living players, during introductions and discussion |
| Veil | Veil agents (and everyone after the match ends) | Living Veil agents, at night |
| Afterlife | Removed players (and everyone after the match ends) | Removed players, any time |
| Lobby | Room members | Room members, outside a match |

## After the match

Everything unlocks for seated players: every role, every Veil whisper and proposal, every shelter, every Drifter reading. The results screen turns this into **The truth, night by night**, plus accolades.

## Changelog

- **1.1.0.** At 14 seats the Drifter is replaced by a tenth Guest. In 10,000 simulated games the guests won 66–71% of 14-seat games under 1.0.0, outside the 35–65% target; under 1.1.0 they win 58.9%. Matches already running keep the ruleset they started with.
- **1.0.0.** First release.

## Fair play

- Bots are always labelled. A disconnected player's seat can be played by a *disclosed* bot ("assisted") only if the host allows it after the reconnect grace period. The human reclaims the seat at the next phase boundary.
- The server is authoritative. Clients only ever receive their own projection of the state, so hidden information cannot be read from the network.
