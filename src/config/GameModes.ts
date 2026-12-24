// Gameplay modes. Every system reads tuning from the active ModeConfig instead of hard-coding
// difficulty, so switching modes changes behaviour without touching the save or the world.
// Adding a tunable: add it here for BOTH modes, then read it via game.mode.<field>.

export type ModeId = 'realistic' | 'family';

export interface ModeConfig {
  id: ModeId;
  name: string;
  tagline: string;
  /** stat points lost per real minute (stats are 0..100) */
  hungerPerMin: number;
  thirstPerMin: number;
  energyPerMin: number;
  /** health lost per real minute while starving or dehydrated */
  starvationDamagePerMin: number;
  /** health regained per minute when fed and watered (> 50) */
  healthRegenPerMin: number;
  staminaDrainPerSec: number;
  staminaRegenPerSec: number;
  /** falls higher than this (m) hurt; Infinity disables fall damage */
  fallDamageHeight: number;
  fallDamagePerMetre: number;
  /** multiplier on recipe ingredient counts (rounded up, min 1) */
  craftCostMultiplier: number;
  /** seconds before a gathered resource grows back */
  resourceRespawnSec: number;
  /** what you lose when health reaches 0 */
  deathPenalty: 'lose-half-resources' | 'none';
  /** contextual hints and the objective tracker */
  guidance: boolean;
  /** how far around the player the map fills in (m) */
  mapReveal: number;
  /** 0 (harmless) … 1 (full threat); wildlife reads this in Phase 5 */
  wildlifeAggression: number;
  /** how graphic injuries look (Phase 3 injuries system) */
  injuryPresentation: 'realistic' | 'gentle';
}

export const MODES: Record<ModeId, ModeConfig> = {
  realistic: {
    id: 'realistic',
    name: 'Realistic Survival',
    tagline: 'Scarce resources, real consequences. Every night is earned.',
    hungerPerMin: 2.8,
    thirstPerMin: 4.2,
    energyPerMin: 2.2,
    starvationDamagePerMin: 9,
    healthRegenPerMin: 1,
    staminaDrainPerSec: 14,
    staminaRegenPerSec: 9,
    fallDamageHeight: 5,
    fallDamagePerMetre: 9,
    craftCostMultiplier: 1,
    resourceRespawnSec: 600,
    deathPenalty: 'lose-half-resources',
    guidance: false,
    mapReveal: 90,
    wildlifeAggression: 1,
    injuryPresentation: 'realistic',
  },
  family: {
    id: 'family',
    name: 'Family Friendly',
    tagline: 'The whole island, gentler survival. Explore, build and discover together.',
    hungerPerMin: 1.1,
    thirstPerMin: 1.5,
    energyPerMin: 0.9,
    starvationDamagePerMin: 2,
    healthRegenPerMin: 5,
    staminaDrainPerSec: 7,
    staminaRegenPerSec: 16,
    fallDamageHeight: Infinity,
    fallDamagePerMetre: 0,
    craftCostMultiplier: 0.6,
    resourceRespawnSec: 180,
    deathPenalty: 'none',
    guidance: true,
    mapReveal: 150,
    wildlifeAggression: 0.15,
    injuryPresentation: 'gentle',
  },
};
