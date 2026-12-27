# Content pipeline and asset provenance

Every visual and audio asset in Last Lantern is **authored in code in this repository**. There are no images, audio files, sprite sheets or third-party art packs. That makes provenance simple: if it renders, it came from a file under `apps/web/src` or `packages/content`.

## Asset manifest

| Asset | Source | How it is made |
|---|---|---|
| Environments: Lodge, Boathouse, Watchtower, Trailhead | `apps/web/src/art/Scene.tsx` | Layered SVG paths (sky gradient, ridgelines, pines, structures, interior light), CSS parallax and colour grades per phase. |
| Weather: rain, fog, embers, lightning | `apps/web/src/art/Weather.tsx` | Canvas 2D particle systems; intensity follows the storm curve `stormIntensity(round)`. |
| 24 portraits | `apps/web/src/art/Portrait.tsx` + `packages/content/src/avatars.ts` | Parametric SVG faces: each avatar descriptor sets skin, face shape, expression, hair, facial hair, outfit and accessory. |
| Role emblems (Guest, Veil, Warden, Drifter), hearth, lantern, title mark | `apps/web/src/art/Emblems.tsx` | Hand-written SVG geometry. |
| Lantern clock | `apps/web/src/match/TopBar.tsx` | SVG ring plus an animated flame that shrinks with the phase. |
| Evidence board | `apps/web/src/match/EvidenceBoard.tsx` | SVG quadratic strings between CSS "polaroid" cards. |
| Ambience: rain, wind, hearth crackle, night drones | `apps/web/src/audio/engine.ts` | WebAudio: filtered noise buffers, LFO-modulated gain, detuned oscillators. |
| Cues: phase chime, dawn bell, vote tick, removal toll, victory | `apps/web/src/audio/engine.ts` | WebAudio oscillator envelopes. |
| Narration (dawn, dusk, rescue radio, ballots) | `packages/content/src/narration.ts` | Original text written for this project, with variants keyed by round and scene. |
| Bot dialogue | `packages/bots/src/dialogue.ts` | Original line pools per persona. |
| Fonts | `@fontsource-variable/fraunces`, `@fontsource-variable/inter` | SIL Open Font License 1.1, bundled locally (no CDN). |

No names, characters, art, music or levels come from any existing game. The theme (an isolated retreat with hidden agents) is a genre convention; everything in it was written for this project.

## Adding content

- **A narration line.** Add it to the right pool in `packages/content/src/narration.ts`. `{v}`, `{n}` and `{nights}` are substituted. Keep lines short and spoiler-free: dawn text must never imply *why* someone survived.
- **An avatar.** Add `{ id, title, ...palette }` to `AVATARS` in `packages/content/src/avatars.ts`. The portrait generator reads it.
- **A bot line.** Add it to a pool in `packages/bots/src/dialogue.ts`. Persona pools are weighted double over `any`. A Veil line in a public pool must not reveal the speaker's faction.
- **A ruleset change.** Edit `packages/content/src/roles.ts` and **bump `RULESET_VERSION`**. Matches pin the version they started with. Then run `pnpm test` and `pnpm simulate`, and commit the new `docs/simulation-report.md`.
- **A scene.** Add a layer set in `Scene.tsx` and map phases to it in `sceneFor()` (`apps/web/src/lib/match.ts`).

## Review checklist for new content

- Original work, written for this project; licence recorded above if it is not.
- Works with reduced motion (no meaning carried by animation alone).
- Meaning never carried by colour alone (shape, label or text as well).
- Text still fits at the Larger (130%) text size, at 200% browser zoom, and at 360 px width.
