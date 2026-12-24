// Chapter 1's moments (docs/STORYBOARD.md): listens to what the player does, writes journal entries and says a line at
// the right time. Each happens once per save. Nothing here blocks movement or forces a step.
// Words live in config/Story.ts. Game feeds it state each frame; it never reaches into other systems.

import type { EventBus } from '../core/EventBus';
import type { Journal } from './Journal';
import type { ModeId } from '../config/GameModes';
import { STORY_LINES, journalEntry, type LineId } from '../config/Story';

export interface StorySave { seen: string[] }
export interface StoryState { thirst: number; day: number; hour: number; hasShelter: boolean; mode: ModeId }

export class Story {
  private seen = new Set<string>();
  private mode: ModeId = 'realistic';

  constructor(private bus: EventBus, private journal: Journal) {
    bus.on('resource:collected', () => this.write('ashore'));
    bus.on('water:drunk', () => this.write('water'));
    bus.on('structure:built', ({ type }) => {
      if (type === 'leanto') this.write('roof');
      else if (type === 'campfire') { this.write('fire'); this.say('safe'); }
    });
  }

  update(s: StoryState): void {
    this.mode = s.mode;
    if (s.thirst < 65 && !this.journal.has('water')) this.say('thirst');
    if (s.day === 1 && s.hour >= 16.5 && s.hour < 20 && !s.hasShelter) this.say('dusk');
  }

  /** Writes an entry once and announces it with a small note. */
  private write(id: string): void {
    if (!this.journal.add(id)) return;
    this.bus.emit('toast', { text: `Journal: ${journalEntry(id, this.mode)!.title}`, kind: 'good' });
  }

  /** Says a line once per save. A line with no words in this mode is not used up. */
  private say(id: LineId): void {
    if (this.seen.has(id)) return;
    const text = STORY_LINES[id][this.mode];
    if (!text) return;
    this.seen.add(id);
    this.bus.emit('toast', { text, kind: 'info', ms: 6000 });
  }

  toJSON(): StorySave { return { seen: [...this.seen] }; }

  /** Missing (a save from before the story) or malformed data starts with nothing said. */
  load(s: Partial<StorySave> | undefined): void {
    this.seen = new Set(Array.isArray(s?.seen) ? s.seen.filter((x) => typeof x === 'string') : []);
  }
}
