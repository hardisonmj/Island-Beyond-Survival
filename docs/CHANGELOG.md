# CHANGELOG.md

## Unreleased
- Sector streaming groundwork (MIC-99 PR 1, no visible change): all ground queries go through one `World` object (replaces passing `Heightfield` around), and the terrain grid is baked in a Web Worker so the loading bar keeps moving. Falls back to the main thread if a worker can't start. Ground heights verified identical to the previous build at 11 sample points. Next: sector manager + Palm Crescent (PR 2).
- Player character (MIC-98): the capsule placeholder is replaced by a rigged, weathered castaway (14,929 tris, Quaternius CC0 packs supplied by Michael) with real walk, jog, sprint, crouch, swim, jump and pick-up animation. Speed-matched foot cadence; the old procedural body is the fallback while the models load (≈1.7 MB total, loaded after the game starts). `?qa` state reports the active clip. Tests extended. Shared core: one line in `Game.ts` plays the pick-up gesture on `resource:collected` (needs Michael's approval).
- Audio (MIC-100): footsteps change with the ground (sand, soil, rock, splashes in water); birds sing by day, more under the canopy; insects and crickets at night; Kahu Creek babbles when you're near it. All synthesised in the browser, no downloads. Tests added.
- Art pass (MIC-102): Kahu Creek flows (streaks drift downstream, foam along the banks); waves wash up the beach and back with a moving foam line; original SVG item icons replace emoji. Art direction written down in docs/ART_DIRECTION.md.
- Performance (MIC-97): Medium now draws 321–336k triangles (was 734–866k), Low 166–279k (was 502–553k). Resources drawn only near the player; jungle trees beyond the mid radius are baked impostor cards; ocean grid is denser near you and coarser far away. Budget test added.
- Fix (MIC-101): in the creek next to a stone or other pickup, a second 💧 Drink button appears beside ✋ (G on keyboard). The prompt shows both actions. Test added.
- UAT PASS on real iPhones (2026-11-30): title → mode → game, joystick and look, gathering, crafting, building, view switch, save and continue.
- Accessibility: every on-screen button now also responds to a plain click, so VoiceOver, keyboard Enter/Space and phone test automation can press them. Touch still fires instantly on finger-down, and a guard stops a tap from firing twice or pressing the next screen. Tests added.
- Fix: in Family mode the objective tracker overlapped the controls hint and other messages on phones. Messages now sit below the stats and objective. Found in real-iPhone UAT (iPhone 15, iOS 17). Test added.
- Footprint (MIC-111): CI runs the full suite on PRs only; `main` just smoke-tests the live site after polling for the new build (no blind 120 s sleep). Docs-only changes skip build and tests. CI uses the runner's Chrome, uploads reports only on failure, and a hung test now fails after 2 min instead of 5. three.js is its own chunk and hashed assets get long-term cache headers, so returning players re-download only game code after a deploy. Two view-toggle tests merged (same assertions), one real-time wait replaced by a frame wait. New standing **Footprint check** rule in `AGENTS.md`.

## 0.1.0 — 2026-11-29 — First playable (Phase 1)
- Project scaffold: TypeScript, Three.js r187, Vite, Netlify config, Playwright tests, GitHub Actions workflow, studio agents.
- Wreck Coast sector: authored coastline, Kahu Creek, Black Rock cliffs, Turtle Lagoon, outer reef, foothills, distant Tamarau Island.
- Terrain chunks with LOD and skirts; triplanar rock; biome blending.
- Shader ocean with depth colour, reef breakers and shore foam; creek water.
- Sky, sun, moon, stars, fog, 24-minute day/night cycle.
- Vegetation: palms, rainforest trees, giant figs, bushes, ferns, grass, rocks; lite cells + full-detail near pool; wind sway.
- Player controller (walk, run, crouch, jump, swim, slope limits, fall damage) shared by first/third person; camera obstruction handling.
- Touch controls (floating stick, look drag, pinch zoom, action buttons) and keyboard/mouse.
- Gathering, inventory, crafting (cordage, lean-to, campfire), building with preview, survival stats, Realistic/Family modes switchable mid-game.
- Save/load (IndexedDB + localStorage + backup), autosave, title/pause/settings/help UI, graphics presets with device recommendation and adaptive resolution.
