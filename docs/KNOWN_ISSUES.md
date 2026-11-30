# KNOWN_ISSUES.md

| # | Issue | Severity | Owner | Notes |
|---|---|---|---|---|
| 1 | Real-phone check partly done | High | Director/UAT | 2026-11-30: title screen and New game work on Michael's iPhone. BrowserStack iPhone 15 (iOS 17): camp, jungle (first person), night and lagoon render with the HUD. Buttons now accept plain clicks, so BrowserStack can press them; the joystick still needs a real thumb. Frame rate not measured yet (MIC-94) |
| 2 | Triangle count above MEDIUM budget (734–866k) | Medium | Performance | Far-tree impostors + ocean LOD ring |
| 3 | Player character is a placeholder | Medium | Character | CHAR-001 |
| 4 | When a resource lies in the creek, "Pick up" hides "Drink" | Low | Gameplay | Step a metre away to drink |
| 5 | Lite-to-full tree swap is visible as a small pop at ~40–100 m | Low | Performance | Cross-fade later |
| 6 | Anti-aliasing change needs a reload | Low | Architect | WebGL context limitation; the game says so |
| 7 | Mouse capture needs a click first on desktop | Low | UI-UX | Browser rule |
| 8 | Main-thread world baking (~0.5 s) at load | Low | Architect | Move to a worker with sector streaming |
| 9 | Live site is still the manual upload until PR #1 merges (repo now linked; PR previews build) | Low | Michael | MIC-95 |
