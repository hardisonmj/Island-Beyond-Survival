// All HTML UI: title, HUD, touch buttons, inventory/crafting, pause, settings.
// Reads game state each frame; changes game state only through Game's public methods.

import type { Game } from '../core/Game';
import { itemIcon } from './Icons';
import { MapView } from './MapView';
import { ITEMS, RECIPES, type ItemId } from '../config/Items';
import { MODES, type ModeId } from '../config/GameModes';
import { ROLL, journalEntry } from '../config/Story';
import { PRESETS, type Quality } from '../config/GraphicsSettings';
import { canCraft, recipeCost } from '../gameplay/Crafting';
import { saveSettings, type SaveData } from '../save/SaveSystem';

const h = (tag: string, cls = '', html = ''): HTMLElement => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html) e.innerHTML = html;
  return e;
};

/**
 * Buttons fire on pointerdown so a thumb gets an instant response (and works while the
 * other thumb holds the stick). They also fire on a bare `click`, which is all that
 * VoiceOver, keyboard Enter/Space and test automation send.
 * A real tap sends pointerdown and then click; the click is ignored for a short window
 * after ANY button's pointerdown, because a tap that opens a new screen can deliver its
 * click to whichever button is now under the finger.
 */
const CLICK_AFTER_TAP_MS = 700;
let lastButtonPointerDown = -Infinity;
function tapButton(el: HTMLElement, fn: () => void): void {
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault(); e.stopPropagation();
    lastButtonPointerDown = performance.now();
    fn();
  });
  el.addEventListener('click', (e) => {
    e.preventDefault(); e.stopPropagation();
    if (performance.now() - lastButtonPointerDown < CLICK_AFTER_TAP_MS) return;
    fn();
  });
}

const OBJECTIVES = [
  { id: 'prints', text: 'Follow the footprints', done: (g: Game) => !g.story.signs || g.journal.has('footprints') },
  { id: 'gather', text: 'Gather sticks, palm fronds and vine fiber', done: (g: Game) => g.inventory.count('stick') + g.inventory.count('frond') + g.inventory.count('fiber') >= 6 || g.stats.crafted > 0 || g.structures.count() > 0 },
  { id: 'water', text: 'Find fresh water: walk west along the beach', done: (g: Game) => g.journal.has('water') },
  { id: 'rope', text: 'Craft cordage from vine fiber (Bag → Craft)', done: (g: Game) => g.inventory.count('rope') > 0 || g.structures.count('leanto') > 0 },
  { id: 'shelter', text: 'Craft and place a lean-to shelter', done: (g: Game) => g.structures.count('leanto') > 0 },
  { id: 'fire', text: 'Craft and light a campfire', done: (g: Game) => g.structures.count('campfire') > 0 },
  { id: 'rest', text: 'Rest in your shelter', done: (g: Game) => g.env.day > 1 },
];

export class UI {
  private root: HTMLElement;
  private hud!: HTMLElement;
  private bars: Record<string, HTMLElement> = {};
  private clock!: HTMLElement;
  private prompt!: HTMLElement;
  private useBtn!: HTMLElement;
  private altBtn!: HTMLElement;
  private sprintBtn!: HTMLElement;
  private crouchBtn!: HTMLElement;
  private viewBtn!: HTMLElement;
  private stamina!: HTMLElement;
  private crosshair!: HTMLElement;
  private toasts!: HTMLElement;
  private buildBar!: HTMLElement;
  private buildReason!: HTMLElement;
  private objective!: HTMLElement;
  private perf!: HTMLElement;
  private fade!: HTMLElement;
  private underwater!: HTMLElement;
  private modal: HTMLElement | null = null;
  readonly map: MapView;
  private crouchToggle = false;
  private rested = false;
  private savedExists = false;

  constructor(private game: Game, root: HTMLElement) {
    this.root = root;
    this.map = new MapView(game);
    this.buildHUD();
    this.bindEvents();
  }

