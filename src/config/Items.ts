// Item and recipe definitions (data only). Systems look items up by id.

export type ItemId = 'stick' | 'stone' | 'frond' | 'coconut' | 'fiber' | 'rope' | 'leanto_kit' | 'campfire_kit';

export interface ItemDef {
  id: ItemId;
  name: string;
  icon: string; // emoji fallback for plain-text places (toasts); the UI draws the SVG set in ui/Icons.ts
  desc: string;
  food?: { hunger: number; thirst: number };
  placeable?: 'leanto' | 'campfire';
}

export const ITEMS: Record<ItemId, ItemDef> = {
  stick: { id: 'stick', name: 'Driftwood stick', icon: '🪵', desc: 'Straight, dry wood. Frames, handles, firewood.' },
  stone: { id: 'stone', name: 'Stone', icon: '🪨', desc: 'Fist-sized beach stone. Fire rings, tools.' },
  frond: { id: 'frond', name: 'Palm frond', icon: '🌿', desc: 'Long fallen leaf. Thatch for roofs and bedding.' },
  coconut: { id: 'coconut', name: 'Coconut', icon: '🥥', desc: 'Food and water in one shell.', food: { hunger: 14, thirst: 22 } },
  fiber: { id: 'fiber', name: 'Vine fiber', icon: '🧵', desc: 'Tough jungle vine. Twist it into rope.' },
  rope: { id: 'rope', name: 'Cordage', icon: '🪢', desc: 'Twisted vine rope. Lashes frames together.' },
  leanto_kit: { id: 'leanto_kit', name: 'Lean-to shelter', icon: '⛺', desc: 'Place it to build a shelter. Rest and sleep inside.', placeable: 'leanto' },
  campfire_kit: { id: 'campfire_kit', name: 'Campfire', icon: '🔥', desc: 'Place it for light and warmth at night.', placeable: 'campfire' },
};

export interface Recipe { id: string; output: ItemId; qty: number; inputs: Partial<Record<ItemId, number>>; hint: string }

export const RECIPES: Recipe[] = [
  { id: 'rope', output: 'rope', qty: 1, inputs: { fiber: 3 }, hint: 'Vine fiber grows on the jungle floor.' },
  { id: 'leanto', output: 'leanto_kit', qty: 1, inputs: { stick: 8, frond: 6, rope: 2 }, hint: 'A simple roof against rain and a dry bed for the night.' },
  { id: 'campfire', output: 'campfire_kit', qty: 1, inputs: { stick: 5, stone: 6 }, hint: 'Ring of stones, dry wood. Light when it gets dark.' },
];

/** Ingredient count after the game mode's cost multiplier. */
export function scaledCost(n: number, mult: number): number {
  return Math.max(1, Math.ceil(n * mult));
}
