// Bauen: Platzieren mit Einrasten, Bauteile, Möbel und Stationen (Feuer, Ofen, Kisten, Bett …).
import * as THREE from 'three';
import { ITEMS, COOKING, CHARCOAL_FROM_WOOD } from './items.js';
import { Inventory } from './inventory.js';

let modelFactory = null, infoTable = null;
export function setStructureFactory(f, info) { modelFactory = f; infoTable = info || null; }

const G = 3; // Raster
const HP2 = Math.PI / 2;
const FLOORS = new Set(['fundament', 'decke']);
const WALLS = new Set(['wand', 'tuerrahmen', 'fensterwand']);
const FURN_INV = { kiste_klein: 30, kiste_gross: 80, lagerfeuer: 12, schmelzofen: 20, futtertrog: 40, kochtopf: 12, beet: 6 };
const LIGHT = { lagerfeuer: { color: 0xff9a40, intensity: 26, dist: 18, y: 0.6 }, wandfackel: { color: 0xffa050, intensity: 14, dist: 14, y: 1.9 }, schmelzofen: { color: 0xff7a30, intensity: 10, dist: 10, y: 0.9 }, kochtopf: { color: 0xff9a40, intensity: 8, dist: 9, y: 0.5 } };
export const STATION_NAMES = { lagerfeuer: 'Lagerfeuer', schmelzofen: 'Schmelzofen', moerser: 'Mörser', kochtopf: 'Kochtopf', werkbank: 'Werkbank' };

// Eigene Kollider (lokal), falls das Modell-Modul keine liefert
function defaultColliders(piece) {
  switch (piece) {
    case 'fundament': return [{ x: 0, y: -0.75, z: 0, hx: 1.5, hy: 0.75, hz: 1.5, walk: true }];
    case 'decke': return [{ x: 0, y: 0.1, z: 0, hx: 1.5, hy: 0.1, hz: 1.5, walk: true }];
    case 'wand': case 'fensterwand': return [{ x: 0, y: 1.5, z: 0, hx: 1.5, hy: 1.5, hz: 0.125 }];
    case 'tuerrahmen': return [{ x: -1.025, y: 1.5, z: 0, hx: 0.475, hy: 1.5, hz: 0.125 }, { x: 1.025, y: 1.5, z: 0, hx: 0.475, hy: 1.5, hz: 0.125 }, { x: 0, y: 2.6, z: 0, hx: 0.6, hy: 0.4, hz: 0.125 }];
    case 'tuer': return [{ x: 0, y: 1.1, z: 0, hx: 0.55, hy: 1.1, hz: 0.06, door: true }];
    case 'torrahmen': return [{ x: -2.8, y: 3, z: 0, hx: 0.2, hy: 3, hz: 0.25 }, { x: 2.8, y: 3, z: 0, hx: 0.2, hy: 3, hz: 0.25 }, { x: 0, y: 5.8, z: 0, hx: 3, hy: 0.2, hz: 0.25 }];
    case 'tor': return [{ x: 0, y: 2.8, z: 0, hx: 2.6, hy: 2.8, hz: 0.1, door: true }];
    case 'saeule': return [{ x: 0, y: 1.5, z: 0, hx: 0.2, hy: 1.5, hz: 0.2 }];
    case 'rampe': return [{ x: 0, y: 1.5, z: 0, hx: 1.5, hy: 1.5, hz: 1.5, ramp: 3 }];
    case 'dach': return [{ x: 0, y: 0.75, z: 0, hx: 1.5, hy: 0.75, hz: 1.5, ramp: 1.5 }];
    case 'lagerfeuer': return [{ x: 0, y: 0.25, z: 0, hx: 0.6, hy: 0.25, hz: 0.6 }];
    case 'kiste_klein': return [{ x: 0, y: 0.35, z: 0, hx: 0.5, hy: 0.35, hz: 0.35, walk: true }];
    case 'kiste_gross': return [{ x: 0, y: 0.5, z: 0, hx: 0.8, hy: 0.5, hz: 0.5, walk: true }];
    case 'bett': return [{ x: 0, y: 0.3, z: 0, hx: 0.6, hy: 0.3, hz: 1.1, walk: true }];
    case 'schlafsack': return [];
    case 'werkbank': return [{ x: 0, y: 0.5, z: 0, hx: 1.0, hy: 0.5, hz: 0.5 }];
    case 'schmelzofen': return [{ x: 0, y: 0.8, z: 0, hx: 0.8, hy: 0.8, hz: 0.8 }];
    case 'moerser': return [{ x: 0, y: 0.3, z: 0, hx: 0.35, hy: 0.3, hz: 0.35 }];
    case 'kochtopf': return [{ x: 0, y: 0.35, z: 0, hx: 0.6, hy: 0.35, hz: 0.6 }];
    case 'futtertrog': return [{ x: 0, y: 0.35, z: 0, hx: 1.2, hy: 0.35, hz: 0.5 }];
    case 'regentonne': return [{ x: 0, y: 0.5, z: 0, hx: 0.45, hy: 0.5, hz: 0.45 }];
    case 'beet': return [{ x: 0, y: 0.2, z: 0, hx: 1.2, hy: 0.2, hz: 0.8, walk: true }];
    case 'wandfackel': return [];
    default: return [{ x: 0, y: 0.5, z: 0, hx: 0.5, hy: 0.5, hz: 0.5 }];
  }
}

