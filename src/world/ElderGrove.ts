// Elder Grove: the sector directly north of Wreck Coast (game offset 0, -1024), local coordinates.
//
// Its south edge is the continuation of Wreck Coast's foothills, computed with Wreck Coast's own base
// height and creek carve, so the two sectors share every sample along the border (no seam, no step).
// Heading north the ground climbs toward Mount Tamarau, opens into a shallow bowl around the grove's heart,
// and Kahu Creek rises in a spring basin. Change this AND docs/WORLD_DESIGN.md together.

import { ELDER_CREEK } from './WorldData';
import { baseHeight, carveCreek, makeCreek, smoothPath, CREEK_PATH, shoreZ as wreckShoreZ, type SectorShape } from './Heightfield';
import { Simplex2D, smoothstep } from '../util/noise';

const noise = new Simplex2D(8642);
const noiseB = new Simplex2D(9753);
const SOUTH_SHIFT = 1024; // local z - 1024 = the same spot in Wreck Coast's coordinates
const HEART = { x: 60, z: -40 }; // sector-local

/**
 * Kahu Creek's centreline here: its new upper reach, then Wreck Coast's own path shifted into this sector,
 * so both sectors carve exactly the same channel where the creek crosses the border.
 */
const ELDER_CREEK_PATH: ReadonlyArray<[number, number]> = [
  ...smoothPath(ELDER_CREEK).slice(0, -1),
  ...CREEK_PATH.filter(([, z]) => z <= -400).map(([x, z]) => [x, z + SOUTH_SHIFT] as [number, number]),
];
const creek = makeCreek(ELDER_CREEK_PATH);
export { ELDER_CREEK_PATH };

/** 0 on the shared edge (pure Wreck Coast foothills), 1 once the grove's own landform has taken over. */
function ownWeight(z: number): number { return 1 - smoothstep(250, 512, z); }

/** What the grove adds to the foothills: the climb toward Tamarau, hummocks, and the shallow bowl around the heart. */
function additions(x: number, z: number): number {
  const rise = 22 * Math.pow(smoothstep(120, -480, z), 1.2);
  const hummocks = 5 * noise.fbm(x * 0.006 + 9, z * 0.006, 3) + 2 * noiseB.noise(x * 0.02, z * 0.02);
  const bowl = Math.exp(-((x - HEART.x) ** 2 + (z - HEART.z) ** 2) / (2 * 150 * 150));
  return rise + hummocks - 5 * bowl;
}

function groveHeight(x: number, z: number, withChannel = true): number {
  const zw = z - SOUTH_SHIFT;
  const h = baseHeight(x, zw) + ownWeight(z) * additions(x, z);
  return carveCreek(h, creek(x, z).d, wreckShoreZ(x) - zw, withChannel);
}

export const ELDER_SHAPE: SectorShape = {
  height: groveHeight,
  // Far inland: the "waterline" only feeds the biome bands (everything here is deep forest)
  shoreZ: (x) => wreckShoreZ(x) + SOUTH_SHIFT,
  creek,
  creekLevel: (x, z) => Math.max(0.05, groveHeight(x, z, false) - 0.55),
};
