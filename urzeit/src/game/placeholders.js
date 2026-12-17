// Einfache Platzhalter, solange die richtigen Module (Landschaft, Figur, Ton) noch fehlen.
import * as THREE from 'three';
import { isTree, isRock, isBush, isPickup } from '../world/gen.js';

export class PlaceholderSky {
  constructor(engine) {
    const s = engine.scene;
    s.background = new THREE.Color(0x9cc4e4);
    s.fog = new THREE.Fog(0xaecbe0, 150, 2200);
    this.hemi = new THREE.HemisphereLight(0xcfe6ff, 0x5a4a32, 0.9); s.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xfff1d6, 2.6);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(engine.q.shadow, engine.q.shadow);
    Object.assign(this.sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 1, far: 700 });
    this.sun.shadow.bias = -0.0004;
    s.add(this.sun, this.sun.target);
    this.sea = new THREE.Mesh(new THREE.PlaneGeometry(14000, 14000), new THREE.MeshStandardMaterial({ color: 0x1f5d7a, roughness: 0.15, transparent: true, opacity: 0.85 }));
    this.sea.rotation.x = -Math.PI / 2; s.add(this.sea);
    this.sunDir = new THREE.Vector3(0.5, 0.8, 0.3).normalize();
    this.dayFactor = 1; this.lightLevel = 1;
    this.engine = engine;
  }
  update(dt, o) {
    const t = o.time;
    const a = ((t - 6) / 24) * Math.PI * 2;
    this.sunDir.set(Math.cos(a) * 0.8, Math.sin(a), 0.35).normalize();
    const day = THREE.MathUtils.smoothstep(this.sunDir.y, -0.12, 0.18);
    this.dayFactor = day; this.lightLevel = 0.12 + 0.88 * day;
    const c = o.camera.position;
    this.sun.position.set(c.x + this.sunDir.x * 300, c.y + Math.max(0.1, this.sunDir.y) * 300, c.z + this.sunDir.z * 300);
    this.sun.target.position.copy(c);
    this.sun.intensity = 2.6 * day;
    this.hemi.intensity = 0.25 + 0.7 * day;
    const sky = new THREE.Color(0x0b1220).lerp(new THREE.Color(0x9cc4e4), day);
    this.engine.scene.background.copy(sky);
    this.engine.scene.fog.color.copy(sky);
    if (o.underwater) { this.engine.scene.fog.color.setHex(0x1a5a6a); this.engine.scene.fog.near = 1; this.engine.scene.fog.far = 40; }
    else { this.engine.scene.fog.near = 150; this.engine.scene.fog.far = 2200; }
  }
}

