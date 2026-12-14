# AGENT_RESPONSIBILITIES.md

Same studio team as Dino World. Definitions: `.claude/agents/*.md`. Rules: `AGENTS.md`.

| Role (label) | Owns (files) | Hands off to |
|---|---|---|
| Studio Director (Director) | Linear, ISLAND Brief, `docs/DEVELOPMENT_ROADMAP.md`, `docs/FEATURE_BACKLOG.md` | Everyone; Michael for approvals |
| Game Architect (Architect) | `src/core/`, `src/save/`, `src/config/GraphicsSettings.ts`, `docs/TECHNICAL_ARCHITECTURE.md`, PR reviews | Performance, Gameplay |
| World & Environment (World) | `src/world/` (except Colliders), `docs/WORLD_DESIGN.md`, `docs/ASSET_INVENTORY.md` (world rows) | Performance, Creative |
| Storyboard (Creative) | `docs/STORYBOARD.md`, `docs/storyboard/` | Michael, then Creative and World |
| Character & Animation (Character) | `src/player/CharacterModel.ts`, future `assets/characters/`, `assets/animals/` | Gameplay, AI-NPC |
| Gameplay & Interaction (Gameplay) | `src/player/PlayerController.ts`, `src/camera/`, `src/gameplay/`, `src/config/GameModes.ts`, `src/config/Items.ts`, `src/world/Colliders.ts` | UI-UX, QA |
| Wildlife AI (AI-NPC) | future `src/wildlife/` | World, Gameplay |
| UI/UX (UI-UX) | `src/ui/`, `src/styles.css`, `src/input/` touch layer | QA, UAT |
| Audio (Audio) | `src/audio/` | Performance |
| QA & Testing (QA) | `tests/`, `src/qa/`, `docs/QA_TEST_PLAN.md`, `docs/KNOWN_ISSUES.md` | UAT |
| UAT Specialist (UAT) | Sign-off comments only — never code | Michael |
| Performance (Performance) | `docs/PERFORMANCE_REPORT.md`, presets tuning, profiling | Architect |
| Creative Director (Creative) | Art direction notes, visual reviews | World, Character |
| Owner stand-in (Director) | Daily review, direction, merges short of MAJOR | Michael |
| Codex (Codex) | Tickets assigned by the Director, `codex/…` branches | Claude reviewers |

Coordination: before parallel work the Director lists files per role and the interfaces between them; shared-core files have one owner at a time; integrations are reviewed by the Director and Architect; the UAT Specialist signs off; Michael or his stand-in merges (`.claude/agents/owner-proxy.md`).
