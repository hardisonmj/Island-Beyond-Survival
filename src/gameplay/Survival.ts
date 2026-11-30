// Survival stats (0..100). Rates come from the active game mode.
// Phase 3 adds temperature, wet clothing, injuries, illness and food spoilage on this base.

import type { ModeConfig } from '../config/GameModes';

export interface SurvivalSave { health: number; hunger: number; thirst: number; energy: number }

export class Survival {
  health = 100;
  hunger = 85;
  thirst = 80;
  energy = 90;
  /** true once health hits 0 this frame; gameplay handles the respawn */
  downed = false;

  update(dt: number, mode: ModeConfig, ctx: { sprinting: boolean; nearFire: boolean; swimming: boolean }): void {
    const min = dt / 60;
    const exertion = ctx.sprinting ? 1.8 : ctx.swimming ? 1.5 : 1;
    this.hunger = Math.max(0, this.hunger - mode.hungerPerMin * min * exertion);
    this.thirst = Math.max(0, this.thirst - mode.thirstPerMin * min * exertion);
    this.energy = Math.max(0, this.energy - mode.energyPerMin * min * exertion);
    if (ctx.nearFire) this.energy = Math.min(100, this.energy + 5 * min); // resting by the fire

    let dmg = 0;
    if (this.hunger <= 0) dmg += mode.starvationDamagePerMin;
    if (this.thirst <= 0) dmg += mode.starvationDamagePerMin * 1.3;
    if (this.energy <= 0) dmg += mode.starvationDamagePerMin * 0.3;
    if (dmg > 0) this.damage(dmg * min);
    else if (this.hunger > 50 && this.thirst > 50) this.health = Math.min(100, this.health + mode.healthRegenPerMin * min);
  }

  damage(n: number): void {
    if (this.downed) return;
    this.health = Math.max(0, this.health - n);
    if (this.health <= 0) this.downed = true;
  }

  eat(hunger: number, thirst: number): void {
    this.hunger = Math.min(100, this.hunger + hunger);
    this.thirst = Math.min(100, this.thirst + thirst);
  }

  drink(n: number): void { this.thirst = Math.min(100, this.thirst + n); }

  rest(hours: number): void {
    this.energy = Math.min(100, this.energy + hours * 13);
    // time passes while you rest
    this.hunger = Math.max(0, this.hunger - hours * 1.5);
    this.thirst = Math.max(0, this.thirst - hours * 2);
    this.health = Math.min(100, this.health + hours * 3);
  }

  revive(): void {
    this.downed = false;
    this.health = 60;
    this.hunger = Math.max(this.hunger, 50);
    this.thirst = Math.max(this.thirst, 50);
    this.energy = Math.max(this.energy, 50);
  }

  toJSON(): SurvivalSave { return { health: this.health, hunger: this.hunger, thirst: this.thirst, energy: this.energy }; }

  load(s: SurvivalSave | undefined): void {
    if (!s) return;
    const c = (v: unknown, d: number) => (typeof v === 'number' && isFinite(v) ? Math.max(0, Math.min(100, v)) : d);
    this.health = c(s.health, 100); this.hunger = c(s.hunger, 85); this.thirst = c(s.thirst, 80); this.energy = c(s.energy, 90);
    this.downed = false;
    if (this.health <= 0) this.health = 30;
  }
}
