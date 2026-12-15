// The journal: entries the player has earned and the survivors found so far (the Roll).
// Data only; the journal panel (C1-04) and the triggers that add entries (C1-06) come later.
// Roll number 1 is the player and is always ticked, so it is not stored.

export const ROLL_SIZE = 13;

export interface JournalSave { entries: string[]; found: number[] }

export class Journal {
  private entryIds: string[] = [];
  private foundNums = new Set<number>();

  /** Entry ids in the order they were written. */
  get entries(): readonly string[] { return this.entryIds; }
  /** Roll numbers (2..13) found so far, ascending. */
  get found(): number[] { return [...this.foundNums].sort((a, b) => a - b); }

  has(id: string): boolean { return this.entryIds.includes(id); }
  /** Adds an entry once; returns true only the first time. */
  add(id: string): boolean {
    if (!id || this.has(id)) return false;
    this.entryIds.push(id);
    return true;
  }
  /** Ticks a survivor on the Roll; returns true only the first time. Number 1 (you) and out-of-range numbers are ignored. */
  find(n: number): boolean {
    if (!Number.isInteger(n) || n < 2 || n > ROLL_SIZE || this.foundNums.has(n)) return false;
    this.foundNums.add(n);
    return true;
  }

  toJSON(): JournalSave { return { entries: [...this.entryIds], found: this.found }; }

  /** Restores from a save. Missing (a save from before the journal existed) or malformed data gives an empty journal. */
  load(s: Partial<JournalSave> | undefined): void {
    this.entryIds = [];
    this.foundNums.clear();
    if (!s || typeof s !== 'object') return;
    if (Array.isArray(s.entries)) for (const id of s.entries) if (typeof id === 'string') this.add(id);
    if (Array.isArray(s.found)) for (const n of s.found) this.find(n);
  }
}