const MAT_COL = { stroh: 0xc9a85c, holz: 0x8a6239, stein: 0x8c8a84, metall: 0x7d848c };
function placeholderModel(id) {
  const def = ITEMS[id], b = def?.build;
  const g = new THREE.Group();
  const col = MAT_COL[b?.mat] || 0x8a6a4a;
  const mat = new THREE.MeshStandardMaterial({ color: col, roughness: 0.9 });
  for (const c of defaultColliders(b?.piece || id)) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(c.hx * 2, c.hy * 2, c.hz * 2), mat);
    m.position.set(c.x, c.y, c.z); m.castShadow = true; m.receiveShadow = true;
    if (c.ramp) { m.scale.y = 0.1; m.rotation.x = -Math.atan2(c.ramp, 3); m.position.y = c.ramp / 2; }
    g.add(m);
  }
  if (!g.children.length) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.3, 1.8), mat); m.position.y = 0.15; g.add(m); }
  return g;
}

export class Building {
  constructor(game) {
    this.game = game;
    this.scene = game.scene;
    this.physics = game.physics;
    this.list = [];
    this.uid = 1;
    this.slots = new Map(); // Belegung "piece@x,y,z,achse"
    this.group = new THREE.Group(); this.group.name = 'bauten';
    this.scene.add(this.group);
    // feste Lichtquellen (Anzahl ändert sich nie → keine Shader-Neuübersetzung)
    this.lights = [];
    for (let i = 0; i < 4; i++) { const l = new THREE.PointLight(0xff9a40, 0, 16, 1.6); this.scene.add(l); this.lights.push(l); }
    this.ghost = null; this.ghostId = null; this.ghostRot = 0; this.place = null;
  }

  info(id) {
    const b = ITEMS[id]?.build;
    const piece = b?.piece || id;
    const tbl = infoTable?.[id];
    return { piece, mat: b?.mat || null, colliders: tbl?.colliders?.map((c) => ({ ...c, walk: tbl.walkTop && c.walk !== false ? true : c.walk })) || defaultColliders(piece) };
  }
  makeModel(id) {
    let o = null;
    try { o = modelFactory ? modelFactory(id, { damage: 0 }) : null; } catch (e) { console.warn('Bauteil', id, e); }
    return o || placeholderModel(id);
  }

  slotKey(piece, x, y, z, rot) {
    let cat = FLOORS.has(piece) ? 'boden' : WALLS.has(piece) ? 'wand' : piece === 'tuer' ? 'tuer' : piece === 'tor' ? 'tor' : piece;
    if (!['boden', 'wand', 'tuer', 'tor', 'saeule', 'rampe', 'dach', 'torrahmen'].includes(cat)) return null;
    const axis = cat === 'wand' || cat === 'tuer' || cat === 'dach' || cat === 'torrahmen' || cat === 'tor' ? (Math.round(rot / HP2) % 2 + 2) % 2 : 0;
    return `${cat}@${Math.round(x * 2)},${Math.round(y * 2)},${Math.round(z * 2)},${axis}`;
  }

