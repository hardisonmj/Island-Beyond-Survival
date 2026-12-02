// The one place the rest of the game asks "what is the ground like here?".
// The island is streamed as 1024 m sectors (MIC-99). World keeps the baked grid of every loaded sector,
// answers queries in game coordinates by picking the sector under the point, and loads or releases
// sectors as the player approaches or leaves (SectorManager, below). Terrain, collision, plants,
// resources, the ocean and the player never need to know how many sectors exist.

import { Heightfield, bakeGrids, type BakedGrids, type SectorShape } from './Heightfield';
import { SHAPES } from './Sectors';
import { SECTOR, SECTORS, STREAM, type SectorDef } from './WorldData';

export interface BakeInfo { by: 'worker' | 'main'; ms: number }

function bakeInWorker(id: string): Promise<BakedGrids> {
  return new Promise((resolve, reject) => {
    const w = new Worker(new URL('./BakeWorker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (e: MessageEvent<BakedGrids & { id: string }>) => { resolve({ heights: e.data.heights, creekD: e.data.creekD }); w.terminate(); };
    w.onerror = (e) => { reject(new Error(e.message || 'bake worker failed')); w.terminate(); };
    w.postMessage(id);
  });
}

export interface Bounds { minX: number; maxX: number; minZ: number; maxZ: number }
export type SectorListener = (def: SectorDef, hf: Heightfield) => void;

const SIZE = SECTOR.size, HALF = SECTOR.half;

export class World {
  readonly bake: BakeInfo;
  readonly defs = SECTORS;
  private readonly shapes: SectorShape[] = SECTORS.map((d) => SHAPES[d.id]);
  /** Loaded grids, parallel to `defs` (null = not loaded; queries fall back to the authored function). */
  private readonly grids: (Heightfield | null)[] = SECTORS.map(() => null);
  private readonly loading = new Map<string, Promise<void>>();
  private readonly onLoad: SectorListener[] = [];
  private readonly onUnload: ((def: SectorDef) => void)[] = [];
  private readonly ix0: number; private readonly iz0: number;
  private readonly nx: number; private readonly nz: number;
  private readonly cellIdx: number[];
  private readonly bounds: Bounds;

  private constructor(first: { id: string; baked: BakedGrids }, bake: BakeInfo) {
    this.bake = bake;
    this.bounds = {
      minX: Math.min(...SECTORS.map((d) => d.ox + d.playBounds.minX)), maxX: Math.max(...SECTORS.map((d) => d.ox + d.playBounds.maxX)),
      minZ: Math.min(...SECTORS.map((d) => d.oz + d.playBounds.minZ)), maxZ: Math.max(...SECTORS.map((d) => d.oz + d.playBounds.maxZ)),
    };
    const cx = SECTORS.map((d) => Math.round(d.ox / SIZE)), cz = SECTORS.map((d) => Math.round(d.oz / SIZE));
    this.ix0 = Math.min(...cx); this.iz0 = Math.min(...cz);
    this.nx = Math.max(...cx) - this.ix0 + 1; this.nz = Math.max(...cz) - this.iz0 + 1;
    // lookup table cell -> sector index; empty cells use the nearest sector (extended authored shape)
    this.cellIdx = Array.from({ length: this.nx * this.nz }, (_, c) => {
      const gx = c % this.nx + this.ix0, gz = Math.floor(c / this.nx) + this.iz0;
      let best = 0, bd = Infinity;
      SECTORS.forEach((_d, i) => { const d = Math.abs(cx[i] - gx) + Math.abs(cz[i] - gz); if (d < bd) { bd = d; best = i; } });
      return best;
    });
    const i = SECTORS.findIndex((d) => d.id === first.id);
    this.grids[i] = new Heightfield(first.baked, this.shapes[i]);
  }

  /** Bakes the starting sector in a Web Worker (falls back to this thread where workers are unavailable). */
  static async load(startId = 'wreck-coast'): Promise<World> {
    const t0 = performance.now();
    let baked: BakedGrids | null = null;
    let by: BakeInfo['by'] = 'main';
    try {
      baked = await bakeInWorker(startId);
      by = 'worker';
    } catch (e) {
      console.warn('Terrain bake worker unavailable; baking on the main thread.', e);
    }
    return new World({ id: startId, baked: baked ?? bakeGrids(SHAPES[startId]) }, { by, ms: Math.round(performance.now() - t0) });
  }

  // ---- sector lookup ---------------------------------------------------------------------------

  private indexAt(x: number, z: number): number {
    let gx = Math.floor((x + HALF) / SIZE) - this.ix0, gz = Math.floor((z + HALF) / SIZE) - this.iz0;
    gx = gx < 0 ? 0 : gx >= this.nx ? this.nx - 1 : gx;
    gz = gz < 0 ? 0 : gz >= this.nz ? this.nz - 1 : gz;
    return this.cellIdx[gz * this.nx + gx];
  }

  sectorAt(x: number, z: number): SectorDef { return SECTORS[this.indexAt(x, z)]; }
  loadedIds(): string[] { return SECTORS.filter((_d, i) => this.grids[i]).map((d) => d.id); }

  // ---- ground queries (game coordinates) -------------------------------------------------------

  height(x: number, z: number): number {
    const i = this.indexAt(x, z), d = SECTORS[i], g = this.grids[i];
    return g ? g.height(x - d.ox, z - d.oz) : this.shapes[i].height(x - d.ox, z - d.oz);
  }
  creekDist(x: number, z: number): number {
    const i = this.indexAt(x, z), d = SECTORS[i], g = this.grids[i];
    return g ? g.creekDist(x - d.ox, z - d.oz) : this.shapes[i].creek(x - d.ox, z - d.oz).d;
  }
  normalSlope(x: number, z: number): number {
    const e = SECTOR.gridStep;
    const dx = (this.height(x + e, z) - this.height(x - e, z)) / (2 * e);
    const dz = (this.height(x, z + e) - this.height(x, z - e)) / (2 * e);
    return Math.sqrt(dx * dx + dz * dz); // rise over run
  }
  /** Metres inland of the waterline (negative at sea). Drives the biome bands. */
  inland(x: number, z: number): number {
    const i = this.indexAt(x, z), d = SECTORS[i];
    return this.shapes[i].shoreZ(x - d.ox) - (z - d.oz);
  }
  /** 0..1 extra bare rock at a point (tidal rock shelves); 0 almost everywhere. */
  rockness(x: number, z: number): number {
    const i = this.indexAt(x, z), d = SECTORS[i], r = this.shapes[i].rock;
    return r ? r(x - d.ox, z - d.oz) : 0;
  }
  creekWaterLevel(x: number, z: number): number {
    const i = this.indexAt(x, z), d = SECTORS[i];
    return this.shapes[i].creekLevel(x - d.ox, z - d.oz);
  }

  /**
   * Where the player may walk: the union of every sector's walkable area (not only the loaded ones, so a player
   * who appears in a sector that is still loading is never pushed back; the authored shape answers until its grid arrives).
   */
  playBounds(): Bounds { return this.bounds; }

  // ---- SectorManager ---------------------------------------------------------------------------

  /** Called with the sector just loaded, after its grid exists. */
  onSectorLoaded(fn: SectorListener): void { this.onLoad.push(fn); }
  onSectorUnloaded(fn: (def: SectorDef) => void): void { this.onUnload.push(fn); }

  /** Distance in metres from (x, z) to a sector's square (0 inside it). */
  private distanceTo(d: SectorDef, x: number, z: number): number {
    const dx = Math.max(Math.abs(x - d.ox) - HALF, 0), dz = Math.max(Math.abs(z - d.oz) - HALF, 0);
    return Math.hypot(dx, dz);
  }

  /**
   * Keep the sector the player stands in and its near neighbours loaded; release far ones. Loading starts
   * at STREAM.loadDistance and releasing only beyond STREAM.unloadDistance, so walking along a border
   * never makes a sector flicker in and out.
   */
  update(px: number, pz: number): void {
    SECTORS.forEach((d, i) => {
      const dist = this.distanceTo(d, px, pz);
      if (!this.grids[i] && !this.loading.has(d.id) && dist < STREAM.loadDistance) void this.requestLoad(i);
      else if (this.grids[i] && dist > STREAM.unloadDistance) this.release(i);
    });
  }

  private requestLoad(i: number): Promise<void> {
    const d = SECTORS[i];
    const p = (async () => {
      let baked: BakedGrids;
      try { baked = await bakeInWorker(d.id); } catch { baked = bakeGrids(this.shapes[i]); }
      this.loading.delete(d.id);
      const hf = new Heightfield(baked, this.shapes[i]);
      this.grids[i] = hf;
        for (const fn of this.onLoad) fn(d, hf);
    })();
    this.loading.set(d.id, p);
    return p;
  }

  private release(i: number): void {
    this.grids[i] = null;
    for (const fn of this.onUnload) fn(SECTORS[i]);
  }

  /** Start whatever loads (x, z) calls for and wait until the grids are there (Continue into a far sector, QA teleports). */
  async settle(x: number, z: number): Promise<void> {
    this.update(x, z);
    await Promise.all([...this.loading.values()]);
  }
}
