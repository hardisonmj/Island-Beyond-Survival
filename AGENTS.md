# ISLAND: Beyond Survival — notes for anyone working in this repo (Claude, Codex, humans)

Mobile-first browser survival game on one enormous handcrafted tropical island. **Three.js + TypeScript + Vite.** `npm run build` → `dist/` (Netlify site **the-island-beyon-survival**, https://the-island-beyon-survival.netlify.app; PR previews at `deploy-preview-NN--the-island-beyon-survival.netlify.app`). Work is tracked in Linear (project **"ISLAND: Beyond Survival"**, team MIC). **Michael owns the game.** His stand-in (`.claude/agents/owner-proxy.md`) reviews and merges everything short of MAJOR; Michael approves the rest.

Read first: `docs/PROJECT_OVERVIEW.md`, `docs/TECHNICAL_ARCHITECTURE.md`, `docs/WORLD_DESIGN.md`.

## Locked design decisions (never change without Michael)
1. First- **and** third-person, switchable any time, one shared player controller and state.
2. **One** enormous continuous handcrafted island. Procedural only for vegetation, ground cover, rocks, variation, spawning, weather, resource scatter.
3. Realistic survival core + optional Family-Friendly mode, same world/systems, switchable without losing progress.
4. Browser, mobile first, desktop supported.

## Studio team (same team as Dino World)
Roles are Claude sub-agents in `.claude/agents/`, one Linear label each. One accountable role per ticket.

| Role | Label | Owns | Agent file |
|---|---|---|---|
| Executive Studio Director | Director | Planning, assignment, integration review, Brief, Michael tickets | studio-director.md |
| Game Architect & Tech Lead | Architect | Code structure, standards, interfaces, reviews | game-architect.md |
| 3D World & Environment | World | Terrain, biomes, vegetation, water, sky, props, caves, interiors | world-environment.md |
| Storyboard | Creative | Story, chapters, journal text, scene panels | storyboard.md |
| Character & Animation | Character | Player and animal models, rigs, animation | character-animation.md |
| Gameplay & Interaction | Gameplay | Controller, camera, interactions, inventory, crafting, building, survival, saves | gameplay-interaction.md |
| Wildlife AI & Ecosystem | AI-NPC | Animal behaviour, habitats, routines, distance-based simulation | wildlife-ai.md |
| UI/UX | UI-UX | HUD, menus, touch controls, accessibility | ui-ux.md |
| Audio & Immersion | Audio | Ambience, spatial audio, footsteps, weather, underwater | audio-immersion.md |
| QA & Testing | QA | Automated tests (`tests/`), regression list, bug triage | qa-testing.md |
| UAT Specialist | UAT | Independent sign-off on every PR (phone-sized browser + real iPhone). Never builds what it tests | uat-specialist.md |
| Performance | Performance | Frame rate, draw calls, memory, loading, graphics presets | performance.md |
| Creative Director | Creative | Art direction, player experience | creative-director.md |
| Owner stand-in | Director | Daily review, direction, non-major merges | owner-proxy.md |
| Agent reviewer | Director | 0-100 scorecards: team weekly (to the CEO agent), CEO monthly (to Michael) | agent-reviewer.md |
| **Codex** (ChatGPT coding agent) | Codex | Second developer, same rules, `codex/…` branches | — |

## Workflow
- One Linear ticket → one branch → one PR. Branches `claude/…` or `codex/…`. **Never push to `main`.** Michael or his stand-in merges; the holds in `owner-proxy.md` are Michael's alone.
- One agent per ticket. Agents review each other's PRs. No shared-core change (`src/core/`, `src/world/Heightfield.ts`, `src/world/World.ts`, `src/world/WorldData.ts`, `src/save/`) without a written impact note and approval from Michael or his stand-in.
- Michael approves the story direction (Thirteen Souls, 2026-12-13). Scenes that stay within it count as Approved; changing the direction or adding a big turn needs him.
- **We code to the story.** `docs/STORYBOARD.md` sets where the game goes: feature tickets serve an Approved scene, and the Director orders the roadmap to match. Bugs, performance and stability work never waits for a scene.
- Ask Michael first before: changing the stack or adding dependencies, removing a major feature, irreversible architecture changes, paid services, changing the vision/tone or a locked decision, adding ads.
- Anything needed from Michael is a Linear ticket assigned to him titled **"Michael: …"** with clear steps. Never leave a request only in chat.
- The Director updates the **ISLAND Brief** (Linear doc) at the end of every session.

### Change control
- **MINOR** — inside one system, no interface change: proceed.
- **MODERATE** — touches several systems: inspect, plan, write the plan on the ticket, then build.
- **MAJOR** — core architecture, island design, gameplay direction, platform, locked decisions: recommend, get Michael's approval, then build. Save and core code changes may be approved by his stand-in (see `owner-proxy.md`).

## Definition of done (QA + UAT)
A change is ready to merge only when:
1. **Tests:** the **QA / Game tests** GitHub check is green. New behaviour comes with a test in `tests/`.
2. **Real phone:** the PR preview loads on a real iPhone via BrowserStack, with screenshots of the changed scenes.
3. **UAT sign-off:** the UAT Specialist tested the acceptance criteria independently and posted **UAT: PASS** on the Linear ticket and the PR.
4. **Docs:** affected docs in `docs/` updated (world changes → WORLD_DESIGN.md; assets → ASSET_INVENTORY.md; perf → PERFORMANCE_REPORT.md; bugs → KNOWN_ISSUES.md; CHANGELOG.md).
5. **Merge:** by Michael or his stand-in (see `owner-proxy.md`). After merge, the **Live site smoke test** on `main` is green.
6. **Footprint:** the PR description has a `Footprint:` line (see below), even if it says nothing was found.

Status words mean exactly this: Implemented · Integrated · Tested · Verified (on a real phone) · Incomplete · Blocked. Never call a placeholder finished, never claim mobile works without a real-device check.

## Footprint check (every pass, every role)
Keep the game, the pipeline and our own sessions as light as possible **without lowering quality**. Before opening any PR (and at the end of every work session) run this check and write one `Footprint:` line in the PR: what you trimmed, or "nothing to trim — checked: …".
1. **Download size:** no new dependency without Michael. Delete dead code and unused assets. Keep the production bundle flat or smaller (`npm run build` prints sizes); explain any growth. Compress textures/audio/models before committing them.
2. **Tests:** test each behaviour once; extend an existing test instead of booting the game again for the same flow. Never wait on the wall clock (`waitForTimeout`, `sleep`, `setTimeout`): wait on game time (`waitGame`), a frame, or an element. No retries or longer timeouts to hide a flake — find the cause. A new test must justify its game boot.
3. **CI and deploy:** no duplicate runs (PRs run the full suite; `main` only smoke-tests the live site). No fixed sleeps: poll for the condition. Skip heavy steps for docs-only changes, cache what is reusable, upload artifacts only on failure.
4. **Agent sessions (tokens):** while iterating run only the spec you touched (`npx playwright test tests/<file>.spec.js`), and the full suite once before pushing. Do not re-run a green suite or re-read unchanged files. Check CI with one blocking call (`gh pr checks --watch` or `gh run watch --exit-status`), never a polling loop. Read only the docs the ticket needs. Start a sub-agent only when its role owns work in the ticket.
5. **Never trade quality for size:** every assertion, UAT step and doc update the Definition of done requires stays. If a saving would drop coverage or visual quality, do not take it — file it as a ticket for Michael.

## Running it
```
npm ci
npm run dev                      # local dev server
npm run build                    # typecheck + production build to dist/
npm run build:single             # one self-contained index.html (claude.ai artifact preview)
npx playwright install chromium  # once
npm run build && npm test        # full suite in a phone-sized browser
BASE_URL=https://deploy-preview-NN--the-island-beyon-survival.netlify.app npx playwright test   # against a PR preview
```

## QA hooks and scene links
With `?qa` the game exposes `window.__qa` (`state`, `scene`, `teleport`, `hour`, `view`, `mode`, `stick`, `look`, `interact`, `give`, `craft`, `use`, `place`, `nearestResource`, `save`, `saved`, `quality`, `survival`, `closePopups`, `settle`, `height`, `sectors`). Scene links start a game in place: `?qa&scene=jungle&hour=18&view=first&mode=family`. Scenes: camp, beach, creek, estuary, jungle, fig, headland, lagoon, reef, plateau, rockpools, palmbeach, crescent (Palm Crescent), grove, spring (Elder Grove). `&at=x,z,yaw,pitch` starts at an exact spot; `&stats` shows the performance overlay (fps, draws, triangles). `&survivor` adds the test non-player figure (MIC-133). Players never see any of this without `?qa`.

## Architecture in one paragraph
`core/Game.ts` creates and wires every system; systems never import Game. World geography is authored in `world/WorldData.ts` and baked once (in a Web Worker, `world/BakeWorker.ts`) into a 2 m `Heightfield`. Everything else asks `world/World.ts` for ground height, creek distance and slope, so terrain rendering, collision, vegetation placement and ocean depth cannot disagree and later sectors can stream in behind the same interface. Difficulty lives in `config/GameModes.ts`; graphics presets in `config/GraphicsSettings.ts`; items/recipes in `config/Items.ts`. Saves are versioned (`save/SaveSystem.ts`, `SAVE_VERSION`) in IndexedDB with localStorage fallback and a backup copy.
