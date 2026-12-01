# KNOWN_ISSUES.md

| # | Issue | Severity | Owner | Notes |
|---|---|---|---|---|
| 1 | Mid-range phones are pixel-bound (≈45 fps on a Moto G71 at Medium) | Low | Performance | Above the 30 fps target. Next lever: adaptive pixel ratio and cheaper leaf shading (see PERFORMANCE_REPORT) |
| 3 | Player character is a real model now but **not yet verified on a real iPhone**; outfit is baked into the skin texture (no separate clothing meshes) | Low | Character | CHAR-001 |
| 5 | Tree detail swaps (full ↔ lite at the near radius, lite ↔ impostor at the mid radius) can show a small pop | Low | Performance | Cross-fade later |
| 6 | Anti-aliasing change needs a reload | Low | Architect | WebGL context limitation; the game says so |
| 7 | Mouse capture needs a click first on desktop | Low | UI-UX | Browser rule |
| 8 | Main-thread world baking (~0.5 s) at load | Low | Architect | Move to a worker with sector streaming |
| 9 | Live site is still the manual upload until PR #1 merges (repo now linked; PR previews build) | Low | Michael | MIC-95 |