  // ---------- title / new game ----------

  async showTitle(): Promise<void> {
    const save = await this.game.saves.load();
    this.savedExists = !!save;
    this.hud.classList.add('hidden');
    const t = h('div', 'screen title');
    t.innerHTML = `
      <div class="title-card">
        <div class="logo">ISLAND</div>
        <div class="sub">Beyond Survival</div>
        <div class="menu"></div>
        <div class="foot">Build 0.1 · First playable · Wreck Coast</div>
      </div>`;
    const menu = t.querySelector('.menu')!;
    if (save) {
      const c = h('button', 'btn primary', `Continue <small>Day ${save.day} · ${MODES[save.mode]?.name ?? ''}</small>`);
      tapButton(c, () => { t.remove(); this.continueGame(save); });
      menu.appendChild(c);
    }
    const n = h('button', save ? 'btn' : 'btn primary', 'New game');
    tapButton(n, () => this.showModeSelect(t));
    const s = h('button', 'btn', 'Settings');
    tapButton(s, () => this.showSettings());
    const help = h('button', 'btn', 'How to play');
    tapButton(help, () => this.showHelp());
    menu.append(n, s, help);
    this.root.appendChild(t);
  }

  private showModeSelect(title: HTMLElement): void {
    const m = this.openModal('Choose your experience');
    for (const id of ['realistic', 'family'] as ModeId[]) {
      const mode = MODES[id];
      const card = h('button', `mode-card ${id}`, `<b>${mode.name}</b><span>${mode.tagline}</span>`);
      tapButton(card, () => {
        const go = () => { this.closeModal(); title.remove(); void this.game.saves.clear().then(() => this.showPrologue(id)); };
        if (this.savedExists) this.confirm('Start over? Your current island will be replaced.', go); else go();
      });
      m.appendChild(card);
    }
    m.appendChild(h('p', 'note', 'You can switch modes any time from the pause menu without losing progress.'));
  }

  /** The storm and roll call (scene 1.1). One tap, or any key, skips it. */
  private showPrologue(mode: ModeId): void {
    const el = h('button', 'prologue', '<div class="dark"></div><p aria-live="polite"></p><small>Tap to skip</small>');
    const text = el.querySelector('p')!, dark = el.querySelector('.dark') as HTMLElement;
    const skip = () => this.game.endPrologue();
    const key = (e: KeyboardEvent) => { e.preventDefault(); skip(); };
    tapButton(el, skip);
    window.addEventListener('keydown', key);
    this.root.appendChild(el);
    this.game.playPrologue(mode);
    const draw = () => {
      const p = this.game.prologue;
      if (!p) return;
      requestAnimationFrame(draw);
      dark.style.opacity = p.dark.toFixed(2);
      const line = p.line;
      if (text.textContent !== line) { text.textContent = line; text.classList.remove('in'); void text.offsetWidth; text.classList.add('in'); }
    };
    draw();
    const off = this.game.bus.on('prologue:done', () => {
      off();
      window.removeEventListener('keydown', key);
      el.remove();
      this.enterGame();
      this.fade.classList.add('on'); // the beach comes up out of the dark
      setTimeout(() => this.fade.classList.remove('on'), 350);
    });
  }

  private continueGame(save: SaveData): void {
    void this.game.applySave(save).then(() => {
      this.game.start();
      this.enterGame();
    });
  }

  enterGame(): void {
    this.hud.classList.remove('hidden');
    this.game.setPaused(false);
    if (this.game.mode.guidance || this.game.stats.collected === 0) {
      this.toast(this.isTouch() ? 'Left thumb moves, right thumb looks. Tap ✋ to pick things up.' : 'WASD move · mouse look (click to capture) · E interact · V switch view · I bag', 'info');
    }
  }

  private isTouch(): boolean { return document.body.classList.contains('touch') || matchMedia('(pointer: coarse)').matches; }

  // ---------- HUD ----------

