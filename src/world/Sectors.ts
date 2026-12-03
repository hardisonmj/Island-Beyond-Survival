// Which authored shape belongs to which sector id. The worker and the main thread both import this.
import { WRECK_SHAPE, type SectorShape } from './Heightfield';
import { PALM_SHAPE } from './PalmCrescent';
import { ELDER_SHAPE } from './ElderGrove';

export const SHAPES: Record<string, SectorShape> = {
  'wreck-coast': WRECK_SHAPE,
  'palm-crescent': PALM_SHAPE,
  'elder-grove': ELDER_SHAPE,
};
