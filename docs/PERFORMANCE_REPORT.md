# PERFORMANCE_REPORT.md

Measured, not guessed. **Real-device numbers are still missing** — the rows below are from headless Chrome with a *software* GPU (SwiftShader), which is far slower than any phone, so frame times there are meaningless. Draw calls and triangles are real.

## 2026-12-24 · MIC-177 · realism pass 2 · 390×560 · software GPU
| Preset | camp / jungle / grove, before → after: triangles | Draw calls | Budget |
|---|---|---|---|
| Low | 196k → 201k / 198k → 200k / 161k → 164k | 73 → 71 / 79 → 81 / 58 → 60 | ≤300k ✅ |
| Medium | 294k → 301k / 342k → 349k / 287k → 293k | 111 → 103 / 123 → 125 / 94 → 96 | ≤600k, ≤150 draws ✅ |

Time from opening the page to ready, median of 5: 2.21 s → 2.38 s (planting the floor and painting three textures). Leaf patches add see-through layers near the camera in the jungle; the effect on a real phone's frame rate is **not measured**.

## 2026-12-23 · MIC-172 · realism pass 1 · High preset, 390×560 · software GPU
| | beach / camp / palms / jungle / creek / cliff — triangles | Draw calls |
|---|---|---|
| Before and after (identical) | 315k / 397k / 457k / 428k / 438k / 270k | 98 / 141 / 137 / 103 / 112 / 66 |
- Ground relief is packed beside the height in the same three textures, so the ground reads no extra textures. Added cost is arithmetic per pixel on ground, leaves and creek, plus three texture reads per pixel on boulders.
- Building the three ground textures at start takes 213 ms instead of 120 ms (build machine, not a phone).
- Bundle: game code 216.7 → 222.8 kB raw, 74.8 → 76.8 kB gzip. No new assets.
- **Risk to check:** mid-range phones are pixel-bound (45 fps on a Moto G71). Frame rate after this change is not measured on any phone.

## 2026-12-03 · MIC-99 PR 4 · save v2
- No rendering change. Bundle: game code 204.9 kB raw / 69.9 kB gzip (+0.5 kB / +0.2 kB over PR 3); bake worker and three.js chunks unchanged.

## 2026-12-02 · MIC-99 PR 3 · Elder Grove + terrain LOD fix · phone viewport 390×844 · software GPU
| Preset | camp / fig / grove / spring / palmbeach / crescent — triangles | Draw calls | Budget |
|---|---|---|---|
| Low | 193k / 217k / 160k / 160k / 251k / 215k | 67 / 81 / 55 / 67 / 60 / 54 | ≤300k ✅ |
| Medium | 279k / 342k / 276k / 273k / 337k / 297k | 100 / 125 / 89 / 90 / 91 / 67 | ≤600k, ≤150 draws ✅ |
| High | 369k / 501k / 425k / 435k / 441k / 398k | 117 / 138 / 96 / 114 / 116 / 71 | — |
- **Found and fixed:** terrain LOD objects sat at the world origin, so detail followed the distance to the origin, not the player (Palm Crescent and Elder Grove drew at low detail; near the origin every chunk drew at full detail). Chunks are now measured from their own centre, and chunks beyond 1.6× the view distance (fog ≈98% opaque) are skipped. Effect: camp Low 280k → 193k, Medium 347k → 279k; Old Fig view High 931k → 501k, Medium draws 166 → 125. Palm Crescent rose slightly (Low 241k → 251k at the beach) because it now has real near-player detail.
- Before the fix the Old Fig view (Elder Grove streamed in beside it) was 166 draw calls at Medium; on PR 2 `main` it was 106 (Wreck Coast alone).
- Streaming: longest single step 5–7 ms (Elder Grove vegetation now yields every 3 rows). Heap (desktop headless): 53 MB at start, 43 MB Palm only.
- Bundle: game code 204.4 kB raw / 69.6 kB gzip (+3.3 kB / +1.2 kB over PR 2); bake worker 6.6 kB (+0.9 kB, holds the sector shapes); three.js chunk unchanged.
- Frame times and phone memory are **not measured** (no real device yet).

## 2026-12-01 · MIC-99 PR 2 · sector streaming + Palm Crescent · phone viewport 390×844 · software GPU
| Preset | camp / palmbeach / plateau / crescent — triangles | Draw calls | Budget |
|---|---|---|---|
| Low | 280k / 241k / 256k / 192k | 71 / 69 / 95 / 56 | ≤300k ✅ |
| Medium | 347k / 306k / 373k / 264k | 100 / 95 / 120 / 68 | ≤600k ✅ |
| High | 428k / 399k / 529k / 356k | 117 / 116 / 137 / 71 | — |
- Scenes run in sequence, so camp can include Palm Crescent still inside its 700 m release distance (2 sectors loaded); that is why camp reads higher than the MIC-97 table. Wreck Coast alone is unchanged.
- Streaming: longest single step 5–11 ms (job `veg:palm-crescent`); queue budget 4 ms/frame. Heap (desktop headless): 57 MB Wreck only, 73 MB Palm only after Wreck is released.
- Ocean depth texture is now R8 (was RGBA) while covering all sectors.
- Bundle: game code +13.7 kB raw / +4.8 kB gzip (201 kB / 68 kB); three.js chunk unchanged.
- Frame times and phone memory are **not measured** (no real device yet).

