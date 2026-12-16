// The player's body. A rigged castaway (Quaternius Universal Base Characters, CC0) driven by clips from the
// Universal Animation Library (CC0): idle, walk, jog, sprint, crouch, jump, swim, pick-up, interact.
// The interface the controller uses is unchanged: `root` and `update(AnimInput)`. Until the GLB has loaded
// (or if it fails to), the procedural fallback is shown. Asset provenance: docs/ASSET_INVENTORY.md (CHAR-001).

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import bodyUrl from '../assets/character/castaway.glb?url';
import clipsUrl from '../assets/character/castaway_anims.glb?url';
import { ProceduralCharacter, type AnimInput } from './ProceduralCharacter';

export type { AnimInput };

const HEIGHT = 1.75; // metres, matches PLAYER.height
const FADE = 0.22;   // seconds to cross-fade between clips

/** Metres per second each locomotion clip covers at timeScale 1 (measured from the library's root-motion files). */
const NATURAL = { Walk_Loop: 0.97, Jog_Fwd_Loop: 5.36, Sprint_Loop: 8.25, Crouch_Fwd_Loop: 0.75, Swim_Fwd_Loop: 2.18 } as const;
const ONCE = new Set(['Jump_Start', 'Jump_Land', 'Interact', 'Fixing_Kneeling']);

export type OneShot = 'pickup' | 'interact';

/** The rigged body and its clips. `holder` stands `model` 1.75 m tall on the ground, facing the game's forward. */
export interface Castaway { model: THREE.Object3D; clips: THREE.AnimationClip[]; holder: THREE.Group }

let castaway: Promise<Castaway> | null = null;
/** Parsed once: the player wears `model` itself; the ?qa test survivor clones `holder` (shared geometry and textures). */
export function loadCastaway(): Promise<Castaway> {
  return (castaway ??= (async () => {
    const loader = new GLTFLoader();
    const [body, clips] = await Promise.all([loader.loadAsync(bodyUrl), loader.loadAsync(clipsUrl)]);
    const model = body.scene;
    model.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.castShadow = true;
      // the pack's hair texture is neutral grey so each game can pick a colour: dark brown for the castaway (hair and eyebrows)
      const mat = m.material as THREE.MeshStandardMaterial;
      if (mat.name === 'MI_Hair_1') mat.color.set(0x4a3626);
      m.frustumCulled = false; // the skeleton moves the mesh far from its bind-pose bounds; it is always near the camera anyway
    });
    const box = new THREE.Box3().setFromObject(model);
    const holder = new THREE.Group(); // the pack faces +Z, the game's forward is -Z
    holder.rotation.y = Math.PI;
    holder.scale.setScalar(HEIGHT / Math.max(0.01, box.max.y - box.min.y));
    holder.position.y = -box.min.y * holder.scale.y;
    holder.add(model);
    return { model, clips: clips.animations, holder };
  })());
}

export class CharacterModel {
  readonly root = new THREE.Group();
  private fallback = new ProceduralCharacter();
  private mixer: THREE.AnimationMixer | null = null;
  private actions = new Map<string, THREE.AnimationAction>();
  private current: THREE.AnimationAction | null = null;
  private currentName = '';
  private wasAirborne = false;
  private landTimer = 0;
  private oneShotTimer = 0;
  private oneShotName = '';

  constructor() {
    this.root.name = 'player-character';
    this.root.add(this.fallback.root);
    void this.load();
  }

  private async load(): Promise<void> {
    try {
      const { model, clips, holder } = await loadCastaway();
      this.mixer = new THREE.AnimationMixer(model);
      for (const clip of clips) {
        const a = this.mixer.clipAction(clip);
        if (ONCE.has(clip.name)) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; } else a.setLoop(THREE.LoopRepeat, Infinity);
        this.actions.set(clip.name, a);
      }
      this.root.add(holder);
      this.fallback.root.visible = false;
      this.play('Idle_Loop', 1, 0);
    } catch (e) {
      console.warn('Character model failed to load; keeping the fallback body.', e);
    }
  }

  /** Short full-body gesture while standing still (gathering, using something). Ignored while moving, in the air or in water. */
  playOnce(kind: OneShot): void {
    if (!this.mixer) return;
    this.oneShotName = kind === 'pickup' ? 'Fixing_Kneeling' : 'Interact';
    this.oneShotTimer = kind === 'pickup' ? 1.3 : 1.6;
    this.oneShotPending = true;
  }
  private oneShotPending = false;

  private play(name: string, timeScale: number, fade = FADE): void {
    const next = this.actions.get(name);
    if (!next) return;
    if (next === this.current) { next.timeScale = timeScale; return; }
    next.reset().setEffectiveTimeScale(timeScale).setEffectiveWeight(1);
    if (this.current && fade > 0) next.crossFadeFrom(this.current, fade, false); else if (this.current) this.current.stop();
    next.play();
    this.current = next;
    this.currentName = name;
  }

  update(a: AnimInput): void {
    if (!this.mixer) { this.fallback.update(a); return; }
    const air = !a.grounded && !a.swimming;
    if (this.wasAirborne && !air && !a.swimming) this.landTimer = 0.3;
    this.wasAirborne = air;
    this.landTimer = Math.max(0, this.landTimer - a.dt);
    const still = a.grounded && !a.swimming && a.speed < 2.5;
    if (this.oneShotPending) { this.oneShotPending = false; if (!still) this.oneShotTimer = 0; }
    this.oneShotTimer = Math.max(0, this.oneShotTimer - a.dt);
    if (!still) this.oneShotTimer = 0;

    const s = a.speed;
    const cur = this.currentName;
    if (a.swimming) {
      if (s > 0.4) this.play('Swim_Fwd_Loop', clamp(s / NATURAL.Swim_Fwd_Loop, 0.6, 1.5)); else this.play('Swim_Idle_Loop', 1);
    } else if (air) {
      this.play(a.vy > 1 ? 'Jump_Start' : 'Jump_Loop', 1);
    } else if (this.landTimer > 0) {
      this.play('Jump_Land', 1.4);
    } else if (this.oneShotTimer > 0) {
      this.play(this.oneShotName, this.oneShotName === 'Fixing_Kneeling' ? 2.2 : 1);
    } else if (a.crouching) {
      if (s > 0.3) this.play('Crouch_Fwd_Loop', clamp(s / NATURAL.Crouch_Fwd_Loop, 0.7, 1.7)); else this.play('Crouch_Idle_Loop', 1);
    } else {
      // speed bands with a little hysteresis so the clip does not flicker around a threshold
      const h = (name: string) => (cur === name ? -0.25 : 0.25);
      if (s < 0.25 + (cur === 'Idle_Loop' ? 0.1 : -0.1)) this.play('Idle_Loop', 1);
      else if (s < 2.0 + h('Walk_Loop')) this.play('Walk_Loop', clamp(s / NATURAL.Walk_Loop, 0.5, 1.7));
      else if (s < 5.2 + h('Jog_Fwd_Loop')) this.play('Jog_Fwd_Loop', clamp(s / NATURAL.Jog_Fwd_Loop, 0.55, 1.15));
      else this.play('Sprint_Loop', clamp(s / NATURAL.Sprint_Loop, 0.6, 1.1));
    }
    this.mixer.update(a.dt);
  }

  /** What the body is doing, for tests (`__qa.state().character`). */
  debug(): { kind: 'glb' | 'fallback'; clip: string; timeScale: number } {
    return { kind: this.mixer ? 'glb' : 'fallback', clip: this.currentName, timeScale: this.current ? Math.round(this.current.timeScale * 100) / 100 : 0 };
  }
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
