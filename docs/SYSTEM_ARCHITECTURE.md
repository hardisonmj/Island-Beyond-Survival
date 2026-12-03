# SYSTEM_ARCHITECTURE.md

Frame order (`Game.step` → `Game.render`):
1. Input: view toggle, look, zoom → `CameraRig.applyLook`
2. Building preview input (rotate/place/cancel)
3. `PlayerController.update` (movement, collisions, swimming, stamina, fall detection)
4. `Structures.updatePlacement` (preview follows the camera)
5. `Game.computeInteraction` → prompt; `interact` runs it (pickup → `ResourceNodes.collect` + `Inventory.add`; rest; drink; sit by fire)
6. `Survival.update` (mode rates; campfire bonus) → downed → respawn with mode penalty
7. `ResourceNodes.update` (respawns on the game clock), `Environment.update` (time of day, lights, fog)
8. Autosave every 30 s; ambience
9. Render: `CameraRig.update` → `Vegetation.update` (near + mid pools, cell culling) → `Structures.update` (fire) → `Ocean.update` → draw (underwater fog swap)

Events (`EventBus`): `inventory:changed`, `toast`, `resource:collected`, `structure:built`, `player:rested`, `player:died`, `mode:changed`, `save:done`, `view:changed`.

Save format v2 (`SaveData`; positions are world coordinates, v1 saves are converted on load and the original kept): mode, clock, day, hour, player (pos, yaw, camera yaw/pitch, view, stamina), survival, inventory, gathered-resource respawn times by node id, structures, stats. Resource node ids are deterministic from the world seed, so the world itself is never saved.
