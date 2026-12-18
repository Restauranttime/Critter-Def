// Urzeit – geteilte Materialien (MeshStandardMaterial) für Bauteile, Möbel, Gegenstände.
import * as THREE from 'three';
import { getTex, getDamageTex } from './textures.js';

// name → { tex, color, rough (Faktor), metal (Faktor), ao, normal, emissive... }
const DEF = {
  timber: { tex: 'timber' },
  pole: { tex: 'timber', color: 0xe6ddd0 },
  thatch: { tex: 'thatch', normal: 1.2 },
  masonry: { tex: 'masonry', normal: 1.1 },
  flag: { tex: 'flagstone' },
  shingle: { tex: 'shingle', normal: 1.2 },
  slate: { tex: 'slate', normal: 1.1 },
  plate: { tex: 'plate', metal: 0.9 },
  corr: { tex: 'corrugated', metal: 1 },
  tread: { tex: 'tread', metal: 1 },
  iron: { tex: 'iron', metal: 0.75 },
  steel: { tex: 'steel', metal: 1 },
  blued: { tex: 'steel', metal: 1, color: 0x3a4048, rough: 1.2 },
  brass: { tex: 'brass', metal: 1 },
  leather: { tex: 'leather' },
  cord: { tex: 'cord' },
  flint: { tex: 'flint' },
  obsidian: { tex: 'flint', color: 0x5a5466, rough: 0.3 },
  crystal: { color: 0xd8f0ff, roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.78 },
  gem: { color: 0xffffff, roughness: 0.15, metalness: 0.0 },
  bone: { tex: 'bone' },
  fur: { tex: 'fur', normal: 1.3 },
  cloth: { tex: 'cloth' },
  rock: { tex: 'rock' },
  bark: { tex: 'bark' },
  soil: { tex: 'soil' },
  ash: { tex: 'soil', color: 0x9a948c },
  char: { tex: 'charwood', emissive: 0xff5a12 },
  meat: { tex: 'meat', rough: 0.9 },
  cooked: { tex: 'cooked' },
  leaf: { tex: 'leaf', side: THREE.DoubleSide },
  wax: { color: 0xd9c9a0, roughness: 0.6 },
  paint: { color: 0xffffff, roughness: 0.7 },
  plain: { color: 0xffffff, roughness: 0.8 },
  glossy: { color: 0xffffff, roughness: 0.35 },
  rubber: { color: 0x2a2624, roughness: 0.75 },
  water: { color: 0x26363a, roughness: 0.04, metalness: 0.3 },
};

const MATS = {};
// Kleine Ersatz-Umgebung (Himmel oben, warmer Horizont, Boden unten), damit Metall ohne scene.environment nicht schwarz wirkt.
const ENV_MATS = [];
const ENV_I = { value: 0.55 };
let ENV = null;
function defaultEnv() {
  if (ENV) return ENV;
  const W = 64, H = 32, d = new Uint8Array(W * H * 4);
  for (let j = 0; j < H; j++) {
    const v = j / (H - 1); // 0 = unten
    let c;
    if (v > 0.5) { const t = (v - 0.5) / 0.5; c = [200 - t * 70, 214 - t * 50, 228 - t * 20]; }
    else { const t = v / 0.5; c = [70 + t * 120, 62 + t * 110, 50 + t * 100]; }
    for (let i = 0; i < W; i++) { const k = (j * W + i) * 4; const sun = Math.max(0, 1 - Math.hypot((i - 40) / 6, (j - 24) / 4)) * 120; d[k] = Math.min(255, c[0] + sun); d[k + 1] = Math.min(255, c[1] + sun * 0.95); d[k + 2] = Math.min(255, c[2] + sun * 0.8); d[k + 3] = 255; }
  }
  ENV = new THREE.DataTexture(d, W, H);
  ENV.mapping = THREE.EquirectangularReflectionMapping;
  ENV.colorSpace = THREE.SRGBColorSpace;
  ENV.magFilter = THREE.LinearFilter; ENV.minFilter = THREE.LinearFilter;
  ENV.needsUpdate = true;
  return ENV;
}
// Stärke der Ersatz-Spiegelung (z. B. an Tageslicht koppeln: 0,55 am Tag, 0,05 nachts)
export function setModelEnvIntensity(f) { ENV_I.value = f; for (const m of ENV_MATS) m.envMapIntensity = f; for (const m of Object.values(DMATS || {})) if (m.envMap) m.envMapIntensity = f; }
export const isMetalName = (n) => !!DEF[n]?.metal;

