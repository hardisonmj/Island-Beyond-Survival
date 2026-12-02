// Entry point: show the loading screen, build the game, then hand over to the title menu.

import './styles.css';
import { Game } from './core/Game';
import { World } from './world/World';
import { UI } from './ui/UI';
import { installQA } from './qa/QAHooks';

const loading = document.getElementById('loading')!;
const bar = loading.querySelector('.load-fill') as HTMLElement;
const label = loading.querySelector('.load-label') as HTMLElement;

function fail(e: unknown): void {
  console.error(e);
  label.textContent = 'This device could not start the game (WebGL 2 is required). ' + String((e as Error)?.message ?? e);
  loading.classList.add('error');
}

async function boot(): Promise<void> {
  const canvas = document.getElementById('game') as HTMLCanvasElement;
  const touch = document.getElementById('touch-layer')!;
  const ui = document.getElementById('ui')!;
  const progress = (p: number, l: string) => { bar.style.width = `${Math.round(p * 100)}%`; label.textContent = l; };
  // let the loading screen paint before heavy work
  await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 30)));
  progress(0.05, 'Shaping the island');
  const world = await World.load(); // terrain grids are baked in a Web Worker, so this bar keeps moving
  const game = new Game(canvas, touch, world, progress);
  const hud = new UI(game, ui);
  const tick = () => { requestAnimationFrame(tick); hud.update(); };
  game.loop();
  tick();
  installQA(game, hud);
  if (!(window as unknown as { __qa?: unknown }).__qa || !document.querySelector('.hud:not(.hidden)')) await hud.showTitle();
  loading.classList.add('done');
  setTimeout(() => loading.remove(), 700);
}

boot().catch(fail);
