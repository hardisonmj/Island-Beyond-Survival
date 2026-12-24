// Unified input. Keyboard/mouse and touch both write into one InputState; gameplay only reads that.
// Camera look on touch is independent of the perspective system (directive §1A).

export type Action = 'jump' | 'interact' | 'interact2' | 'view' | 'inventory' | 'map' | 'pause' | 'rotate' | 'place' | 'cancel' | 'use';

export interface InputSettings { lookSensitivity: number; invertY: boolean }

export class Input {
  move = { x: 0, y: 0 };
  look = { x: 0, y: 0 };
  zoom = 0;
  sprint = false;
  sprintToggle = false;
  crouch = false;
  jumpHeld = false;
  private pressed = new Set<Action>();
  private keys = new Set<string>();
  settings: InputSettings = { lookSensitivity: 1, invertY: false };
  /** UI sets this while menus are open so the game ignores input. */
  blocked = false;
  touchActive = false;
  private joy = { id: -1, ox: 0, oy: 0, x: 0, y: 0 };
  private lookPointers = new Map<number, { x: number; y: number }>();
  private pinchDist = 0;
  private joyBase!: HTMLDivElement;
  private joyKnob!: HTMLDivElement;

  constructor(_canvas: HTMLCanvasElement, private touchLayer: HTMLElement) {
    window.addEventListener('keydown', (e) => this.onKey(e, true));
    window.addEventListener('keyup', (e) => this.onKey(e, false));
    window.addEventListener('blur', () => { this.keys.clear(); this.updateKeyMove(); this.sprint = false; this.crouch = false; this.jumpHeld = false; });
    // The touch layer sits over the canvas, so mouse capture is requested on it.
    touchLayer.addEventListener('click', () => {
      if (!this.blocked && !this.touchActive && document.pointerLockElement !== touchLayer) {
        try { void (touchLayer.requestPointerLock?.() as unknown as Promise<void> | undefined)?.catch?.(() => {}); } catch { /* unsupported */ }
      }
    });
    document.addEventListener('mousemove', (e) => {
      if (document.pointerLockElement === touchLayer && !this.blocked) { this.look.x += e.movementX; this.look.y += e.movementY; }
    });
    touchLayer.addEventListener('wheel', (e) => { this.zoom += Math.sign(e.deltaY); e.preventDefault(); }, { passive: false });
    this.setupTouch();
  }

  press(a: Action): void { this.pressed.add(a); }
  /** Returns true once per press. */
  consume(a: Action): boolean { const had = this.pressed.has(a); this.pressed.delete(a); return had; }
  clearPresses(): void { this.pressed.clear(); }

  takeLook(): { x: number; y: number } {
    const s = this.settings.lookSensitivity;
    const out = { x: this.look.x * s, y: this.look.y * s * (this.settings.invertY ? -1 : 1) };
    this.look.x = this.look.y = 0;
    return out;
  }

  takeZoom(): number { const z = this.zoom; this.zoom = 0; return z; }

  get sprinting(): boolean { return this.sprint || this.sprintToggle; }

  private onKey(e: KeyboardEvent, down: boolean): void {
    const k = e.code;
    if (down && e.repeat) return;
    if (down) this.keys.add(k); else this.keys.delete(k);
    if (down) {
      if (k === 'Escape') this.press('pause');
      if (this.blocked && k !== 'KeyI' && k !== 'Tab' && k !== 'KeyM') return;
      if (k === 'Space') this.press('jump');
      if (k === 'KeyE') this.press('interact');
      if (k === 'KeyG') this.press('interact2');
      if (k === 'KeyV') this.press('view');
      if (k === 'KeyI' || k === 'Tab') { this.press('inventory'); e.preventDefault(); }
      if (k === 'KeyM') this.press('map');
      if (k === 'KeyR') this.press('rotate');
      if (k === 'Enter' || k === 'KeyF') this.press('place');
      if (k === 'KeyQ') this.press('cancel');
    }
    if (k === 'Space') this.jumpHeld = down;
    if (k === 'ShiftLeft' || k === 'ShiftRight') this.sprint = down;
    if (k === 'KeyC' || k === 'ControlLeft') this.crouch = down;
    this.updateKeyMove();
  }

