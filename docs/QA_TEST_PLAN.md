# QA_TEST_PLAN.md

Automated: Playwright in a phone-sized Chromium (390×844, touch, SwiftShader). `npm run build && npm test`. Runs on every PR in GitHub Actions (docs-only PRs skip the heavy steps); merges to `main` only smoke-test the live site.

| Spec | Covers | Result 2026-11-29 (local) |
|---|---|---|
| smoke: title screen loads | No page errors, title + New game visible | ✅ |
| smoke: game starts on the Wreck Coast | Spawn at crash camp, world rendered, vegetation counts | ✅ |
| movement: stick + shared state | Movement, 1P/3P switch keeps position, 3P camera distance | ✅ |
| movement: camera vs trees | Camera never under terrain while orbiting in the jungle | ✅ |
| movement: cliffs | Can't walk/swim up Black Rock cliffs | ✅ |
| movement: swimming | Deep water switches to swimming | ✅ |
| gameplay: gather → craft → build → rest | Real pickups via interact, cordage/lean-to costs, placement, sleep to dawn | ✅ |
| gameplay: family mode | Switch keeps inventory; cheaper recipe | ✅ |
| gameplay: water | Creek drinkable and restores thirst; sea not | ✅ |
| save: reload + Continue | Position, items, campfire, mode, hour, view restored | ✅ |
| mobile: touch joystick | Real touch drag moves the player | ✅ |
| sectors: stream-in, edge, release | Wreck heights unchanged at 6 points; Palm loads at 100 m, shared edge matches, released when far (2026-12-01, local) | ✅ |
| sectors: walk into Palm Crescent | Walking east crosses the border; Palm has its own palms, jungle, resources, ids ≥1,000,000 (2026-12-01, local) | ✅ |
| sectors: walk north into Elder Grove | Border heights match, Kahu Creek's valley continues, walking across the border, giants/forest/no palms, resource ids ≥2,000,000 (2026-12-02, local) | ✅ |
| save: v1 save converts and loads in place | A v1 save made in Palm Crescent: same position, items and campfire; next save is v2; v1 original kept (2026-12-03, local) | ✅ |
| mobile: view button | Real tap, bare click and keyboard Enter all toggle 1P/3P | ✅ |

27/27 passing locally (2026-12-03); the table above lists the original 12 plus sector specs. **Not done yet:** real iPhone/Android (BrowserStack), desktop browser matrix (Safari, Firefox), long-session soak test, performance on hardware.

## Manual UAT checklist (each PR touching gameplay)
Play 5 minutes in each mode on a phone: walk to the jungle, pick up 10 items, craft cordage, build a lean-to, sleep, switch views 5×, pause → switch mode, quit → Continue.

## Audio
`tests/audio.spec.js` checks what the soundscape decides to play (`__qa.audio()`): footsteps by surface, birds by day, insects/crickets at night, creek only near the creek. Tests can't hear: a real-device listen by Michael is part of UAT for audio changes. The test browser runs with `--autoplay-policy=no-user-gesture-required` so the audio clock advances.
