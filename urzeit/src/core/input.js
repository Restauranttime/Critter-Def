// Eingabe: Touch (linker Daumen = Laufen, rechts wischen = Umschauen), Tastatur und Maus.
// Knöpfe der Oberfläche setzen input.btn[name] (gedrückt) und lösen input.tap(name) aus.
export class Input {
  constructor(el) {
    this.el = el;
    this.move = { x: 0, y: 0 };      // -1..1, y = vorwärts
    this.look = { x: 0, y: 0 };      // Pixel seit letzter Runde
    this.btn = {};                   // gehaltene Knöpfe
    this.taps = new Set();           // einmalige Auslöser in dieser Runde
    this.stick = null;               // {id, ox, oy, x, y}
    this.lookTouch = null;
    this.keys = new Set();
    this.lookSens = 1;
    this.autoRun = false;
    this.mouseLook = false;
    this.stickRadius = 58;
    this.onStick = null;             // Rückruf zum Zeichnen des Sticks
    this.leftZone = 0.42;            // Anteil der Breite für den Lauf-Stick
    this.fixedStick = true;          // Stick bleibt an seinem Platz (sonst dort, wo der Daumen aufsetzt)
    this.stickHome = null;           // () => {x, y}: Mitte des festen Sticks (von der Oberfläche)
    this.enabled = true;
    el.addEventListener('touchstart', (e) => this._ts(e), { passive: false });
    el.addEventListener('touchmove', (e) => this._tm(e), { passive: false });
    el.addEventListener('touchend', (e) => this._te(e), { passive: false });
    el.addEventListener('touchcancel', (e) => this._te(e), { passive: false });
    window.addEventListener('keydown', (e) => { if (e.target.tagName === 'INPUT') return; this.keys.add(e.code); this._key(e.code, true); });
    window.addEventListener('keyup', (e) => { this.keys.delete(e.code); this._key(e.code, false); });
    window.addEventListener('blur', () => { this.keys.clear(); this.btn = {}; });
    el.addEventListener('mousedown', (e) => {
      if (e.button === 0) { this.btn.attack = true; this.taps.add('attack'); }
      if (e.button === 2) { this.btn.aim = true; this.taps.add('aim'); }
      if (!document.pointerLockElement && this.pointerLock) el.requestPointerLock?.();
      this._md = { x: e.clientX, y: e.clientY };
    });
    window.addEventListener('mouseup', (e) => { if (e.button === 0) this.btn.attack = false; if (e.button === 2) this.btn.aim = false; this._md = null; });
    window.addEventListener('mousemove', (e) => {
      if (document.pointerLockElement === el) { this.look.x += e.movementX * 0.8; this.look.y += e.movementY * 0.8; }
      else if (this._md && !this.pointerLock) { this.look.x += e.clientX - this._md.x; this.look.y += e.clientY - this._md.y; this._md = { x: e.clientX, y: e.clientY }; }
    });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('wheel', (e) => { this.wheel = (this.wheel || 0) + Math.sign(e.deltaY); }, { passive: true });
  }

  _key(code, down) {
    const map = { Space: 'jump', ShiftLeft: 'sprint', ShiftRight: 'sprint', KeyE: 'use', KeyC: 'crouch', KeyF: 'use', KeyQ: 'whistle', KeyR: 'reload', KeyV: 'camera', KeyI: 'inventory', Tab: 'inventory', KeyM: 'map', KeyB: 'build', Escape: 'menu' };
    const b = map[code];
    if (b) { this.btn[b] = down; if (down) this.taps.add(b); }
    if (down && /^Digit[0-9]$/.test(code)) this.taps.add('slot' + ((+code.slice(5) + 9) % 10));
  }