  private updateKeyMove(): void {
    if (this.joy.id !== -1) return;
    const k = this.keys;
    this.move.x = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    this.move.y = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
  }

  private setupTouch(): void {
    const L = this.touchLayer;
    this.joyBase = document.createElement('div');
    this.joyBase.className = 'joy-base';
    this.joyKnob = document.createElement('div');
    this.joyKnob.className = 'joy-knob';
    this.joyBase.appendChild(this.joyKnob);
    L.appendChild(this.joyBase);
    const R = 55; // joystick radius in px

    L.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse') return;
      this.touchActive = true;
      document.body.classList.add('touch');
      if (this.blocked) return;
      try { L.setPointerCapture(e.pointerId); } catch { /* the finger already lifted */ }
      const leftSide = e.clientX < window.innerWidth * 0.42;
      if (leftSide && this.joy.id === -1) {
        this.joy = { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: e.clientX, y: e.clientY };
        this.joyBase.style.left = `${e.clientX}px`;
        this.joyBase.style.top = `${e.clientY}px`;
        this.joyBase.classList.add('on');
        this.joyKnob.style.transform = 'translate(-50%, -50%)';
      } else {
        this.lookPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (this.lookPointers.size === 2) this.pinchDist = this.pointerSpread();
      }
      e.preventDefault();
    });
    L.addEventListener('pointermove', (e) => {
      if (e.pointerId === this.joy.id) {
        let dx = e.clientX - this.joy.ox, dy = e.clientY - this.joy.oy;
        const d = Math.hypot(dx, dy);
        if (d > R) { dx = (dx / d) * R; dy = (dy / d) * R; }
        this.joyKnob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
        const mag = Math.min(1, d / R);
        const dead = 0.12;
        const k = mag < dead ? 0 : (mag - dead) / (1 - dead) / Math.max(mag, 1e-3);
        this.move.x = (dx / R) * k * (d > R ? 1 : 1);
        this.move.y = (-dy / R) * k;
        // push the stick to the rim to run
        this.sprint = d >= R * 0.98 && mag > 0.95;
      } else if (this.lookPointers.has(e.pointerId)) {
        const p = this.lookPointers.get(e.pointerId)!;
        if (this.lookPointers.size === 2) {
          const before = this.pinchDist;
          p.x = e.clientX; p.y = e.clientY;
          this.pinchDist = this.pointerSpread();
          this.zoom += (before - this.pinchDist) * 0.03;
        } else {
          this.look.x += (e.clientX - p.x) * 2.2;
          this.look.y += (e.clientY - p.y) * 2.2;
          p.x = e.clientX; p.y = e.clientY;
        }
      }
      e.preventDefault();
    });
    const end = (e: PointerEvent) => {
      if (e.pointerId === this.joy.id) {
        this.joy.id = -1;
        this.move.x = this.move.y = 0;
        this.sprint = false;
        this.joyBase.classList.remove('on');
        this.updateKeyMove();
      }
      this.lookPointers.delete(e.pointerId);
    };
    L.addEventListener('pointerup', end);
    L.addEventListener('pointercancel', end);
  }

  private pointerSpread(): number {
    const p = [...this.lookPointers.values()];
    return p.length < 2 ? 0 : Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
  }

  /** QA/automation: drive the stick directly. */
  setStick(x: number, y: number): void { this.move.x = x; this.move.y = y; }

  releaseAll(): void {
    this.move.x = this.move.y = 0;
    this.sprint = this.crouch = this.jumpHeld = false;
    this.joy.id = -1;
    this.lookPointers.clear();
    this.joyBase.classList.remove('on');
  }
}