export function mat(name) {
  if (MATS[name]) return MATS[name];
  const d = DEF[name];
  if (!d) throw new Error('Unbekanntes Material: ' + name);
  const m = new THREE.MeshStandardMaterial({ color: d.color ?? 0xffffff, vertexColors: true, side: d.side || THREE.FrontSide, transparent: !!d.transparent, opacity: d.opacity ?? 1 });
  if (d.tex) {
    const t = getTex(d.tex);
    m.map = t.map; m.normalMap = t.normalMap;
    m.roughnessMap = t.orm; m.aoMap = t.orm;
    m.roughness = d.rough ?? 1;
    if (d.metal) { m.metalnessMap = t.orm; m.metalness = d.metal; m.envMap = defaultEnv(); m.envMapIntensity = ENV_I.value; ENV_MATS.push(m); } else m.metalness = 0;
    m.aoMapIntensity = d.ao ?? 1;
    const ns = d.normal ?? 1; m.normalScale.set(ns, ns);
    if (t.emissiveMap) { m.emissiveMap = t.emissiveMap; m.emissive.set(d.emissive || 0xff6020); m.emissiveIntensity = 0; }
  } else {
    m.roughness = d.roughness ?? 0.8; m.metalness = d.metalness ?? 0;
  }
  m.name = name;
  MATS[name] = m;
  return m;
}

// Beschädigte Variante (Risse, Ruß, Abplatzer über eine gemeinsame Schadens-Textur), level 0..1
var DMATS = {};
export function damagedMat(name, level) {
  const key = name + '|' + level;
  if (DMATS[key]) return DMATS[key];
  const base = mat(name);
  const m = base.clone();
  m.name = name + '_schaden';
  const dt = getDamageTex();
  m.onBeforeCompile = (sh) => {
    sh.uniforms.dmgMap = { value: dt };
    sh.uniforms.dmgAmt = { value: level };
    sh.vertexShader = sh.vertexShader
      .replace('#include <uv_pars_vertex>', '#include <uv_pars_vertex>\nvarying vec2 vDmgUv;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvDmgUv = uv * 0.5;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <uv_pars_fragment>', '#include <uv_pars_fragment>\nvarying vec2 vDmgUv;\nuniform sampler2D dmgMap;\nuniform float dmgAmt;')
      .replace('#include <map_fragment>', `#include <map_fragment>
      vec4 dmg = texture2D(dmgMap, vDmgUv);
      vec4 dmg2 = texture2D(dmgMap, vDmgUv * 2.3 + 0.37);
      float soot = smoothstep(0.15, 0.9, dmg.g * dmgAmt * 1.3);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.045, 0.04), soot * 0.85);
      float crack = max(dmg.r, dmg2.r * step(0.75, dmgAmt));
      diffuseColor.rgb *= 1.0 - crack * 0.92 * smoothstep(0.3, 0.7, dmgAmt);
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.75 + 0.06, dmg.b * dmgAmt * 0.7);`);
  };
  m.customProgramCacheKey = () => 'urzeit-dmg';
  DMATS[key] = m;
  return m;
}

// Für Metall ohne Umgebungs-Spiegelung: optional eine Umgebungstextur setzen (z. B. PMREM vom Himmel)
export function setModelEnvMap(tex, intensity = 1) {
  for (const m of Object.values(MATS)) { m.envMap = tex; m.envMapIntensity = intensity; m.needsUpdate = true; }
  for (const m of Object.values(DMATS)) { m.envMap = tex; m.envMapIntensity = intensity; m.needsUpdate = true; }
}

// Leuchtende/durchsichtige Sondermaterialien
export function glassMat(color = 0xd8eef0, opacity = 0.35) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.08, metalness: 0.1, transparent: true, opacity, depthWrite: false });
}
export function glowMat(color, intensity = 2, opts = {}) {
  return new THREE.MeshStandardMaterial({ color: opts.base ?? 0x111111, emissive: color, emissiveIntensity: intensity, roughness: opts.rough ?? 0.4, metalness: 0, transparent: !!opts.opacity, opacity: opts.opacity ?? 1, vertexColors: !!opts.vc });
}
