// Palm Crescent: the sector directly east of Wreck Coast (game offset +1024, 0), local coordinates.
//
// Its west edge is the continuation of the Black Rock plateau, computed with Wreck Coast's own height
// function, so the two sectors share every sample along the border (no seam, no step). Heading east the
// plateau settles over ~260 m into a long white crescent beach: dunes, a coconut-palm fringe, rainforest
// hills behind, and a black rock shelf with tidal pools where plateau and beach meet.
// Change this AND docs/WORLD_DESIGN.md together.

import { PALM_COASTLINE, PALM_TAPER } from './WorldData';
import { analyticHeight, catmullShore, shoreZ as wreckShoreZ, type SectorShape } from './Heightfield';
import { Simplex2D, smoothstep, lerp } from '../util/noise';

const noise = new Simplex2D(2468);
const noiseB = new Simplex2D(1357);
const WEST_SHIFT = 1024; // local x of Palm Crescent + 1024 = local x of the same spot in Wreck Coast

/** Waterline z for a given x. */
export function palmShoreZ(x: number): number {
  const pts = PALM_COASTLINE;
  if (x <= pts[0][0] || x > pts[pts.length - 1][0]) return catmullShore(pts, x);
  return catmullShore(pts, x) + 5 * noise.noise(x * 0.011, 3.7) + 1.6 * noise.noise(x * 0.047, 9.1);
}

/** 0 on the shared edge (pure Wreck Coast), 1 once the beach has taken over. */
function ownWeight(x: number): number { return smoothstep(PALM_TAPER.x0, PALM_TAPER.x1, x); }

/** 0..1 weight of the rock shelf (a band along the waterline, in patches, fading out toward the beach). */
function shelf(x: number, z: number, s: number): number {
  const zone = 1 - smoothstep(-330, -150, x);
  if (zone <= 0) return 0;
  const patch = smoothstep(-0.35, 0.0, noiseB.noise(x * 0.016 + 3.1, z * 0.016 + 5.5)) * zone;
  return patch * smoothstep(-3, 3, s) * (1 - smoothstep(26, 60, s));
}

/** Palm Crescent's own landform: beach, dunes, palm fringe, forested hills, rock shelf. */
function ownHeight(x: number, z: number): number {
  const shore = palmShoreZ(x);
  const d = z - shore; // >0 sea, <0 land
  const s = -d;
  const n1 = noise.fbm(x * 0.004, z * 0.004, 4);
  let h: number;
  if (d <= 0) {
    const beach = 2.2 * smoothstep(0, 60, s) + 0.03 * Math.max(0, s - 60);
    const dunes = 1.2 * smoothstep(20, 85, s) * (0.5 + 0.5 * noise.noise(x * 0.025, z * 0.025));
    const jungle = smoothstep(85, 210, s);
    const undulate = jungle * (5 * n1 + 2 * noiseB.noise(x * 0.018, z * 0.018));
    const hills = 46 * Math.pow(smoothstep(0, -500, z), 1.3);
    h = beach + dunes + undulate + hills;
    // black rock shelf with tidal pools, strongest where the plateau meets the beach
    const ledge = shelf(x, z, s);
    h += 1.1 * ledge;
    const pools = smoothstep(0.1, 0.35, noiseB.noise(x * 0.07, z * 0.07)) * ledge;
    h -= 1.55 * pools;
  } else {
    h = -Math.min(d * 0.028, 3.2); // a long gentle shelf of white sand under turquoise water
    h += 2.4 * Math.exp(-Math.pow((d - 190) / 11, 2)); // outer reef crest
    if (d > 220) h -= (d - 220) * 0.25;
    h += 0.35 * noiseB.noise(x * 0.06, z * 0.06) * smoothstep(0, 30, d);
    h = Math.max(h, -40);
  }
  return h;
}

/** Height at a sector-local point: the Black Rock plateau (Wreck Coast's function) blended into Palm Crescent's own land. */
export function palmHeight(x: number, z: number): number {
  const w = ownWeight(x);
  const west = analyticHeight(x + WEST_SHIFT, z);
  if (w <= 0) return west;
  const own = ownHeight(x, z);
  return w >= 1 ? own : lerp(west, own, w);
}

export const PALM_SHAPE: SectorShape = {
  height: (x, z) => palmHeight(x, z),
  // for biome bands: the waterline blends from Wreck Coast's (plateau) to Palm Crescent's own
  shoreZ: (x) => lerp(wreckShoreZ(x + WEST_SHIFT), palmShoreZ(x), ownWeight(x)),
  creek: () => ({ d: 999, t: 0 }),
  creekLevel: () => 0.05,
  rock: (x, z) => shelf(x, z, palmShoreZ(x) - z) * ownWeight(x),
};
