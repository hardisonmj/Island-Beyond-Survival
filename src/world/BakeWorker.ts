// Web Worker entry: bakes a sector's height and creek-distance grids off the main thread,
// so the loading screen keeps animating and sectors can stream in mid-game (MIC-99).
import { bakeGrids } from './Heightfield';
import { SHAPES } from './Sectors';

self.onmessage = (e: MessageEvent<string>) => {
  const g = bakeGrids(SHAPES[e.data] ?? SHAPES['wreck-coast']);
  (self as unknown as Worker).postMessage({ id: e.data, ...g }, [g.heights.buffer, g.creekD.buffer]);
};
