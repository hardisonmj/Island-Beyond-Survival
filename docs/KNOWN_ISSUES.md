# KNOWN_ISSUES.md

| # | Issue | Severity | Owner | Notes |
|---|---|---|---|---|
| 1 | Mid-range phones are pixel-bound (≈45 fps on a Moto G71 at Medium) | Low | Performance | Above the 30 fps target. Next lever: adaptive pixel ratio and cheaper leaf shading (see PERFORMANCE_REPORT) |
| 3 | Player character is a real model now but **not yet verified on a real iPhone**; outfit is baked into the skin texture (no separate clothing meshes) | Low | Character | CHAR-001 |
| 5 | Tree detail swaps (full ↔ lite at the near radius, lite ↔ impostor at the mid radius) can show a small pop | Low | Performance | Cross-fade later |
| 17 | Realism passes 1 and 2 add per-pixel work on ground, leaves, creek and boulders; frame rate on real phones not measured | Medium | Performance | MIC-172, MIC-177. Check the jungle before merging |
| 18 | The lean-to is still simple shapes, and the wreck has no interior | Low | World | MIC-177 did the forest floor, camp and hull |
| 6 | Anti-aliasing change needs a reload | Low | Architect | WebGL context limitation; the game says so |
| 7 | Mouse capture needs a click first on desktop | Low | UI-UX | Browser rule |
| 8 | ~~Main-thread world baking~~ | — | — | Fixed: baking runs in a worker (PR 1) |
| 9 | Live site is still the manual upload until PR #1 merges (repo now linked; PR previews build) | Low | Michael | MIC-95 |
| 10 | Palm Crescent rock pools are weak: a ledge with a few basins and boulders, no clearly readable pools | Medium | World | Needs an art pass. Placeholder-level, not finished |
| 11 | Sector content builds in over a few frames when you approach (terrain, trees, resources); far-island silhouette changes when a sector loads | Low | Architect | Starts 450 m out so it is mostly hidden by haze; fade-in later |
| 12 | Streaming and Palm Crescent **not verified on a real phone**; first-load stutter and memory on phones unknown (desktop headless heap 57 MB Wreck only, 73 MB Palm only) | Medium | UAT / Performance | MIC-99 PR 2 UAT |
| 16 | Save v2 and the v1 conversion are tested in a browser with injected data, not with a real player's old save on a real phone | Low | UAT | Michael: Continue from your existing save on the preview |
| 13 | Elder Grove giants are one tree model: figs and kapoks are not yet distinct species, and the Grandfather Fig is the same model scaled up | Medium | World | Incomplete, needs an art pass |
| 14 | Draw calls rise when two forested sectors are in view (Old Fig view: 125 at Medium vs 106 before Elder Grove) | Low | Performance | Within the 150 budget; per-cell plant meshes are the lever (merge or cull farther cells) |
| 15 | Elder Grove not verified on a real phone; the creek's spring is a round pit at the source | Medium | UAT / World | MIC-99 PR 3 UAT |