  // ---------------- Platzieren ----------------
  add(id, x, y, z, rot, data = {}) {
    const def = ITEMS[id];
    const inf = this.info(id);
    const s = {
      uid: data.uid || this.uid++, id, piece: inf.piece, mat: inf.mat, x, y, z, rot, hp: data.hp ?? def.build.hp, hpMax: def.build.hp,
      open: !!data.open, lit: !!data.lit, fuel: data.fuel || 0, cook: data.cook || {}, water: data.water || 0, crop: data.crop || null, growT: data.growT || 0,
      obj: null, colliders: [], inv: null,
    };
    if (FURN_INV[inf.piece]) s.inv = data.inv ? Inventory.from(data.inv, { spoilMul: inf.piece === 'futtertrog' ? 0.5 : 0.6 }) : new Inventory(FURN_INV[inf.piece], { spoilMul: 0.6 });
    this.uid = Math.max(this.uid, s.uid + 1);
    s.obj = this.makeModel(id);
    s.obj.position.set(x, y, z); s.obj.rotation.y = rot;
    s.obj.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    s.obj.userData.structure = s;
    this.group.add(s.obj);
    s.obj.updateMatrixWorld(true);
    this.addColliders(s);
    const key = this.slotKey(s.piece, x, y, z, rot); if (key) { this.slots.set(key, s.uid); s.slot = key; }
    this.list.push(s);
    if (s.open) this.applyDoor(s);
    s.obj.userData.setLit?.(s.lit);
    // Bäume/Felsen unter Fundamenten verschwinden
    if (inf.piece === 'fundament' || inf.piece === 'bett' || inf.piece === 'werkbank' || inf.piece === 'schmelzofen') this.clearNodes(x, z, inf.piece === 'fundament' ? 2.3 : 1.4);
    return s;
  }
  addColliders(s) {
    for (const id of s.colliders) this.physics.removeBox(id);
    s.colliders = [];
    const c0 = Math.cos(s.rot), s0 = Math.sin(s.rot);
    for (const c of this.info(s.id).colliders) {
      if (c.door && s.open) continue;
      // lokal → Welt (Drehung um y; Modell schaut nach −Z)
      const wx = s.x + c.x * c0 + c.z * s0, wz = s.z - c.x * s0 + c.z * c0;
      const b = { x: wx, z: wz, y0: s.y + c.y - c.hy, y1: s.y + c.y + c.hy, hx: c.hx, hz: c.hz, rot: -s.rot, walkTop: !!(c.walk || c.ramp), owner: s, ramp: c.ramp ? { h: c.ramp, base: s.y + c.y - c.hy, rot: s.rot, cx: wx, cz: wz } : null };
      s.colliders.push(this.physics.addBox(b));
    }
  }
  clearNodes(x, z, r) {
    const w = this.game.world;
    w.forNodesNear(x, z, r, (i) => { if (w.nodeAlive[i]) { w.nodeAlive[i] = 0; this.game.veg?.setNodeVisible?.(i, false); this.game.harvest?.regrow.set(i, this.game.clock + 1e7); } });
  }
  remove(s) {
    for (const id of s.colliders) this.physics.removeBox(id);
    this.group.remove(s.obj);
    if (s.slot) this.slots.delete(s.slot);
    const i = this.list.indexOf(s); if (i >= 0) this.list.splice(i, 1);
  }

  // ---------------- Vorschau beim Bauen ----------------
  startGhost(id) {
    this.stopGhost();
    this.ghostId = id;
    this.ghost = this.makeModel(id);
    this.ghost.userData.setLit?.(false);
    const mat = new THREE.MeshBasicMaterial({ color: 0x66ff88, transparent: true, opacity: 0.38, depthWrite: false });
    this.ghost.traverse((o) => { if (o.isMesh) { o.material = mat; o.castShadow = false; o.renderOrder = 5; } });
    this.ghostMat = mat;
    this.scene.add(this.ghost);
  }
  stopGhost() { if (this.ghost) this.scene.remove(this.ghost); this.ghost = null; this.ghostId = null; this.place = null; }
  rotateGhost() { this.ghostRot += WALLS.has(this.info(this.ghostId).piece) || FLOORS.has(this.info(this.ghostId).piece) || ['rampe', 'dach', 'tuer', 'tor', 'torrahmen'].includes(this.info(this.ghostId).piece) ? HP2 : Math.PI / 8; }

