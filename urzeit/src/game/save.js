// Spielstände in IndexedDB (mehrere Welten). Einstellungen in localStorage.
const DB = 'urzeit', STORE = 'welten', VER = 1;

function open() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, VER);
    r.onupgradeneeded = () => { const db = r.result; if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' }); };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function tx(mode, fn) {
  const db = await open();
  return new Promise((res, rej) => {
    const t = db.transaction(STORE, mode);
    const st = t.objectStore(STORE);
    const out = fn(st);
    t.oncomplete = () => { db.close(); res(out?.result ?? out); };
    t.onerror = () => { db.close(); rej(t.error); };
  });
}

export const Saves = {
  async list() {
    try {
      const all = await tx('readonly', (st) => st.getAll());
      return (all || []).map((w) => ({ id: w.id, name: w.name, seed: w.seed, diff: w.diff, level: w.player?.level || 1, day: w.day || 1, played: w.played || 0, saved: w.saved || 0, dead: w.player && w.player.alive === false })).sort((a, b) => b.saved - a.saved);
    } catch (e) { console.warn(e); return []; }
  },
  async load(id) { return tx('readonly', (st) => st.get(id)); },
  async save(data) { data.saved = Date.now(); return tx('readwrite', (st) => st.put(data)); },
  async remove(id) { return tx('readwrite', (st) => st.delete(id)); },
  newId() { return 'w' + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36); },
  // Sicherung als Datei
  exportFile(data) {
    const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `urzeit-${(data.name || 'welt').replace(/[^a-z0-9äöüß_-]+/gi, '_')}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  },
  importFile() {
    return new Promise((res) => {
      const inp = document.createElement('input');
      inp.type = 'file'; inp.accept = '.json,application/json';
      inp.onchange = async () => {
        const f = inp.files?.[0]; if (!f) return res(null);
        try { const d = JSON.parse(await f.text()); if (!d.seed) throw new Error('keine Welt'); d.id = Saves.newId(); await Saves.save(d); res(d); } catch (e) { alert('Diese Datei ist keine Urzeit-Welt.'); res(null); }
      };
      inp.click();
    });
  },
};

const SKEY = 'urzeit-einstellungen';
export const DEFAULT_SETTINGS = {
  quality: 'hoch', sens: 1, invertY: false, aimAssist: true, autoRun: true, holdHarvest: true, showFps: false,
  vol: { master: 0.9, music: 0.55, sfx: 0.9, ambience: 0.8 }, layout: {}, btnScale: 1, view: 'third', camDist: 4.3, hints: true, fov: 62, stickFixed: true, camFollow: true, camFollowSpeed: 1,
};
export function loadSettings() {
  try { const j = JSON.parse(localStorage.getItem(SKEY) || '{}'); return { ...DEFAULT_SETTINGS, ...j, vol: { ...DEFAULT_SETTINGS.vol, ...(j.vol || {}) }, layout: { ...(j.layout || {}) } }; }
  catch { return { ...DEFAULT_SETTINGS }; }
}
export function saveSettings(s) { try { localStorage.setItem(SKEY, JSON.stringify(s)); } catch {} }
