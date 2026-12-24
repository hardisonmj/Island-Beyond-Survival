// Tiny typed event bus: systems talk through events instead of reaching into each other.

import type { ItemId } from '../config/Items';
import type { ModeId } from '../config/GameModes';

export interface GameEvents {
  'inventory:changed': { item?: ItemId; delta?: number };
  'toast': { text: string; kind?: 'info' | 'good' | 'warn'; ms?: number };
  'resource:collected': { kind: string; id: number };
  'water:drunk': Record<string, never>;
  /** Someone else's footprints and smoke appear or go (day two on). */
  'story:signs': { show: boolean };
  /** A chapter was finished just now. */
  'story:chapter': { done: number };
  /** The prologue ran out or was skipped; New Game has begun. */
  'prologue:done': Record<string, never>;
  'structure:built': { type: string };
  'player:rested': { hours: number };
  'player:died': { penalty: string };
  'mode:changed': { mode: ModeId };
  'save:done': { ok: boolean; where: string };
  'view:changed': { view: 'first' | 'third' };
}

type Handler<T> = (payload: T) => void;

export class EventBus {
  private handlers = new Map<keyof GameEvents, Set<Handler<never>>>();

  on<K extends keyof GameEvents>(type: K, fn: Handler<GameEvents[K]>): () => void {
    let set = this.handlers.get(type);
    if (!set) this.handlers.set(type, (set = new Set()));
    set.add(fn as Handler<never>);
    return () => set!.delete(fn as Handler<never>);
  }

  emit<K extends keyof GameEvents>(type: K, payload: GameEvents[K]): void {
    const set = this.handlers.get(type);
    if (!set) return;
    for (const fn of set) {
      try { (fn as Handler<GameEvents[K]>)(payload); } catch (e) { console.error(`[event ${String(type)}]`, e); }
    }
  }
}
