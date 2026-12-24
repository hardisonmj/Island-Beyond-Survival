import * as THREE from 'three';
// Test hooks, only with ?qa in the URL (players never see them). Same idea as Dino World:
// tests and the UAT Specialist drive the real game through window.__qa.
// Scene links: ?qa&scene=camp|beach|creek|estuary|jungle|fig|headland|lagoon|reef|prints&hour=0-23&view=first|third&mode=family|realistic&autostart
// Palm Crescent scenes: plateau, rockpools, palmbeach, crescent; Elder Grove scenes: grove, spring (they stream in as you arrive)
//              &at=x,z[,yaw[,pitch]] (exact spot) &stats (performance overlay) &survivor (MIC-133 test figure)

import type { Game } from '../core/Game';
import type { UI } from '../ui/UI';
import type { TestSurvivor } from './TestSurvivor';
import type { ItemId } from '../config/Items';
import type { ModeId } from '../config/GameModes';
import { LANDMARKS, PALM_LANDMARKS, ELDER_LANDMARKS, SECTORS } from '../world/WorldData';

const SCENES: Record<string, { x: number; z: number; yaw: number }> = {
  camp: { x: -34, z: 22, yaw: Math.PI },
  beach: { x: 40, z: 25, yaw: 0 },
  creek: { x: -124, z: -60, yaw: 0.1 },
  estuary: { x: -112, z: 30, yaw: 0.2 },
  jungle: { x: -60, z: -170, yaw: 0 },
  fig: { x: -40, z: -240, yaw: 0 },
  headland: { x: 360, z: 150, yaw: -2.4 },
  lagoon: { x: -380, z: 120, yaw: 2.8 },
  reef: { x: 80, z: 140, yaw: Math.PI },
  prints: { x: 62, z: 31, yaw: -1.75 }, // on the footprint trail (shown), facing Black Rock Point
  // Palm Crescent (sector east of Wreck Coast; game x = local x + 1024)
  plateau: { x: 1024 - 440, z: 60, yaw: -Math.PI / 2 },
  rockpools: { x: 1024 - 232, z: 150, yaw: Math.PI },
  palmbeach: { x: 1024 + 60, z: 110, yaw: 0 },
  crescent: { x: 1024 + 330, z: 150, yaw: 2.6 },
  grove: { x: 60, z: -1010, yaw: 0 }, // Elder Grove, facing the Grandfather Fig
  spring: { x: -95, z: -1340, yaw: Math.PI }, // Kahu Spring, looking down the creek
};

