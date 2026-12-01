// One player controller for BOTH perspectives (directive §1A). The camera only decides where
// you look from; movement, physics, stamina and state live here and never change with the view.

import * as THREE from 'three';
import { World } from '../world/World';
import { Colliders } from '../world/Colliders';
import { SECTOR } from '../world/WorldData';
import { CharacterModel } from './CharacterModel';
import type { Input } from '../input/Input';
import type { ModeConfig } from '../config/GameModes';
import { clamp } from '../util/noise';

export const PLAYER = {
  radius: 0.35,
  height: 1.75,
  eye: 1.62,
  eyeCrouch: 1.05,
  walk: 3.6,
  run: 6.4,
  crouchSpeed: 1.7,
  swim: 2.0,
  swimFast: 3.0,
  gravity: 22,
  jumpSpeed: 7.0,
  swimDepth: 1.25, // water deeper than this and you swim
  maxClimbSlope: 1.05, // rise/run you can walk up (~46°)
};

export class PlayerController {
  readonly pos = new THREE.Vector3();
  readonly vel = new THREE.Vector3();
  /** Facing of the body (radians, 0 = north/-Z). */
  yaw = 0;
  grounded = true;
  swimming = false;
  crouching = false;
  stamina = 100;
  private exhausted = false;
  private airStartY = 0;
  private wasGrounded = true;
  readonly model = new CharacterModel();
  /** Set by gameplay: called with fall damage to apply. */
  onFall: (metres: number) => void = () => {};
  onBoundary: () => void = () => {};
  private boundaryCooldown = 0;
  speed = 0;

  constructor(private world: World, private colliders: Colliders) {}

  spawn(x: number, z: number, yaw: number): void {
    this.pos.set(x, this.world.height(x, z), z);
    this.vel.set(0, 0, 0);
    this.yaw = yaw;
    this.grounded = true;
    this.airStartY = this.pos.y;
  }

  /** Water surface at the player's position, or -Infinity if dry. */
  waterLevelAt(x: number, z: number): number {
    const ground = this.world.height(x, z);
    let level = -Infinity;
    if (ground < 0) level = 0;
    if (this.world.creekDist(x, z) < 5) level = Math.max(level, this.world.creekWaterLevel(x, z));
    return level;
  }