  // Kandidaten zum Einrasten
  snaps(piece, near) {
    const out = [];
    const rotAdd = (S, lx, lz) => { const c = Math.cos(S.rot), s = Math.sin(S.rot); return [S.x + lx * c + lz * s, S.z - lx * s + lz * c]; };
    for (const S of this.list) {
      if (Math.hypot(S.x - near.x, S.z - near.z) > 10 || Math.abs(S.y - near.y) > 8) continue;
      const top = S.piece === 'fundament' ? S.y : S.piece === 'decke' ? S.y + 0.2 : null;
      if (piece === 'fundament' && S.piece === 'fundament') for (const [lx, lz] of [[G, 0], [-G, 0], [0, G], [0, -G]]) { const [x, z] = rotAdd(S, lx, lz); out.push({ x, y: S.y, z, rot: S.rot }); }
      if (piece === 'decke') {
        if (S.piece === 'decke') for (const [lx, lz] of [[G, 0], [-G, 0], [0, G], [0, -G]]) { const [x, z] = rotAdd(S, lx, lz); out.push({ x, y: S.y, z, rot: S.rot }); }
        if (WALLS.has(S.piece)) for (const lz of [1.5, -1.5]) { const [x, z] = rotAdd(S, 0, lz); out.push({ x, y: S.y + 3, z, rot: S.rot }); }
        if (S.piece === 'saeule') for (const [lx, lz] of [[1.5, 1.5], [-1.5, 1.5], [1.5, -1.5], [-1.5, -1.5]]) { const [x, z] = rotAdd(S, lx, lz); out.push({ x, y: S.y + 3, z, rot: S.rot }); }
      }
      if (WALLS.has(piece)) {
        if (top != null) for (const [lx, lz, r] of [[0, 1.5, 0], [0, -1.5, Math.PI], [1.5, 0, -HP2], [-1.5, 0, HP2]]) { const [x, z] = rotAdd(S, lx, lz); out.push({ x, y: top, z, rot: S.rot + r }); }
        if (WALLS.has(S.piece)) out.push({ x: S.x, y: S.y + 3, z: S.z, rot: S.rot });
      }
      if (piece === 'saeule' && top != null) for (const [lx, lz] of [[1.5, 1.5], [-1.5, 1.5], [1.5, -1.5], [-1.5, -1.5]]) { const [x, z] = rotAdd(S, lx, lz); out.push({ x, y: top, z, rot: S.rot }); }
      if ((piece === 'rampe') && top != null) for (let k = 0; k < 4; k++) out.push({ x: S.x, y: top, z: S.z, rot: S.rot + k * HP2, free: true });
      if (piece === 'dach' && WALLS.has(S.piece)) for (const [lz, r] of [[1.5, Math.PI], [-1.5, 0]]) { const [x, z] = rotAdd(S, 0, lz); out.push({ x, y: S.y + 3, z, rot: S.rot + r }); }
      if (piece === 'tuer' && S.piece === 'tuerrahmen') out.push({ x: S.x, y: S.y, z: S.z, rot: S.rot });
      if (piece === 'tor' && S.piece === 'torrahmen') out.push({ x: S.x, y: S.y, z: S.z, rot: S.rot });
      if (piece === 'torrahmen' && top != null) for (const [lx, lz, r] of [[0, 1.5, 0], [0, -1.5, Math.PI], [1.5, 0, -HP2], [-1.5, 0, HP2]]) { const [x, z] = rotAdd(S, lx, lz); out.push({ x, y: top, z, rot: S.rot + r }); }
    }
    return out;
  }

