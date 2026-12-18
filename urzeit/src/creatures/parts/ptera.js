// Pteranodon (≈6 m Spannweite): Flugsaurier mit langem zahnlosem Schnabel, nach hinten ragendem Kamm,
// kurzem Fell (Pyknofasern). Am Boden läuft er auf vier Beinen (gefaltete Flügel, Hand am Boden),
// in der Luft schlägt bzw. gleitet er. Die Flughaut ist ein kleines, je Tier mitgeführtes Netz,
// das jedes Bild aus den Knochenpositionen (Arm, Flugfinger, Knöchel) neu aufgespannt wird.
import * as THREE from 'three';
import * as G from './geom.js';
import { hsl, pick, belly, dorsal, mottle, sstep, plateGeo, outward } from './common.js';

const AX = [
  { f: -0.28, y: 0.58, w: 0.012, u: 0.012, d: 0.012 },
  { f: -0.15, y: 0.6, w: 0.03, u: 0.03, d: 0.03 },
  { f: 0.0, y: 0.64, w: 0.09, u: 0.08, d: 0.1 },
  { f: 0.16, y: 0.76, w: 0.12, u: 0.1, d: 0.13 },
  { f: 0.3, y: 0.87, w: 0.12, u: 0.09, d: 0.12 },
  { f: 0.42, y: 0.97, w: 0.06, u: 0.055, d: 0.06 },
  { f: 0.53, y: 1.09, w: 0.05, u: 0.05, d: 0.05 },
  { f: 0.62, y: 1.2, w: 0.055, u: 0.06, d: 0.055 },
];
const ARM = { hip: [0.1, 0.86, 0.32], knee: [0.3, 0.76, 0.14], ankle: [0.33, 0.66, 0.55], ball: [0.34, 0.05, 0.68], tip: [0.34, 0.02, 0.76] };
const WF = [[0.35, 0.07, 0.66], [0.38, 0.62, 0.36], [0.36, 1.0, -0.02], [0.3, 1.18, -0.42]];
const LEG = { hip: [0.08, 0.58, -0.02], knee: [0.12, 0.38, 0.07], ankle: [0.12, 0.13, -0.06], ball: [0.12, 0.03, 0.0], tip: [0.12, 0.01, 0.07] };
const M = (p) => new THREE.Vector3(p[0], p[1], -p[2]);

