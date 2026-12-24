# WORLD_DESIGN.md — the authoritative island

**This file and `src/world/WorldData.ts` are the single source of truth for geography.** Change them together. No agent may invent geography that contradicts this document. Owner: World (3D World & Environment). Approver for changes: Studio Director; major changes: Michael.

## 1. The island: Tamarau Island
A remote volcanic island in the tropical Pacific, 6.0 km east–west × 4.4 km north–south (≈ 21 km² of land), rising to **Mount Tamarau, 880 m**. Fringed by coral reef; wettest on the windward east, sunniest on the leeward south-west where the player washes ashore.

### Coordinates
- Metres. **+X east, +Z south, +Y up. Sea level = 0.** Island world origin (0, 0) is the island's geometric centre.
- The island is streamed as **1024 m sectors**. Each sector has its own local origin at its centre. The first playable sector, **Wreck Coast**, has its local origin at world **(−1888, 1512)**.
- Inside a sector the heightfield is baked at **2 m** resolution; terrain chunks are **128 m** with two LODs; vegetation cells are **256 m**.

## 2. Region map (world coordinates, approximate centres)

```
                N (−Z)
   ┌──────────────────────────────────────────────────┐
   │      Bamboo Hollow        Mt Tamarau 880 m        │
   │      (−1500,−1300)       (150,−900)  Hidden Valley│
   │                         geothermal vents (900,−1200)
   │  Elder Grove           Twin Falls     Cascade Gorge│
   │  (−1300,−400)          (−400,−300)    (700,−500)  │
   │           Great Rainforest (−600, 200)   Grassland │
   │                                          Plateau   │
   │ Surveyor's Camp      Old Mission Ruins  (1300,−300)│
   │ (−2300, 600)         (200, 800)       Black Rock   │
   │                                        Cliffs (2600,300)
   │ WRECK COAST ★        Palm Crescent    Mangrove Delta│
   │ (−1888,1512)         beaches (−300,1900) (1600,1500)│
   └──────────────────────────────────────────────────┘
                S (+Z)      outer reef + wrecks all round
```

| # | Region | World centre | Biome / character | Key resources | Wildlife (Phase 5) | Phase |
|---|---|---|---|---|---|---|
| 1 | **Wreck Coast** (start) | (−1888, 1512) | White-sand crescent bay, palm fringe, rainforest edge, basalt headland, lagoon, reef | Driftwood, stone, fronds, coconuts, vine fiber, fresh water | Crabs, sea turtles, parrots, reef fish | **1 (built)** |
| 2 | Palm Crescent | (−864, 1512) (moved from (−300, 1900) to sit beside Wreck Coast, see §3b) | Long white beaches, natural rock pools | Shellfish, salt, coconuts | Turtles nesting, crabs | 2 |
| 3 | Mangrove Delta | (1600, 1500) | Rio Lento mouth, mangrove maze, mudflats | Mangrove wood, crabs, fish traps | Crabs, rays, monitor lizards | 2 |
| 4 | Black Rock Cliffs | (2600, 300) | Windward basalt cliffs to 60 m, sea stacks | Obsidian, bird eggs | Seabirds, frigatebirds | 2 |
| 5 | Great Rainforest | (−600, 200) | Dense multi-layer rainforest | Hardwood, vines, fruit, medicinal plants | Monkeys, toucans, frogs, snakes | 2 |
| 6 | **Elder Grove** | (−1888, 488) (moved from (−1300, −400) to sit directly north of Wreck Coast, see §3b) | Ancient giant figs and kapoks (40–60 m) | Massive trunks for **treehouse settlement** | Monkeys, large birds | 2/4 |
| 7 | Bamboo Hollow | (−1500, −1300) | Bamboo forest in a sheltered valley | Bamboo (pipes, rafts, building) | Boars, birds | 2 |
| 8 | Twin Falls | (−400, −300) | Two 25 m waterfalls into natural swimming pools | Fresh water, fish | Frogs, kingfishers | 2 |
| 9 | Cascade Gorge | (700, −500) | River gorge, stepped falls | Clay, fish | Boars | 2 |
| 10 | Mount Tamarau | (150, −900) | Volcanic cone, cloud forest to bare scoria | Sulphur, pumice, obsidian | Large birds | 6 |
| 11 | Hidden Valley | (900, −1200) | Enclosed crater valley, geothermal pools and vents | Hot springs, rare plants | Rare birds | 6 |
| 12 | Grassland Plateau | (1300, −300) | Open grass, scattered trees, wind | Fibers, grain grasses | Boars, birds of prey | 2 |
| 13 | Outer Reef & Wrecks | ring, 200–600 m offshore | Coral reef, drop-off, sunken ships | Salvage, metal, rope | Reef fish, sharks, rays, turtles | 6 |
| 14 | Caves | Echo Caverns under Black Rock; lava tubes on Tamarau; Wreck Coast sea cave | Underground exploration | Minerals, secrets | Bats | 6 |
| 15 | Abandoned camps | Surveyor's Camp (−2300, 600); Old Mission Ruins (200, 800); Sun Terrace ruins (−200, −1100) | Environmental storytelling | Tools, journals, maps | — | 6 |