  // Jede Runde im Baumodus: Zielpunkt bestimmen, einrasten, prüfen
  updateGhost(camera) {
    if (!this.ghost) return;
    const w = this.game.world;
    const id = this.ghostId, piece = this.info(id).piece;
    const dir = new THREE.Vector3(); camera.getWorldDirection(dir);
    const o = camera.position;
    // Zielpunkt: Strahl auf Gelände oder begehbare Bauteile, höchstens 10 m
    let hitT = this.physics.rayTerrain(o, dir, 12, 0.25);
    let hit = isFinite(hitT) ? o.clone().addScaledVector(dir, hitT) : o.clone().addScaledVector(dir, 7);
    const pp = this.game.ppos;
    if (hit.distanceTo(pp) > 9) hit = pp.clone().add(new THREE.Vector3(dir.x, 0, dir.z).normalize().multiplyScalar(5));
    const flat = Math.hypot(hit.x - pp.x, hit.z - pp.z);
    if (flat < 1.6) hit.add(new THREE.Vector3(dir.x, 0, dir.z).normalize().multiplyScalar(1.6 - flat));
    // auf Bauteiloberflächen
    const top = this.physics.groundAt(hit.x, hit.z, hit.y + 3.5, 4, 0.1);
    if (top > hit.y + 0.05 && top < pp.y + 4) hit.y = top;
    const camYaw = Math.atan2(-dir.x, -dir.z);
    let best = null, bd = piece === 'fundament' ? 2.6 : 3.0;
    for (const c of this.snaps(piece, hit)) {
      const d = Math.hypot(c.x - hit.x, (c.y - hit.y) * 0.7, c.z - hit.z);
      if (d < bd) { bd = d; best = c; }
    }
    let x, y, z, rot, snapped = !!best;
    if (best) {
      ({ x, y, z, rot } = best);
      // Türen/Wände/Dächer zum Spieler drehen lassen, solange man selbst dreht
      if (best.free) rot += Math.round(this.ghostRot / HP2) * HP2 - Math.round(rot / HP2) * HP2 + Math.round(camYaw / HP2) * HP2;
    } else {
      x = hit.x; z = hit.z;
      rot = (WALLS.has(piece) || FLOORS.has(piece) || ['rampe', 'dach', 'tuer', 'tor', 'torrahmen'].includes(piece)) ? Math.round(camYaw / HP2) * HP2 + this.ghostRot : camYaw + this.ghostRot;
      if (piece === 'fundament') {
        const c = Math.cos(rot), s = Math.sin(rot);
        let hi = -1e9, lo = 1e9;
        for (const [lx, lz] of [[1.4, 1.4], [-1.4, 1.4], [1.4, -1.4], [-1.4, -1.4], [0, 0]]) { const h = w.heightAt(x + lx * c + lz * s, z - lx * s + lz * c); hi = Math.max(hi, h); lo = Math.min(lo, h); }
        y = hi + 0.12;
      } else y = hit.y;
    }
    // Prüfen
    let ok = true, why = '';
    const key = this.slotKey(piece, x, y, z, rot);
    if (key && this.slots.has(key)) { ok = false; why = 'Hier steht schon etwas.'; }
    if (piece === 'tuer' && !snapped) { ok = false; why = 'Tür braucht einen Türrahmen.'; }
    if (piece === 'tor' && !snapped) { ok = false; why = 'Tor braucht einen Torrahmen.'; }
    if (piece === 'decke' && !snapped) { ok = false; why = 'Decke braucht Wände oder Säulen.'; }
    if (piece === 'dach' && !snapped) { ok = false; why = 'Dach braucht Wände.'; }
    if (piece === 'fundament') {
      const c = Math.cos(rot), s = Math.sin(rot);
      let lo = 1e9, hi = -1e9;
      for (const [lx, lz] of [[1.45, 1.45], [-1.45, 1.45], [1.45, -1.45], [-1.45, -1.45]]) { const h = w.heightAt(x + lx * c + lz * s, z - lx * s + lz * c); lo = Math.min(lo, h); hi = Math.max(hi, h); }
      if (y - lo > 1.8) { ok = false; why = 'Zu steil oder zu hoch über dem Boden.'; }
      if (hi > y + 0.6) { ok = false; why = 'Das Gelände ist im Weg.'; }
      if (w.waterAt(x, z) - lo > 1.4) { ok = false; why = 'Zu tiefes Wasser.'; }
    } else if (!snapped && !['wand', 'fensterwand', 'tuerrahmen', 'saeule', 'torrahmen', 'rampe'].includes(piece)) {
      // Möbel: auf Boden stellen
      if (w.waterAt(x, z) > y + 0.3) { ok = false; why = 'Nicht im Wasser.'; }
      if (w.slopeAt(x, z) > 0.6 && Math.abs(this.physics.groundAt(x, z, y + 0.2) - w.heightAt(x, z)) < 0.05) { ok = false; why = 'Zu steil.'; }
    }
    if (Math.hypot(x - pp.x, z - pp.z) < 0.9 && piece !== 'tuer' && piece !== 'decke' && piece !== 'dach' && y > pp.y - 0.5 && y < pp.y + 1.7) { ok = false; why = 'Du stehst im Weg.'; }
    if (this.game.nearBossArena?.(x, z)) { ok = false; why = 'Hier lässt die Insel nicht bauen.'; }
    this.ghost.position.set(x, y, z); this.ghost.rotation.y = rot;
    this.ghostMat.color.setHex(ok ? 0x66ff88 : 0xff5544);
    this.place = { id, x, y, z, rot, ok, why, snapped };
  }