  private buildHUD(): void {
    const hud = h('div', 'hud hidden');
    this.hud = hud;
    const stats = h('div', 'stats');
    for (const [k, icon, cls] of [['health', '❤', 'hp'], ['hunger', '🍖', 'food'], ['thirst', '💧', 'water'], ['energy', '⚡', 'energy']] as const) {
      const row = h('div', `stat ${cls}`, `<i>${icon}</i><div class="bar"><div class="fill"></div></div>`);
      this.bars[k] = row.querySelector('.fill') as HTMLElement;
      stats.appendChild(row);
    }
    this.objective = h('div', 'objective hidden');
    stats.appendChild(this.objective);
    hud.appendChild(stats);

    const top = h('div', 'topright');
    this.clock = h('div', 'clock');
    this.viewBtn = h('button', 'icon-btn', '3P');
    this.viewBtn.title = 'Switch view (V)';
    tapButton(this.viewBtn, () => this.game.setView(this.game.cam.view === 'first' ? 'third' : 'first'));
    const pause = h('button', 'icon-btn', '❚❚');
    pause.title = 'Pause (Esc)';
    tapButton(pause, () => this.showPause());
    const map = h('button', 'icon-btn map-btn', '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14"/></svg>');
    map.title = 'Map (M)';
    map.setAttribute('aria-label', 'Map');
    tapButton(map, () => this.showMap());
    top.append(this.clock, this.viewBtn, map, pause);
    hud.appendChild(top);

    this.crosshair = h('div', 'crosshair');
    this.stamina = h('div', 'stamina', '<div class="fill"></div>');
    this.prompt = h('div', 'prompt hidden');
    this.toasts = h('div', 'toasts');
    hud.append(this.crosshair, this.stamina, this.prompt, this.toasts);

    // touch action cluster
    const actions = h('div', 'actions');
    const jump = h('button', 'act jump', '⤒<small>Jump</small>');
    tapButton(jump, () => this.game.input.press('jump'));
    this.useBtn = h('button', 'act use disabled', '✋<small>Use</small>');
    tapButton(this.useBtn, () => this.game.input.press('interact'));
    this.altBtn = h('button', 'act small alt hidden', '💧<small>Drink</small>');
    tapButton(this.altBtn, () => this.game.input.press('interact2'));
    this.sprintBtn = h('button', 'act small sprint', '»<small>Run</small>');
    tapButton(this.sprintBtn, () => { this.game.input.sprintToggle = !this.game.input.sprintToggle; });
    this.crouchBtn = h('button', 'act small crouch', '⌄<small>Crouch</small>');
    tapButton(this.crouchBtn, () => { this.crouchToggle = !this.crouchToggle; this.game.input.crouch = this.crouchToggle; });
    const bag = h('button', 'act small bag', '🎒<small>Bag</small>');
    tapButton(bag, () => this.showInventory());
    actions.append(this.sprintBtn, this.crouchBtn, bag, this.altBtn, this.useBtn, jump);
    hud.appendChild(actions);

    this.buildBar = h('div', 'buildbar hidden');
    this.buildReason = h('div', 'reason');
    const rot = h('button', 'btn', '⟳ Rotate');
    tapButton(rot, () => this.game.input.press('rotate'));
    const ok = h('button', 'btn primary', '✓ Build');
    tapButton(ok, () => this.game.input.press('place'));
    const cancel = h('button', 'btn', '✕');
    tapButton(cancel, () => this.game.input.press('cancel'));
    const row = h('div', 'row');
    row.append(rot, ok, cancel);
    this.buildBar.append(this.buildReason, row);
    hud.appendChild(this.buildBar);

    this.perf = h('div', 'perf hidden');
    hud.appendChild(this.perf);
    this.fade = h('div', 'fade');
    this.underwater = h('div', 'underwater');
    this.root.append(this.underwater, hud, this.fade);
  }

