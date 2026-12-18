// Fisch (≈0,5 m): sehr günstiges Einzelnetz ohne Skelett. Das Schwimmen (Schlängeln) macht der Vertex-Shader;
// die Phase kommt aus der Weltposition, so teilen sich alle Fische Geometrie und (drei) Materialien.
import * as THREE from 'three';

let shared = null;
const uTime = { value: 0 };
const uAmp = { value: 1 };

function build() {
  // Körper: Ringe entlang z (Kopf bei −z), elliptischer Querschnitt
  const L = 0.5, rings = 12, sides = 10;
  const pos = [], col = [], idx = [];
  const prof = (t) => { const s = Math.sin(Math.PI * Math.pow(t, 0.75)); return [0.045 * s + 0.004, 0.075 * s + 0.004]; };
  for (let i = 0; i <= rings; i++) {
    const t = i / rings, z = -L * 0.5 + t * L * 0.82;
    const [rw, rh] = prof(t);
    for (let j = 0; j < sides; j++) {
      const a = (j / sides) * Math.PI * 2;
      const y = Math.cos(a) * rh, x = Math.sin(a) * rw;
      pos.push(x, y + 0.08, z);
      const top = 0.5 + 0.5 * Math.cos(a);
      const k = 0.25 + 0.75 * (1 - top);
      col.push(k * 0.9, k, k * 1.05);
    }
  }
  for (let i = 0; i < rings; i++) for (let j = 0; j < sides; j++) {
    const a = i * sides + j, b = i * sides + (j + 1) % sides;
    idx.push(a, b, a + sides, b, b + sides, a + sides);
  }
  // Spitzen schließen
  const tipA = pos.length / 3; pos.push(0, 0.08, -L * 0.52); col.push(0.4, 0.42, 0.45);
  for (let j = 0; j < sides; j++) idx.push(tipA, (j + 1) % sides, j);
  // Schwanzflosse
  const z0 = -L * 0.5 + L * 0.8, f0 = pos.length / 3;
  pos.push(0, 0.08, z0, 0, 0.17, z0 + 0.13, 0, 0.11, z0 + 0.09, 0, 0.05, z0 + 0.09, 0, -0.01, z0 + 0.13);
  for (let i = 0; i < 5; i++) col.push(0.35, 0.38, 0.42);
  idx.push(f0, f0 + 1, f0 + 2, f0, f0 + 2, f0 + 3, f0, f0 + 3, f0 + 4);
  // Rückenflosse
  const d0 = pos.length / 3;
  pos.push(0, 0.15, -0.06, 0, 0.21, 0.02, 0, 0.15, 0.08);
  for (let i = 0; i < 3; i++) col.push(0.3, 0.32, 0.36);
  idx.push(d0, d0 + 1, d0 + 2);
  // Augen
  for (const s of [1, -1]) {
    const e0 = pos.length / 3, ex = 0.03 * s, ez = -0.19;
    for (let j = 0; j < 6; j++) { const a = (j / 6) * Math.PI * 2; pos.push(ex + 0.001 * s, 0.095 + Math.cos(a) * 0.012, ez + Math.sin(a) * 0.012); col.push(0.02, 0.02, 0.02); }
    pos.push(ex + 0.004 * s, 0.095, ez); col.push(0.01, 0.01, 0.01);
    for (let j = 0; j < 6; j++) idx.push(e0 + 6, e0 + j, e0 + (j + 1) % 6);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  g.boundingSphere.radius *= 1.3;
  const mats = [['#6f8a96', '#c8d2d6'], ['#8a7a52', '#e0d6b8'], ['#5d6f58', '#c9cdb8']].map(([c]) => {
    const m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.38, metalness: 0.25, vertexColors: true, side: THREE.DoubleSide });
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = uTime; sh.uniforms.uAmp = uAmp;
      sh.vertexShader = 'uniform float uTime; uniform float uAmp;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        float fph = modelMatrix[3].x * 1.7 + modelMatrix[3].z * 1.3;
        float fw = smoothstep(-0.2, 0.25, position.z);
        transformed.x += sin(uTime * 9.0 + fph - position.z * 9.0) * 0.045 * uAmp * fw;
        transformed.x += sin(uTime * 9.0 + fph) * 0.01 * uAmp;`);
    };
    m.customProgramCacheKey = () => 'tiere_fisch';
    return m;
  });
  shared = { geo: g, mats };
}

export function createFish(opts = {}) {
  if (!shared) build();
  const seed = opts.seed ?? 1;
  const root = new THREE.Group();
  root.name = 'tier_fisch';
  const body = new THREE.Mesh(shared.geo, shared.mats[Math.abs(Math.floor(seed)) % 3]);
  body.castShadow = false; body.receiveShadow = false;
  root.add(body);
  const s = opts.scale ?? 1;
  root.scale.setScalar(s * (0.85 + ((seed * 7919) % 100) / 100 * 0.35));
  const head = new THREE.Object3D(); head.position.set(0, 0.09, -0.2); body.add(head);
  const info = {
    length: 0.5 * s, height: 0.2 * s, radius: 0.25 * s, mountOffset: new THREE.Vector3(0, 0.15 * s, 0), head, biteOffset: new THREE.Vector3(0, 0.08 * s, -0.26 * s),
    eyeHeight: 0.095 * s, attack: { duration: 0.5, hitAt: 0.5 }, attack2: null, canFly: false, canSwim: true, quadruped: false, walkSpeed: 2.5, runSpeed: 6,
    mount: null, bite: null, species: 'fisch', boss: null,
  };
  let roll = 0, pitch = 0;
  return {
    root, info,
    update(dt, st = {}) {
      uTime.value = performance.now() / 1000;
      const dead = st.action === 'dead' || st.action === 'ko';
      roll += ((dead ? Math.PI : 0) - roll) * (1 - Math.exp(-4 * (dt || 0)));
      pitch += ((st.pitch || 0) * 0.5 - pitch) * (1 - Math.exp(-4 * (dt || 0)));
      body.rotation.set(pitch, 0, roll + Math.sin(uTime.value * 2 + seed) * 0.05);
      body.position.y = dead ? 0.16 : 0;
    },
    setSaddle() {}, setLod() {},
    dispose() { root.removeFromParent(); },
  };
}