// Sehr einfache Vegetation: Instanzen in der Nähe der Kamera
export class PlaceholderVegetation {
  constructor(engine, world) {
    this.world = world; this.scene = engine.scene;
    const trunk = new THREE.CylinderGeometry(0.18, 0.3, 6, 6); trunk.translate(0, 3, 0);
    const crown = new THREE.ConeGeometry(2.2, 6, 7); crown.translate(0, 7.5, 0);
    const tree = mergeSimple([trunk, crown], [0x6b4a2b, 0x2f5a2a]);
    const rock = new THREE.DodecahedronGeometry(1.2, 0); rock.translate(0, 0.5, 0);
    const bush = new THREE.IcosahedronGeometry(0.8, 0); bush.translate(0, 0.6, 0);
    const pick = new THREE.BoxGeometry(0.4, 0.15, 0.3);
    this.mk = (geo, color, n) => { const m = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: !!geo.attributes.color, roughness: 0.9 }), n); if (!geo.attributes.color) m.material.color.setHex(color); m.castShadow = true; m.receiveShadow = true; m.count = 0; m.frustumCulled = false; this.scene.add(m); return m; };
    this.meshes = { tree: this.mk(tree, 0xffffff, 6000), rock: this.mk(rock, 0x8b8a85, 3000), bush: this.mk(bush, 0x3d6b2e, 4000), pick: this.mk(pick, 0x9a948a, 2000) };
    this.last = null;
    this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.s = new THREE.Vector3(); this.p = new THREE.Vector3();
  }
  rebuild(cx, cz) {
    const w = this.world, nd = w.nodes;
    const counts = { tree: 0, rock: 0, bush: 0, pick: 0 };
    w.forNodesNear(cx, cz, 260, (i) => {
      if (!w.nodeAlive[i]) return;
      const k = nd.kind[i];
      const key = isTree(k) ? 'tree' : isRock(k) ? 'rock' : isBush(k) ? 'bush' : isPickup(k) ? 'pick' : null;
      if (!key) return;
      const mesh = this.meshes[key];
      if (counts[key] >= mesh.instanceMatrix.count) return;
      this.q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), nd.rot[i]);
      const sc = nd.scale[i];
      this.s.set(sc, sc, sc); this.p.set(nd.x[i], nd.y[i], nd.z[i]);
      this.m.compose(this.p, this.q, this.s);
      mesh.setMatrixAt(counts[key]++, this.m);
    });
    for (const [k, m] of Object.entries(this.meshes)) { m.count = counts[k]; m.instanceMatrix.needsUpdate = true; }
    this.last = { x: cx, z: cz };
  }
  update(dt, camera) { const p = camera.position; if (!this.last || Math.hypot(p.x - this.last.x, p.z - this.last.z) > 40 || this.dirty) { this.dirty = false; this.rebuild(p.x, p.z); } }
  setNodeVisible() { this.dirty = true; }
  hit() {}
  fell() { this.dirty = true; }
}

function mergeSimple(geos, colors) {
  const pos = [], nor = [], col = [], idx = [];
  let off = 0;
  geos.forEach((g, gi) => {
    g = g.index ? g : g;
    const p = g.attributes.position, n = g.attributes.normal;
    const c = new THREE.Color(colors[gi]);
    for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); col.push(c.r, c.g, c.b); }
    if (g.index) for (let i = 0; i < g.index.count; i++) idx.push(g.index.getX(i) + off); else for (let i = 0; i < p.count; i++) idx.push(i + off);
    off += p.count;
  });
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  out.setIndex(idx);
  return out;
}

export function placeholderAvatar() {
  const root = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0xc9a27a });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 1.1, 4, 10), mat);
  body.position.y = 0.88; body.castShadow = true; root.add(body);
  const handR = new THREE.Object3D(); handR.position.set(0.35, 1.0, -0.2); root.add(handR);
  const head = new THREE.Object3D(); head.position.y = 1.6; root.add(head);
  let held = null;
  return {
    root, handR, handL: handR, head,
    setLook() {}, setEquipment() {},
    setHeld(o) { if (held) handR.remove(held); held = o; if (o) handR.add(o); },
    update(dt, st) { body.rotation.x = st.crouch ? 0.4 : 0; body.rotation.z = st.dead || st.action === 'sleep' || st.action === 'ko' ? 1.5 : 0; handR.rotation.x = st.action === 'attack' || st.action === 'harvest' ? -Math.sin(Math.min(1, st.actionTime / 0.6) * Math.PI) * 1.5 : 0; },
    attackInfo() { return { duration: 0.6, hitAt: 0.45 }; },
    setLod() {},
    createFirstPersonRig() { const r = new THREE.Group(); const hand = new THREE.Object3D(); hand.position.set(0.28, -0.25, -0.45); r.add(hand); let h = null; return { root: r, update(dt, st) { hand.rotation.x = st.action === 'attack' || st.action === 'harvest' ? -Math.sin(Math.min(1, st.actionTime / 0.6) * Math.PI) * 1.2 : 0; }, setHeld(o) { if (h) hand.remove(h); h = o; if (o) hand.add(o); } }; },
  };
}

export const silentSound = new Proxy({}, { get: (t, k) => (k === 'then' ? undefined : () => ({ stop() {}, setPos() {}, setVol() {} })) });
