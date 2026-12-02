// Runs long jobs (terrain chunks, plant scattering) a few milliseconds per frame, so streaming a sector
// in never freezes the game. A job is a generator: every `yield` is a point where it may be paused.

export type Job = Generator<void, void, void>;

export class SliceQueue {
  private jobs: { job: Job; label: string; onDone?: () => void }[] = [];

  add(label: string, job: Job, onDone?: () => void): void { this.jobs.push({ job, label, onDone }); }

  get pending(): number { return this.jobs.length; }

  /** Longest single step so far (ms): how big a hitch a streaming job can cause. QA reads it. */
  longestStep = 0;
  /** Which job produced it (QA). */
  longestLabel = '';

  /** Drop everything queued under a label prefix (a sector was unloaded before it finished building). */
  cancel(prefix: string): void { this.jobs = this.jobs.filter((j) => !j.label.startsWith(prefix)); }

  /** Run queued work for about `budgetMs`. Returns true while work remains. */
  run(budgetMs: number): boolean {
    const end = performance.now() + budgetMs;
    while (this.jobs.length && performance.now() < end) {
      const cur = this.jobs[0];
      const t = performance.now();
      const r = cur.job.next();
      const dt = performance.now() - t;
      if (dt > this.longestStep) { this.longestStep = dt; this.longestLabel = cur.label; }
      if (r.done) { this.jobs.shift(); cur.onDone?.(); }
    }
    return this.jobs.length > 0;
  }

  /** Finish everything now (title-screen start, tests). */
  drain(): void { while (this.jobs.length) this.run(1e9); }
}
