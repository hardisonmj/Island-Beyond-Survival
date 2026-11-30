// Player inventory: item counts with a carry limit per item. The one place items are added/removed.

import { ITEMS, type ItemId } from '../config/Items';
import type { EventBus } from '../core/EventBus';

export const STACK_LIMIT = 50;

export class Inventory {
  private items = new Map<ItemId, number>();
  constructor(private bus: EventBus) {}

  count(id: ItemId): number { return this.items.get(id) || 0; }

  /** Adds up to the stack limit; returns how many actually fit. */
  add(id: ItemId, n = 1): number {
    const have = this.count(id);
    const fit = Math.max(0, Math.min(n, STACK_LIMIT - have));
    if (fit > 0) {
      this.items.set(id, have + fit);
      this.bus.emit('inventory:changed', { item: id, delta: fit });
    }
    return fit;
  }

  remove(id: ItemId, n = 1): boolean {
    const have = this.count(id);
    if (have < n) return false;
    if (have === n) this.items.delete(id); else this.items.set(id, have - n);
    this.bus.emit('inventory:changed', { item: id, delta: -n });
    return true;
  }

  has(req: Partial<Record<ItemId, number>>): boolean {
    return Object.entries(req).every(([id, n]) => this.count(id as ItemId) >= (n as number));
  }

  entries(): [ItemId, number][] {
    return [...this.items.entries()].filter(([id]) => ITEMS[id]).sort((a, b) => Object.keys(ITEMS).indexOf(a[0]) - Object.keys(ITEMS).indexOf(b[0]));
  }

  clear(): void { this.items.clear(); this.bus.emit('inventory:changed', {}); }

  toJSON(): Record<string, number> { return Object.fromEntries(this.items); }

  load(data: Record<string, number> | undefined): void {
    this.items.clear();
    if (data) for (const [k, v] of Object.entries(data)) if (ITEMS[k as ItemId] && v > 0) this.items.set(k as ItemId, Math.min(STACK_LIMIT, Math.floor(v)));
    this.bus.emit('inventory:changed', {});
  }
}
