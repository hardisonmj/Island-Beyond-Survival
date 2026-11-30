// Crafting: checks and consumes ingredients through the Inventory, scaled by the game mode.

import { RECIPES, ITEMS, scaledCost, type Recipe, type ItemId } from '../config/Items';
import type { Inventory } from './Inventory';
import type { ModeConfig } from '../config/GameModes';

export function recipeCost(r: Recipe, mode: ModeConfig): Partial<Record<ItemId, number>> {
  const out: Partial<Record<ItemId, number>> = {};
  for (const [id, n] of Object.entries(r.inputs)) out[id as ItemId] = scaledCost(n as number, mode.craftCostMultiplier);
  return out;
}

export function canCraft(r: Recipe, inv: Inventory, mode: ModeConfig): boolean {
  return inv.has(recipeCost(r, mode));
}

/** Returns an error message, or null on success. */
export function craft(id: string, inv: Inventory, mode: ModeConfig): string | null {
  const r = RECIPES.find((x) => x.id === id);
  if (!r) return 'Unknown recipe';
  const cost = recipeCost(r, mode);
  if (!inv.has(cost)) return 'Missing materials';
  if (inv.count(r.output) >= 50) return 'You can\'t carry more';
  for (const [item, n] of Object.entries(cost)) inv.remove(item as ItemId, n as number);
  inv.add(r.output, r.qty);
  return null;
}

export { RECIPES, ITEMS };