  // ---------------- Interaktion ----------------
  near(x, y, z, r, filter) {
    let best = null, bd = r;
    for (const s of this.list) {
      if (filter && !filter(s)) continue;
      const d = Math.hypot(s.x - x, (s.y - y) * 0.6, s.z - z);
      if (d < bd) { bd = d; best = s; }
    }
    return best;
  }
  nearestStation(x, z, r, piece, extra) {
    let best = null, bd = r;
    for (const s of this.list) if (s.piece === piece && (!extra || extra(s))) { const d = Math.hypot(s.x - x, s.z - z); if (d < bd) { bd = d; best = s; } }
    return best;
  }
  stationsNear(x, y, z, r = 4) {
    const set = new Set();
    for (const s of this.list) if (STATION_NAMES[s.piece] && Math.hypot(s.x - x, s.z - z) < r && Math.abs(s.y - y) < 3) {
      if (s.piece === 'kochtopf' && !s.lit) continue;
      set.add(s.piece);
    }
    return set;
  }
  applyDoor(s) {
    const door = s.obj.userData.door || s.obj;
    if (s.obj.userData.setOpen) s.obj.userData.setOpen(s.open);
    else if (s.piece === 'tuer' || s.piece === 'tor') { s.obj.rotation.y = s.rot + (s.open ? -HP2 * 0.95 : 0); }
    this.addColliders(s);
  }
  toggleDoor(s) { s.open = !s.open; this.applyDoor(s); return s.open; }

  // Ist ein Punkt warm (Feuer in der Nähe)?
  warmthAt(x, y, z) {
    let t = 0;
    for (const s of this.list) {
      if (!s.lit || !(s.piece === 'lagerfeuer' || s.piece === 'schmelzofen' || s.piece === 'kochtopf')) continue;
      const d = Math.hypot(s.x - x, s.z - z, (s.y - y) * 0.5);
      if (d < 7) t = Math.max(t, 18 * (1 - d / 7));
    }
    return t;
  }
  // überdacht? (Decke/Dach über dem Punkt)
  roofed(x, y, z) {
    let r = false;
    this.physics.boxesNear(x, z, 2, (b) => { if (r || !b.walkTop || b.y1 < y + 1.8 || b.y1 > y + 8) return; const dx = x - b.x, dz = z - b.z; const lx = dx * b.cos + dz * b.sin, lz = -dx * b.sin + dz * b.cos; if (Math.abs(lx) < b.hx && Math.abs(lz) < b.hz) r = true; });
    return r;
  }

