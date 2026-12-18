// Kleine DOM-Helfer und Symbole (eigene SVG-Zeichnungen).
export function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  if (attrs) for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'html') el.innerHTML = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(3)) if (c != null && c !== false) el.append(c.nodeType ? c : document.createTextNode(String(c)));
  return el;
}
export const $ = (sel, root = document) => root.querySelector(sel);
export function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); return el; }

// Schnelles Antippen auf Touch und Klick
export function tap(el, fn) {
  let t0 = 0, sx = 0, sy = 0, moved = false;
  el.addEventListener('pointerdown', (e) => { t0 = performance.now(); sx = e.clientX; sy = e.clientY; moved = false; });
  el.addEventListener('pointermove', (e) => { if (Math.abs(e.clientX - sx) + Math.abs(e.clientY - sy) > 12) moved = true; });
  el.addEventListener('click', (e) => { if (!moved) fn(e); });
  return el;
}
// Lang drücken
export function longPress(el, fn, ms = 450) {
  let tm = null;
  const start = (e) => { tm = setTimeout(() => { tm = null; fn(e); el.dataset.long = '1'; setTimeout(() => delete el.dataset.long, 50); }, ms); };
  const stop = () => { if (tm) clearTimeout(tm); tm = null; };
  el.addEventListener('pointerdown', start);
  el.addEventListener('pointerup', stop); el.addEventListener('pointerleave', stop); el.addEventListener('pointercancel', stop);
  return el;
}

// Antippen UND lang drücken am selben Element, sauber getrennt: nach einem langen Druck
// wird das folgende "click" verschluckt; wer dabei scrollt (Finger bewegt), löst keins von beiden aus.
// Rechtsklick (PC) zählt wie langes Drücken.
export function press(el, onTap, onLong, ms = 420) {
  let tm = null, sx = 0, sy = 0, t0 = 0, moved = false, fired = false;
  const stop = () => { if (tm) clearTimeout(tm); tm = null; };
  el.addEventListener('pointerdown', (e) => {
    if (e.button > 0) return;
    sx = e.clientX; sy = e.clientY; t0 = performance.now(); moved = false; fired = false; stop();
    if (onLong) tm = setTimeout(() => { tm = null; if (!moved) { fired = true; onLong(e); } }, ms);
  });
  el.addEventListener('pointermove', (e) => { if (Math.abs(e.clientX - sx) + Math.abs(e.clientY - sy) > 12) { moved = true; stop(); } });
  // lange genug gedrückt, aber der Zeitgeber kam (bei voller Auslastung) noch nicht dran → jetzt auslösen
  el.addEventListener('pointerup', (e) => { if (tm && !moved && performance.now() - t0 >= ms) { stop(); fired = true; onLong(e); } else stop(); });
  el.addEventListener('pointercancel', () => { moved = true; stop(); });
  el.addEventListener('click', (e) => { if (fired) { fired = false; e.preventDefault(); e.stopPropagation(); return; } if (!moved) onTap?.(e); });
  el.addEventListener('contextmenu', (e) => { e.preventDefault(); if (onLong && !fired) { fired = true; stop(); onLong(e); } });
  return el;
}

