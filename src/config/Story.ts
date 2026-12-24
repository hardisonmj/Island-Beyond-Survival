// The words of the journal panel: the Roll and the entries (docs/STORYBOARD.md, "The thirteen" and "Journal and the Roll").
import type { ModeId } from './GameModes';

/** Roll numbers 1..13 in order. Number 1 is the player. */
export const ROLL: readonly { name: string; role: string }[] = [
  { name: 'You', role: 'Deckhand' },
  { name: 'Rosa Ibarra', role: 'Cook' },
  { name: 'Amos Reed', role: 'Carpenter' },
  { name: 'Tomas Vey', role: 'Sailmaker' },
  { name: 'Jory Pell', role: 'Youngest hand' },
  { name: 'Lena Strand', role: 'Naturalist' },
  { name: 'Priya Nand', role: 'Surgeon' },
  { name: 'Kofi Mensah', role: 'Net maker' },
  { name: 'Sefa Tuilagi', role: 'Diver' },
  { name: 'Bartle', role: 'Bosun' },
  { name: 'Wren Adler', role: 'Signaller' },
  { name: 'Ines Faro', role: 'Mate' },
  { name: 'Hale Orrin', role: 'Captain' },
];

const ENTRIES: Record<string, { title: string; text: string; family?: string }> = {
  ashore: { title: 'Ashore', text: 'I called twelve names along the beach. Nobody answered. I will keep the list.', family: 'They may be fine. First, look around.' },
  water: { title: 'Water', text: 'A sweet creek west of the crates. Rosa would have had a pot in it already.' },
  roof: { title: 'Roof', text: 'A roof. Amos would laugh at it.' },
  fire: { title: 'Fire', text: 'Fire. If anyone is out there, let them see it.' },
  footprints: { title: 'Footprints', text: 'Not mine. Someone walked here in the night.' },
};

/** The title and words of a saved entry, or null for an id this build does not know. */
export function journalEntry(id: string, mode: ModeId): { title: string; text: string } | null {
  if (!Object.prototype.hasOwnProperty.call(ENTRIES, id)) return null;
  const e = ENTRIES[id];
  return { title: e.title, text: mode === 'family' && e.family ? `${e.text} ${e.family}` : e.text };
}

/** Lines said once per save, per mode. A mode without a line stays silent. */
export type LineId = 'thirst' | 'dusk' | 'safe' | 'alive';
export const STORY_LINES: Record<LineId, Partial<Record<ModeId, string>>> = {
  thirst: { realistic: 'Your mouth is dry. Listen for running water.', family: 'Your mouth is dry. Listen for running water.' },
  dusk: { realistic: 'The light is going. You will want a roof.', family: 'Sunset soon. Time to build your shelter.' },
  alive: { realistic: 'Someone else is alive.', family: 'Someone else is alive.' },
  safe: { family: 'You are safe by the fire.' },
};

/** The roll call in the prologue (scene 1.1), one short line each. */
export const PROLOGUE_LINES: Record<ModeId, readonly string[]> = {
  realistic: ['Orrin has the wheel.', 'Rosa, the galley.', 'Ines, the chart.', 'Thirteen aboard.', 'Reef!'],
  family: ['Orrin has the wheel.', 'Rosa, the galley.', 'Ines, the chart.', 'Thirteen aboard.', 'All hands, swim for the beach.'],
};
