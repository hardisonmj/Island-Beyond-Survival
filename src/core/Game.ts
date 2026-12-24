// Game: creates every system, wires them together through clear interfaces, and runs the loop.
// Systems never import Game; Game hands them what they need. This file is orchestration only.

import * as THREE from 'three';
import { EventBus } from './EventBus';
import { shoreZ } from '../world/Heightfield';
import { World } from '../world/World';
import type { SectorDef } from '../world/WorldData';
import { Terrain, surfaceAt } from '../world/Terrain';
import { Ocean, buildCreekWater, buildSectorCreek } from '../world/Ocean';
import { Environment, DAY_LENGTH_MINUTES } from '../world/Environment';
import { Vegetation } from '../world/Vegetation';
import { Colliders } from '../world/Colliders';
import { buildProps } from '../world/Props';
import { FootprintTrail, DistantSmoke } from '../world/Trail';
import { SPAWN, SECTORS } from '../world/WorldData';
import { SliceQueue } from '../util/SliceQueue';
import { PlayerController } from '../player/PlayerController';
import { CameraRig, type View } from '../camera/CameraRig';
import { Input } from '../input/Input';
import { Inventory } from '../gameplay/Inventory';
import { ResourceNodes } from '../gameplay/ResourceNodes';
import { Structures } from '../gameplay/Structures';
import { Survival } from '../gameplay/Survival';
import { craft as doCraft } from '../gameplay/Crafting';
import { MODES, type ModeConfig, type ModeId } from '../config/GameModes';
import { ITEMS, type ItemId } from '../config/Items';
import { PRESETS, profileDevice, type Quality, type DeviceProfile } from '../config/GraphicsSettings';
import { Journal } from '../gameplay/Journal';
import { Explored } from '../gameplay/Explored';
import { Story } from '../gameplay/Story';
import { Prologue } from '../gameplay/Prologue';
import { StormShot } from '../world/StormShot';
import { SaveSystem, SAVE_VERSION, migrate, toWorld, toLocal, type SaveData, loadSettings, saveSettings, type Settings } from '../save/SaveSystem';
import { Ambience, type Surface } from '../audio/Ambience';

export interface Interaction {
  label: string;
  kind: 'pickup' | 'use' | 'drink' | 'info';
  run: () => void;
  /** A second action available at the same spot (e.g. drink while a stone lies in the creek). */
  secondary?: Interaction;
}

/** New Game begins just after sunrise, low light from the east (scene 1.2). */
const START_HOUR = 6.5;
/** Overall brightness. Under trees at night it opens up to NIGHT_EYES times this, as eyes adjust to the dark. */
const EXPOSURE = 0.85, NIGHT_EYES = 2.6;

export class Game {
  readonly bus = new EventBus();
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly world: World;
  /** Streaming work (terrain chunks, plants) spread over frames, a few milliseconds each. */
  readonly streamQueue = new SliceQueue();
  readonly colliders = new Colliders();
  readonly env: Environment;
  readonly terrain: Terrain;
  readonly ocean: Ocean;
  readonly vegetation: Vegetation;
  readonly footprints: FootprintTrail;
  readonly smoke: DistantSmoke;
  readonly resources: ResourceNodes;
  readonly structures: Structures;
  readonly player: PlayerController;
  readonly cam: CameraRig;
  readonly input: Input;
  readonly inventory: Inventory;
  readonly survival = new Survival();
  readonly journal = new Journal();
  readonly story = new Story(this.bus, this.journal);
  /** Where the player has been, for the map. */
  readonly explored = new Explored();
  readonly saves = new SaveSystem();
  readonly audio = new Ambience();
  readonly device: DeviceProfile;
  settings: Settings;
  mode: ModeConfig = MODES.realistic;
  quality: Quality = 'medium';
  /** game-clock seconds of active play (drives respawns) */
  clock = 0;
  time = 0;
  /** The storm before New Game, while it plays. */
  prologue: Prologue | null = null;
  running = false;
  paused = true;
  interaction: Interaction | null = null;
  stats = { collected: 0, crafted: 0, built: 0 };
  fps = 0;
  frameMs = 0;
  private renderScale = 1;
  private frameTimes: number[] = [];
  private adaptTimer = 0;
  private autosaveTimer = 0;
  /** metres walked since the last footstep */
  private stepDist = 0;
  private lastStepX = 0;
  private lastStepZ = 0;
  private stepColor = new THREE.Color();
  private stepBlend = [0, 0, 0];
  private last = performance.now();
  private baseFogColor = new THREE.Color();