export function installQA(game: Game, ui: UI): void {
  const params = new URLSearchParams(location.search);
  if (!params.has('qa')) return;
  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
  let survivor: TestSurvivor | null = null;
  const api = {
    state: () => ({
      time: game.time,
      clock: game.clock,
      running: game.running,
      paused: game.paused,
      mode: game.mode.id,
      view: game.cam.view,
      firstPerson: game.cam.isFirstPerson,
      hour: game.env.hour,
      day: game.env.day,
      pos: { x: game.player.pos.x, y: game.player.pos.y, z: game.player.pos.z },
      grounded: game.player.grounded,
      swimming: game.player.swimming,
      stamina: game.player.stamina,
      survival: game.survival.toJSON(),
      journal: game.journal.toJSON(),
      story: game.story.toJSON(),
      inventory: game.inventory.toJSON(),
      structures: game.structures.toJSON(),
      interaction: game.interaction ? { label: game.interaction.label, kind: game.interaction.kind, secondary: game.interaction.secondary ? { label: game.interaction.secondary.label, kind: game.interaction.secondary.kind } : null } : null,
      camera: { x: game.camera.position.x, y: game.camera.position.y, z: game.camera.position.z },
      underwater: game.cam.underwater.active,
      quality: game.quality,
      fps: game.fps,
      frameMs: game.frameMs,
      draws: game.renderer.info.render.calls,
      triangles: game.renderer.info.render.triangles,
      pixelRatio: game.pixelRatio,
      vegetation: game.vegetation.stats(),
      resources: game.resources.counts(),
      device: game.device,
      character: game.player.model.debug(),
      world: game.world.bake,
      survivor: survivor?.debug() ?? null,
    }),
    start: (mode: ModeId = 'realistic') => { document.querySelector('.screen.title')?.remove(); game.newGame(mode); ui.enterGame(); },
    teleport: (x: number, z: number, yaw?: number) => { game.player.spawn(x, z, yaw ?? game.player.yaw); if (yaw !== undefined) game.cam.yaw = yaw; game.world.update(x, z); },
    /** Wait for the sectors around a point (default: the player) to load, then finish building them. */
    settle: async (x?: number, z?: number) => { await game.world.settle(x ?? game.player.pos.x, z ?? game.player.pos.z); game.streamQueue.drain(); },
    /** Ground height at a game-coordinate point (any sector). */
    height: (x: number, z: number) => game.world.height(x, z),
    sectors: () => ({
      loaded: game.world.loadedIds(),
      terrain: game.terrain.builtSectors(),
      vegetation: SECTORS.filter((d) => game.vegetation.isReady(d.id)).map((d) => d.id),
      pending: game.streamQueue.pending,
      longestStepMs: Math.round(game.streamQueue.longestStep),
      longestStepJob: game.streamQueue.longestLabel,
      bounds: game.world.playBounds(),
      chunks: game.terrain.chunks.length,
    }),
    scene: (name: string) => { const s = SCENES[name]; if (!s) throw new Error('unknown scene ' + name); api.teleport(s.x, s.z, s.yaw); if (name === 'prints') game.env.day = Math.max(2, game.env.day); /* the story shows them from day two */ },
    find: (name: string) => game.scene.getObjectByName(name)?.name ?? null,
    yaw: () => game.cam.yaw,
    /** Plays one part of the storm sound (C1-11) and reports what has sounded. */
    storm: (part?: 'start' | 'stop' | 'update' | 'thunder' | 'crash' | 'plunge') => { const s = game.audio.storm; if (part === 'start') s?.start(false); else if (part === 'thunder') s?.thunder(0.8); else if (part) s?.[part](); return s ? { ...s.stats } : null; },
    /** The prologue while it plays: seconds in, the line shown, darkness and what the storm has sounded. */
    prologue: () => ({ playing: !!game.prologue, t: game.prologue?.t ?? 0, line: game.prologue?.line ?? '', dark: game.prologue?.dark ?? 0, flash: game.env.flash, storm: game.audio.storm ? { ...game.audio.storm.stats } : null, geometries: game.renderer.info.memory.geometries, textures: game.renderer.info.memory.textures }),
    /** Shows or hides the distant smoke. */
    smoke: (show?: boolean) => { if (show !== undefined) game.smoke.mesh.visible = show; return game.smoke.mesh.visible; },
    /** Shows or hides the footprint trail and reports it (stand-in for the C1-10 trigger). */
    prints: (show?: boolean) => { const t = game.footprints; if (show !== undefined) t.mesh.visible = show; return { visible: t.mesh.visible, count: t.count, distance: t.distance(game.player.pos.x, game.player.pos.z) }; },
    scenes: () => Object.keys(SCENES),
    landmarks: () => [...LANDMARKS, ...PALM_LANDMARKS, ...ELDER_LANDMARKS],
    hour: (h: number) => game.env.setHour(h, game.player.pos),
    view: (v: 'first' | 'third') => game.setView(v),
    mode: (m: ModeId) => game.setMode(m),
    give: (item: ItemId, n = 1) => game.inventory.add(item, n),
    craft: (id: string) => game.craft(id),
    use: (item: ItemId) => game.useItem(item),
    place: () => game.placeStructure(),
    interact: () => game.input.press('interact'),
    interact2: () => game.input.press('interact2'),
    look: (yaw: number, pitch = -0.1) => { game.cam.yaw = yaw; game.cam.pitch = pitch; },
    /** Hold the stick for `secs` of game time. */
    stick: async (x: number, y: number, secs = 1) => {
      const t0 = game.time;
      game.input.setStick(x, y);
      while (game.time - t0 < secs) await sleep(30);
      game.input.setStick(0, 0);
    },
    jump: () => game.input.press('jump'),
    /** Nearest available resource of a kind (for tests that walk up and pick it up). */
    nearestResource: (kind?: string) => {
      const p = game.player.pos;
      let best = null as null | { id: number; kind: string; x: number; z: number; d: number };
      for (const n of game.resources.nodes) {
        if ((kind && n.kind !== kind) || !game.resources.isAvailable(n.id)) continue;
        const d = Math.hypot(n.x - p.x, n.z - p.z);
        if (!best || d < best.d) best = { id: n.id, kind: n.kind, x: n.x, z: n.z, d };
      }
      return best;
    },
    save: async () => { await game.save(); return game.snapshot(); },
    saved: () => game.saves.load(),
    stats: (on = true) => { game.settings.showStats = on; },
    quality: (q: 'low' | 'medium' | 'high' | 'ultra') => game.applyQuality(q, false),
    survival: (s: Partial<{ health: number; hunger: number; thirst: number; energy: number }>) => Object.assign(game.survival, s),
    /** Writes a journal entry and/or ticks a Roll number (without the note a real trigger shows). */
    journal: (entry?: string, found?: number) => { if (entry) game.journal.add(entry); if (found) game.journal.find(found); },
    /** The map: whether it is open, where it looks, the names on it and how many cells are explored. */
    map: () => ({ ...ui.map.status, explored: game.explored.count() }),
    closePopups: () => ui.closeModal(),
    /** Soundscape state: layer levels and how many birds, crickets and footsteps (by surface) have played. */
    audio: () => game.audio.stats(),
    /** Rough triangle budget per top-level scene group (visible meshes × instances, before culling and shadows). */
    triBreakdown: (detail?: string) => {
      const out: Record<string, number> = {};
      if (detail) {
        game.scene.getObjectByName(detail)?.traverseVisible((o) => {
          const m = o as THREE.InstancedMesh;
          if (!m.isMesh || !m.geometry) return;
          const tris = (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3;
          const key = m.name.replace(/_\d+_\d+$/, '');
          out[key] = (out[key] ?? 0) + Math.round(tris * (m.isInstancedMesh ? m.count : 1));
        });
        return out;
      }
      for (const top of game.scene.children) {
        let n = 0;
        top.traverseVisible((o) => {
          const m = o as THREE.Mesh;
          if (!m.isMesh || !m.geometry) return;
          const g = m.geometry;
          const tris = (g.index ? g.index.count : g.attributes.position.count) / 3;
          const inst = (m as unknown as THREE.InstancedMesh).isInstancedMesh ? (m as unknown as THREE.InstancedMesh).count : 1;
          n += tris * inst;
        });
        if (n) out[top.name || top.type] = (out[top.name || top.type] ?? 0) + Math.round(n);
      }
      return out;
    },
  };
  (window as unknown as { __qa: typeof api }).__qa = api;

  // scene links
  const scene = params.get('scene'), hour = params.get('hour'), view = params.get('view'), mode = params.get('mode');
  // at=x,z[,yaw[,pitch]]: start at an exact spot (for real-phone UAT of a specific situation)
  const at = params.get('at')?.split(',').map(Number);
  if (params.has('autostart') || scene || at) {
    api.start((mode as ModeId) || 'realistic');
    if (scene) api.scene(scene);
    if (at && at.length >= 2 && at.every(Number.isFinite)) {
      api.teleport(at[0], at[1], at[2]);
      if (at[2] !== undefined) api.look(at[2], at[3] ?? -0.1);
    }
    if (params.has('stats')) api.stats(true);
    if (hour) api.hour(Number(hour));
    if (view === 'first' || view === 'third') api.view(view);
  }
  // loaded on demand, so players never download it
  if (params.has('survivor')) void import('./TestSurvivor').then((m) => m.addTestSurvivor(game)).then((s) => { survivor = s; });
}
