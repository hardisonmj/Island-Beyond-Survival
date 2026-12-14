# DEVELOPMENT_ROADMAP.md

Phases are Linear milestones. ✅ done · 🟡 in progress · ⬜ not started.

## Story order (from STORYBOARD.md, approved 2026-12-13)
1. ⬜ Chapter 1 and the one-survivor phone test, ahead of further Phase 2 sectors.
2. ⬜ Characters and village: talking, following, routines, per-person saves (gated on the phone test).
3. ⬜ Before chapter 3: a first construction slice (pieces record condition from the start), rain, wind, damage and repair.
4. ⬜ Chapters 4-6: creek flood, spoilage, rain collection, wreck interior, swimming work, the Great Storm.

Phases below remain the feature breakdown; the story sets their order.

## Phase 1 — Foundation + First Playable 🟡
✅ Architecture, rendering, dual perspective, touch + desktop controls, Wreck Coast terrain, ocean, creek, lighting, day/night, gathering, inventory, crafting, lean-to, campfire, survival stats, modes, save/load, automated tests.
⬜ Repo + Netlify + CI live · ⬜ real-phone verification (BrowserStack + Michael) · ⬜ LOW preset triangle cut · ⬜ first art pass on character.

### First playable acceptance criteria (item I)
1. Loads to the title screen on iPhone Safari and Android Chrome in ≤ 10 s on 4G, no errors.
2. New game in either mode starts at the crash camp; Continue restores position, items, buildings, mode, time and view.
3. Left stick walks and runs; right drag looks; view toggle switches 1P/3P instantly without moving the player.
4. Third-person camera never shows the inside of a tree, rock or the ground.
5. Player can walk beach → palm fringe → jungle → creek; cannot climb the Black Rock cliffs; swims in deep water.
6. Sticks, stones, fronds, coconuts and fiber can be picked up and show in the bag.
7. Cordage, lean-to and campfire can be crafted (costs follow the mode); the lean-to can be placed only on valid ground.
8. Resting in the shelter at night sleeps to dawn and restores energy; creek water is drinkable; sea water is refused.
9. Day/night visibly changes light, sky and fog; night is dark but navigable; campfire lights its surroundings.
10. ≥ 30 FPS on a mid-range phone at the recommended preset (measured on a real device).
11. All automated tests green; UAT PASS; Michael's on-phone sign-off.

## Phase 2 — Handcrafted World 🟡
Progress (MIC-99): PR 1 world facade (merged), PR 2 sector streaming + Palm Crescent (merged, UAT PASS), PR 3 Elder Grove (merged, UAT PASS), PR 4 save v2 (implemented, tested in CI, awaiting UAT).
Sector streaming (load/unload 1024 m sectors via a worker), the rest of Tamarau Island per WORLD_DESIGN.md, Elder Grove, Twin Falls and waterfalls, river system, GLB asset pipeline (KTX2 textures, Meshopt), environmental audio, far-tree impostors.
## Phase 3 — Survival ⬜
Temperature, wet clothing, injuries, illness, cooking, spoilage, water purification, rain collection, tools (hatchet, knife), larger crafting tree, mode tuning.
## Phase 4 — Construction ⬜
Modular snapping construction, structural support, Rapier physics, treehouse platforms, multi-floor interiors, furniture, storage, rope bridges, zip lines.
## Phase 5 — Ecosystem ⬜
Wildlife models and AI by distance tier, hunting, fishing, ecosystem behaviour.
## Phase 6 — Exploration ⬜
Caves, wreck interiors, diving and breath, underwater caves, hidden discoveries, ruins and journals.
## Phase 7 — Polish ⬜
Weather (rain, storms, fog, wind), character animation, audio, performance, compatibility, save robustness.
## Phase 8 — Expansion ⬜
More regions and wildlife, advanced construction, more survival systems, multiplayer architecture.
