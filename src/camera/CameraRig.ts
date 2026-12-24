// First- and third-person camera over the SAME player. Switching blends smoothly, never reloads.
// Third person pulls in when trees, rocks, structures or terrain would block the view.

import * as THREE from 'three';
import { World } from '../world/World';
import { Colliders } from '../world/Colliders';
import type { PlayerController } from '../player/PlayerController';
import { clamp, smoothstep } from '../util/noise';

export type View = 'first' | 'third';

const WAKE = 2; // seconds from lying on the sand to standing

export class CameraRig {
  yaw = 0;
  pitch = -0.15;
  view: View = 'third';
  private blend = 1; // 0 first … 1 third
  distance = 4.6;
  private effDist = 4.6;
  readonly underwater = { active: false };
  private fpPos = new THREE.Vector3();
  private tpPos = new THREE.Vector3();
  private pivot = new THREE.Vector3();
  private dir = new THREE.Vector3();
  /** Seconds since waking on the beach, or WAKE when up. First person only. */
  private wakeT = WAKE;

  constructor(readonly camera: THREE.PerspectiveCamera, private world: World, private colliders: Colliders) {}

  /** New Game in first person: the eyes start low, looking up, and rise. */
  wake(): void { this.wakeT = this.view === 'first' ? 0 : WAKE; }
  endWake(): void { this.wakeT = WAKE; }

  /** `now` skips the blend (start-up). */
  setView(v: View, now = false): void { this.view = v; if (now) this.blend = v === 'third' ? 1 : 0; }
  toggle(): View { this.view = this.view === 'first' ? 'third' : 'first'; return this.view; }
  get isFirstPerson(): boolean { return this.blend < 0.5; }

  applyLook(dx: number, dy: number, zoom: number): void {
    const rad = 0.0022;
    this.yaw -= dx * rad;
    this.pitch -= dy * rad;
    const lim = this.view === 'first' ? [-1.45, 1.45] : [-1.15, 0.85];
    this.pitch = clamp(this.pitch, lim[0], lim[1]);
    if (zoom) {
      if (this.view === 'third') {
        this.distance = clamp(this.distance + zoom * 0.45, 1.8, 9);
        if (this.distance <= 1.8 && zoom < 0) { /* stay */ }
      }
    }
  }

  update(dt: number, player: PlayerController, waterLevel: number): void {
    const target = this.view === 'third' ? 1 : 0;
    this.blend += (target - this.blend) * (1 - Math.exp(-dt * 9));
    if (Math.abs(this.blend - target) < 0.002) this.blend = target;

    this.dir.set(-Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch));

    this.wakeT = Math.min(WAKE, this.wakeT + dt);
    const down = 1 - smoothstep(0, WAKE, this.wakeT); // 1 lying down … 0 standing
    if (down > 0) { this.dir.y += 0.35 * down; this.dir.normalize(); }
    const eye = player.eyeHeight() - 1.3 * down;
    this.fpPos.set(player.pos.x, player.pos.y + eye, player.pos.z);
    this.fpPos.x += -Math.sin(this.yaw) * 0.12;
    this.fpPos.z += -Math.cos(this.yaw) * 0.12;

    // third person: orbit a point above the shoulders, slightly to the right
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    this.pivot.set(player.pos.x, player.pos.y + Math.min(eye, 1.5) - 0.05, player.pos.z).addScaledVector(right, 0.35);
    const want = this.distance;
    let free = want;
    // terrain: march along the boom
    const steps = 16;
    for (let i = 1; i <= steps; i++) {
      const t = (i / steps) * want;
      const x = this.pivot.x - this.dir.x * t, y = this.pivot.y - this.dir.y * t, z = this.pivot.z - this.dir.z * t;
      if (y < this.world.height(x, z) + 0.35) { free = Math.max(0.6, t - want / steps); break; }
    }
    // trees, rocks, structures
    const end = this.pivot.clone().addScaledVector(this.dir, -want);
    free = Math.min(free, this.colliders.raycast(this.pivot.x, this.pivot.y, this.pivot.z, end.x, end.y, end.z) - 0.2);
    free = Math.max(0.6, free);
    const rate = free < this.effDist ? 25 : 3.5; // snap in fast, ease back out
    this.effDist += (free - this.effDist) * (1 - Math.exp(-dt * rate));
    this.tpPos.copy(this.pivot).addScaledVector(this.dir, -this.effDist);
    this.tpPos.y = Math.max(this.tpPos.y, this.world.height(this.tpPos.x, this.tpPos.z) + 0.3);

    const b = this.blend * this.blend * (3 - 2 * this.blend);
    this.camera.position.lerpVectors(this.fpPos, this.tpPos, b);
    const look = this.camera.position.clone().add(this.dir);
    this.camera.lookAt(look);
    this.underwater.active = this.camera.position.y < waterLevel - 0.05;

    // hide the body when the camera is inside it (first person or boom fully collapsed)
    player.model.root.visible = this.blend > 0.35 && this.effDist > 0.9;
  }

  /** Horizontal forward of the camera (for interaction targeting). */
  forward(): { x: number; z: number } { return { x: -Math.sin(this.yaw), z: -Math.cos(this.yaw) }; }
}
