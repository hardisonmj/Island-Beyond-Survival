# TECHNICAL_ARCHITECTURE.md

Owner: Architect. Covers First Development Assignment items **A (technical architecture)** and **E (mobile performance strategy)**.

## 1. Stack decision

| Choice | Decision | Why |
|---|---|---|
| 3D engine | **Three.js r187** (WebGL 2) | Smallest runtime, huge ecosystem, the studio already ships Dino World on it; Babylon.js is heavier (~2×) for features we don't need yet |
| Language | **TypeScript (strict)** | Project standard; interfaces between 20 systems need types |
| Build | **Vite 6** | Fast, tree-shakes Three.js, outputs a static `dist/` for Netlify; `build:single` makes a one-file preview |
| UI | Plain DOM + CSS | The HUD is small; React would add ~45 KB and a second render loop for no gain yet. Revisit if menus grow (settlement management) |
| Physics | Custom heightfield + cylinder collision now; **Rapier (WASM)** in Phase 4 | Phase 1 only needs walking, swimming and trunks; Rapier arrives with structures that need rigid bodies |
| Storage | **IndexedDB** + localStorage fallback + backup copy | Survives better on iOS; async; larger |
| Workers | Phase 2: world-sector baking and vegetation scatter move to a Web Worker | Currently ~0.5 s of main-thread work at load |
| WebGPU | Optional later (Three.js WebGPURenderer) behind a flag | iOS support still uneven; WebGL 2 is the baseline |
| Backend | None yet. Phase 8 multiplayer: authoritative server (e.g. Colyseus/Node) | Single-player first |
| Hosting | Netlify, GitHub-connected, PR previews | Same as Dino World |

## 2. System map (`src/`)

| # | System | Module(s) | Status |
|---|---|---|---|
| 1 | Rendering | `core/Game.ts` (renderer, loop, adaptive resolution) | Implemented |
| 2 | World management | `world/WorldData.ts` (authored data), `core/Game.ts` | Implemented (one sector) |
| 3 | Terrain | `world/World.ts` (single entry point for ground queries), `world/Heightfield.ts`, `world/BakeWorker.ts`, `world/Terrain.ts` | Implemented (per-sector heightfields) |
| 4 | World streaming | Terrain chunks + LOD, vegetation cells + near pool | Implemented — `World.update` loads/releases sectors; `util/SliceQueue.ts` spreads building over frames (≈4 ms each); Terrain, Vegetation, ResourceNodes and Ocean add/remove per sector (MIC-99 PR 2); Palm Crescent and Elder Grove (3 sectors); terrain chunks pick their LOD from their own centre and are skipped beyond 1.6× view distance |
| 5 | Player controller | `player/PlayerController.ts` | Implemented |
| 6 | Camera & perspective | `camera/CameraRig.ts` | Implemented |
| 7 | Physics | `world/Colliders.ts` + heightfield | Basic (Rapier in Phase 4) |
| 8 | Survival | `gameplay/Survival.ts` | Basic (hunger, thirst, energy, health, stamina) |
| 9 | Inventory | `gameplay/Inventory.ts` | Implemented |
| 10 | Crafting | `gameplay/Crafting.ts`, `config/Items.ts` | Implemented (3 recipes) |
| 11 | Building | `gameplay/Structures.ts` | Basic (lean-to, campfire) |
| 12 | Wildlife AI | — | Phase 5 |
| 13 | Weather | `world/Environment.ts` hooks | Day/night only; weather Phase 7 |
| 14 | Water | `world/Ocean.ts` | Implemented (ocean + creek) |
| 15 | Underwater | Camera tint/fog, swimming | Basic; diving Phase 6 |
| 16 | Audio | `audio/Ambience.ts` | Basic procedural |
| 17 | UI | `ui/UI.ts`, `styles.css` | Implemented |
| 18 | Save/load | `save/SaveSystem.ts` | Implemented (v2: world coordinates, v1 converted on load; optional `journal` field from MIC-146, `explored` map bits from MIC-176) |
| 19 | Asset management | `world/Textures.ts`, `world/VegetationGeometry.ts` (procedural); GLB loader Phase 2 | Partial |
| 20 | Gameplay modes | `config/GameModes.ts` | Implemented |

Supporting: `core/EventBus.ts` (typed events), `input/Input.ts` (keyboard/mouse/touch → one InputState), `qa/QAHooks.ts` (tests, `?qa` only), `config/GraphicsSettings.ts`.