### Rivers and drainage
- **Rio Lento**: Hidden Valley → Cascade Gorge → Mangrove Delta (SE). Largest river.
- **Twin Falls Stream**: Tamarau west slope → Twin Falls → Great Rainforest → Palm Crescent.
- **Kahu Creek**: western foothills → Wreck Coast (built in Phase 1).
- Smaller seasonal streams drain the windward east.

### Exploration routes (intended)
1. Wreck Coast → follow Kahu Creek north → Elder Grove (first settlement site).
2. Wreck Coast → east along the beach → Palm Crescent → Old Mission Ruins.
3. Elder Grove → Twin Falls → Mount Tamarau summit (view of the whole island).
4. Coastal swim/raft around the reef to the wrecks.
Landmarks are placed so each route always has one visible next goal (the Old Fig, the falls' spray, the summit).

## 3. Wreck Coast sector — built in Phase 1
Local coordinates (origin at sector centre, world (−1888, 1512)). Sector spans −512…512 on both axes; playable bounds x −490…490, z −490…480.

| Feature | Local position | Notes |
|---|---|---|
| Coastline | `COASTLINE` points in WorldData.ts | Crescent bay, waterline z ≈ 40 at x 40; land to the north |
| **Crash Camp** (spawn) | (−34, 22) | Crates, barrel, torn sail on oars. Starter resources nearby |
| **Wreck of the Meridian** | (92, 248) | Grounded on the reef crest. Interior Phase 6 |
| **Kahu Creek** | `CREEK` points, source (−150, −540) → mouth (−116, 96) | Fresh water. Valley floor never below sea level |
| **Black Rock Point** | east of x 230, full cliffs by x 330 | 24 m basalt cliffs; unclimbable; sea cave Phase 6 |
| **Turtle Lagoon** | west of x −260 | Shallow turquoise lagoon over sand |
| Outer reef | crest ≈ 205 m offshore | Breakers; drop-off beyond |
| Northern foothills | rise from z −60 to 58 m at z −540 | Toward Mount Tamarau (visible on the skyline) |
| **Footprints** (story 1.6) | `FOOTPRINTS` points, (60, 30) → (262, 32) | Someone's bare prints along the beach above the tide line, then inland to the foot of the headland slope. Shown from day two (C1-10). No geography change |
| **Smoke beyond the headland** (story 1.6) | `SMOKE` (800, 120), in Palm Crescent | Where Rosa's fire burns. Seen from camp; shown from day two (C1-10). There is no camp there yet (chapter 2) |
| **The Old Fig** | (−40, −260) | First giant tree; clearing r 16 m |

**Biome bands** (distance inland from the waterline): wet sand 0–9 m · white sand to 42 m · palm fringe/grass 42–95 m · rainforest beyond ~95 m (dense from 150 m). Creek banks carry ferns; the headland top is grass, palms and rocks.

**Resource distribution** (seeded, deterministic): driftwood sticks on the beach and jungle floor; stones on the beach and in the creek; palm fronds and coconuts under palms; vine fiber on the jungle floor; a starter pile at the crash camp.

## 3b. Sectors and Palm Crescent — built in MIC-99 PR 2
Sectors are 1024 m squares on a 2 m grid, defined in `SECTORS` (WorldData.ts). The game's own coordinates stay Wreck-Coast-local (game (0, 0) = world (−1888, 1512)); saves (v2) store world coordinates and convert at the edge. A sector's offset is added to its local coordinates.

| Sector | Offset (ox, oz) | World centre | Status |
|---|---|---|---|
| Wreck Coast | (0, 0) | (−1888, 1512) | Built |
| Palm Crescent | (1024, 0) | (−864, 1512) | Built (rough) |
| Elder Grove | (0, −1024) | (−1888, 488) | Built (first pass) |

Streaming: load within 450 m, release past 700 m. Palm Crescent's west edge continues Black Rock's plateau (its height blends from the Wreck function with weight `smoothstep(−512, −250, x)`, so the shared edge matches exactly), then opens to the beach.

| Feature | Notes |
|---|---|
| **Palm Crescent beach** | Long white-sand crescent, `PALM_COASTLINE`; landmark `palm-crescent-beach` |
| Dense palm fringe, dune grass | Palms and coconuts are the main resources |
| **Rock pools** | Rock shelf with basins near the plateau foot; landmark `palm-rock-pools`. Rough, needs an art pass |
| Outer reef | Offshore at ≈190 m |

### Elder Grove
Directly north of Wreck Coast: Kahu Creek's foothills carry on across the border (the border samples are Wreck Coast's own, so there is no seam), climb gently toward Mount Tamarau (about 62 m at the border to about 130 m at the north edge) and open into a shallow bowl around the grove's heart.