## 2026-11-30 · MIC-97 · after the LOD rework · phone viewport 390×844 · 10:00 game time
| Preset | camp / beach / jungle — triangles (incl. shadow pass) | Draw calls | Budget |
|---|---|---|---|
| Low | 268k / 279k / 166k | 85 / 80 / 87 | ≤300k ✅ |
| Medium | 321k / 335k / 336k | 123 / 129 / 128 | ≤600k ✅ |
| High | 402k / 407k / 466k | 140 / 146 / 134 | — |
| Ultra | 433k / 452k / 634k | 106 / 133 / 114 | — |

Medium went from 734–866k to 321–336k (−55 to −61%); Low from 502–553k to 166–279k. What changed:
1. **Resources** (stones, sticks, fronds, coconuts, fiber) were drawn island-wide, twice (shadow pass). Now only those within 85 m are drawn (≈ −230k on Medium).
2. **Three tree tiers.** Near: full detail (unchanged). Mid (55–140 m on Medium): lite models. Far: jungle trees are impostors — two crossed cards with a picture of the lite tree baked at start-up (4 triangles instead of ~94). Palms, rocks and the Old Fig stay lite in the far tier (thin palm trunks don't survive as a small picture; the palm skyline is the coast's look). Mid radius per preset: 100 / 140 / 190 / 260 m.
3. **Ocean** grid is fine near the camera and coarse far away: 25k triangles instead of 51k, with finer spacing close up (9 m vs 20 m).
- No visible change in the first 60 m (before/after screenshots on PR). The far jungle canopy is very slightly blockier at 300 m+, inside the haze.
- Guarded by `tests/performance.spec.js` (fails on the old build: 530k Low, 734k Medium).
- Load time: impostor baking adds one off-screen render of two tree models at start-up (a few ms).

### Real phones (BrowserStack, 2026-11-30, scene links, fps read from the in-game overlay after it settled)
| Device | Preset | Scene | Old build (main) | This build |
|---|---|---|---|---|
| iPhone 15 · iOS 17 · Safari (recommended: Medium) | Medium @1.5× | camp / beach / jungle | jungle 55 fps @869k tris | 50 / 55 / 56 fps @338–354k tris |
| Moto G71 5G (Snapdragon 695) · Android 11 · Chrome (recommended: Low) | Medium @1.5× | jungle | 38, 42, 41, 45 fps (≈42) | 47, 44, 45 fps (≈45) |

What this says, honestly:
- Every reading is above the 30 fps target, on both phones, even at Medium.
- The triangle cut barely changes fps on these two phones (+0 on iPhone 15, ≈ +8% on the Moto). They are limited mostly by **pixels** (screen resolution × pixel ratio × leaf overdraw), not triangles. The cut buys headroom for older and cheaper phones and for the content still to come (more of the island, wildlife), and lowers memory and battery use.
- The next real lever for mid-range phones is pixel cost: adaptive pixel ratio when fps drops, cheaper leaf shading. Logged as a follow-up.
- Michael's own iPhone: plays smoothly by feel (2026-11-30).


## 2026-11-29 · build 0.1 (before MIC-97) · phone viewport 390×844 @3× · 10:00 game time
| Preset | Scene | Draw calls | Triangles (incl. shadow pass) | Pixel ratio |
|---|---|---|---|---|
| Low | Crash camp / jungle / beach | 91 / 93 / 87 | 530k / 502k / 553k | 0.77 |
| Medium | camp / jungle / beach | 131 / 140 / 142 | 734k / 866k / 849k | 1.35 |
| High | camp / jungle / beach | 152 / 148 / 162 | 889k / 1.01M / 994k | 1.80 |
| Ultra | camp / jungle / beach | 106 / 120 / 141 | 673k / 999k / 857k | 3.0 |

- Load to playable (local server): 1.7 s. JS heap after load: 51 MB. Bundle: 690 KB (≈190 KB gzipped), no other downloads.
- Draw calls are within budget. **Triangles are over the MEDIUM budget (600k)** — main contributors: lite trees in all visible 256 m cells, the 51k-triangle ocean grid and the far-island mesh. Fix planned: far-tree impostors + ocean LOD ring (backlog #2).
- Before the near-pool LOD rework the same High scenes were 1.9–3.7M triangles; the rework cut that by ~70%.

## Still to measure (real devices)
FPS and frame-time stability on: mid-range Android (e.g. Pixel 6a / Galaxy A54), recent iPhone, older iPhone (XR/11), and desktop. Memory on iOS Safari.
