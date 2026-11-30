// AUTHORITATIVE WORLD DATA for the playable sector. Mirrors docs/WORLD_DESIGN.md.
// Change geography here AND in WORLD_DESIGN.md together — never one without the other.
//
// Coordinates: metres. +X = east, +Z = south, +Y = up, sea level = 0.
// The Wreck Coast sector is 1024 m square, local origin at its centre.
// Sector origin in island world coordinates: (-1888, 1512) — see WORLD_DESIGN.md §2.

export const SECTOR = {
  id: 'wreck-coast',
  name: 'Wreck Coast',
  size: 1024,
  half: 512,
  worldOrigin: { x: -1888, z: 1512 },
  gridStep: 2, // heightfield resolution (m) — collision and terrain mesh share it
  playBounds: { minX: -490, maxX: 490, minZ: -490, maxZ: 480 },
} as const;

/** Shoreline: z of the waterline for a given x (land is north, i.e. smaller z). Hand-placed control points. */
export const COASTLINE: ReadonlyArray<[number, number]> = [
  [-560, 150], [-512, 152], [-430, 166], [-350, 158], [-280, 132], [-210, 102],
  [-150, 80], [-118, 72], [-70, 52], [-20, 44], [40, 40], [100, 48], [160, 66],
  [215, 96], [260, 132], [300, 176], [345, 222], [400, 252], [460, 266], [512, 272], [560, 274],
];

/** Kahu Creek — freshwater stream from the northern foothills to Shipwreck Bay. Hand-placed. */
export const CREEK: ReadonlyArray<[number, number]> = [
  [-150, -540], [-162, -440], [-176, -350], [-168, -260], [-146, -180],
  [-132, -110], [-126, -40], [-122, 20], [-118, 68], [-116, 96],
];

/** Black Rock Point basalt headland — cliffs start blending in east of x0, full by x1. */
export const HEADLAND = { x0: 230, x1: 330, cliffHeight: 24 };

/** West tidal lagoon (shallow turquoise water over sand and coral). */
export const LAGOON = { xMax: -260, xFade: 140 };

/** Outer reef crest distance from shore (m) and the drop-off beyond it. */
export const REEF = { crest: 205, width: 30 };

/** Northern foothills rise toward Mount Tamarau (outside this sector). */
export const FOOTHILLS = { startZ: -60, endZ: -540, height: 58 };

export interface Landmark { id: string; name: string; x: number; z: number; note: string }

export const LANDMARKS: ReadonlyArray<Landmark> = [
  { id: 'crash-camp', name: 'Crash Camp', x: -34, z: 22, note: 'Player start. Debris crates and torn sail from the wreck.' },
  { id: 'wreck', name: 'Wreck of the Meridian', x: 92, z: 248, note: 'Grounded on the outer reef. Interior is Phase 6.' },
  { id: 'creek-mouth', name: 'Kahu Creek mouth', x: -118, z: 70, note: 'Fresh water meets the bay.' },
  { id: 'black-rock', name: 'Black Rock Point', x: 400, z: 200, note: 'Basalt headland with 24 m cliffs. Sea cave entrance is Phase 6.' },
  { id: 'lagoon', name: 'Turtle Lagoon', x: -420, z: 220, note: 'Shallow lagoon. Sea turtles nest here (Phase 5).' },
  { id: 'fig-giant', name: 'The Old Fig', x: -40, z: -260, note: 'Ancient strangler fig, first giant tree the player meets.' },
];

// facing out to sea toward the wreck: the first thing you see is how you got here
export const SPAWN = { x: -34, z: 22, yaw: Math.atan2(-(92 + 34), -(248 - 22)) };

/** Clearings kept free of vegetation (crash camp, landmark sight-lines). */
export const CLEARINGS: ReadonlyArray<{ x: number; z: number; r: number }> = [
  { x: -34, z: 22, r: 14 },
  { x: -40, z: -260, r: 16 },
];