function polyProfile(P) {
  const L = [0];
  for (let i = 1; i <= P.length; i++) { const a = P[i - 1], b = P[i % P.length]; L.push(L[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  return (t) => {
    const s = t * L[P.length];
    let i = 0; while (i < P.length - 1 && L[i + 1] < s) i++;
    const f = (s - L[i]) / Math.max(1e-6, L[i + 1] - L[i]), a = P[i], b = P[(i + 1) % P.length];
    return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
  };
}

const _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion(), _v = new THREE.Vector3(), _w = new THREE.Vector3();
function aim(an, b, restDir, dir, frameQ, w) {
  _v.copy(dir).applyQuaternion(frameQ).normalize();
  _qa.setFromUnitVectors(restDir, _v);
  _qb.copy(an.Q[an.parent[b]]).invert().multiply(_qa);
  an.bones[b].quaternion.slerp(_qb, w);
  an._fk1(b);
}

const NS = 14, NT = 5;
function makeMembrane(an) {
  const n = NS * NT * 2;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  const col = new Float32Array(n * 3), idx = [];
  for (let w = 0; w < 2; w++) for (let i = 0; i < NS; i++) for (let j = 0; j < NT; j++) {
    const k = (w * NS + i) * NT + j;
    const t = j / (NT - 1), s = i / (NS - 1);
    const c = 0.55 + 0.45 * t - 0.15 * s * t;
    col[k * 3] = c; col[k * 3 + 1] = c * 0.92; col[k * 3 + 2] = c * 0.86;
    if (i < NS - 1 && j < NT - 1) { const a = k, b = k + NT, c2 = k + 1, d = k + NT + 1; idx.push(a, b, c2, c2, b, d); }
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(idx);
  const v = an.u.uDark.value, a = an.u.uAccent.value;
  const mat = new THREE.MeshStandardMaterial({ color: new THREE.Color(v.r * 0.6 + a.r * 0.4, v.g * 0.6 + a.g * 0.4, v.b * 0.6 + a.b * 0.4), roughness: 0.72, metalness: 0, side: THREE.DoubleSide, vertexColors: true });
  const mesh = new THREE.Mesh(g, mat);
  mesh.name = 'flughaut'; mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
  mesh.userData.tiereOwn = true;
  an.root.add(mesh);
  return mesh;
}

export default {
  id: 'ptera', name: 'Pteranodon',
  budget: [8000, 2200],
  detail: 'fell', detScale: 1 / 0.06, bump: 0.45, cavity: 0.35, rough: 0.85, pupil: 0.35,
  variants: 3,
  build(B) {
    B.bone('pelvis', null, [0, 0.62, 0]);
    B.bone('tail1', 'pelvis', [0, 0.6, -0.15]);
    B.bone('spine1', 'pelvis', [0, 0.76, 0.18]);
    B.bone('spine2', 'spine1', [0, 0.87, 0.3]);
    B.bone('neck1', 'spine2', [0, 0.96, 0.41]);
    B.bone('neck2', 'neck1', [0, 1.08, 0.52]);
    B.bone('head', 'neck2', [0, 1.2, 0.62]);
    B.bone('jaw', 'head', [0, 1.13, 0.68]);
    B.bone('breath', 'spine1', [0, 0.66, 0.2]);
    B.roles.neck = [B.bi('neck1'), B.bi('neck2')]; B.roles.head = B.bi('head'); B.roles.jaw = B.bi('jaw');
    B.axial(AX, { chain: ['tail1', 'pelvis', 'spine1', 'spine2', 'neck1', 'neck2', 'head'], ext: [[0, 1.17, 0.95], [0, 1.1, 1.42]] });
    const beak = (k0, k1, c) => (s) => { const k = sstep(k0, k1, s); return { ker: k, c: [1 - (1 - c[0]) * k, 1 - (1 - c[1]) * k, 1 - (1 - c[2]) * k] }; };
    B.sweep([
      { p: [0, 1.23, 0.6], rx: 0.055, ru: 0.06, rd: 0.06 },
      { p: [0, 1.2, 0.8], rx: 0.04, ru: 0.045, rd: 0.05 },
      { p: [0, 1.15, 1.1], rx: 0.025, ru: 0.03, rd: 0.03 },
      { p: [0, 1.11, 1.42], rx: 0.006, ru: 0.008, rd: 0.008 },
    ], { k: 0.02, bones: 'head', mat: beak(0.25, 0.45, [0.55, 0.45, 0.25]) });
    B.sweep([
      { p: [0, 1.13, 0.66], rx: 0.04, ru: 0.02, rd: 0.03 },
      { p: [0, 1.1, 1.0], rx: 0.022, ru: 0.015, rd: 0.02 },
      { p: [0, 1.085, 1.38], rx: 0.005, ru: 0.005, rd: 0.006 },
    ], { k: 0.015, bones: 'jaw', mat: beak(0.2, 0.4, [0.55, 0.45, 0.25]) });
    B.cut([0, 1.125, 1.0], [0.05, 0.004, 0.004, 0.42, 0.36], { k: 0.004, mouth: true, band: 0.008 });
    B.mouth({ hinge: [0, 1.14, 0.64], tip: [0, 1.11, 1.42], head: 'head', jaw: 'jaw', back: 0.2 });
    B.eyes({ pos: [0.045, 1.25, 0.68], r: 0.016, dir: [0.9, 0.15, 0.35], bone: 'head' });
    B.lens([0, 1.18, 0.9], 0.55, 2.0);
    B.breath({ bone: 'breath', from: 0.3, to: 0.6, frac: 0.3 });
    // Kamm
    for (const lod of [0, 1]) {
      const g = plateGeo([0, 1.26, 0.66], [0, 1, 0], [0, 0, 1], 1, 1, 0.012, { profile: polyProfile([[0.08, -0.02], [0.0, 0.04], [-0.3, 0.17], [-0.5, 0.25], [-0.53, 0.21], [-0.35, 0.08], [-0.08, -0.04]]), segs: lod ? 10 : 28, rings: lod ? 1 : 2 });
      B.part(g, { bones: 'head', mat: { acc: 0.7 }, lod });
    }
    // Arme (Vorderbeine am Boden)
    B.limbPair({
      name: 'arm', parent: 'spine2', kind: 'digi', front: true, lift: 0.12, pts: ARM, mtAngle: 1.35,
      shapes: (B2, side, m, bones) => {
        B2.sweep([{ p: m([0.07, 0.88, 0.33]), rx: 0.05, ru: 0.06, rd: 0.06 }, { p: m(ARM.knee), rx: 0.032, ru: 0.032, rd: 0.032 }], { k: 0.04, bones: bones[0] });
        B2.sweep([{ p: m(ARM.knee), rx: 0.03, ru: 0.03, rd: 0.03 }, { p: m(ARM.ankle), rx: 0.024, ru: 0.024, rd: 0.024 }], { k: 0.015, bones: bones[1] });
        B2.ell(m(ARM.ankle), [0.03, 0.03, 0.03], { k: 0.012, bones: bones[2] });
        for (const lod of [0, 1]) {
          const g = outward(G.tube([m(ARM.ankle), m(ARM.ball)], [0.02, 0.016], { sides: lod ? 5 : 7 }), G.computeNormals);
          B2.part(g, { bones: bones[2], lod });
        }
        for (const dx of [-0.02, 0, 0.02]) B2.horn({ base: m([0.34 + dx, 0.05, 0.69]), dir: m([dx, -0.3, 1]), len: 0.05, r: 0.008, bone: bones[3], mirror: false, segs: 2, sides: 5, curve: 0.3, color: [0.12, 0.1, 0.08] });
        // Flugfinger
        let pb = bones[3];
        for (let i = 0; i < 3; i++) {
          const b = B2.bone('wf' + (i + 1) + (side > 0 ? 'R' : 'L'), pb, m(WF[i]));
          for (const lod of [0, 1]) {
            const g = outward(G.tube([m(WF[i]), m(WF[i + 1])], [0.018 - i * 0.004, 0.012 - i * 0.004], { sides: lod ? 4 : 6 }), G.computeNormals);
            B2.part(g, { bones: b, lod });
          }
          pb = b;
        }
      },
    });
    B.roles.wtip = M(WF[3]).toArray();
    B.limbPair({
      name: 'leg', parent: 'pelvis', kind: 'digi', lift: 0.18, pts: LEG,
      shapes: (B2, side, m, bones) => {
        B2.sweep([{ p: m([0.06, 0.6, -0.02]), rx: 0.04, ru: 0.05, rd: 0.05 }, { p: m(LEG.knee), rx: 0.025, ru: 0.025, rd: 0.025 }], { k: 0.03, bones: bones[0] });
        B2.sweep([{ p: m(LEG.knee), rx: 0.022, ru: 0.022, rd: 0.022 }, { p: m(LEG.ankle), rx: 0.014, ru: 0.014, rd: 0.014 }], { k: 0.01, bones: bones[1] });
        B2.sweep([{ p: m(LEG.ankle), rx: 0.014, ru: 0.012, rd: 0.012 }, { p: m(LEG.ball), rx: 0.016, ru: 0.01, rd: 0.01 }], { k: 0.008, bones: bones[2] });
        B2.sweep([{ p: m(LEG.ball), rx: 0.018, ru: 0.008, rd: 0.008 }, { p: m(LEG.tip), rx: 0.012, ru: 0.006, rd: 0.006 }], { k: 0.006, bones: bones[3] });
      },
    });
    B.info.mount = [0, 0.98, 0.22];
    B.info.bite = [0, 1.1, 1.42];
  },
  pattern(u, v, ctx, variant) {
    const bel = belly(v, 0.5, 0.75, ctx, u);
    const dark = Math.min(1, dorsal(v, 0.2, 0.2) * 0.5 + (mottle(u, v, ctx, 50) - 0.5) * 0.3 + (variant === 1 ? sstep(0.8, 0.9, u) * 0.4 : 0));
    const light = sstep(0.88, 0.95, u) * 0.4;
    return [Math.max(0, dark), bel, light, 0];
  },
  palette(rnd) {
    const v = pick(rnd, [[30, 0.2, 0.5], [210, 0.08, 0.45], [20, 0.3, 0.38]]);
    return { base: hsl(rnd, v, [6, 0.04, 0.04]), dark: hsl(rnd, [v[0] - 6, v[1], v[2] * 0.45], [5, 0.04, 0.03]), belly: hsl(rnd, [40, 0.12, 0.78], [6, 0.05, 0.05]),
      light: hsl(rnd, [45, 0.2, 0.8]), accent: hsl(rnd, pick(rnd, [[5, 0.65, 0.42], [35, 0.75, 0.48], [200, 0.4, 0.4]])), iris: hsl(rnd, [30, 0.5, 0.2], [8, 0.1, 0.05]), mouth: '#7b4a42' };
  },
  anim: {
    walkSpeed: 2.0, runSpeed: 4.0, walkDuty: 0.65, runDuty: 0.45, minDuty: 0.4, trot: true, bobWalk: 0.02, bobRun: 0.03,
    runLean: 0, runNeck: -0.05, runTail: 0, tailSway: 0.02, tailK: 80, tailD: 10, jawOpen: 0.5, nod: 0.05, headStab: 0.3, heelLift: 0.2,
    attack: { type: 'peck', duration: 0.7, hitAt: 0.45 }, attack2: null,
    eat: { neckP: -0.9, headP: -0.5, pitch: -0.1 }, drink: { neckP: -1.0, headP: -0.5, pitch: -0.15 },
    roar: { neckP: 0.3, headP: 0.4, dur: 1.2 }, sleep: { neckP: -0.6, headP: 0.2, drop: 0.3 },
  },
  // Flug: Zielgewicht bestimmen, Körper waagerecht
  pose(an, act, at, T, st) {
    const r = an.root, g = st.ground, s = r.scale.x || 1;
    const alt = g ? (r.position.y - g(r.position.x, r.position.z)) / s : 0;
    const air = act === 'fly' || act === 'takeoff' || ((act === 'attack' || act === 'move' || act === 'idle') && alt > 1.2);
    an._flyT = air ? 1 : act === 'land' ? Math.max(0, 1 - at * 1.4) : 0;
    const fw = an._fw || 0;
    if (fw > 0.001) {
      T.gait *= 1 - fw; T.drop *= 1 - fw;
      T.pitch += (-0.68 - (st.pitch || 0) * 0.8) * fw + (act === 'land' ? 0.3 * fw : 0);
      T.neckP += -0.15 * fw; T.headP += -0.1 * fw; T.lookW *= 1 - 0.5 * fw;
      T.roll += -clamp(an.turn * 0.25, -0.6, 0.6) * fw;
    }
  },
  custom(an, P, dt) {
    const fw = an._fw || 0;
    if (fw > 0.001) {
      const pv = an.pelvis;
      an.off[pv].y = an.off[pv].y * (1 - fw) + Math.sin(an._flap || 0) * 0.03 * fw;
      an.off[pv].z *= 1 - fw;
    }
    void dt; void P;
  },
  customLate(an, P, dt, st) {
    an._fw = (an._fw || 0) + ((an._flyT || 0) - (an._fw || 0)) * (1 - Math.exp(-3 * dt));
    const fw = an._fw;
    const D = an.d;
    if (!an._pt) {
      const find = (n) => D.bones.findIndex((b) => b.name === n);
      const legs = D.legs;
      const arms = legs.filter((l) => l.front), hind = legs.filter((l) => !l.front);
      const sides = [1, -1].map((side) => {
        const A = arms.find((l) => l.side === side), Lg = hind.find((l) => l.side === side), sfx = side > 0 ? 'R' : 'L';
        const chain = [...A.bones, find('wf1' + sfx), find('wf2' + sfx), find('wf3' + sfx)];
        const tipRest = new THREE.Vector3(D.roles.wtip[0] * side, D.roles.wtip[1], D.roles.wtip[2]);
        const restDir = chain.map((b, i) => {
          const next = i < chain.length - 1 ? (i === 3 ? A.tip && an.rest[b].clone().add(new THREE.Vector3(0, -0.02, -0.08)) : an.rest[chain[i + 1]]) : tipRest;
          return next.clone().sub(an.rest[b]).normalize();
        });
        const lchain = Lg.bones;
        const lrest = lchain.map((b, i) => (i < 3 ? an.rest[lchain[i + 1]].clone() : new THREE.Vector3(LEG.tip[0] * side, LEG.tip[1], -LEG.tip[2])).sub(an.rest[b]).normalize());
        return { side, chain, restDir, tipRest, lchain, lrest, ankle: Lg.bones[2] };
      });
      an._pt = { sides, spine: find('spine2') };
      an._flap = 0;
    }
    const pt = an._pt;
    // Flügelschlag
    const spd = an.speed;
    let amp = an.act === 'takeoff' ? 1 : clamp(1.15 - spd / 20, 0.25, 1);
    const glide = spd > 9 && Math.sin(an.time * 0.45) > 0.2 ? 1 : 0;
    an._glide = (an._glide || 0) + (glide - (an._glide || 0)) * (1 - Math.exp(-2 * dt));
    amp *= 1 - 0.85 * an._glide;
    an._flap += dt * Math.PI * 2 * (1.7 + 0.5 * amp) * (fw > 0.05 ? 1 : 0);
    const ph = an._flap;
    if (fw > 0.001) {
      const FQ = an.Q[pt.spine], PQ = an.Q[an.pelvis];
      for (const S of pt.sides) {
        const x = S.side;
        const a = (k) => 0.1 + amp * 0.6 * Math.sin(ph - k * 0.35);
        const dirs = [
          [x, Math.sin(a(0)) * 0.9, 0.3], [x, Math.sin(a(1)), -0.35], [x, Math.sin(a(2)) - 0.03, 0.02], [0.2 * x, -0.3, -1],
          [x, Math.sin(a(3)) - 0.03, 0.22], [x, Math.sin(a(4)) - 0.05, 0.4], [x, Math.sin(a(5)) - 0.08, 0.65],
        ];
        S.chain.forEach((b, i) => aim(an, b, S.restDir[i], _w.set(dirs[i][0], dirs[i][1], dirs[i][2]), FQ, fw));
        const ld = [[0.12 * x, -0.55, 0.8], [0.08 * x, -0.55, 0.85], [0, -0.5, 0.9], [0, -0.6, 0.8]];
        S.lchain.forEach((b, i) => aim(an, b, S.lrest[i], _w.set(ld[i][0], ld[i][1], ld[i][2]), PQ, fw));
        an._fkTree(S.chain[0]); an._fkTree(S.lchain[0]);
      }
    }
    // Flughaut
    const mem = an._mem || (an._mem = makeMembrane(an));
    const pos = mem.geometry.attributes.position.array;
    const fold = 0.16 + 0.84 * fw;
    const L = [], Ls = [];
    for (let w = 0; w < 2; w++) {
      const S = pt.sides[w];
      const c = S.chain;
      L.length = 0;
      L.push(an.P[c[0]], an.P[c[1]], an.P[c[2]], an.P[c[3]], an.P[c[5]], an.P[c[6]]);
      const tip = _v.copy(S.tipRest).sub(an.rest[c[6]]).applyQuaternion(an.Q[c[6]]).add(an.P[c[6]]).clone();
      L.push(tip);
      Ls.length = 0; Ls.push(0);
      for (let i = 1; i < L.length; i++) Ls.push(Ls[i - 1] + L[i].distanceTo(L[i - 1]));
      const tot = Ls[Ls.length - 1] || 1;
      const ank = an.P[S.ankle], sh = an.P[c[0]];
      const ctrl = an.P[c[2]].clone().add(ank).sub(sh);
      let seg = 0;
      for (let i = 0; i < NS; i++) {
        const s = i / (NS - 1), d = s * tot;
        while (seg < L.length - 2 && Ls[seg + 1] < d) seg++;
        const f = (d - Ls[seg]) / Math.max(1e-6, Ls[seg + 1] - Ls[seg]);
        const lx = L[seg].x + (L[seg + 1].x - L[seg].x) * f, ly = L[seg].y + (L[seg + 1].y - L[seg].y) * f, lz = L[seg].z + (L[seg + 1].z - L[seg].z) * f;
        const u = 1 - s;
        const tx = u * u * ank.x + 2 * u * s * ctrl.x + s * s * tip.x, ty = u * u * ank.y + 2 * u * s * ctrl.y + s * s * tip.y, tz = u * u * ank.z + 2 * u * s * ctrl.z + s * s * tip.z;
        for (let j = 0; j < NT; j++) {
          const t = (j / (NT - 1)) * fold * (0.75 + 0.25 * fw);
          const k = ((w * NS + i) * NT + j) * 3;
          const sag = Math.sin(Math.PI * j / (NT - 1)) * 0.03 * fw * (1 - s);
          pos[k] = lx + (tx - lx) * t; pos[k + 1] = ly + (ty - ly) * t - sag; pos[k + 2] = lz + (tz - lz) * t;
        }
      }
    }
    mem.geometry.attributes.position.needsUpdate = true;
    mem.geometry.computeVertexNormals();
    const h = an.u.uFx.value.x;
    mem.material.emissive.setRGB(h * 0.5, 0, 0);
    void P; void st;
  },
  info: { radius: 0.5, canSwim: false, canFly: true, quadruped: true },
};
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
