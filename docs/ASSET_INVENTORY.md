# ASSET_INVENTORY.md

Every asset, its source and licence, budget and status. Phase 1 uses **only procedural assets generated in code** — nothing downloaded, nothing to license. Status: Placeholder · Blockout · Production.

| ID | Asset | Location | Type | Source / licence | Use | Budget / perf | Status |
|---|---|---|---|---|---|---|---|
| CHAR-001 | Castaway player (male body; ragged, sun-faded tee and frayed cut-offs, tanned skin, all baked into the texture) | `src/assets/character/castaway.glb` (900 kB) | GLB, 65-joint rig, 1024² WebP textures | Quaternius *Universal Base Characters* [Standard], **CC0 1.0** (no attribution required); outfit, eye/hair thinning and texture bake done in-studio | Player body (third person) | 14,929 tris, 1 skinned mesh | **Integrated** (not yet verified on a real iPhone) |
| CHAR-002 | Player animation clips (14: idle, walk, jog, sprint, crouch walk, swim, jump start/land, kneel-to-gather, interact …) | `src/assets/character/castaway_anims.glb` (840 kB) | GLB, clips resampled to keep size down | Quaternius *Universal Animation Library* [Standard], **CC0 1.0** | Played by `src/player/CharacterModel.ts` through an AnimationMixer | Animation only | **Integrated** |
| CHAR-004 | Test survivor figure (MIC-133, `?qa&survivor` only) | `src/qa/TestSurvivor.ts` (no new asset) | CHAR-001/002 reused; triangles thinned at run time (meshoptimizer, MIT, bundled with three.js) | As CHAR-001 | Chapter 2 phone test (C1-02) | ~7.6k tris, +4 draw calls at camp (Low) | **Test only**: not a finished survivor |
| CHAR-003 | Procedural fallback body | `src/player/ProceduralCharacter.ts` | Capsules + code animation | Original (studio) | Shown for the first moments while the GLBs load | ~3k tris | Kept as loading fallback |
| VEG-001 | Coconut palm (2 variants + lite) | `world/VegetationGeometry.ts` | Procedural mesh | Original | Beach, palm fringe | ~420 / 80 tris | Blockout |
| VEG-002 | Rainforest tree (2 variants + lite) | same | Procedural mesh | Original | Jungle | ~380 / 50 tris | Blockout |
| VEG-003 | Giant fig (Old Fig) | same | Procedural mesh | Original | Landmarks | ~1.2k tris | Blockout |
| VEG-004 | Bush, fern, grass tuft | same | Procedural cards | Original | Ground cover | 14–56 tris | Blockout |
| ROCK-001 | Rocks / basalt | same | Displaced icosahedron | Original | All biomes | 80 tris | Blockout |
| TEX-001 | Sand, soil, rock detail maps (height + slope) | `world/Textures.ts` | Canvas 256² | Original | Terrain, boulders | 3 × 256 KB GPU | First pass |
| TEX-002 | Frond, leaf, fern, grass, bark, thatch, wood | same | Canvas | Original | Plants, buildings | ≤ 512² each | First pass (thatch and wood still Placeholder) |
| TEX-003 | Ship planks, sailcloth, leaf litter | `world/Textures.ts` | Canvas 256² | Original | Camp, wreck, forest floor | 3 × 256 KB GPU | First pass |
| VEG-FLOOR | Leaf litter and seedlings | `world/VegetationGeometry.ts` | Cards | Original | Jungle, Elder Grove | 24 tris each, instanced, 2 draws | First pass |
| WATER-001 | Ocean shader (incl. shoreline swash) | `world/Ocean.ts` | GLSL | Original | Sea, lagoon, reef, beach edge | 1 draw, 51k tris | First pass |
| WATER-002 | Creek ribbon + flow shader | `world/Ocean.ts` | Mesh + standard material with flow patch | Original | Kahu Creek | 1 draw, a few ALU ops per pixel | First pass |
| SKY-001 | Sky | `three/addons/objects/Sky.js` | Shader | Three.js, MIT | Sky | 1 draw | Production-ready |
| PROP-001 | Crash camp crates, barrel, sail | `world/Props.ts` | Built geometry, planked and tinted | Original | Spawn | 2.0k tris, 2 draws | First pass |
| PROP-002 | Wreck of the Meridian | `world/Props.ts` | Lofted, planked hull with ribs; merged spars; torn sail | Original | Landmark, prologue | 4.5k tris, 3 draws | First pass (no interior, Phase 6) |
| BLD-001 | Lean-to shelter | `gameplay/Structures.ts` | Primitives + thatch | Original | Shelter | <1k tris | Blockout |
| BLD-002 | Campfire + flame shader | same | Primitives + GLSL | Original | Light | <1k tris | First pass |
| RES-001 | Resource pickups (stick, stone, frond, coconut, fiber) | `gameplay/ResourceNodes.ts` | Primitives | Original | Gathering | instanced | Blockout |
| UI-001 | Item icons (8) | `ui/Icons.ts` | Inline SVG | Original (drawn for ISLAND) | Bag / crafting | ≈6 KB in the bundle, no downloads | First pass (style in ART_DIRECTION.md) |
| AUD-001 | Soundscape: surf, wind, underwater, fire, creek babble, insect drone, bird calls (3 kinds), crickets, footsteps (sand/soil/rock/water) | `audio/Ambience.ts` | Web Audio synthesis | Original | Ambience and feedback | 0 KB download | First pass, procedural (recorded CC0 loops can layer on later) |
| LIB-001 | Three.js 0.187 | npm | Library | MIT | Engine | ~150 KB gz | — |

## Rules
GLB/GLTF for models (Meshopt or Draco), KTX2/Basis textures, OGG/AAC audio. Every external asset needs a recorded licence (CC0 preferred, or a bought licence) before it enters the repo. Never insert random downloads.