  // ---------------- Stationen laufen lassen ----------------
  update(dt, ctx) {
    const g = this.game;
    // Lichter den nächsten brennenden Quellen zuweisen
    const lit = [];
    for (const s of this.list) {
      const L = LIGHT[s.piece];
      if (!L) continue;
      const on = s.piece === 'wandfackel' ? ctx.dark : s.lit;
      if (s.piece === 'wandfackel' && s._flame !== on) { s._flame = on; s.obj.userData.setLit?.(on); }
      if (!on) continue;
      lit.push([Math.hypot(s.x - ctx.px, s.z - ctx.pz), s, L]);
    }
    lit.sort((a, b) => a[0] - b[0]);
    for (let i = 0; i < this.lights.length; i++) {
      const l = this.lights[i], e = lit[i];
      if (!e || e[0] > 90) { l.intensity = 0; continue; }
      const [, s, L] = e;
      const c = Math.cos(s.rot), sn = Math.sin(s.rot);
      const off = s.piece === 'wandfackel' ? 0.35 : 0;
      l.position.set(s.x + off * sn, s.y + L.y, s.z + off * c);
      l.color.setHex(L.color);
      l.distance = L.dist;
      l.intensity = L.intensity * (0.85 + 0.15 * Math.sin(ctx.t * 13 + s.uid) * Math.sin(ctx.t * 7.3 + s.uid * 2));
    }
    // Brennstoff, Kochen, Schmelzen, Regen, Beete
    for (const s of this.list) {
      if (s.inv && s.piece !== 'beet') s.inv.tick(dt);
      if ((s.piece === 'lagerfeuer' || s.piece === 'schmelzofen' || s.piece === 'kochtopf') && s.lit) {
        if (ctx.rain > 0.5 && s.piece === 'lagerfeuer' && !this.roofed(s.x, s.y, s.z) && Math.random() < dt * 0.01) { s.lit = false; s.obj.userData.setLit?.(false); g.onStationEvent?.(s, 'regen'); continue; }
        s.fuel -= dt;
        if (s.fuel <= 0) {
          // neuen Brennstoff nehmen
          const fuels = s.piece === 'schmelzofen' ? ['holzkohle', 'holz'] : ['holz', 'holzkohle', 'stroh'];
          let took = null;
          for (const f of fuels) if (s.inv.count(f) > 0) { s.inv.remove(f, 1); took = f; break; }
          if (!took) { s.lit = false; s.obj.userData.setLit?.(false); g.onStationEvent?.(s, 'aus'); continue; }
          s.fuel += ITEMS[took].fuel || 20;
          if (took === 'holz' && Math.random() < CHARCOAL_FROM_WOOD) s.inv.add('holzkohle', 1);
        }
        const rec = COOKING[s.piece];
        if (rec) for (const r of rec) {
          const need = r.n || 1;
          if (s.inv.count(r.in) < need) { s.cook[r.in] = 0; continue; }
          s.cook[r.in] = (s.cook[r.in] || 0) + dt;
          if (s.cook[r.in] >= r.time) { s.cook[r.in] = 0; s.inv.remove(r.in, need); if (s.inv.add(r.out, 1) > 0) g.dropItem?.(r.out, 1, s.x + 1, s.z); }
        }
      }
      if (s.piece === 'regentonne') s.water = Math.min(100, s.water + dt * (ctx.rain > 0.2 && !this.roofed(s.x, s.y, s.z) ? 2.5 : 0.05));
      if (s.piece === 'beet') {
        // eine Sorte Beeren einsetzen → wachsen nach
        const seed = ['schlafbeere', 'wachbeere', 'beere'].find((b) => s.inv.count(b) > 0);
        if (seed) { s.growT += dt; if (s.growT > 90) { s.growT = 0; if (s.inv.count(seed) < 60) s.inv.add(seed, 3); } }
      }
    }
  }

  ignite(s) {
    if (s.lit) { s.lit = false; s.obj.userData.setLit?.(false); return false; }
    const fuels = s.piece === 'schmelzofen' ? ['holzkohle', 'holz'] : ['holz', 'holzkohle', 'stroh'];
    if (s.fuel <= 0 && !fuels.some((f) => s.inv.count(f) > 0)) return null;
    s.lit = true; s.obj.userData.setLit?.(true);
    return true;
  }

  // ---------------- Speichern ----------------
  toJSON() {
    return this.list.map((s) => ({ uid: s.uid, id: s.id, x: +s.x.toFixed(3), y: +s.y.toFixed(3), z: +s.z.toFixed(3), rot: +s.rot.toFixed(4), hp: s.hp, open: s.open, lit: s.lit, fuel: s.fuel, inv: s.inv?.toJSON(), water: s.water, growT: s.growT }));
  }
  load(arr) { for (const d of arr || []) if (ITEMS[d.id]) this.add(d.id, d.x, d.y, d.z, d.rot, d); }
}