| Feature | Local position | Notes |
|---|---|---|
| **Kahu Creek upper reach** | source (−95, −360) → joins Wreck Coast's creek at (−150, 484) | Same valley and channel carve as Wreck Coast, continued; water ribbon is built when the sector loads. Source is a round spring basin |
| **The Grandfather Fig** | (60, −40) | Oldest tree on the island (giant-tree model at 1.6× scale, ≈50–70 m); glade r 20 m kept clear |
| Seven great trees | ring r 40–54 m round the Grandfather Fig | Authored giants, 1.2–1.4× scale. The future treehouse settlement site |
| Giant trees (scattered) | whole sector | 40–55% of 80 m cells, away from the creek and steep ground |
| Forest | whole sector | Dense rainforest, thick ferns, boulders along the creek; **no palms** |
| Resources | whole sector | Sticks, stones (creek), vine fibre; ids from 2,000,000 |

World position moved from the original region map (−1300, −400) so the player can walk there from the start: sectors tile on a 1024 m grid from Wreck Coast. Giant trees share one model (figs and kapoks are not yet distinct species): **Incomplete**, art pass needed.

## 4. Change log
- 2026-12-23 — Footprint route authored on the Wreck Coast (MIC-136); no change to terrain.
- 2026-12-02 — Elder Grove added as the third sector (MIC-99 PR 3); region centre moved to (−1888, 488); Kahu Creek's upper reach authored.
- 2026-12-01 — Palm Crescent added as the second sector (MIC-99 PR 2); sector table and streaming distances recorded in 3b.
- 2026-11-29 — v1: island concept, region map, Wreck Coast sector authored and implemented.
- 2026-11-30 — Water look: Kahu Creek flows toward its mouth with bank foam; shoreline swash on all beaches (no geography change).
