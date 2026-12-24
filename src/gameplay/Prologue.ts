// Scene 1.1, Thirteen Aboard (C1-13): about fifteen seconds of storm and a roll call before New Game puts you on the beach.
// Owns the timeline only: the picture is world/StormShot, the sound audio/Storm, the words config/Story, the overlay ui/UI.

import type * as THREE from 'three';
import type { ModeId } from '../config/GameModes';
import { PROLOGUE_LINES } from '../config/Story';
import type { StormShot } from '../world/StormShot';
import type { Storm } from '../audio/Storm';

const LINE_EVERY = 2.4, FIRST = 1.2;
const REEF = FIRST + LINE_EVERY * 4, UNDER = REEF + 2.6;
/** Seconds from the first frame to the beach. */
export const PROLOGUE_SECONDS = UNDER + 1.6;

export class Prologue {
  t = 0;
  private fired = new Set<string>();

  /** `steady`: the phone asks for reduced motion, so no lightning, sway or moving rain. */
  constructor(readonly mode: ModeId, private shot: StormShot, private storm: Storm | null, private steady: boolean) {
    storm?.start(mode === 'family');
  }

  get done(): boolean { return this.t >= PROLOGUE_SECONDS; }
  /** The line to show now ('' between lines). */
  get line(): string {
    const lines = PROLOGUE_LINES[this.mode];
    const i = Math.floor((this.t - FIRST) / LINE_EVERY);
    if (i < 0) return '';
    if (i >= lines.length) return this.t < UNDER + 0.6 ? lines[lines.length - 1] : '';
    return lines[i];
  }
  /** 0 clear … 1 black: opens from black, and closes over you as you go under. */
  get dark(): number { return Math.max(1 - this.t / 1.2, Math.min(1, (this.t - UNDER) / 0.8), 0); }

  update(dt: number, camera: THREE.PerspectiveCamera): void {
    this.t += dt;
    const gentle = this.mode === 'family';
    const at = (id: string, when: number, fn: () => void) => { if (this.t >= when && !this.fired.has(id)) { this.fired.add(id); fn(); } };
    const strike = (peak: number, near: number) => { if (!this.steady) this.shot.lightning(gentle ? peak * 0.5 : peak); this.storm?.thunder(gentle ? near * 0.3 : near); };
    at('a', 2.6, () => strike(0.7, 0.35));
    at('b', 7.6, () => strike(0.85, 0.6));
    at('c', REEF - 0.15, () => strike(1, 0.95));
    at('reef', REEF, () => { if (!gentle) this.storm?.crash(); });
    at('under', UNDER, () => this.storm?.plunge());
    this.storm?.update();
    this.shot.update(dt, camera, this.steady);
  }

  dispose(): void { this.shot.dispose(); this.storm?.stop(1.2); }
}