  private bindEvents(): void {
    const b = this.game.bus;
    b.on('toast', (t) => this.toast(t.text, t.kind, t.ms));
    b.on('resource:collected', (r) => this.toast(`+1 ${ITEMS[r.kind as ItemId].name}`, 'good', 1400));
    b.on('player:rested', () => {
      this.rested = true;
      if (this.game.sleepFade) return; // a night's sleep has its own fade, driven in update()
      this.fade.classList.add('on'); setTimeout(() => this.fade.classList.remove('on'), 900);
    });
    b.on('player:died', () => { this.fade.classList.add('on'); setTimeout(() => this.fade.classList.remove('on'), 1600); });
  }

  toast(text: string, kind: 'info' | 'good' | 'warn' = 'info', ms = 3800): void {
    const t = h('div', `toast ${kind}`, text);
    this.toasts.appendChild(t);
    while (this.toasts.children.length > 3) this.toasts.firstChild!.remove();
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 400); }, ms);
  }

  /** Called every frame. */
  update(): void {
    const g = this.game;
    const inp = g.input;
    if (inp.consume('pause')) { if (this.modal) this.closeModal(); else if (g.running) this.showPause(); }
    if (inp.consume('inventory') && g.running) { if (this.modal) this.closeModal(); else this.showInventory(); }
    if (inp.consume('map') && g.running) { if (this.map.isOpen) this.closeModal(); else if (!this.modal) this.showMap(); }
    if (!g.running) return;

    const s = g.survival;
    this.bars.health.style.width = `${s.health}%`;
    this.bars.hunger.style.width = `${s.hunger}%`;
    this.bars.thirst.style.width = `${s.thirst}%`;
    this.bars.energy.style.width = `${s.energy}%`;
    for (const k of ['health', 'hunger', 'thirst', 'energy'] as const) this.bars[k].parentElement!.parentElement!.classList.toggle('low', s[k] < 20);
    const hr = Math.floor(g.env.hour), mn = Math.floor((g.env.hour % 1) * 60);
    this.clock.textContent = `Day ${g.env.day} · ${String(hr).padStart(2, '0')}:${String(mn).padStart(2, '0')}`;
    this.viewBtn.textContent = g.cam.view === 'first' ? '1P' : '3P';
    this.crosshair.classList.toggle('on', g.cam.isFirstPerson);
    const st = g.player.stamina;
    this.stamina.classList.toggle('on', st < 99);
    (this.stamina.firstChild as HTMLElement).style.width = `${st}%`;
    this.sprintBtn.classList.toggle('active', inp.sprintToggle);
    this.crouchBtn.classList.toggle('active', inp.crouch);

    const it = g.interaction;
    if (it) {
      this.prompt.classList.remove('hidden');
      const alt = it.secondary;
      this.prompt.textContent = this.isTouch()
        ? (alt ? `${it.label} · ${alt.label}` : it.label)
        : (alt ? `[E] ${it.label} · [G] ${alt.label}` : `[E] ${it.label}`);
      this.altBtn.classList.toggle('hidden', !alt);
      this.useBtn.classList.remove('disabled');
      this.useBtn.innerHTML = `${it.kind === 'pickup' ? '✋' : it.kind === 'drink' ? '💧' : it.kind === 'use' ? '⛺' : 'ℹ'}<small>${it.kind === 'pickup' ? 'Pick up' : it.kind === 'drink' ? 'Drink' : 'Use'}</small>`;
    } else {
      this.prompt.classList.add('hidden');
      this.useBtn.classList.add('disabled');
      this.altBtn.classList.add('hidden');
    }

    const placing = g.structures.placing;
    this.buildBar.classList.toggle('hidden', !placing);
    this.hud.classList.toggle('building', !!placing);
    if (placing) this.buildReason.textContent = g.structures.ghostValid ? (this.isTouch() ? 'Turn to aim. Tap Build.' : 'R rotate · Enter/F build · Q cancel') : g.structures.ghostReason;

    // objective tracker (guidance)
    if (g.mode.guidance) {
      const next = OBJECTIVES.find((o) => !(o.done(g) || (o.id === 'rest' && this.rested)));
      this.objective.classList.toggle('hidden', !next);
      this.objective.textContent = next ? `▸ ${next.text}` : '';
    } else this.objective.classList.add('hidden');

    this.underwater.classList.toggle('on', g.cam.underwater.active);
    // Night's sleep: opacity follows game time (so it holds if paused). .fade never takes touches.
    const sleep = g.sleepFade;
    this.fade.classList.toggle('sleep', sleep > 0);
    this.fade.style.opacity = sleep > 0 ? sleep.toFixed(2) : '';
    this.perf.classList.toggle('hidden', !g.settings.showStats);
    if (g.settings.showStats) {
      const info = g.renderer.info.render;
      this.perf.textContent = `${g.fps.toFixed(0)} fps · ${g.frameMs.toFixed(1)} ms · ${info.calls} draws · ${(info.triangles / 1000).toFixed(0)}k tris · ${PRESETS[g.quality].label} @${g.pixelRatio.toFixed(2)}x`;
    }
  }

  // ---------- modals ----------

  private openModal(title: string, wide = false): HTMLElement {
    this.closeModal(false);
    this.game.setPaused(true);
    const m = h('div', 'screen modal-wrap');
    const card = h('div', `modal ${wide ? 'wide' : ''}`);
    const head = h('div', 'modal-head', `<span>${title}</span>`);
    const x = h('button', 'icon-btn', '✕');
    tapButton(x, () => this.closeModal());
    head.appendChild(x);
    const body = h('div', 'modal-body');
    card.append(head, body);
    m.appendChild(card);
    m.addEventListener('pointerdown', (e) => { if (e.target === m) this.closeModal(); });
    this.root.appendChild(m);
    this.modal = m;
    return body;
  }

  closeModal(resume = true): void {
    if (this.modal) { this.modal.remove(); this.modal = null; }
    if (resume && this.game.running) this.game.setPaused(false);
  }

  private confirm(text: string, yes: () => void): void {
    const m = this.openModal('Are you sure?');
    m.appendChild(h('p', '', text));
    const row = h('div', 'row');
    const y = h('button', 'btn primary', 'Yes');
    tapButton(y, () => { yes(); });
    const n = h('button', 'btn', 'Cancel');
    tapButton(n, () => this.closeModal());
    row.append(y, n);
    m.appendChild(row);
  }

  showInventory(tab: 'bag' | 'craft' = 'bag'): void {
    const g = this.game;
    const body = this.openModal('Bag', true);
    const tabs = h('div', 'tabs');
    const bagT = h('button', `tab ${tab === 'bag' ? 'on' : ''}`, 'Items');
    const craftT = h('button', `tab ${tab === 'craft' ? 'on' : ''}`, 'Craft');
    tapButton(bagT, () => this.showInventory('bag'));
    tapButton(craftT, () => this.showInventory('craft'));
    const journalT = h('button', 'tab', 'Journal');
    tapButton(journalT, () => this.showJournal(tab));
    tabs.append(bagT, craftT, journalT);
    body.appendChild(tabs);
    if (tab === 'bag') {
      const items = g.inventory.entries();
      if (!items.length) body.appendChild(h('p', 'note', 'Empty. Walk up to sticks, stones, fronds and coconuts and pick them up.'));
      const grid = h('div', 'grid');
      for (const [id, n] of items) {
        const def = ITEMS[id];
        const cell = h('div', 'item', `<div class="ic">${itemIcon(id)}</div><div class="nm">${def.name}</div><div class="ct">×${n}</div>`);
        const actionLabel = def.food ? 'Eat' : def.placeable ? 'Place' : '';
        if (actionLabel) {
          const b = h('button', 'btn tiny primary', actionLabel);
          tapButton(b, () => { g.useItem(id); if (def.placeable) this.closeModal(); else this.showInventory('bag'); });
          cell.appendChild(b);
        }
        cell.title = def.desc;
        grid.appendChild(cell);
      }
      body.appendChild(grid);
    } else {
      for (const r of RECIPES) {
        const def = ITEMS[r.output];
        const cost = recipeCost(r, g.mode);
        const ok = canCraft(r, g.inventory, g.mode);
        const reqs = Object.entries(cost).map(([id, n]) => {
          const have = g.inventory.count(id as ItemId);
          return `<span class="req ${have >= (n as number) ? 'ok' : ''}" title="${ITEMS[id as ItemId].name}">${itemIcon(id as ItemId)} ${have}/${n}</span>`;
        }).join('');
        const row = h('div', 'recipe', `<div class="ic">${itemIcon(def.id)}</div><div class="info"><b>${def.name}</b><div class="reqs">${reqs}</div><small>${r.hint}</small></div>`);
        const b = h('button', `btn ${ok ? 'primary' : 'disabled'}`, 'Craft');
        tapButton(b, () => {
          const err = g.craft(r.id);
          if (err) this.toast(err, 'warn'); else this.toast(`Crafted ${def.name}`, 'good');
          this.showInventory('craft');
        });
        row.appendChild(b);
        body.appendChild(row);
      }
    }
  }

  /** The Roll and the journal entries. Opens from the bag; Back returns to the tab it came from, ✕ to the game. */
  showJournal(from: 'bag' | 'craft' = 'bag'): void {
    const { journal, mode } = this.game;
    const body = this.openModal('Journal', true);
    const back = h('button', 'btn', '‹ Back to bag');
    tapButton(back, () => this.showInventory(from));

    const found = new Set([1, ...journal.found]);
    const roll = h('ol', 'roll');
    ROLL.forEach((p, i) => {
      const got = found.has(i + 1);
      roll.appendChild(h('li', got ? 'found' : '', `<i>${i + 1}</i>${got ? `<span><b>${p.name}</b><small>${p.role}</small></span>` : '<span class="blank" aria-label="not found"></span>'}`));
    });

    const entries = journal.entries.map((id) => journalEntry(id, mode.id)).filter((e) => e !== null);
    body.append(back, h('h4', '', `The Roll · ${found.size} of ${ROLL.length}`), roll, h('h4', '', 'Entries'));
    if (!entries.length) body.appendChild(h('p', 'note', 'Nothing written yet.'));
    for (const e of entries) body.appendChild(h('div', 'entry', `<b>${e.title}</b><p>${e.text}</p>`));
  }

  /** The map of where you have been. Drag to move it, pinch or + / − to zoom. */
  showMap(): void {
    const body = this.openModal('Map', true);
    body.parentElement!.classList.add('map');
    const view = document.createElement('canvas');
    view.setAttribute('role', 'img');
    view.setAttribute('aria-label', 'Map of the places you have explored');
    const tools = h('div', 'map-tools');
    for (const [label, name, fn] of [['+', 'Zoom in', () => this.map.zoom(1.5)], ['−', 'Zoom out', () => this.map.zoom(1 / 1.5)], ['Me', 'Centre on me', () => this.map.centre()]] as const) {
      const b = h('button', 'icon-btn', label);
      b.setAttribute('aria-label', name);
      tapButton(b, fn);
      tools.appendChild(b);
    }
    body.append(view, tools);
    this.map.open(view);
  }

  showPause(): void {
    const g = this.game;
    const body = this.openModal('Paused');
    const add = (label: string, fn: () => void, cls = 'btn') => { const b = h('button', cls, label); tapButton(b, fn); body.appendChild(b); return b; };
    add('Resume', () => this.closeModal(), 'btn primary');
    add('Save game', () => { void g.save().then((ok) => this.toast(ok ? 'Game saved' : 'Could not save — storage is blocked in this browser', ok ? 'good' : 'warn')); });
    const other: ModeId = g.mode.id === 'realistic' ? 'family' : 'realistic';
    add(`Switch to ${MODES[other].name}`, () => this.confirm(`Switch to ${MODES[other].name}? Your island, items and buildings stay exactly as they are.`, () => { g.setMode(other); this.closeModal(); }));
    add('Settings', () => this.showSettings());
    add('How to play', () => this.showHelp());
    add('Quit to title', () => { void g.save().then(() => location.reload()); });
    body.appendChild(h('p', 'note', `Mode: ${g.mode.name}`));
  }

  showSettings(): void {
    const g = this.game;
    const body = this.openModal('Settings');
    const q = h('div', 'field', '<label>Graphics</label>');
    const sel = h('div', 'seg');
    for (const k of Object.keys(PRESETS) as Quality[]) {
      const b = h('button', `seg-b ${g.quality === k ? 'on' : ''}`, PRESETS[k].label + (g.device.recommended === k ? ' ★' : ''));
      tapButton(b, () => { g.applyQuality(k); this.showSettings(); if (PRESETS[k].antialias !== g.renderer.getContextAttributes()?.antialias) this.toast('Anti-aliasing changes apply next time you open the game', 'info'); });
      sel.appendChild(b);
    }
    q.appendChild(sel);
    q.appendChild(h('small', '', `★ recommended for this device (${g.device.reason})`));
    body.appendChild(q);

    const slider = (label: string, min: number, max: number, step: number, val: number, set: (v: number) => void) => {
      const f = h('div', 'field', `<label>${label}</label>`);
      const i = document.createElement('input');
      i.type = 'range'; i.min = String(min); i.max = String(max); i.step = String(step); i.value = String(val);
      i.addEventListener('input', () => set(Number(i.value)));
      f.appendChild(i);
      body.appendChild(f);
    };
    slider('Look sensitivity', 0.3, 2.5, 0.05, g.settings.lookSensitivity, (v) => { g.settings.lookSensitivity = v; g.input.settings.lookSensitivity = v; saveSettings(g.settings); });
    slider('Volume', 0, 1, 0.05, g.settings.audio, (v) => { g.settings.audio = v; g.audio.volume = v; saveSettings(g.settings); });
    const toggle = (label: string, val: boolean, set: (v: boolean) => void) => {
      const f = h('label', 'check');
      const i = document.createElement('input');
      i.type = 'checkbox'; i.checked = val;
      i.addEventListener('change', () => set(i.checked));
      f.append(i, document.createTextNode(' ' + label));
      body.appendChild(f);
    };
    toggle('Invert look up/down', g.settings.invertY, (v) => { g.settings.invertY = v; g.input.settings.invertY = v; saveSettings(g.settings); });
    toggle('Show performance stats', g.settings.showStats, (v) => { g.settings.showStats = v; saveSettings(g.settings); });
  }

  showHelp(): void {
    const body = this.openModal('How to play');
    body.innerHTML += `
      <p><b>You washed up on the Wreck Coast.</b> Gather what the sea and jungle offer, craft a shelter, and survive your first nights.</p>
      <h4>Phone</h4>
      <ul><li>Left thumb: move (push to the edge to run)</li><li>Right thumb: look · pinch to zoom in third person</li><li>✋ pick up / use · 💧 drink when it appears beside ✋ · ⤒ jump · » run · ⌄ crouch · 🎒 bag</li><li>The map button fills in as you explore · 3P/1P switches view any time</li></ul>
      <h4>Keyboard & mouse</h4>
      <ul><li>WASD move · Shift run · C crouch · Space jump</li><li>Click to capture the mouse · wheel zooms</li><li>E pick up / use · G second action (e.g. drink) · V switch view · I bag · M map · Esc pause</li></ul>
      <h4>Surviving</h4>
      <ul><li>Coconuts restore food and water. Drink from Kahu Creek, never the sea.</li><li>Cordage comes from vine fiber in the jungle.</li><li>Rest in your shelter to recover energy; at night you sleep until dawn.</li></ul>`;
  }
}
