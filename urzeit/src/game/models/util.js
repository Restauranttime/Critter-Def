// Urzeit – Hilfsmittel für prozedurale Texturen: Zufall, kachelbares Rauschen, Maler (Farbe/Höhe/Rauheit) → Texturen.
import * as THREE from 'three';

export function rng(seed = 1) {
  let a = (seed * 2654435761) >>> 0 || 1;
  return function () {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const hash2 = (x, y, s = 0) => {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

// ---------- Kachelbares Rauschen (256² fbm, 3 unabhängige Kanäle), einmal erzeugt ----------
const NS = 256, NM = 255;
let NOISE = null;
function buildNoise() {
  NOISE = [];
  for (let ch = 0; ch < 3; ch++) {
    const out = new Float32Array(NS * NS);
    let amp = 1, tot = 0;
    for (let oct = 0; oct < 7; oct++) {
      const P = 4 << oct; // Zellen pro Kachel
      if (P > 128) break;
      const cell = NS / P;
      const lat = new Float32Array(P * P);
      for (let i = 0; i < P * P; i++) lat[i] = hash2(i % P, (i / P) | 0, ch * 31 + oct * 7 + 3);
      for (let j = 0; j < NS; j++) {
        const fy = j / cell, y0 = fy | 0, ty = fy - y0, sy = ty * ty * (3 - 2 * ty);
        const r0 = (y0 % P) * P, r1 = ((y0 + 1) % P) * P;
        for (let i = 0; i < NS; i++) {
          const fx = i / cell, x0 = fx | 0, tx = fx - x0, sx = tx * tx * (3 - 2 * tx);
          const c0 = x0 % P, c1 = (x0 + 1) % P;
          const a = lat[r0 + c0] + (lat[r0 + c1] - lat[r0 + c0]) * sx;
          const b = lat[r1 + c0] + (lat[r1 + c1] - lat[r1 + c0]) * sx;
          out[j * NS + i] += (a + (b - a) * sy) * amp;
        }
      }
      tot += amp; amp *= 0.55;
    }
    // auf 0..1 strecken
    let mn = 1e9, mx = -1e9;
    for (let i = 0; i < out.length; i++) { const v = out[i] / tot; out[i] = v; if (v < mn) mn = v; if (v > mx) mx = v; }
    for (let i = 0; i < out.length; i++) out[i] = (out[i] - mn) / (mx - mn);
    NOISE.push(out);
  }
}
// Rauschen an (x, y) in Rauschpixeln (Periode 256), bilinear, Kanal ch
export function N(x, y, ch = 0) {
  if (!NOISE) buildNoise();
  const a = NOISE[ch];
  const fx = x - Math.floor(x / NS) * NS, fy = y - Math.floor(y / NS) * NS;
  const x0 = fx | 0, y0 = fy | 0, tx = fx - x0, ty = fy - y0;
  const x1 = (x0 + 1) & NM, y1 = (y0 + 1) & NM;
  const r0 = (y0 & NM) * NS, r1 = y1 * NS;
  const a0 = a[r0 + (x0 & NM)], a1 = a[r0 + x1], b0 = a[r1 + (x0 & NM)], b1 = a[r1 + x1];
  return a0 + (a1 - a0) * tx + (b0 - a0 + (a0 - a1 - b0 + b1) * tx) * ty;
}
// kachelnd über die Textur: u,v in 0..1, fu/fv ganzzahlige Frequenzen
export const Nt = (u, v, fu, fv, ch = 0, ou = 0, ov = 0) => N(u * fu * NS + ou, v * fv * NS + ov, ch);

// ---------- Maler: Felder für Farbe (sRGB 0..1), Höhe, Rauheit, Metall, AO ----------
export class Painter {
  constructor(w, h = w) {
    this.w = w; this.h = h;
    const n = w * h;
    this.r = new Float32Array(n); this.g = new Float32Array(n); this.b = new Float32Array(n);
    this.hgt = new Float32Array(n);
    this.rough = new Float32Array(n).fill(0.8);
    this.metal = new Float32Array(n);
    this.ao = new Float32Array(n).fill(1);
    this.emis = null;
  }
  // fn(u, v, i, j, k) setzt über this.set*
  each(fn) {
    const { w, h } = this;
    for (let j = 0; j < h; j++) {
      const v = (j + 0.5) / h;
      for (let i = 0; i < w; i++) fn((i + 0.5) / w, v, i, j, j * w + i);
    }
  }
  col(k, r, g, b) { this.r[k] = r; this.g[k] = g; this.b[k] = b; }
  // Höhe weichzeichnen (Kastenfilter, kachelnd)
  blurred(src, rad) {
    const { w, h } = this;
    const tmp = new Float32Array(w * h), out = new Float32Array(w * h);
    const d = 2 * rad + 1;
    for (let j = 0; j < h; j++) {
      const row = j * w;
      let s = 0;
      for (let i = -rad; i <= rad; i++) s += src[row + ((i + w) % w)];
      for (let i = 0; i < w; i++) {
        tmp[row + i] = s / d;
        s += src[row + ((i + rad + 1) % w)] - src[row + ((i - rad + w) % w)];
      }
    }
    for (let i = 0; i < w; i++) {
      let s = 0;
      for (let j = -rad; j <= rad; j++) s += tmp[((j + h) % h) * w + i];
      for (let j = 0; j < h; j++) {
        out[j * w + i] = s / d;
        s += tmp[((j + rad + 1) % h) * w + i] - tmp[((j - rad + h) % h) * w + i];
      }
    }
    return out;
  }
  // Hohlraum-Verschattung aus der Höhe
  cavity(rad = 6, k = 2.5) {
    const bl = this.blurred(this.hgt, rad);
    for (let i = 0; i < bl.length; i++) {
      const c = clamp(1 - Math.max(0, bl[i] - this.hgt[i]) * k);
      this.ao[i] *= c;
    }
    return this;
  }
  // Texturen erzeugen. strength = Normalen-Stärke (Höhe 0..1 pro Pixel-Schritt), colorAO = Anteil AO in Farbe
  textures({ strength = 2, colorAO = 0.35, tile = [1, 1], aniso = 8, mips = true } = {}) {
    const { w, h } = this, n = w * h;
    const col = new Uint8Array(n * 4), nor = new Uint8Array(n * 4), orm = new Uint8Array(n * 4);
    const H = this.hgt;
    for (let j = 0; j < h; j++) {
      const jm = ((j - 1 + h) % h) * w, jp = ((j + 1) % h) * w, jr = j * w;
      for (let i = 0; i < w; i++) {
        const k = jr + i, k4 = k * 4;
        const im = (i - 1 + w) % w, ip = (i + 1) % w;
        // Sobel
        const tl = H[jm + im], tc = H[jm + i], tr = H[jm + ip];
        const ml = H[jr + im], mr = H[jr + ip];
        const bl = H[jp + im], bc = H[jp + i], br = H[jp + ip];
        const dx = (tr + 2 * mr + br) - (tl + 2 * ml + bl);
        const dy = (bl + 2 * bc + br) - (tl + 2 * tc + tr);
        // DataTexture ohne flipY: Zeile j wächst mit v
        let nx = -dx * strength, ny = -dy * strength, nz = 1;
        const il = 1 / Math.sqrt(nx * nx + ny * ny + 1);
        nx *= il; ny *= il; nz *= il;
        nor[k4] = (nx * 0.5 + 0.5) * 255; nor[k4 + 1] = (ny * 0.5 + 0.5) * 255; nor[k4 + 2] = (nz * 0.5 + 0.5) * 255; nor[k4 + 3] = 255;
        const ao = this.ao[k], ca = 1 - colorAO * (1 - ao);
        col[k4] = clamp(this.r[k] * ca) * 255; col[k4 + 1] = clamp(this.g[k] * ca) * 255; col[k4 + 2] = clamp(this.b[k] * ca) * 255; col[k4 + 3] = 255;
        orm[k4] = clamp(ao) * 255; orm[k4 + 1] = clamp(this.rough[k]) * 255; orm[k4 + 2] = clamp(this.metal[k]) * 255; orm[k4 + 3] = 255;
      }
    }
    const mk = (data, srgb) => {
      const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.UnsignedByteType);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.magFilter = THREE.LinearFilter;
      t.minFilter = mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
      t.generateMipmaps = mips;
      t.anisotropy = aniso;
      t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.repeat.set(1 / tile[0], 1 / tile[1]);
      t.needsUpdate = true;
      return t;
    };
    const out = { map: mk(col, true), normalMap: mk(nor, false), orm: mk(orm, false) };
    if (this.emis) {
      const em = new Uint8Array(n * 4);
      for (let k = 0; k < n; k++) { const v = clamp(this.emis[k]) * 255; em[k * 4] = v; em[k * 4 + 1] = v; em[k * 4 + 2] = v; em[k * 4 + 3] = 255; }
      out.emissiveMap = mk(em, true);
    }
    return out;
  }
}

// Farbhilfe: '#rrggbb' → [r,g,b] 0..1 (sRGB)
export function hex(c) {
  if (typeof c === 'string') c = parseInt(c.slice(1), 16);
  return [((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255];
}
export const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

// 2D-Leinwand
export function makeCanvas(w, h = w) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}