const P = {
  attack: '<path d="M6 18l8.5-8.5M15 4l5 5-9.5 9.5-2.5.5.5-2.5zM4 20l3-3" stroke-linecap="round" stroke-linejoin="round"/>',
  fist: '<path d="M7 11V7.5a1.5 1.5 0 013 0V10m0-3.5a1.5 1.5 0 013 0V10m0-2.5a1.5 1.5 0 013 0V11m0-1a1.5 1.5 0 013 0v3.5a6 6 0 01-6 6h-1.2a6 6 0 01-5.3-3.2L5 13.5a1.6 1.6 0 012.3-2" stroke-linecap="round" stroke-linejoin="round"/>',
  jump: '<path d="M12 4v13M6 10l6-6 6 6M5 20h14" stroke-linecap="round" stroke-linejoin="round"/>',
  hand: '<path d="M8 12V6.5a1.5 1.5 0 013 0V11m0-6.5a1.5 1.5 0 013 0V11m0-5a1.5 1.5 0 013 0V13m-9-1.5a1.5 1.5 0 00-3 0V14a7 7 0 007 7h1a6 6 0 006-6v-4a1.5 1.5 0 00-3 0" stroke-linecap="round" stroke-linejoin="round"/>',
  crouch: '<circle cx="12" cy="5" r="2"/><path d="M11 8l-3 5 4 2v5M8 13l-2 6M14 11l4 1" stroke-linecap="round" stroke-linejoin="round"/>',
  aim: '<circle cx="12" cy="12" r="7"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5" stroke-linecap="round"/>',
  reload: '<path d="M20 11a8 8 0 10-2.3 5.7M20 4v7h-7" stroke-linecap="round" stroke-linejoin="round"/>',
  bag: '<path d="M6 8h12l-1 12H7zM9 8V6a3 3 0 016 0v2" stroke-linejoin="round"/>',
  map: '<path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14" stroke-linejoin="round"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16" stroke-linecap="round"/>',
  eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  whistle: '<path d="M3 10h9a5 5 0 110 6H8l-2-2H3zM12 10V6h4" stroke-linejoin="round"/><circle cx="12" cy="13" r="1.4"/>',
  saddle: '<path d="M4 12c3 0 4-4 8-4s5 4 8 4c-1 4-4 6-8 6s-7-2-8-6zM12 18v3" stroke-linejoin="round"/>',
  rotate: '<path d="M4 12a8 8 0 0114-5.3M20 4v5h-5M20 12a8 8 0 01-14 5.3M4 20v-5h5" stroke-linecap="round" stroke-linejoin="round"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7" stroke-linecap="round" stroke-linejoin="round"/>',
  close: '<path d="M6 6l12 12M18 6L6 18" stroke-linecap="round"/>',
  down: '<path d="M12 4v15M6 13l6 6 6-6" stroke-linecap="round" stroke-linejoin="round"/>',
  ammo: '<path d="M8 20V9l2-5 2 5v11zM14 20V9l2-5 2 5v11z" stroke-linejoin="round"/>',
  book: '<path d="M4 5a2 2 0 012-2h13v16H6a2 2 0 00-2 2zM4 19V5M8 7h7" stroke-linejoin="round"/>',
  hammer: '<path d="M14 6l4 4M5 19l9-9M12 4l6 6 2-2-6-6z" stroke-linecap="round" stroke-linejoin="round"/>',
  heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 017-2.6A4 4 0 0119 10c0 5.6-7 10-7 10z" stroke-linejoin="round"/>',
  bolt: '<path d="M13 3L5 13h6l-1 8 8-11h-6z" stroke-linejoin="round"/>',
  food: '<path d="M14 4c3 0 6 3 6 6 0 4-5 6-8 6l-3 3-1-1 0-3c0-3 2-11 6-11z M7 17l-3 3" stroke-linejoin="round"/>',
  drop: '<path d="M12 3s6 7 6 11a6 6 0 01-12 0c0-4 6-11 6-11z" stroke-linejoin="round"/>',
  lungs: '<circle cx="8" cy="10" r="3"/><circle cx="16" cy="9" r="2"/><circle cx="13" cy="16" r="2.5"/>',
  weight: '<path d="M7 8h10l3 12H4zM10 8a2 2 0 114 0" stroke-linejoin="round"/>',
  temp: '<path d="M10 14V5a2 2 0 014 0v9a4 4 0 11-4 0z" stroke-linejoin="round"/>',
  star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" stroke-linejoin="round"/>',
  paw: '<circle cx="7" cy="9" r="1.8"/><circle cx="11" cy="6" r="1.8"/><circle cx="15" cy="6.5" r="1.8"/><circle cx="18" cy="10" r="1.8"/><path d="M8 16c0-3 2-5 4.5-5s4.5 2 4.5 5c0 2-2 3-4.5 3S8 18 8 16z"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1" stroke-linecap="round"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.4 1.4M17.6 17.6L19 19M5 19l1.4-1.4M17.6 6.4L19 5" stroke-linecap="round"/>',
  moon: '<path d="M20 14.5A8 8 0 019.5 4a8 8 0 1010.5 10.5z" stroke-linejoin="round"/>',
  sprint: '<circle cx="14" cy="4.5" r="2"/><path d="M5 20l4-5 3 2 1-5-4-1-3 3M13 12l3 3 4-1M10 9l3-2 3 2" stroke-linecap="round" stroke-linejoin="round"/>',
};
export function icon(name, size = 24, stroke = 'currentColor') {
  const span = document.createElement('span');
  span.className = 'ico';
  span.innerHTML = `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="${stroke}" stroke-width="1.8">${P[name] || ''}</svg>`;
  return span;
}

// Ersatz-Icon für Gegenstände, falls das Icon-Modul fehlt
const CAT_COL = { Rohstoffe: '#8a7350', Nahrung: '#9b4a2c', Werkzeuge: '#6d6a66', Waffen: '#7a3b2e', Munition: '#5a5f66', Kleidung: '#5c6b3a', Sättel: '#6e4a2a', Bauen: '#7b6a52', Einrichtung: '#6a5a40' };
export function itemIcon(game, id, def) {
  const url = game?.icon?.(id);
  if (url) return h('img', { class: 'iic', src: url, alt: '', draggable: 'false' });
  const short = (def?.name || id).replace(/[^A-Za-zÄÖÜäöüß ]/g, '').split(/\s|-/).filter(Boolean).map((w) => w[0]).join('').slice(0, 2);
  return h('span', { class: 'iic iic-fb', style: { background: CAT_COL[def?.cat] || '#6a5a40' } }, short);
}
export const fmt = (n) => (n >= 1000 ? (n / 1000).toFixed(n >= 10000 ? 0 : 1) + 'k' : String(Math.round(n)));
