# GAME_DESIGN_DOCUMENT.md

## Pitch
Shipwrecked on Tamarau Island, you learn to survive, explore every valley, reef and cave, and turn a desperate beach camp into a Swiss-Family-Robinson treehouse settlement. Hundreds of hours of exploring, building and discovering — on a phone.

Thirteen sailed on the Meridian. You find the others, raise a village that stands up to the island's storms, and refloat the ship. `STORYBOARD.md` is the authoritative story.

## Pillars
1. **The island feels real** — handcrafted geography, believable light, water and plants.
2. **Survival means decisions** — food, water, rest, shelter and risk trade off against each other.
3. **Building is creative** — from a lean-to to an interconnected treehouse village with real interiors.
4. **Curiosity is rewarded** — intentional discoveries, few markers.
5. **Plays great on a phone** — comfortable thumbs, stable frame rate.

## Locked decisions
First + third person (one controller) · one enormous handcrafted island · realistic survival + optional family-friendly mode · browser, mobile first.

## Core loop
Gather → craft → build/shelter → rest → explore further → discover → improve the settlement.

## Survival (Phase 1 built, Phase 3 full)
| Stat | Drains from | Restored by | At zero |
|---|---|---|---|
| Health | Starvation, dehydration, exhaustion, falls (realistic) | Being fed and watered, resting | Collapse → respawn (mode penalty) |
| Hunger | Time, exertion | Coconuts (Phase 3: cooking, fishing, hunting, spoilage) | Damage |
| Thirst | Time, exertion | Creek water, coconuts (Phase 3: rain collection, boiling, contamination) | Damage ×1.3 |
| Energy | Time, exertion | Resting in shelter, sleeping at night, sitting by a fire | Slow damage |
| Stamina | Sprinting, jumping | Rest; slower in the air | Can't sprint until 25% |
Phase 3 adds temperature, wet clothing, injuries, illness, poisoning.

## Modes
| | Realistic Survival | Family Friendly |
|---|---|---|
| Hunger / thirst / energy drain per min | 2.8 / 4.2 / 2.2 | 1.1 / 1.5 / 0.9 |
| Starvation damage per min | 9 | 2 |
| Health regen per min | 1 | 5 |
| Fall damage | above 5 m, 9 per metre | off |
| Recipe cost | ×1.0 | ×0.6 (round up) |
| Resource regrowth | 10 min | 3 min |
| On collapse | lose half of gathered resources | nothing lost |
| Guidance (objective tracker, hints) | off | on |
| Wildlife aggression (Phase 5) | 1.0 | 0.15 |
| Injury presentation (Phase 3) | realistic | gentle |
Switchable any time from Pause without touching progress.

## Phase 1 content
- **Items:** driftwood stick, stone, palm frond, coconut (food+water), vine fiber, cordage, lean-to kit, campfire kit.
- **Recipes:** Cordage = 3 fiber · Lean-to = 8 sticks + 6 fronds + 2 cordage · Campfire = 5 sticks + 6 stones.
- **Shelter:** lean-to (placement preview, rotate, validity checks: wet, steep, blocked). Rest 1 h by day; sleep until dawn at night. Becomes the respawn point.
- **Campfire:** light at night, energy recovery nearby, sit to pass time.
- **Water:** creek drinkable; sea water refused. When something can be picked up in the creek, Drink is offered as a second action (💧 button / G).
- **World:** Wreck Coast sector, day/night (24 real minutes per day), swimming.

## Treehouse settlement (Phase 4 target)
Modular pieces with snapping and structural support: platforms on giant trunks, multi-level houses, cabins, rope and suspension bridges, ladders, stairs, towers, zip lines, workshops, kitchens, bedrooms, storage, gardens, rain collection, animal pens, defences, docks. Every major building has a walkable interior with doors, floors, furniture and working stations.

## Controls
Phone: floating left stick (rim = run), right-side drag look, pinch zoom, buttons Jump / Use / Run / Crouch / Bag, view toggle top-right. Desktop: WASD, mouse look (click to capture), Shift, C, Space, E, V, I, Esc, wheel zoom, R/F/Q in build mode.

## Soundscape (first pass, MIC-100)
Procedural Web Audio, no files: surf by distance to shore, wind with altitude (dampened under canopy), underwater bed, campfire crackle, creek babble within ~45 m of Kahu Creek, bird calls by day (more under the canopy), insect drone and crickets at night, footsteps chosen from the same sand/soil/rock blend the terrain is drawn with, splashes in water.
