// Web Worker entry: bakes a sector's height and creek-distance grids off the main thread,
// so the loading screen keeps animating and (from MIC-99 PR 2 on) sectors can stream in mid-game.
import { bakeGrids } from './Heightfield';

self.onmessage = () => {
  const g = bakeGrids();
  (self as unknown as Worker).postMessage(g, [g.heights.buffer, g.creekD.buffer]);
};
