// Terrain height for the Wreck Coast sector, built from the authored data in WorldData.ts.
// The analytic shape is baked once into a 2 m grid. Rendering, collision, vegetation placement
// and the ocean's depth texture all read the same grid, so they can never disagree.

import { SECTOR, COASTLINE, CREEK, HEADLAND, LAGOON, REEF, FOOTHILLS } from './WorldData';
import { Simplex2D, smoothstep, lerp, clamp } from '../util/noise';

const noise = new Simplex2D(1337);
const noiseB = new Simplex2D(4242);

/** Catmull-Rom shoreline through hand-placed control points: z of the waterline for a given x. */
export function catmullShore(pts: ReadonlyArray<[number, number]>, x: number): number {
  if (x <= pts[0][0]) return pts[0][1];
  for (let i = 0; i < pts.length - 1; i++) {
    const [x1, z1] = pts[i];
    const [x2, z2] = pts[i + 1];
    if (x <= x2) {
      const z0 = pts[Math.max(0, i - 1)][1];
      const z3 = pts[Math.min(pts.length - 1, i + 2)][1];
      const t = (x - x1) / (x2 - x1);
      const t2 = t * t, t3 = t2 * t;
      return 0.5 * (2 * z1 + (-z0 + z2) * t + (2 * z0 - 5 * z1 + 4 * z2 - z3) * t2 + (-z0 + 3 * z1 - 3 * z2 + z3) * t3);
    }
  }
  return pts[pts.length - 1][1];
}

export function shoreZ(x: number): number {
  const pts = COASTLINE;
  // small authored-feeling wobble so the beach isn't a perfect curve
  if (x <= pts[0][0] || x > pts[pts.length - 1][0]) return catmullShore(pts, x);
  return catmullShore(pts, x) + 4 * noise.noise(x * 0.012, 7.3) + 1.5 * noise.noise(x * 0.05, 1.1);
}

/** A hand-placed path smoothed into a dense polyline (Catmull-Rom, 12 samples per segment). */
export function smoothPath(P: ReadonlyArray<[number, number]>): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < P.length - 1; i++) {
    const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(P.length - 1, i + 2)];
    for (let k = 0; k < 12; k++) {
      const t = k / 12, t2 = t * t, t3 = t2 * t;
      const f = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  out.push([P[P.length - 1][0], P[P.length - 1][1]]);
  return out;
}

