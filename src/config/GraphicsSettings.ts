// LOW / MEDIUM / HIGH / ULTRA presets and the device-based recommendation.

export type Quality = 'low' | 'medium' | 'high' | 'ultra';

export interface GraphicsPreset {
  label: string;
  /** cap on devicePixelRatio */
  maxPixelRatio: number;
  /** multiplier on the capped ratio (adaptive resolution moves within 0.6..1 of this) */
  renderScale: number;
  shadows: boolean;
  shadowMapSize: number;
  shadowRadius: number;
  vegetationDensity: number;
  /** radius (m) of full-detail plants + shadows around the player */
  nearRadius: number;
  /** Trees between nearRadius and midRadius use the lite model; beyond it, impostor cards. */
  midRadius: number;
  viewDistance: number;
  terrainDetailDistance: number;
  waterDetail: number;
  antialias: boolean;
}

export const PRESETS: Record<Quality, GraphicsPreset> = {
  low:    { label: 'Low',    maxPixelRatio: 1,   renderScale: 0.85, shadows: false, shadowMapSize: 512,  shadowRadius: 30, vegetationDensity: 0.45, nearRadius: 40, midRadius: 100, viewDistance: 200, terrainDetailDistance: 160, waterDetail: 0.3, antialias: false },
  medium: { label: 'Medium', maxPixelRatio: 1.5, renderScale: 1,    shadows: true,  shadowMapSize: 1024, shadowRadius: 35, vegetationDensity: 0.7, nearRadius: 55, midRadius: 140,  viewDistance: 300, terrainDetailDistance: 220, waterDetail: 0.7, antialias: false },
  high:   { label: 'High',   maxPixelRatio: 2,   renderScale: 1,    shadows: true,  shadowMapSize: 2048, shadowRadius: 50, vegetationDensity: 0.9, nearRadius: 75, midRadius: 190, viewDistance: 420, terrainDetailDistance: 300, waterDetail: 1,   antialias: true },
  ultra:  { label: 'Ultra',  maxPixelRatio: 3,   renderScale: 1,    shadows: true,  shadowMapSize: 4096, shadowRadius: 70, vegetationDensity: 1, nearRadius: 100, midRadius: 260,    viewDistance: 600, terrainDetailDistance: 420, waterDetail: 1,   antialias: true },
};

export interface DeviceProfile { mobile: boolean; gpu: string; cores: number; memory: number; dpr: number; recommended: Quality; reason: string }

export function isMobileDevice(): boolean {
  const ua = navigator.userAgent;
  return /Android|iPhone|iPad|iPod|Mobile/i.test(ua) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(ua));
}

/** Pick a starting preset from what the browser tells us. Adaptive resolution fine-tunes from there. */
export function profileDevice(gl: WebGL2RenderingContext | WebGLRenderingContext | null): DeviceProfile {
  const mobile = isMobileDevice();
  let gpu = 'unknown';
  if (gl) {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    gpu = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
  }
  const cores = navigator.hardwareConcurrency || 4;
  const memory = (navigator as unknown as { deviceMemory?: number }).deviceMemory || 4;
  const dpr = window.devicePixelRatio || 1;
  const g = gpu.toLowerCase();
  let recommended: Quality;
  let reason: string;
  if (/swiftshader|llvmpipe|software/.test(g)) { recommended = 'low'; reason = 'software rendering detected'; }
  else if (mobile) {
    const strong = /apple/.test(g) || /adreno \(tm\) (6[4-9]\d|7\d\d|8\d\d)/.test(g) || /adreno.*(7[3-9]\d|8\d\d)/.test(g) || /mali-g(7[1-9]|[89]\d|\d{3})/.test(g) || /immortalis|xclipse/.test(g);
    recommended = strong && memory >= 4 ? 'medium' : 'low';
    reason = strong ? 'capable mobile GPU' : 'mobile device';
  } else {
    const discrete = /nvidia|geforce|rtx|gtx|radeon rx|radeon pro|arc a/.test(g);
    recommended = discrete ? 'ultra' : /apple m[1-9]/.test(g) ? 'high' : 'high';
    reason = discrete ? 'discrete GPU' : 'desktop';
    if (cores <= 4 && !discrete) { recommended = 'medium'; reason = 'desktop with few CPU cores'; }
  }
  return { mobile, gpu, cores, memory, dpr, recommended, reason };
}
