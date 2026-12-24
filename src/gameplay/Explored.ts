// Which parts of the island the player has been near: one bit per 32 m cell. The map draws only these.
// The grid is fixed in world coordinates and covers the whole planned island (WORLD_DESIGN.md §1), so saves
// keep their meaning as sectors are added. Here, as everywhere in the game, callers use game coordinates.

import { SECTOR } from '../world/WorldData';

export const CELL = 32;
const NX = 200, NZ = 160;
/** Grid corner in game coordinates; cell edges line up with sector edges. */
const X0 = -3200 - SECTOR.worldOrigin.x, Z0 = -2520 - SECTOR.worldOrigin.z;

export class Explored {
  private bits = new Uint8Array((NX * NZ) / 8);
  private last = { x: Infinity, z: Infinity, r: 0 };

  private index(x: number, z: number): number {
    const cx = Math.floor((x - X0) / CELL), cz = Math.floor((z - Z0) / CELL);
    return cx < 0 || cz < 0 || cx >= NX || cz >= NZ ? -1 : cz * NX + cx;
  }

  has(x: number, z: number): boolean {
    const i = this.index(x, z);
    return i >= 0 && (this.bits[i >> 3] & (1 << (i & 7))) !== 0;
  }

  /** Marks every cell whose centre is within `r` metres. Cheap to call each frame: it only works after 8 m of movement. */
  reveal(x: number, z: number, r: number): void {
    if (r === this.last.r && Math.hypot(x - this.last.x, z - this.last.z) < 8) return;
    this.last = { x, z, r };
    const mid = (v: number, o: number) => (Math.floor((v - o) / CELL) + 0.5) * CELL + o;
    for (let cz = mid(z - r, Z0); cz <= z + r; cz += CELL) {
      for (let cx = mid(x - r, X0); cx <= x + r; cx += CELL) {
        const i = Math.hypot(cx - x, cz - z) <= r ? this.index(cx, cz) : -1;
        if (i >= 0) this.bits[i >> 3] |= 1 << (i & 7);
      }
    }
  }

  count(): number { let n = 0; for (let b of this.bits) for (; b; b &= b - 1) n++; return n; }

  toJSON(): string { return btoa(String.fromCharCode(...this.bits)); }

  /** Anything missing or unreadable (a save from before the map) starts blank. */
  load(saved?: string): void {
    this.bits.fill(0);
    this.last.x = Infinity;
    try { if (saved) this.bits.set(Uint8Array.from(atob(saved), (c) => c.charCodeAt(0)).subarray(0, this.bits.length)); } catch { /* start blank */ }
  }
}