  update(dt: number, input: Input, camYaw: number, faceCamera: boolean, mode: ModeConfig): void {
    const ground = this.world.height(this.pos.x, this.pos.z);
    const water = this.waterLevelAt(this.pos.x, this.pos.z);
    const depth = water - ground;
    this.swimming = depth > PLAYER.swimDepth && this.pos.y < water - 0.4 + 0.5;
    this.crouching = input.crouch && !this.swimming;

    // desired direction from stick/keys, relative to the camera
    let mx = input.move.x, my = input.move.y;
    const mag = Math.min(1, Math.hypot(mx, my));
    if (mag > 1e-3) { mx /= Math.max(1, Math.hypot(mx, my)); my /= Math.max(1, Math.hypot(mx, my)); }
    const sin = Math.sin(camYaw), cos = Math.cos(camYaw);
    const dirX = mx * cos - my * sin;
    const dirZ = -mx * sin - my * cos;

    // stamina
    const wantsSprint = input.sprinting && mag > 0.3 && !this.crouching;
    if (this.stamina <= 0) this.exhausted = true;
    if (this.exhausted && this.stamina > 25) this.exhausted = false;
    const sprinting = wantsSprint && !this.exhausted;
    if (sprinting) this.stamina = Math.max(0, this.stamina - mode.staminaDrainPerSec * dt);
    else this.stamina = Math.min(100, this.stamina + mode.staminaRegenPerSec * dt * (this.grounded || this.swimming ? 1 : 0.3));

    let target = this.swimming ? (sprinting ? PLAYER.swimFast : PLAYER.swim) : this.crouching ? PLAYER.crouchSpeed : sprinting ? PLAYER.run : PLAYER.walk;
    target *= mag;
    const accel = this.grounded || this.swimming ? 14 : 3;
    const k = 1 - Math.exp(-accel * dt);
    this.vel.x += (dirX * target - this.vel.x) * k;
    this.vel.z += (dirZ * target - this.vel.z) * k;

    // facing
    if (faceCamera) this.yaw = camYaw;
    else if (mag > 0.1) {
      const want = Math.atan2(-dirX, -dirZ);
      let d = want - this.yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.yaw += d * (1 - Math.exp(-12 * dt));
    }

    // vertical
    if (this.swimming) {
      const floatY = water - PLAYER.swimDepth + 0.15;
      this.vel.y += (floatY - this.pos.y) * 6 * dt - this.vel.y * 3 * dt;
      if (input.consume('jump')) this.vel.y = 2.5; // kick up at the surface (dive is Phase 6)
      this.airStartY = this.pos.y;
    } else {
      this.vel.y -= PLAYER.gravity * dt;
      if (this.grounded && input.consume('jump') && this.stamina > 5) {
        this.vel.y = PLAYER.jumpSpeed;
        this.grounded = false;
        this.stamina -= 6;
      }
    }
    input.consume('jump'); // never buffer a jump for later

    // horizontal move with slope limit (no walking up cliffs)
    const ox = this.pos.x, oz = this.pos.z;
    const nx = ox + this.vel.x * dt, nz = oz + this.vel.z * dt;
    const step = Math.hypot(nx - ox, nz - oz);
    // measured from where your feet are (swimming or jumping counts), so you can't swim up a cliff face
    const feet = Math.max(this.pos.y, ground);
    const rise = this.world.height(nx, nz) - feet;
    if (step > 1e-4 && rise > 0.02 && rise / step > PLAYER.maxClimbSlope) {
      // try sliding along the contour
      const tx = this.world.height(nx, oz) - feet, tz = this.world.height(ox, nz) - feet;
      if (tx / Math.max(Math.abs(nx - ox), 1e-4) <= PLAYER.maxClimbSlope) this.pos.x = nx;
      else if (tz / Math.max(Math.abs(nz - oz), 1e-4) <= PLAYER.maxClimbSlope) this.pos.z = nz;
      this.vel.x *= 0.3; this.vel.z *= 0.3;
    } else {
      this.pos.x = nx; this.pos.z = nz;
    }
    this.colliders.resolve(this.pos, PLAYER.radius, this.pos.y, PLAYER.height);

    // play-area bounds (rest of the island opens in Phase 2)
    const b = SECTOR.playBounds;
    const cx = clamp(this.pos.x, b.minX, b.maxX), cz = clamp(this.pos.z, b.minZ, b.maxZ);
    this.boundaryCooldown -= dt;
    if ((cx !== this.pos.x || cz !== this.pos.z) && this.boundaryCooldown <= 0) { this.onBoundary(); this.boundaryCooldown = 6; }
    this.pos.x = cx; this.pos.z = cz;

    this.pos.y += this.vel.y * dt;
    const g2 = this.world.height(this.pos.x, this.pos.z);
    if (this.pos.y <= g2) {
      this.pos.y = g2;
      if (this.vel.y < 0) this.vel.y = 0;
      this.grounded = true;
    } else if (!this.swimming) {
      // stick to the ground walking downhill instead of hopping
      if (this.grounded && this.vel.y <= 0 && this.pos.y - g2 < 0.6) { this.pos.y = g2; this.vel.y = 0; }
      else this.grounded = false;
    } else this.grounded = false;

    // fall damage on landing
    if (!this.grounded && this.wasGrounded) this.airStartY = this.pos.y;
    if (!this.grounded) this.airStartY = Math.max(this.airStartY, this.pos.y);
    if (this.grounded && !this.wasGrounded) {
      const fell = this.airStartY - this.pos.y;
      if (fell > mode.fallDamageHeight) this.onFall(fell);
    }
    this.wasGrounded = this.grounded || this.swimming;

    this.speed = Math.hypot(this.vel.x, this.vel.z);
    this.model.root.position.copy(this.pos);
    if (this.swimming) this.model.root.position.y = water - 0.3;
    this.model.root.rotation.y = this.yaw;
    this.model.update({ speed: this.speed, grounded: this.grounded, swimming: this.swimming, crouching: this.crouching, vy: this.vel.y, dt });
  }

  eyeHeight(): number { return this.swimming ? 1.45 : this.crouching ? PLAYER.eyeCrouch : PLAYER.eye; }
}
