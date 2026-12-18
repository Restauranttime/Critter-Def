// Haare und Bärte: Haarschalen aus dem Kopf-Abstandsfeld (aufgeblasen, am Haaransatz zugeschnitten),
// Strähnen-Textur mit Alpha (ausgefranste Ränder), Zopf/Pferdeschwanz an eigenen Knochen (schwingen nach).
// Frisuren (hair 0..5): Mann: Stoppeln, Kurz, Undercut, Locken, Lang offen, Dutt
//                       Frau: Sehr kurz, Kurz (Bob), Lang offen, Zopf, Dutt, Locken
// Bärte (beard 0..4): glatt, Stoppeln (Textur), kurz, Vollbart, Schnauzer
import * as THREE from 'three';
import { Shape, ell, cone, sphere, polygonize, decimate, clipMesh, smin, smax } from './sdf.js';
import { B, clamp } from './skeleton.js';
import { EYE_MID } from './face.js';

const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---------- Strähnen-Textur (Graustufen + Alpha), Normalen ----------
let _tex = null;
function strandTextures() {
  if (_tex) return _tex;
  const W = 256, H = 512;
  const mk = (curly) => {
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d');
    const h = new Float32Array(W * H);
    let seed = curly ? 99 : 7;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    // Grund: dichte, leicht durchscheinende Lage
    const img = g.createImageData(W, H);
    const col = new Float32Array(W * H).fill(0.55), alp = new Float32Array(W * H);
    for (let i = 0; i < W * H; i++) alp[i] = 0.55 + rnd() * 0.12;
    for (let k = 0; k < 1400; k++) {
      let x = rnd() * W;
      const y0 = rnd() * H, len = H * (0.25 + rnd() * 0.6);
      const c = 0.45 + rnd() * 0.55, wdt = 0.6 + rnd() * 1.1;
      const ph = rnd() * 6.28, amp = curly ? 3 + rnd() * 4 : 0.6 + rnd() * 1.2, fr = curly ? 0.09 + rnd() * 0.05 : 0.01 + rnd() * 0.01;
      for (let t = 0; t < len; t++) {
        const y = (y0 + t) % H;
        const xx = x + Math.sin(t * fr + ph) * amp;
        const fade = Math.min(1, (len - t) / 30);
        for (let dx = -2; dx <= 2; dx++) {
          const px = Math.round(xx) + dx;
          const wv = Math.max(0, 1 - Math.abs(px - xx) / wdt);
          if (wv <= 0) continue;
          const id = ((px % W + W) % W) + W * Math.floor(y);
          col[id] = col[id] * (1 - wv) + c * wv;
          alp[id] = Math.max(alp[id], wv * fade);
          h[id] += wv * 0.6;
        }
      }
    }
    for (let i = 0; i < W * H; i++) {
      const v = Math.round(clamp(col[i], 0, 1) * 255);
      img.data[i * 4] = v; img.data[i * 4 + 1] = v; img.data[i * 4 + 2] = v; img.data[i * 4 + 3] = Math.round(clamp(alp[i], 0, 1) * 255);
    }
    g.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(cv);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    // Normalen aus Höhe (quer zu den Strähnen)
    const nc = document.createElement('canvas'); nc.width = W; nc.height = H;
    const ng = nc.getContext('2d'); const nimg = ng.createImageData(W, H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const dx = h[y * W + (x + 1) % W] - h[y * W + (x - 1 + W) % W];
      let nx = -dx * 0.9, ny = 0, nz = 1; const l = Math.hypot(nx, ny, nz);
      const o = (y * W + x) * 4;
      nimg.data[o] = (nx / l * 0.5 + 0.5) * 255; nimg.data[o + 1] = 128; nimg.data[o + 2] = (nz / l * 0.5 + 0.5) * 255; nimg.data[o + 3] = 255;
    }
    ng.putImageData(nimg, 0, 0);
    const n = new THREE.CanvasTexture(nc); n.wrapS = n.wrapT = THREE.RepeatWrapping;
    return { map: t, normal: n };
  };
  _tex = { straight: mk(false), curly: mk(true) };
  return _tex;
}