/** Distance-to-centreline query for a smoothed path: `d` in metres and `t` 0..1 along it (0 = source). Shared by terrain and water. */
export function makeCreek(path: ReadonlyArray<[number, number]>): (x: number, z: number) => { d: number; t: number } {
  const len: number[] = [0];
  for (let i = 1; i < path.length; i++) len.push(len[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
  const minX = Math.min(...path.map((p) => p[0])), maxX = Math.max(...path.map((p) => p[0]));
  const total = len[len.length - 1];
  return (x, z) => {
    if (x < minX - 80 || x > maxX + 80) return { d: 999, t: 0 };
    let best = Infinity, bestT = 0;
    for (let i = 0; i < path.length - 1; i++) {
      const [ax, az] = path[i];
      const [bx, bz] = path[i + 1];
      const dx = bx - ax, dz = bz - az;
      const len2 = dx * dx + dz * dz;
      const u = clamp(((x - ax) * dx + (z - az) * dz) / len2, 0, 1);
      const d = Math.hypot(x - (ax + dx * u), z - (az + dz * u));
      if (d < best) { best = d; bestT = (len[i] + u * Math.sqrt(len2)) / total; }
    }
    return { d: best, t: bestT };
  };
}

/** Creek centreline of Kahu Creek (Wreck Coast coordinates). */
export const CREEK_PATH: ReadonlyArray<[number, number]> = smoothPath(CREEK);

/** Distance to the creek centreline and the 0..1 position along it (0 = source, 1 = mouth). */
export const creekDistance = makeCreek(CREEK_PATH);

/**
 * Carve a creek valley and channel into bank height `h`. `d` = distance to the centreline, `s` = metres inland.
 * Shared by every sector the creek crosses, so the carve is identical on both sides of a border.
 */
export function carveCreek(h: number, d: number, s: number, withChannel: boolean): number {
  if (d < 60 && s > -20) {
    const valley = (1 - smoothstep(6, 45, d)) * (2.5 + 0.06 * Math.min(Math.max(s, 0), 300));
    const before = h;
    h -= valley * smoothstep(5, 60, s) * 0.7;
    // the valley floor climbs gently inland and never dips below sea level (no flooded valleys)
    if (s > 0) h = Math.max(h, Math.min(before, 1.2 + 0.03 * s));
    if (withChannel) h -= 1.4 * (1 - smoothstep(1.5, 6, d)) * smoothstep(-15, 8, s);
  }
  return h;
}

/** Wreck Coast ground before the creek is cut into it (also the foothills that continue north into Elder Grove). */
export function baseHeight(x: number, z: number): number {
  const shore = shoreZ(x);
  const d = z - shore; // >0 sea, <0 land
  const s = -d;
  const n1 = noise.fbm(x * 0.004, z * 0.004, 4);
  const cliff = smoothstep(HEADLAND.x0, HEADLAND.x1, x);
  const lagoonF = 1 - smoothstep(LAGOON.xMax - LAGOON.xFade, LAGOON.xMax, x);
  let h: number;

  if (d <= 0) {
    const beach = 2.4 * smoothstep(0, 50, s) + 0.03 * Math.max(0, s - 50);
    const dunes = 0.9 * smoothstep(15, 60, s) * (0.5 + 0.5 * noise.noise(x * 0.03, z * 0.03));
    const jungle = smoothstep(60, 180, s);
    const undulate = jungle * (4 * n1 + 1.5 * noiseB.noise(x * 0.02, z * 0.02));
    const hills = FOOTHILLS.height * Math.pow(smoothstep(FOOTHILLS.startZ, FOOTHILLS.endZ, z), 1.4);
    h = beach + dunes + undulate + hills;
    const cliffTop = HEADLAND.cliffHeight * smoothstep(0, 9, s) + 3 * n1 * smoothstep(5, 30, s) + 0.04 * s
      + 0.8 * noiseB.noise(x * 0.08, z * 0.08) * smoothstep(0, 12, s);
    h = lerp(h, Math.max(h, cliffTop), cliff);
  } else {
    const slope = lerp(0.045, 0.012, lagoonF);
    h = -Math.min(d * slope, lerp(4.5, 2.2, lagoonF));
    h += lerp(3.2, 1.6, lagoonF) * Math.exp(-Math.pow((d - REEF.crest) / 12, 2)); // reef crest
    if (d > REEF.crest + REEF.width) h -= (d - REEF.crest - REEF.width) * 0.25; // drop-off
    h += 0.4 * noiseB.noise(x * 0.06, z * 0.06) * smoothstep(0, 30, d); // coral and sand ripples
    h = lerp(h, Math.min(h, -d * 0.3), cliff); // deep water under the cliffs
    h = Math.max(h, -40);
  }

  return h;
}

/** The authored shape. `withChannel=false` gives the bank height used for the creek's water level. */
export function analyticHeight(x: number, z: number, withChannel = true): number {
  return carveCreek(baseHeight(x, z), creekDistance(x, z).d, shoreZ(x) - z, withChannel);
}

export interface BakedGrids { heights: Float32Array; creekD: Float32Array }

/** The authored geography of one sector, in sector-local metres. Everything else reads the baked grid. */
export interface SectorShape {
  /** Terrain height; `withChannel=false` leaves out the creek bed (bank height). */
  height(x: number, z: number, withChannel?: boolean): number;
  /** z of the waterline at x. */
  shoreZ(x: number): number;
  creek(x: number, z: number): { d: number; t: number };
  /** Surface of the creek water at a point (bank height minus the bed), only meaningful near the channel. */
  creekLevel(x: number, z: number): number;
  /** Extra bare-rock weight 0..1 for the surface (rock shelves); omitted where slope alone decides. */
  rock?(x: number, z: number): number;
}

export const WRECK_SHAPE: SectorShape = {
  height: analyticHeight,
  shoreZ,
  creek: creekDistance,
  creekLevel: (x, z) => Math.max(0.05, analyticHeight(x, z, false) - 0.55),
};

/** Samples the authored shape onto the sector's 2 m grid. Pure and deterministic, so it can run in a Web Worker. */
export function bakeGrids(shape: SectorShape = WRECK_SHAPE): BakedGrids {
  const n = SECTOR.size / SECTOR.gridStep + 1;
  const heights = new Float32Array(n * n);
  const creekD = new Float32Array(n * n);
  for (let j = 0; j < n; j++) {
    const z = -SECTOR.half + j * SECTOR.gridStep;
    for (let i = 0; i < n; i++) {
      const x = -SECTOR.half + i * SECTOR.gridStep;
      heights[j * n + i] = shape.height(x, z);
      creekD[j * n + i] = shape.creek(x, z).d;
    }
  }
  return { heights, creekD };
}

/** Baked grid. Everything gameplay-side reads from this (through World), never from analyticHeight directly. */
export class Heightfield {
  readonly n: number;
  readonly step = SECTOR.gridStep;
  readonly half = SECTOR.half;
  readonly heights: Float32Array;
  readonly creekD: Float32Array;

  /** Pass grids baked elsewhere (the worker); without them the grid is baked here on the calling thread. */
  constructor(baked?: BakedGrids, readonly shape: SectorShape = WRECK_SHAPE) {
    baked ??= bakeGrids(shape);
    this.n = SECTOR.size / this.step + 1;
    this.heights = baked.heights;
    this.creekD = baked.creekD;
  }

  private gridAt(arr: Float32Array, x: number, z: number): number {
    const fx = clamp((x + this.half) / this.step, 0, this.n - 1.001);
    const fz = clamp((z + this.half) / this.step, 0, this.n - 1.001);
    const i = Math.floor(fx), j = Math.floor(fz);
    const tx = fx - i, tz = fz - j;
    const a = arr[j * this.n + i], b = arr[j * this.n + i + 1];
    const c = arr[(j + 1) * this.n + i], d = arr[(j + 1) * this.n + i + 1];
    // match the mesh's triangle split (a-c-b / b-c-d) so the player stands exactly on the surface
    if (tx + tz <= 1) return a + (b - a) * tx + (c - a) * tz;
    return d + (c - d) * (1 - tx) + (b - d) * (1 - tz);
  }

  height(x: number, z: number): number {
    if (Math.abs(x) > this.half || Math.abs(z) > this.half) return this.shape.height(x, z);
    return this.gridAt(this.heights, x, z);
  }

  creekDist(x: number, z: number): number {
    if (Math.abs(x) > this.half || Math.abs(z) > this.half) return 999;
    return this.gridAt(this.creekD, x, z);
  }
}

/** Rest of the island beyond the sector (low detail, seen through haze). World coordinates. */
export function farIslandHeight(xw: number, zw: number): number {
  const wob = 0.08 * noise.fbm(xw * 0.0006, zw * 0.0006, 3);
  const e = (xw / 3000) ** 2 + (zw / 2200) ** 2 + wob;
  if (e > 1) return -20 - (e - 1) * 60;
  const inner = 1 - e;
  const tamarau = 880 * Math.exp(-((xw - 150) ** 2 + (zw + 900) ** 2) / (2 * 650 ** 2));
  const ridge = 140 * Math.exp(-((xw - 1300) ** 2 + (zw + 300) ** 2) / (2 * 500 ** 2));
  const rough = 70 * inner * (0.5 + 0.5 * noise.fbm(xw * 0.0015, zw * 0.0015, 4));
  return 6 + 40 * smoothstep(0, 0.25, inner) + tamarau + ridge + rough;
}
