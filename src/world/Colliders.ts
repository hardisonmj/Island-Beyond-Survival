// Static collision for the open world: vertical cylinders (tree trunks, rocks, poles) in a
// spatial hash. Terrain collision is the heightfield. Kept deliberately simple and fast for phones;
// Rapier (Phase 4) takes over for structures that need real rigid bodies.

export interface Cylinder { x: number; z: number; r: number; y0: number; y1: number; tag: string; id: number }

export class Colliders {
  private cell = 8;
  private map = new Map<number, Cylinder[]>();
  private nextId = 1;
  private byTag = new Map<string, Cylinder[]>();

  private key(ix: number, iz: number): number { return (ix + 4096) * 8192 + (iz + 4096); }

  add(c: Omit<Cylinder, 'id'>): Cylinder {
    const cyl: Cylinder = { ...c, id: this.nextId++ };
    const x0 = Math.floor((c.x - c.r) / this.cell), x1 = Math.floor((c.x + c.r) / this.cell);
    const z0 = Math.floor((c.z - c.r) / this.cell), z1 = Math.floor((c.z + c.r) / this.cell);
    for (let ix = x0; ix <= x1; ix++) for (let iz = z0; iz <= z1; iz++) {
      const k = this.key(ix, iz);
      let arr = this.map.get(k);
      if (!arr) this.map.set(k, (arr = []));
      arr.push(cyl);
    }
    let t = this.byTag.get(c.tag);
    if (!t) this.byTag.set(c.tag, (t = []));
    t.push(cyl);
    return cyl;
  }

  removeTag(tag: string): void {
    const list = this.byTag.get(tag);
    if (!list) return;
    const ids = new Set(list.map((c) => c.id));
    for (const [k, arr] of this.map) {
      const f = arr.filter((c) => !ids.has(c.id));
      if (f.length) this.map.set(k, f); else this.map.delete(k);
    }
    this.byTag.delete(tag);
  }

  query(x: number, z: number, radius: number, out: Cylinder[] = []): Cylinder[] {
    out.length = 0;
    const seen = new Set<number>();
    const x0 = Math.floor((x - radius) / this.cell), x1 = Math.floor((x + radius) / this.cell);
    const z0 = Math.floor((z - radius) / this.cell), z1 = Math.floor((z + radius) / this.cell);
    for (let ix = x0; ix <= x1; ix++) for (let iz = z0; iz <= z1; iz++) {
      const arr = this.map.get(this.key(ix, iz));
      if (!arr) continue;
      for (const c of arr) if (!seen.has(c.id)) { seen.add(c.id); out.push(c); }
    }
    return out;
  }

  /** Push a circle (player) out of any overlapping cylinders at height y..y+h. */
  resolve(pos: { x: number; z: number }, radius: number, y: number, h: number): boolean {
    let hit = false;
    const near = this.query(pos.x, pos.z, radius + 2);
    for (const c of near) {
      if (y > c.y1 || y + h < c.y0) continue;
      const dx = pos.x - c.x, dz = pos.z - c.z;
      const d = Math.hypot(dx, dz);
      const min = radius + c.r;
      if (d < min) {
        const nx = d > 1e-4 ? dx / d : 1, nz = d > 1e-4 ? dz / d : 0;
        pos.x = c.x + nx * min;
        pos.z = c.z + nz * min;
        hit = true;
      }
    }
    return hit;
  }

  /** Distance along a 3D segment to the first cylinder hit (for the third-person camera). */
  raycast(ax: number, ay: number, az: number, bx: number, by: number, bz: number, pad = 0.25): number {
    const dx = bx - ax, dz = bz - az, dy = by - ay;
    const len = Math.hypot(dx, dy, dz);
    if (len < 1e-4) return len;
    let best = len;
    const near = this.query((ax + bx) / 2, (az + bz) / 2, len / 2 + 2);
    const L2 = dx * dx + dz * dz;
    for (const c of near) {
      const r = c.r + pad;
      // ray vs circle in XZ
      const fx = ax - c.x, fz = az - c.z;
      const A = L2, B = 2 * (fx * dx + fz * dz), C = fx * fx + fz * fz - r * r;
      if (A < 1e-6) continue;
      const disc = B * B - 4 * A * C;
      if (disc < 0) continue;
      const t = (-B - Math.sqrt(disc)) / (2 * A);
      if (t < 0 || t > 1) continue;
      const y = ay + dy * t;
      if (y < c.y0 || y > c.y1) continue;
      best = Math.min(best, t * len);
    }
    return best;
  }
}
