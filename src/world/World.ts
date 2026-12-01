// The one place the rest of the game asks "what is the ground like here?".
// Today it holds the Wreck Coast sector; MIC-99 adds more sectors behind this same interface,
// so terrain, collision, plants, resources, the ocean and the player never need to know how many exist.

import { Heightfield, bakeGrids, type BakedGrids, type TerrainInfo } from './Heightfield';

export interface BakeInfo { by: 'worker' | 'main'; ms: number }

function bakeInWorker(): Promise<BakedGrids> {
  return new Promise((resolve, reject) => {
    const w = new Worker(new URL('./BakeWorker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (e: MessageEvent<BakedGrids>) => { resolve(e.data); w.terminate(); };
    w.onerror = (e) => { reject(new Error(e.message || 'bake worker failed')); w.terminate(); };
    w.postMessage(0);
  });
}

export class World {
  readonly bake: BakeInfo;
  private readonly sectors: Heightfield[];

  private constructor(sectors: Heightfield[], bake: BakeInfo) {
    this.sectors = sectors;
    this.bake = bake;
  }

  /** Bakes the terrain grids in a Web Worker (falls back to this thread where workers are unavailable). */
  static async load(): Promise<World> {
    const t0 = performance.now();
    let baked: BakedGrids | null = null;
    let by: BakeInfo['by'] = 'main';
    try {
      baked = await bakeInWorker();
      by = 'worker';
    } catch (e) {
      console.warn('Terrain bake worker unavailable; baking on the main thread.', e);
    }
    return new World([new Heightfield(baked ?? bakeGrids())], { by, ms: Math.round(performance.now() - t0) });
  }

  /** Grid size of the sector the player starts in (the ocean depth texture is sampled from it). */
  get n(): number { return this.sectors[0].n; }

  private at(_x: number, _z: number): Heightfield { return this.sectors[0]; } // one sector for now

  height(x: number, z: number): number { return this.at(x, z).height(x, z); }
  creekDist(x: number, z: number): number { return this.at(x, z).creekDist(x, z); }
  normalSlope(x: number, z: number): number { return this.at(x, z).normalSlope(x, z); }
  info(x: number, z: number): TerrainInfo { return this.at(x, z).info(x, z); }
  creekWaterLevel(x: number, z: number): number { return this.at(x, z).creekWaterLevel(x, z); }
}