### Rules
- Systems never import `core/Game.ts`. Game constructs them and passes what they need. Cross-system notifications go through `EventBus`.
- Data (items, recipes, modes, presets, world layout) lives in `config/` and `world/WorldData.ts`, never inside systems.
- One heightfield feeds rendering, collision, placement and water depth — they cannot disagree. Consumers never touch it directly: they call `World.height / creekDist / normalSlope / inland / rockness`. The grid is baked in a Web Worker (`World.load()`), with a main-thread fallback where a worker cannot start (e.g. the single-file artifact build). `__qa.state().world` reports which one ran.
- Shared sector code: `Heightfield.smoothPath / makeCreek / carveCreek / baseHeight` are used by every sector the creek crosses, so a border carves one channel. Each sector's authored shape is a `SectorShape` in `Sectors.ts`.
- Saves are versioned. A format change bumps `SAVE_VERSION` and adds a migration. v2 stores the player and structures in world coordinates (`toWorld` / `toLocal` in `SaveSystem.ts`; the game's own frame is Wreck Coast local until sectors are rebased). `migrate()` upgrades a v1 save in memory on load and the untouched v1 original is kept once in IndexedDB (`slot1-v1`).

## 3. Player controller & camera (item C)
- `PlayerController` owns position, velocity, grounded/swimming/crouching, stamina, facing. It takes input plus the camera's yaw and a "face camera" flag; nothing else differs between views.
- `CameraRig` owns yaw/pitch (shared by both views), the view, and a 0→1 blend. First person sits at eye height (crouch/swim aware). Third person orbits an over-the-shoulder pivot; the boom is shortened by terrain marching and a ray test against tree/rock/structure cylinders, snapping in fast and easing out slowly. The body hides when the camera is inside it.
- Switching views changes only the blend target: no reload, no state change (tested in `tests/movement.spec.js`).
- Touch look is handled in `Input` and is independent of the perspective system.
- Slope limit: you can't walk or swim up faces steeper than ~46°, measured from your feet (cliffs are real barriers; tested).

## 4. Gameplay modes (item D)
`ModeConfig` holds every tunable for both modes: stat drain rates, starvation damage, regen, stamina, fall damage threshold and scale, craft-cost multiplier, resource respawn time, death penalty, guidance, wildlife aggression, injury presentation. Systems read `game.mode.*` live, so `setMode()` switches immediately and never touches the save beyond the mode id. Family mode is the same world and systems with gentler numbers, never a cut-down game.

## 5. Mobile performance strategy (item E)
1. **Presets** LOW / MEDIUM / HIGH / ULTRA control pixel-ratio cap, shadows and map size, vegetation density, near-detail radius, view distance, terrain LOD distance, water detail, antialias.
2. **Auto-recommend** from GPU string, touch, memory and cores (`profileDevice`). Software renderers → LOW; capable phones (Apple GPU, Adreno 640+, Mali-G7x+) → MEDIUM; desktops → HIGH; discrete GPUs → ULTRA.
3. **Adaptive resolution**: average frame time over ~1.5 s; above 38 ms drop render scale by 10% (floor 60%); below 22 ms raise it back.
4. **Geometry LOD**: terrain chunks 64-segment near / 16-segment far with skirts. Trees have three tiers: a full-detail pool near the player, a lite pool out to the preset's mid radius, and beyond that 256 m cells of impostor cards (jungle trees, baked at start-up) or lite models (palms, rocks, the Old Fig). Small plants only near. Resources drawn within 85 m. Ocean grid warped: fine at the centre, coarse at the horizon.
5. **Instancing everywhere** for plants, rocks and resources; whole cells cull past view distance; fog hides the edge.
6. **Shadows** only from the near pool, one directional map following the player, radius by preset; shadow intensity softened.
7. **No downloads** for Phase 1: all textures and meshes are generated at load (≈ 190 KB gzipped bundle). Phase 2 introduces KTX2/Basis textures and Draco/Meshopt GLBs with per-sector streaming.
8. **Budgets** (MEDIUM, per frame incl. shadow pass): ≤ 180 draw calls, ≤ 600k triangles, 30 FPS on a mid-range phone. Current numbers in `PERFORMANCE_REPORT.md`.
9. **Lifecycle**: pause simulation behind menus; save and suspend audio when the tab hides.