  _ts(e) {
    if (!this.enabled) return;
    for (const t of e.changedTouches) {
      if (t.target !== this.el) continue;
      e.preventDefault();
      const leftSide = t.clientX < window.innerWidth * this.leftZone;
      const home = this.fixedStick ? this.stickHome?.() : null;
      // fester Stick: nur Berührungen in seiner Nähe steuern das Laufen, der Rest der linken Seite dreht die Kamera
      const onStick = home ? Math.hypot(t.clientX - home.x, t.clientY - home.y) < this.stickRadius * 2.4 : leftSide;
      if (onStick && !this.stick) {
        this.stick = { id: t.identifier, ox: home ? home.x : t.clientX, oy: home ? home.y : t.clientY, x: t.clientX, y: t.clientY, t0: performance.now(), fixed: !!home };
        if (this.autoRun) this.autoRun = false;
        this.onStick?.(this.stick);
      } else if (!this.lookTouch) {
        this.lookTouch = { id: t.identifier, x: t.clientX, y: t.clientY, sx: t.clientX, sy: t.clientY, t0: performance.now(), moved: 0 };
      }
    }
  }
  _tm(e) {
    for (const t of e.changedTouches) {
      if (this.stick && t.identifier === this.stick.id) {
        e.preventDefault();
        this.stick.x = t.clientX; this.stick.y = t.clientY;
        // Stick-Mitte folgt, wenn man weit über den Rand zieht
        const dx = this.stick.x - this.stick.ox, dy = this.stick.y - this.stick.oy, d = Math.hypot(dx, dy), R = this.stickRadius;
        if (!this.stick.fixed && d > R * 1.25) { this.stick.ox += dx / d * (d - R * 1.25); this.stick.oy += dy / d * (d - R * 1.25); }
        this.onStick?.(this.stick);
      } else if (this.lookTouch && t.identifier === this.lookTouch.id) {
        e.preventDefault();
        const dx = t.clientX - this.lookTouch.x, dy = t.clientY - this.lookTouch.y;
        this.look.x += dx; this.look.y += dy;
        this.lookTouch.moved += Math.abs(dx) + Math.abs(dy);
        this.lookTouch.x = t.clientX; this.lookTouch.y = t.clientY;
      }
    }
  }
  _te(e) {
    for (const t of e.changedTouches) {
      if (this.stick && t.identifier === this.stick.id) {
        // Auto-Laufen: Stick ganz nach vorne gezogen und losgelassen
        const dx = this.stick.x - this.stick.ox, dy = this.stick.y - this.stick.oy;
        if (this.autoRunEnabled && dy < -this.stickRadius * 0.95 && Math.abs(dx) < this.stickRadius * 0.5) this.autoRun = true;
        this.stick = null;
        this.onStick?.(null);
      } else if (this.lookTouch && t.identifier === this.lookTouch.id) {
        // kurzer Tipp ohne Bewegung = Bildschirm-Tipp (z. B. Gegenstand antippen)
        if (this.lookTouch.moved < 10 && performance.now() - this.lookTouch.t0 < 300) this.screenTap = { x: t.clientX, y: t.clientY };
        this.lookTouch = null;
      }
    }
  }

  // Einmal pro Runde aufrufen; danach sind look und taps zurückgesetzt
  poll() {
    let mx = 0, my = 0;
    if (this.stick) {
      const dx = this.stick.x - this.stick.ox, dy = this.stick.y - this.stick.oy, R = this.stickRadius;
      mx = Math.max(-1, Math.min(1, dx / R)); my = Math.max(-1, Math.min(1, -dy / R));
      const l = Math.hypot(mx, my); if (l > 1) { mx /= l; my /= l; }
      // Totzone
      if (l < 0.12) { mx = 0; my = 0; }
    }
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) my += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) my -= 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) mx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) mx += 1;
    if (this.autoRun && !this.stick) { my = 1; mx = 0; }
    const l = Math.hypot(mx, my); if (l > 1) { mx /= l; my /= l; }
    const out = {
      move: { x: mx, y: my },
      stickFull: this.stick ? Math.hypot(this.stick.x - this.stick.ox, this.stick.y - this.stick.oy) > this.stickRadius * 0.92 : false,
      look: { x: this.look.x * this.lookSens, y: this.look.y * this.lookSens },
      btn: this.btn,
      taps: this.taps,
      screenTap: this.screenTap,
      wheel: this.wheel || 0,
    };
    this.look.x = 0; this.look.y = 0;
    this.taps = new Set();
    this.screenTap = null;
    this.wheel = 0;
    return out;
  }

  press(name) { this.btn[name] = true; this.taps.add(name); }
  release(name) { this.btn[name] = false; }
}
