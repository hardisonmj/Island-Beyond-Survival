// AUTHORITATIVE WORLD DATA for the playable sector. Mirrors docs/WORLD_DESIGN.md.
// Change geography here AND in WORLD_DESIGN.md together — never one without the other.
//
// Coordinates: metres. +X = east, +Z = south, +Y = up, sea level = 0.
// The Wreck Coast sector is 1024 m square, local origin at its centre.
// Sector origin in island world coordinates: (-1888, 1512) — see WORLD_DESIGN.md §2.

export const SECTOR = {
  // Constants shared by every sector (all are 1024 m squares on a 2 m grid). `id`/`name`/`worldOrigin`/`playBounds`
  // describe the first sector, Wreck Coast; the full list is SECTORS below.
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

/**
 * Bare footprints (story scene 1.6): from the beach east of camp, above the tide line, to where Black Rock Point begins,
 * then inland to the foot of the headland slope. Someone walked this in the night, heading for Palm Crescent.
 */
export const FOOTPRINTS: ReadonlyArray<[number, number]> = [
  [60, 30], [85, 34], [110, 40], [135, 47], [160, 53], [185, 63], [205, 74], [222, 76], [238, 66], [250, 50], [262, 32],
];

/** Where someone's fire burns in Palm Crescent (game coordinates), and the size of its smoke column in metres (scene 1.6). */
export const SMOKE = { x: 800, z: 120, height: 300, width: 190 };

/** Heart of Elder Grove (game coordinates): a glade kept free of undergrowth, ringed by the great trees. */
const GROVE_HEART = { x: 60, z: -1064 };

/** Clearings kept free of vegetation (crash camp, landmark sight-lines). */
export const CLEARINGS: ReadonlyArray<{ x: number; z: number; r: number }> = [
  { x: -34, z: 22, r: 14 },
  { x: -40, z: -260, r: 16 },
  { x: GROVE_HEART.x, z: GROVE_HEART.z, r: 20 },
];

// ---------------------------------------------------------------------------------------------
// Streamed sectors (MIC-99). Game coordinates stay Wreck-Coast-local until save format v2 (PR 4):
// a sector's offset (ox, oz) is where its centre sits in those coordinates. Every sector is
// 1024 m square, so sectors tile on a 1024 m grid and neighbours share an edge of grid samples.
export interface SectorDef {
  id: string;
  name: string;
  /** Centre of the sector in game coordinates (metres). */
  ox: number;
  oz: number;
  /** Centre in island world coordinates (docs/WORLD_DESIGN.md). */
  worldOrigin: { x: number; z: number };
  /** Where the player may walk, relative to the sector centre. */
  playBounds: { minX: number; maxX: number; minZ: number; maxZ: number };
}

export const SECTORS: ReadonlyArray<SectorDef> = [
  { id: 'wreck-coast', name: 'Wreck Coast', ox: 0, oz: 0, worldOrigin: { x: -1888, z: 1512 }, playBounds: SECTOR.playBounds },
  { id: 'palm-crescent', name: 'Palm Crescent', ox: 1024, oz: 0, worldOrigin: { x: -864, z: 1512 }, playBounds: { minX: -490, maxX: 490, minZ: -490, maxZ: 480 } },
  { id: 'elder-grove', name: 'Elder Grove', ox: 0, oz: -1024, worldOrigin: { x: -1888, z: 488 }, playBounds: { minX: -490, maxX: 490, minZ: -490, maxZ: 480 } },
];

/** A sector is requested when the player is within this many metres of its edge, and released beyond UNLOAD. */
export const STREAM = { loadDistance: 450, unloadDistance: 700 };

/** Palm Crescent shoreline (sector-local metres): the plateau of Black Rock Point settles into a long white crescent. */
export const PALM_COASTLINE: ReadonlyArray<[number, number]> = [
  [-560, 274], [-512, 272], [-440, 262], [-360, 236], [-270, 200], [-170, 162], [-60, 138],
  [50, 130], [160, 142], [270, 170], [370, 214], [450, 262], [512, 300], [560, 318],
];

/** How far the Black Rock plateau reaches into Palm Crescent before the beach takes over (m from its west edge). */
export const PALM_TAPER = { x0: -512, x1: -250 };

export const PALM_LANDMARKS: ReadonlyArray<Landmark> = [
  { id: 'palm-crescent-beach', name: 'Palm Crescent', x: 1024 + 50, z: 120, note: 'Long white beach with a fringe of coconut palms.' },
  { id: 'palm-rock-pools', name: 'The Rock Pools', x: 1024 - 330, z: 215, note: 'Black rock shelf with tidal pools where the plateau meets the beach.' },
];

// ---------------------------------------------------------------------------------------------
// Elder Grove: the sector directly north of Wreck Coast (game offset 0, -1024). Kahu Creek rises here.

/** Where Kahu Creek rises, in Elder Grove local metres, down to the point where Wreck Coast's own creek path begins. */
export const ELDER_CREEK: ReadonlyArray<[number, number]> = [
  [-95, -360], [-118, -250], [-138, -120], [-152, 20], [-158, 150], [-154, 290], [-150, 400], [-150, 484],
];

/** Hand-placed giant trees (game coordinates; `s` scales the giant-tree model, 1 ≈ 30-45 m, 1.6 ≈ 50-70 m). */
export const ELDER_GIANTS: ReadonlyArray<{ x: number; z: number; s: number; rot: number }> = [
  { x: GROVE_HEART.x, z: GROVE_HEART.z, s: 1.6, rot: 0.4 }, // the Grandfather Fig
  ...Array.from({ length: 7 }, (_, k) => {
    const a = 0.3 + (k * Math.PI * 2) / 7, r = 40 + (k % 3) * 7;
    return { x: GROVE_HEART.x + Math.cos(a) * r, z: GROVE_HEART.z + Math.sin(a) * r, s: 1.2 + ((k * 37) % 5) * 0.06, rot: k * 1.3 };
  }),
];

export const ELDER_LANDMARKS: ReadonlyArray<Landmark> = [
  { id: 'elder-grove', name: 'The Grandfather Fig', x: GROVE_HEART.x, z: GROVE_HEART.z, note: 'The oldest tree on the island, ringed by seven giants. The future treehouse settlement site.' },
  { id: 'kahu-spring', name: 'Kahu Spring', x: -95, z: -1024 - 360, note: 'Where Kahu Creek rises in a bowl of ferns and boulders.' },
];