  constructor(canvas: HTMLCanvasElement, touchLayer: HTMLElement, world: World, onProgress: (p: number, label: string) => void = () => {}) {
    this.settings = loadSettings();
    const probe = document.createElement('canvas').getContext('webgl2');
    this.device = profileDevice(probe);
    this.quality = (this.settings.quality as Quality) in PRESETS ? (this.settings.quality as Quality) : this.device.recommended;
    const preset = PRESETS[this.quality];

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: preset.antialias, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = EXPOSURE;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.camera = new THREE.PerspectiveCamera(70, 1, 0.1, 12000);

    onProgress(0.1, 'Shaping the island');
    this.world = world;
    onProgress(0.35, 'Laying sand and stone');
    this.terrain = new Terrain(this.world, this.streamQueue);
    this.scene.add(this.terrain.group);
    this.env = new Environment(this.scene);
    this.ocean = new Ocean(this.world, this.streamQueue);
    this.scene.add(this.ocean.mesh, buildCreekWater(this.world));
    onProgress(0.55, 'Growing the jungle');
    this.vegetation = new Vegetation(this.world, this.colliders, this.streamQueue);
    this.vegetation.bakeImpostors(this.renderer);
    this.scene.add(this.vegetation.group);
    this.scene.add(buildProps(this.world, this.colliders));
    this.footprints = new FootprintTrail(this.world);
    this.smoke = new DistantSmoke(this.world);
    this.scene.add(this.footprints.mesh, this.smoke.mesh);
    onProgress(0.8, 'Washing up supplies');
    this.resources = new ResourceNodes(this.world);
    this.scene.add(this.resources.group);
    // the sector we start in grows now; the others as the player nears them (World.update), a few ms per frame
    const growResources = (d: SectorDef, palms: { x: number; z: number }[]) => this.resources.addSector(d, palms);
    for (const id of this.world.loadedIds()) this.vegetation.addSector(SECTORS.find((d) => d.id === id)!, true, growResources);
    const sectorWater = new Map<string, THREE.Mesh>();
    this.world.onSectorLoaded((def) => {
      this.terrain.addSector(def);
      this.ocean.addSector(def);
      this.vegetation.addSector(def, false, growResources);
      const creek = buildSectorCreek(this.world, def);
      if (creek) { sectorWater.set(def.id, creek); this.scene.add(creek); }
    });
    this.world.onSectorUnloaded((def) => {
      const creek = sectorWater.get(def.id);
      if (creek) { this.scene.remove(creek); creek.geometry.dispose(); (creek.material as THREE.Material).dispose(); sectorWater.delete(def.id); }
      this.terrain.removeSector(def);
      this.vegetation.removeSector(def);
      this.resources.removeSector(def);
    });
    this.structures = new Structures(this.world, this.colliders, this.scene);
    this.scene.add(this.structures.group);

    this.inventory = new Inventory(this.bus);
    this.player = new PlayerController(this.world, this.colliders);
    this.scene.add(this.player.model.root);
    this.cam = new CameraRig(this.camera, this.world, this.colliders);
    this.cam.setView(this.settings.view === 'first' ? 'first' : 'third', true);
    this.input = new Input(canvas, touchLayer);
    window.addEventListener('pointerdown', () => this.cam.endWake(), true); // any touch ends the rise, a still tap too
    this.input.settings.lookSensitivity = this.settings.lookSensitivity;
    this.input.settings.invertY = this.settings.invertY;
    this.audio.volume = this.settings.audio;

    this.player.onFall = (m) => {
      const dmg = (m - this.mode.fallDamageHeight) * this.mode.fallDamagePerMetre;
      if (dmg > 0) { this.survival.damage(dmg); this.bus.emit('toast', { text: `Hard landing (−${Math.round(dmg)} health)`, kind: 'warn' }); }
    };
    this.bus.on('resource:collected', () => this.player.model.playOnce('pickup')); // gather gesture (MIC-98)
    this.bus.on('story:signs', ({ show }) => { this.footprints.mesh.visible = this.smoke.mesh.visible = show; });
    this.bus.on('story:chapter', () => void this.save());
    this.player.onBoundary = () => this.bus.emit('toast', { text: 'Too dense to go further this way — more of the island opens in a future update.', kind: 'info' });

    this.applyQuality(this.quality, false);
    this.newGame('realistic', false);
    window.addEventListener('resize', () => this.resize());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { if (this.running) void this.save(); this.audio.suspend(); } else if (!this.paused || this.prologue) this.audio.resume();
    });
    window.addEventListener('pagehide', () => { if (this.running) void this.save(); });
    this.resize();
    onProgress(1, 'Ready');
  }

  // ---------- lifecycle ----------

  newGame(mode: ModeId, start = true): void {
    this.mode = MODES[mode];
    this.sleepT = -1;
    this.clock = 0;
    this.stats = { collected: 0, crafted: 0, built: 0 };
    this.inventory.clear();
    this.resources.load(undefined);
    this.structures.load([]);
    this.survival.load({ health: 100, hunger: 85, thirst: 80, energy: 90 });
    this.journal.load(undefined);
    this.story.load(undefined);
    this.explored.load();
    this.player.spawn(SPAWN.x, SPAWN.z, SPAWN.yaw);
    this.player.stamina = 100;
    this.cam.yaw = SPAWN.yaw;
    this.cam.pitch = -0.12;
    this.env.day = 1;
    this.env.setHour(start ? START_HOUR : 8.5, this.player.pos); // 8.5: the bright island behind the title menu
    if (start) { this.cam.wake(); this.start(); }
  }

  /** New Game from the menu: the storm first, then the beach (emits 'prologue:done'). Nothing is saved until the beach. */
  playPrologue(mode: ModeId): void {
    this.newGame(mode, false);
    this.audio.start();
    const steady = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.prologue = new Prologue(mode, new StormShot(this.scene, this.env, this.ocean), this.audio.storm, steady);
  }

  endPrologue(): void {
    const p = this.prologue;
    if (!p) return;
    this.prologue = null;
    p.dispose();
    this.newGame(p.mode);
    this.bus.emit('prologue:done', {});
  }

  start(): void {
    this.running = true;
    this.paused = false;
    this.audio.start();
    this.bus.emit('mode:changed', { mode: this.mode.id });
  }

  setPaused(p: boolean): void {
    this.paused = p;
    this.input.blocked = p;
    if (p) { this.input.releaseAll(); if (document.pointerLockElement) document.exitPointerLock(); }
  }

  /** Switch modes mid-game without touching progress (directive §1C). */
  setMode(id: ModeId): void {
    this.mode = MODES[id];
    this.bus.emit('mode:changed', { mode: id });
    this.bus.emit('toast', { text: `Mode: ${this.mode.name}. Your progress is unchanged.`, kind: 'good' });
    void this.save();
  }

  // ---------- graphics ----------

  applyQuality(q: Quality, persist = true): void {
    this.quality = q;
    const p = PRESETS[q];
    this.renderScale = 1;
    this.renderer.shadowMap.enabled = p.shadows;
    this.env.setShadows(p.shadows, p.shadowMapSize, p.shadowRadius);
    this.vegetation.setDensity(p.vegetationDensity, p.nearRadius, p.midRadius);
    this.terrain.setDetailDistance(p.terrainDetailDistance);
    this.env.setViewDistance(p.viewDistance);
    this.ocean.setQuality(p.waterDetail);
    this.scene.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m) m.needsUpdate = true; });
    this.updatePixelRatio();
    if (persist) { this.settings.quality = q; saveSettings(this.settings); }
  }

  private updatePixelRatio(): void {
    const p = PRESETS[this.quality];
    const ratio = Math.min(window.devicePixelRatio || 1, p.maxPixelRatio) * p.renderScale * this.renderScale;
    this.renderer.setPixelRatio(Math.max(0.5, ratio));
  }

  get pixelRatio(): number { return this.renderer.getPixelRatio(); }

  resize(): void {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.fov = w < h ? 78 : 68; // wider in portrait so phones don't feel cramped
    this.camera.updateProjectionMatrix();
  }

  /** Lower resolution when frames are slow, raise it back when there's headroom. */
  private adapt(dt: number): void {
    this.frameTimes.push(dt * 1000);
    if (this.frameTimes.length > 90) this.frameTimes.shift();
    this.adaptTimer += dt;
    if (this.adaptTimer < 2) return;
    this.adaptTimer = 0;
    const avg = this.frameTimes.reduce((a, b) => a + b, 0) / this.frameTimes.length;
    if (avg > 38 && this.renderScale > 0.6) { this.renderScale = Math.max(0.6, this.renderScale - 0.1); this.updatePixelRatio(); }
    else if (avg < 22 && this.renderScale < 1) { this.renderScale = Math.min(1, this.renderScale + 0.05); this.updatePixelRatio(); }
  }

  // ---------- gameplay actions ----------

  craft(recipeId: string): string | null {
    const err = doCraft(recipeId, this.inventory, this.mode);
    if (!err) { this.stats.crafted++; void this.save(); }
    return err;
  }

  useItem(id: ItemId): void {
    const def = ITEMS[id];
    if (def.food && this.inventory.remove(id, 1)) {
      this.survival.eat(def.food.hunger, def.food.thirst);
      this.bus.emit('toast', { text: `Ate a ${def.name.toLowerCase()}`, kind: 'good' });
    } else if (def.placeable && this.inventory.count(id) > 0) {
      this.structures.startPlacement(def.placeable);
    }
  }

  placeStructure(): void {
    const type = this.structures.placing;
    if (!type) return;
    if (!this.structures.ghostValid) { this.bus.emit('toast', { text: this.structures.ghostReason || 'Can\'t build here', kind: 'warn' }); return; }
    const kit: ItemId = type === 'leanto' ? 'leanto_kit' : 'campfire_kit';
    if (!this.inventory.remove(kit, 1)) { this.structures.cancelPlacement(); return; }
    this.structures.confirmPlacement();
    this.stats.built++;
    this.bus.emit('structure:built', { type });
    this.bus.emit('toast', { text: type === 'leanto' ? 'Shelter built. Rest here to recover and sleep through the night.' : 'Campfire lit.', kind: 'good' });
    void this.save();
  }

  /** Seconds since lying down for the night, or -1 when awake. */
  private sleepT = -1;

  /** Screen darkness of the night's sleep: 0 → 1 → 0 over two seconds of game time. */
  get sleepFade(): number { return this.sleepT < 0 ? 0 : Math.max(0, 1 - Math.abs(this.sleepT - 1)); }

  rest(): void {
    if (!this.env.isNight) this.finishRest(false);
    else if (this.sleepT < 0 || this.sleepT >= 1) this.sleepT = 0; // already dozing off: ignore
  }

  /** The night passes at the darkest point of the fade, so dawn is never seen arriving. */
  private updateSleep(dt: number): void {
    if (this.sleepT < 0) return;
    const before = this.sleepT;
    this.sleepT += dt;
    if (before < 1 && this.sleepT >= 1) this.finishRest(true);
    if (this.sleepT >= 2) this.sleepT = -1;
  }

  private finishRest(night: boolean): void {
    const hours = night ? ((24 - this.env.hour + 6) % 24 || 24) : 1;
    this.survival.rest(hours);
    this.advanceHours(hours);
    this.bus.emit('player:rested', { hours });
    this.bus.emit('toast', { text: night ? `You sleep until dawn (${Math.round(hours)} h).` : 'You rest for an hour.', kind: 'good' });
    void this.save();
  }

  private advanceHours(hours: number): void {
    const target = this.env.hour + hours;
    if (target >= 24) this.env.day += Math.floor(target / 24);
    this.env.setHour(target % 24, this.player.pos);
    this.clock += hours * (DAY_LENGTH_MINUTES * 60 / 24);
  }

  private creekDrinkAt(x: number, z: number): Interaction | null {
    if (this.world.creekDist(x, z) >= 6.5 || this.world.height(x, z) >= this.world.creekWaterLevel(x, z) + 1.2) return null;
    return { label: 'Drink fresh water', kind: 'drink', run: () => { this.survival.drink(25); this.bus.emit('water:drunk', {}); this.bus.emit('toast', { text: 'Cool, fresh creek water.', kind: 'good' }); } };
  }

  private computeInteraction(): Interaction | null {
    const p = this.player.pos;
    if (this.structures.placing) return null;
    const f = this.cam.forward();
    const s = this.structures.nearestUsable(p.x, p.z);
    if (s && s.type === 'leanto') return { label: this.env.isNight ? 'Sleep until dawn' : 'Rest (1 hour)', kind: 'use', run: () => this.rest() };
    const reach = this.cam.isFirstPerson ? 2.2 : 2.6;
    const creekDrink = this.creekDrinkAt(p.x, p.z);
    const node = this.resources.nearest(p.x, p.z, f.x, f.z, reach);
    if (node) {
      return {
        secondary: creekDrink ?? undefined,
        label: `Pick up ${ITEMS[node.kind as ItemId].name.toLowerCase()}`, kind: 'pickup', run: () => {
          if (!this.resources.isAvailable(node.id)) return;
          const item = node.kind as ItemId;
          if (this.inventory.count(item) >= 50) { this.bus.emit('toast', { text: 'You can\'t carry more of that', kind: 'warn' }); return; }
          this.resources.collect(node, this.clock, this.mode.resourceRespawnSec);
          this.inventory.add(item, 1);
          this.stats.collected++;
          this.bus.emit('resource:collected', { kind: node.kind, id: node.id });
        },
      };
    }
    if (creekDrink) return creekDrink;
    if (s && s.type === 'campfire') return { label: 'Sit by the fire', kind: 'use', run: () => { this.survival.rest(0.25); this.advanceHours(0.25); this.bus.emit('toast', { text: 'You warm up by the fire.', kind: 'good' }); } };
    if (this.world.height(p.x, p.z) < 0.15 && !this.player.swimming) {
      return { label: 'Drink sea water', kind: 'info', run: () => this.bus.emit('toast', { text: 'Salt water would only make you thirstier. Find fresh water.', kind: 'warn' }) };
    }
    return null;
  }

  private handleDowned(): void {
    let penalty = 'none';
    if (this.mode.deathPenalty === 'lose-half-resources') {
      for (const [id, n] of this.inventory.entries()) if (!ITEMS[id].placeable) this.inventory.remove(id, Math.ceil(n / 2));
      penalty = 'You lost half your gathered resources.';
    }
    const shelter = this.structures.shelterNear();
    if (shelter) this.player.spawn(shelter.x, shelter.z, shelter.rot + Math.PI);
    else this.player.spawn(SPAWN.x, SPAWN.z, SPAWN.yaw);
    this.survival.revive();
    this.advanceHours(6);
    this.bus.emit('player:died', { penalty });
    this.bus.emit('toast', { text: `You collapsed and woke hours later${shelter ? ' in your shelter' : ' at the crash camp'}. ${penalty === 'none' ? '' : penalty}`, kind: 'warn' });
    void this.save();
  }

  // ---------- save / load ----------

  snapshot(): SaveData {
    const at = toWorld(this.player.pos.x, this.player.pos.z); // saves hold world coordinates (v2)
    return {
      version: SAVE_VERSION,
      savedAt: Date.now(),
      mode: this.mode.id,
      clock: this.clock,
      day: this.env.day,
      hour: this.env.hour,
      player: { x: at.x, y: this.player.pos.y, z: at.z, yaw: this.player.yaw, camYaw: this.cam.yaw, camPitch: this.cam.pitch, view: this.cam.view, stamina: this.player.stamina },
      survival: this.survival.toJSON(),
      inventory: this.inventory.toJSON(),
      resources: this.resources.toJSON(),
      structures: this.structures.toJSON().map((st) => ({ ...st, ...toWorld(st.x, st.z) })),
      stats: { ...this.stats },
      journal: this.journal.toJSON(),
      story: this.story.toJSON(),
      explored: this.explored.toJSON(),
    };
  }

  async save(): Promise<boolean> {
    if (!this.running) return false;
    const where = await this.saves.save(this.snapshot());
    this.bus.emit('save:done', { ok: where !== 'none', where });
    return where !== 'none';
  }

  async applySave(save: SaveData): Promise<void> {
    const d = migrate(save);
    this.sleepT = -1;
    this.cam.endWake();
    const at = toLocal(d.player.x, d.player.z); // back to the game's own frame
    this.mode = MODES[d.mode] || MODES.realistic;
    this.clock = d.clock || 0;
    this.env.day = d.day || 1;
    this.stats = Object.assign({ collected: 0, crafted: 0, built: 0 }, d.stats);
    this.inventory.load(d.inventory);
    this.resources.load(d.resources);
    this.structures.load(d.structures?.map((st) => ({ ...st, ...toLocal(st.x, st.z) })));
    this.survival.load(d.survival);
    this.journal.load(d.journal);
    this.story.load(d.story);
    this.explored.load(d.explored);
    // bring in the sectors around the saved position before standing there (the title screen covers the work)
    await this.world.settle(at.x, at.z);
    this.streamQueue.drain();
    const b = this.world.playBounds();
    const x = Math.min(b.maxX, Math.max(b.minX, at.x)), z = Math.min(b.maxZ, Math.max(b.minZ, at.z));
    this.player.spawn(x, z, d.player.yaw || 0);
    this.player.stamina = d.player.stamina ?? 100;
    this.cam.yaw = d.player.camYaw ?? this.player.yaw;
    this.cam.pitch = d.player.camPitch ?? -0.12;
    this.cam.setView(d.player.view === 'first' ? 'first' : 'third');
    this.env.setHour(d.hour ?? 8.5, this.player.pos);
  }

  setView(v: View): void {
    this.cam.setView(v);
    if (this.settings.view !== v) { this.settings.view = v; saveSettings(this.settings); }
    this.bus.emit('view:changed', { view: v });
  }

  // ---------- loop ----------

  loop = (): void => {
    requestAnimationFrame(this.loop);
    const now = performance.now();
    const rawDt = (now - this.last) / 1000;
    this.last = now;
    const dt = Math.min(0.05, rawDt);
    this.frameMs = this.frameMs * 0.9 + rawDt * 1000 * 0.1;
    this.fps = 1000 / Math.max(1, this.frameMs);
    this.time += dt;
    if (this.prologue) {
      this.prologue.update(dt, this.camera);
      this.env.setHour(23.3, this.camera.position);
      if (this.prologue.done) this.endPrologue();
    } else if (this.running && !this.paused) this.step(dt);
    else this.idleCamera(dt);
    // before drawing: a new pixel ratio clears the canvas, so changing it afterwards would show one empty frame
    if (this.running && !this.paused) this.adapt(rawDt);
    this.render(dt);
  };

  private step(dt: number): void {
    const inp = this.input;
    this.clock += dt;
    this.updateSleep(dt);
    if (inp.consume('view')) this.setView(this.cam.toggle());
    const look = inp.takeLook();
    if (look.x || look.y || inp.move.x || inp.move.y) this.cam.endWake(); // any touch hands over control at once
    this.cam.applyLook(look.x, look.y, inp.takeZoom());

    if (this.structures.placing) {
      if (inp.consume('rotate')) this.structures.ghostRot += Math.PI / 4;
      if (inp.consume('place') || inp.consume('interact')) this.placeStructure();
      if (inp.consume('cancel')) this.structures.cancelPlacement();
    }

    this.player.update(dt, inp, this.cam.yaw, this.cam.view === 'first', this.mode);
    if (this.structures.placing) this.structures.updatePlacement(this.player.pos.x, this.player.pos.z, this.cam.yaw);

    this.interaction = this.computeInteraction();
    if (inp.consume('interact') && this.interaction) this.interaction.run();
    if (inp.consume('interact2') && this.interaction?.secondary) this.interaction.secondary.run();
    inp.consume('rotate'); inp.consume('place'); inp.consume('cancel');

    const nearFire = this.structures.nearCampfire(this.player.pos.x, this.player.pos.z, 4);
    this.survival.update(dt, this.mode, { sprinting: inp.sprinting && this.player.speed > 4.5, nearFire, swimming: this.player.swimming });
    if (this.survival.downed) this.handleDowned();
    this.story.update({ thirst: this.survival.thirst, day: this.env.day, hour: this.env.hour, hasShelter: this.structures.count('leanto') > 0, mode: this.mode.id, printsDist: () => this.footprints.distance(this.player.pos.x, this.player.pos.z) });

    this.explored.reveal(this.player.pos.x, this.player.pos.z, this.mode.mapReveal);
    this.world.update(this.player.pos.x, this.player.pos.z);
    this.streamQueue.run(4);
    this.resources.update(this.clock, this.player.pos.x, this.player.pos.z);
    this.env.update(dt, this.player.pos);

    this.autosaveTimer += dt;
    if (this.autosaveTimer > 30) { this.autosaveTimer = 0; void this.save(); }
    const p = this.player.pos;
    const inland = shoreZ(p.x) - p.z;
    const canopy = Math.min(1, Math.max(0, (inland - 70) / 90));
    const eyes = EXPOSURE * (1 + (NIGHT_EYES - 1) * canopy * (1 - this.env.daylight));
    this.renderer.toneMappingExposure += (eyes - this.renderer.toneMappingExposure) * (1 - Math.exp(-dt * 1.5));
    this.audio.update(this.time, {
      shoreDist: Math.abs(inland),
      underwater: this.cam.underwater.active,
      altitude: p.y,
      nearFire,
      daylight: this.env.daylight,
      canopy,
      creekDist: this.world.creekDist(p.x, p.z),
    });
    this.footsteps();
  }

  /** Footsteps by surface (or swim strokes), timed by distance walked so they match the stride. */
  private footsteps(): void {
    const p = this.player.pos, pl = this.player;
    const moved = Math.hypot(p.x - this.lastStepX, p.z - this.lastStepZ);
    this.lastStepX = p.x; this.lastStepZ = p.z;
    if (moved > 5) { this.stepDist = 0; return; } // teleport or respawn, not a step
    if (!(pl.grounded || pl.swimming) || pl.speed < 0.5) return;
    this.stepDist += moved;
    const stride = pl.swimming ? 2.2 : pl.speed > 4.5 ? 1.7 : pl.crouching ? 0.9 : 1.3;
    if (this.stepDist < stride) return;
    this.stepDist = 0;
    let surface: Surface;
    if (pl.swimming || this.player.waterLevelAt(p.x, p.z) > this.world.height(p.x, p.z) + 0.05) surface = 'water';
    else {
      surfaceAt(this.world, p.x, p.z, this.stepColor, this.stepBlend);
      const [sand, soil, rock] = this.stepBlend;
      surface = rock > sand && rock > soil ? 'rock' : sand >= soil ? 'sand' : 'soil';
    }
    this.audio.footstep(surface, pl.crouching ? 0.3 : Math.min(1, 0.4 + pl.speed / 9));
  }

  /** Behind the title menu: slow drift so the island is alive. */
  private idleCamera(dt: number): void {
    if (!this.running) {
      this.cam.yaw += dt * 0.03;
    }
  }

  private render(dt: number): void {
    const water = this.player.waterLevelAt(this.player.pos.x, this.player.pos.z);
    if (!this.prologue) this.cam.update(dt, this.player, Math.max(0, water)); // the storm shot holds its own camera
    const viewDist = PRESETS[this.quality].viewDistance;
    this.vegetation.update(this.player.pos, this.camera.position, viewDist, this.time);
    this.terrain.cull(this.camera.position, viewDist);
    this.structures.update(this.time, this.env.daylight);
    this.smoke.update(this.time, this.env.daylight, this.env.fog.color);
    this.ocean.update(this.time, this.camera.position, this.env.lighting);
    if (this.cam.underwater.active) {
      this.baseFogColor.copy(this.env.fog.color);
      const d = this.env.fog.density;
      this.env.fog.color.setRGB(0.05, 0.32, 0.36).multiplyScalar(0.3 + 0.7 * this.env.daylight);
      this.env.fog.density = 0.06;
      this.renderer.render(this.scene, this.camera);
      this.env.fog.color.copy(this.baseFogColor);
      this.env.fog.density = d;
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }
}
