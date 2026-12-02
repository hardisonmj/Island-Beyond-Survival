# KNOWN_ISSUES.md

| # | Issue | Severity | Owner | Notes |
|---|---|---|---|---|
| 1 | Mid-range phones are pixel-bound (≈45 fps on a Moto G71 at Medium) | Low | Performance | Above the 30 fps target. Next lever: adaptive pixel ratio and cheaper leaf shading (see PERFORMANCE_REPORT) |
| 3 | Player character is a real model now but **not yet verified on a real iPhone**; outfit is baked into the skin texture (no separate clothing meshes) | Low | Character | CHAR-001 |
| 5 | Tree detail swaps (full ↔ lite at the near radius, lite ↔ impostor at the mid radius) can show a small pop | Low | Performance | Cross-fade later |
| 6 | Anti-aliasing change needs a reload | Low | Architect | WebGL context limitation; the game says so |
| 7 | Mouse capture needs a click first on desktop | Low | UI-UX | Browser rule |
| 8 | ~~Main-thread world baking~~ | — | — | Fixed: baking runs in a worker (PR 1) |
| 9 | Live site is still the manual upload until PR #1 merges (repo now linked; PR previews build) | Low | Michael | MIC-95 |
| 10 | Palm Crescent rock pools are weak: a ledge with a few basins and boulders, no clearly readable pools | Medium | World | Needs an art pass. Placeholder-level, not finished |
| 11 | Sector content builds in over a few frames when you approach (terrain, trees, resources); far-island silhouette changes when a sector loads | Low | Architect | Starts 450 m out so it is mostly hidden by haze; fade-in later |
| 12 | Streaming and Palm Crescent **not verified on a real phone**; first-load stutter and memory on phones unknown (desktop headless heap 57 MB Wreck only, 73 MB Palm only) | Medium | UAT / Performance | MIC-99 PR 2 UAT |