export function hairMaterial(curly = false) {
  const T = strandTextures()[curly ? 'curly' : 'straight'];
  const m = new THREE.MeshStandardMaterial({
    map: T.map, normalMap: T.normal, normalScale: new THREE.Vector2(0.6, 0.6), color: 0x3a2618,
    roughness: 0.52, metalness: 0, alphaTest: 0.5, side: THREE.DoubleSide, vertexColors: true,
  });
  m.alphaToCoverage = true;
  // seidiger Glanz entlang der Strähnen (leicht verschobener zweiter Glanz)
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `
      { vec3 V = normalize( vViewPosition ); float sh2 = pow( 1.0 - abs( dot( normal, V ) ), 2.0 );
        outgoingLight += diffuseColor.rgb * sh2 * 0.25; }
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'avHair' + (curly ? 'c' : 's');
  return m;
}

// ---------- Frisuren ----------
// Parameter in Kopf-Lokalkoordinaten (Vorlage, Ursprung Kopfgelenk): dicke = Dicke der Haarschale,
// lineFront = Höhe des Stirnansatzes über den Augen, long = Länge hinten (y unter Kopfgelenk), ...
function styleDef(sex, idx) {
  const m = sex !== 'w';
  const S = m
    ? [
      { name: 'Stoppeln', geo: false },
      { name: 'Kurz', thick: 0.007, top: 0.014, front: 0.034, nape: -0.05, sides: 0.004 },
      { name: 'Undercut', thick: 0.004, top: 0.03, front: 0.038, nape: -0.04, sides: 0.0015, sweep: 1, topOnly: 1 },
      { name: 'Locken', thick: 0.016, top: 0.026, front: 0.03, nape: -0.06, sides: 0.012, curly: 1 },
      { name: 'Lang offen', thick: 0.009, top: 0.016, front: 0.032, nape: -0.22, sides: 0.008, long: 0.24, overEars: 1 },
      { name: 'Dutt', thick: 0.006, top: 0.01, front: 0.034, nape: -0.05, sides: 0.004, bun: 1 },
    ]
    : [
      { name: 'Sehr kurz', thick: 0.008, top: 0.016, front: 0.03, nape: -0.05, sides: 0.006, sweep: 0.5 },
      { name: 'Kurz (Bob)', thick: 0.011, top: 0.016, front: 0.03, nape: -0.1, sides: 0.012, bob: 1, overEars: 1, fringe: 1 },
      { name: 'Lang offen', thick: 0.01, top: 0.016, front: 0.03, nape: -0.3, sides: 0.009, long: 0.32, overEars: 1 },
      { name: 'Zopf', thick: 0.005, top: 0.008, front: 0.032, nape: -0.05, sides: 0.004, braid: 1, tail: 0.34 },
      { name: 'Dutt', thick: 0.005, top: 0.008, front: 0.032, nape: -0.05, sides: 0.004, bun: 1.15 },
      { name: 'Locken', thick: 0.02, top: 0.028, front: 0.028, nape: -0.16, sides: 0.02, curly: 1, long: 0.12, overEars: 1 },
    ];
  return S[clamp(Math.round(idx), 0, 5)];
}

// Bart: Stärke und Bereich
function beardDef(b) {
  return [null, null, { thick: 0.004, chin: 0.004 }, { thick: 0.011, chin: 0.03 }, { mustache: 1, thick: 0.005 }][clamp(Math.round(b), 0, 4)];
}

// Gitter-Rauschen für Locken
function curlNoise(x, y, z) {
  return Math.sin(x * 260 + Math.sin(y * 190) * 2) * Math.sin(y * 240 + Math.sin(z * 210) * 2) * Math.sin(z * 230 + Math.sin(x * 170) * 2);
}

export function buildHair(av) {
  const look = av.look, P = av.P, s = P.s, skel = av.skelData;
  const hp = skel.world[B.head];
  const st = styleDef(look.sex, look.hair ?? 1);
  const bd = look.sex === 'w' ? null : beardDef(look.beard ?? 0);
  const meshes = [];
  const out = { dynamic: false, meshes, style: st, dispose() { for (const m of meshes) { m.parent?.remove(m); m.geometry.dispose(); } }, setLod: (l) => { for (const m of meshes) m.geometry = l ? (m.userData.lod || m.userData.full) : m.userData.full; }, setCovered: () => {} };
  const mat = av.mats.hair = av.mats.hair && av.mats.hair.userData.curly === !!st.curly ? av.mats.hair : hairMaterial(!!st.curly);
  mat.userData.curly = !!st.curly;
  mat.color.set(look.hairColor || '#3a2618');
  // Kopf-Feld (nur Kopfformen) für die Haarschale
  const headShape = new Shape();
  headShape.floor = false;
  for (const p of av.shape.prims) if (p.bone === B.head || p.bone === B.neck) headShape.add(p);
  // lokale Koordinaten (Vorlage) relativ zum Kopfgelenk
  const L = (x, y, z) => [(x - hp.x) / s, (y - hp.y) / s, (z - hp.z) / s];
  const E = EYE_MID;
  const cc = [0, 0.05, 0.02]; // Schädelmitte (lokal)
  // Haaransatz: liefert >0 wo Haar wächst (Kopfhaut), in lokalen Koordinaten
  const hairline = (x, y, z, sd) => {
    const a = Math.atan2(x, -(z - 0.01));       // 0 = vorn
    const fa = Math.abs(a);
    const ey = E[1];
    let line;
    if (fa < 0.8) line = ey + sd.front - 0.004 * (fa / 0.8);
    else if (fa < 1.35) line = ey + sd.front - 0.01 - 0.05 * smooth(0.8, 1.35, fa);
    else if (fa < 2.0) line = (sd.overEars ? ey - 0.06 : ey + 0.012) - (sd.overEars ? 0 : 0.0);
    else line = sd.nape + (sd.overEars ? 0 : 0.0) + (sd.long ? 0 : 0.015 * Math.cos((fa - 2) / (Math.PI - 2) * Math.PI));
    if (sd.long && fa > 1.35) line = sd.nape;
    if (sd.bob && fa > 1.0) line = Math.min(line, ey - 0.075);
    if (sd.topOnly && fa > 0.9) line = Math.max(line, ey + 0.035); // Undercut: Seiten fast kahl
    return y - line;
  };
  const strandUV = (x, y, z, o) => {
    // Kronen-Kugelkoordinaten: Strähnen laufen vom Wirbel weg
    const dx = x - cc[0], dy = y - (cc[1] + 0.03), dz = z - (cc[2] + 0.03);
    const r = Math.hypot(dx, dy, dz) || 1;
    const th = Math.acos(clamp(dy / r, -1, 1));
    const az = Math.atan2(dx, dz);
    o[0] = az / (Math.PI * 2) * 5; o[1] = th * 0.55 + Math.max(0, cc[1] - 0.05 - y) * 2.2;
    return o;
  };
  const build = (fieldLocal, keepLocal, h, target, weightsFn, fadeFn, bbox) => {
    const fn = (x, y, z) => { const l = L(x, y, z); return fieldLocal(l[0], l[1], l[2]) * s; };
    const m = polygonize(fn, { min: bbox[0].map((v, i) => v * s + [hp.x, hp.y, hp.z][i]), max: bbox[1].map((v, i) => v * s + [hp.x, hp.y, hp.z][i]), h: h * s });
    if (!m.idx.length) return null;
    let c = clipMesh(m.pos, m.idx, (x, y, z) => { const l = L(x, y, z); return -keepLocal(l[0], l[1], l[2]); });
    if (!c.idx.length) return null;
    c = decimate(c.pos, c.idx, target, {});
    // Geometrie
    const n = c.pos.length / 3;
    const pos = c.pos, uv = new Float32Array(n * 2), col = new Float32Array(n * 4), nrm = new Float32Array(n * 3);
    const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
    const o = [0, 0], wi = [0, 0, 0, 0], ww = [0, 0, 0, 0];
    for (let i = 0; i < n; i++) {
      const l = L(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
      strandUV(l[0], l[1], l[2], o); uv[i * 2] = o[0]; uv[i * 2 + 1] = o[1];
      col[i * 4] = col[i * 4 + 1] = col[i * 4 + 2] = 1; col[i * 4 + 3] = fadeFn(l[0], l[1], l[2]);
      const e = 0.0008;
      const gx = fieldLocal(l[0] + e, l[1], l[2]) - fieldLocal(l[0] - e, l[1], l[2]);
      const gy = fieldLocal(l[0], l[1] + e, l[2]) - fieldLocal(l[0], l[1] - e, l[2]);
      const gz = fieldLocal(l[0], l[1], l[2] + e) - fieldLocal(l[0], l[1], l[2] - e);
      const gl = Math.hypot(gx, gy, gz) || 1;
      nrm[i * 3] = gx / gl; nrm[i * 3 + 1] = gy / gl; nrm[i * 3 + 2] = gz / gl;
      wi.fill(0); ww.fill(0);
      weightsFn(l[0], l[1], l[2], wi, ww);
      for (let k = 0; k < 4; k++) { si[i * 4 + k] = wi[k]; sw[i * 4 + k] = ww[k]; }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.BufferAttribute(col, 4));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    g.setIndex(new THREE.BufferAttribute(c.idx, 1));
    return g;
  };
  const headW = (x, y, z, i, w) => { i[0] = B.head; w[0] = 1; };
  const headLocalEval = (x, y, z) => headShape.eval(x * s + hp.x, y * s + hp.y, z * s + hp.z) / s;
  const add = (g, name, part) => {
    if (!g) return;
    const m = new THREE.SkinnedMesh(g, mat);
    m.name = name; m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false;
    m.userData.full = g; m.userData.part = part;
    av.root.add(m);
    m.bind(av.skeleton, new THREE.Matrix4());
    meshes.push(m);
  };

  // ----- Kopfhaar -----
  if (st.geo !== false) {
    const thickAt = (x, y, z) => {
      const top = smooth(E[1] - 0.01, E[1] + 0.09, y);
      let t = st.sides + (st.thick - st.sides) * smooth(E[1] - 0.02, E[1] + 0.05, y) + st.top * top * (st.sweep ? smooth(-0.02, 0.06, -z + 0.06) * 0.6 + 0.4 : 1);
      if (st.curly) t += 0.004 * curlNoise(x, y, z);
      return t;
    };
    const dyn = st.braid || st.tail;
    const field = (x, y, z) => {
      let d = headLocalEval(x, y, z) - thickAt(x, y, z);
      if (st.long) {
        // Haarvorhang hinten bis zu den Schulterblättern, an den Seiten über die Ohren
        const len = st.long;
        const by = -0.05 - len * 0.5;
        const bx = Math.max(0, Math.abs(x) - 0.055), byy = Math.max(0, Math.abs(y - by) - len * 0.5), bz = Math.max(0, Math.abs(z - 0.07) - 0.035);
        const curtain = Math.hypot(bx, byy, bz) - 0.022;
        d = smin(d, curtain, 0.05);
        for (const sd of [-1, 1]) {
          const sx = Math.max(0, Math.abs(x - sd * 0.075) - 0.006), sy = Math.max(0, Math.abs(y - (-0.02 - len * 0.25)) - len * 0.3), sz = Math.max(0, Math.abs(z - 0.035) - 0.03);
          d = smin(d, Math.hypot(sx, sy, sz) - 0.016, 0.04);
        }
        if (st.curly) d -= 0.006 * curlNoise(x * 0.8, y * 0.8, z * 0.8);
      }
      if (st.bob) {
        // Bob: kinnlang, außen gerundet
        const r = Math.hypot(x / 1.05, z - 0.03) - 0.098;
        const yy = Math.max(0, -0.085 - y, y - 0.06);
        d = smin(d, Math.hypot(Math.max(r, 0), yy) + Math.min(Math.max(r, -yy), 0) - 0.004, 0.03);
      }
      if (st.fringe) {
        const fx = Math.max(0, Math.abs(x) - 0.045), fy = Math.max(0, Math.abs(y - (E[1] + 0.035)) - 0.012), fz = Math.max(0, Math.abs(z - (E[2] + 0.002)) - 0.004);
        d = smin(d, Math.hypot(fx, fy, fz) - 0.008, 0.025);
      }
      if (st.bun) {
        const k = st.bun;
        const c = [0, 0.085, 0.085];
        d = smin(d, Math.hypot((x - c[0]) / 1.1, y - c[1], (z - c[2]) / 0.9) - 0.036 * k, 0.025);
      }
      if (st.sweep && !st.topOnly) d -= 0;
      return d;
    };
    const keep = (x, y, z) => {
      const hl = hairline(x, y, z, st);
      // Gesicht freihalten (vor den Ohren unterhalb der Stirn)
      const a = Math.abs(Math.atan2(x, -(z - 0.01)));
      let face = 1;
      if (a < 1.25 && y < E[1] + st.front - 0.004) face = -1;
      if ((st.long || st.bob) && a > 1.2) return Math.max(hl, 0) + 0.001 + (y > -0.05 - (st.long || 0.06) - 0.02 ? 0.01 : -1);
      return Math.min(hl, face > 0 ? 1 : -1) + 0.0005;
    };
    const fade = (x, y, z) => {
      const hl = hairline(x, y, z, st);
      let f = smooth(-0.002, 0.016, hl);
      if (st.long) f = Math.min(f, smooth(-0.06 - st.long - 0.01, -0.06 - st.long + 0.05, y) * 0.5 + 0.5 * smooth(-0.06 - st.long - 0.02, -0.06 - st.long + 0.02, y));
      return 0.35 + 0.65 * f;
    };
    const weights = (x, y, z, i, w) => {
      if ((st.long) && y < -0.07) {
        const t = smooth(-0.07, -0.2, y);
        i[0] = B.head; w[0] = 1 - t; i[1] = B.neck; w[1] = t * 0.4; i[2] = B.chest; w[2] = t * 0.6;
        return;
      }
      i[0] = B.head; w[0] = 1;
    };
    const bb = [[-0.13, -0.08 - (st.long || 0.08) - 0.06, -0.14], [0.13, 0.2, 0.17]];
    const g = build(field, keep, st.curly ? 0.0045 : 0.0042, st.long ? 1500 : st.curly ? 1300 : 1000, weights, fade, bb);
    add(g, 'Haare', 'cap');
    // Zopf / Pferdeschwanz an den Haarknochen
    if (dyn) {
      out.dynamic = true;
      const h1 = skel.world[B.hair1], h2 = skel.world[B.hair2];
      const l1 = [(h1.x - hp.x) / s, (h1.y - hp.y) / s, (h1.z - hp.z) / s];
      const l2 = [(h2.x - hp.x) / s, (h2.y - hp.y) / s, (h2.z - hp.z) / s];
      const dir = [l2[0] - l1[0], l2[1] - l1[1], l2[2] - l1[2]];
      const dl = Math.hypot(...dir); dir[0] /= dl; dir[1] /= dl; dir[2] /= dl;
      const total = st.tail || 0.3;
      const tf = (x, y, z) => {
        // Glieder entlang der Kette
        const rx = x - l1[0], ry = y - l1[1], rz = z - l1[2];
        const t = clamp(rx * dir[0] + ry * dir[1] + rz * dir[2], -0.02, total);
        const px = rx - dir[0] * t, py = ry - dir[1] * t, pz = rz - dir[2] * t;
        const rr = 0.022 * (1 - 0.55 * t / total) + 0.004;
        let d = Math.hypot(px, py, pz) - rr;
        if (st.braid) d += 0.004 * Math.abs(Math.sin(t * 70)) - 0.002; // Flechtglieder
        // Gummiband
        const band = Math.hypot(Math.max(0, Math.abs(t - 0.01) - 0.006), Math.max(0, Math.hypot(px, py, pz) - rr - 0.002));
        return Math.min(d, band - 0.0015);
      };
      const tw = (x, y, z, i, w) => {
        const rx = x - l1[0], ry = y - l1[1], rz = z - l1[2];
        const t = rx * dir[0] + ry * dir[1] + rz * dir[2];
        const a = smooth(-0.01, 0.04, t), b = smooth(dl - 0.04, dl + 0.04, t);
        i[0] = B.head; w[0] = 1 - a; i[1] = B.hair1; w[1] = a * (1 - b); i[2] = B.hair2; w[2] = a * b;
      };
      const bb2 = [[l1[0] - 0.05, l1[1] - total - 0.06, l1[2] - 0.06], [l1[0] + 0.05, l1[1] + 0.04, l1[2] + 0.12]];
      const fadeT = (x, y, z) => { const t = (x - l1[0]) * dir[0] + (y - l1[1]) * dir[1] + (z - l1[2]) * dir[2]; return 0.4 + 0.6 * (1 - smooth(total - 0.05, total + 0.01, t)); };
      add(build(tf, () => 1, 0.0045, 600, tw, fadeT, bb2), 'Zopf', 'tail');
    }
  }
  // ----- Bart -----
  if (bd) {
    const inBeard = (x, y, z) => {
      const a = Math.abs(Math.atan2(x, -(z - 0.01)));
      const yy = y - E[1];
      if (bd.mustache) {
        // Oberlippe
        const m = Math.max(Math.abs(x) - 0.028, Math.abs(yy + 0.058) - 0.008, -(-z + E[2] - 0.0));
        return -m;
      }
      if (a > 1.55) return -1;
      const cheek = -0.03 - Math.abs(x) * 0.25;
      if (yy > cheek) return cheek - yy;
      // Lippen frei
      if (Math.abs(x) < 0.023 && yy < -0.059 && yy > -0.086 && z < E[2] - 0.0) return -0.002;
      return 1;
    };
    const field = (x, y, z) => {
      let d = headLocalEval(x, y, z) - bd.thick;
      if (bd.chin) d = smin(d, Math.hypot(x / 1.3, (y - (E[1] - 0.13)) / 1.2, z - (E[2] + 0.04)) - 0.032 - bd.chin * 0.5, 0.03);
      if (bd.mustache) d = smin(d, Math.hypot(x / 2.4, (y - (E[1] - 0.06)) * 1.4, z - (E[2] - 0.022)) - 0.007, 0.006);
      return d;
    };
    const bb = [[-0.09, -0.15, -0.14], [0.09, 0.03, 0.08]];
    add(build(field, inBeard, 0.0035, bd.mustache ? 260 : 700, headW, (x, y, z) => 0.45 + 0.55 * smooth(0, 0.01, inBeard(x, y, z)), bb), 'Bart', 'beard');
  }
  // LOD-Stufen
  for (const m of meshes) {
    const g = m.geometry;
    const d = decimate(g.attributes.position.array, g.index.array, Math.max(60, Math.round(g.index.count / 3 * 0.25)), {});
    // Attribute über nächstgelegene Ecke
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.BufferAttribute(d.pos, 3));
    const src = g.attributes.position.array;
    const map = new Int32Array(d.pos.length / 3);
    for (let j = 0; j < map.length; j++) {
      let best = 0, bdd = 1e9;
      for (let i = 0; i < src.length / 3; i++) { const dd = (src[i * 3] - d.pos[j * 3]) ** 2 + (src[i * 3 + 1] - d.pos[j * 3 + 1]) ** 2 + (src[i * 3 + 2] - d.pos[j * 3 + 2]) ** 2; if (dd < bdd) { bdd = dd; best = i; } }
      map[j] = best;
    }
    for (const n of ['normal', 'uv', 'color', 'skinIndex', 'skinWeight']) {
      const a = g.attributes[n];
      const arr = new a.array.constructor(map.length * a.itemSize);
      for (let j = 0; j < map.length; j++) for (let k = 0; k < a.itemSize; k++) arr[j * a.itemSize + k] = a.array[map[j] * a.itemSize + k];
      lg.setAttribute(n, new THREE.BufferAttribute(arr, a.itemSize));
    }
    lg.setIndex(new THREE.BufferAttribute(d.idx, 1));
    m.userData.lod = lg;
  }
  // Kopfbedeckung: 0 = frei, 1 = Mütze/Helm (Kopfhaar weg, Zopf/langes Haar unten bleibt), 2 = alles verdeckt
  out.setCovered = (level) => {
    for (const m of meshes) {
      const p = m.userData.part;
      m.visible = level === 0 || p === 'beard' || (level === 1 && p === 'tail');
    }
    // langes offenes Haar: bei Kopfbedeckung nur der untere Teil
    out.covered = level;
  };
  if (av.lod) out.setLod(1);
  return out;
}
