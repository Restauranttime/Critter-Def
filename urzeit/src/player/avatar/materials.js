// Materialien der Spielfigur: Haut (mit weichem Streulicht), Augen (mit Glanzpunkt), Haare, Stoffe.
import * as THREE from 'three';

// Weiches Licht durch die Haut: umlaufende Beleuchtung (Wrap) mit rötlichem Ton
const SSS_CHUNK = THREE.ShaderChunk.lights_physical_pars_fragment.replace(
  'reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );',
  `reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );
	#ifdef AV_SSS
	float wrapNL = saturate( ( dot( geometryNormal, directLight.direction ) + 0.55 ) / 1.55 );
	reflectedLight.directDiffuse += max( wrapNL * wrapNL - dotNL, 0.0 ) * directLight.color * diffuseBRDF * avSSS;
	#endif`
);

export function patchSkin(mat, sss = new THREE.Vector3(0.75, 0.32, 0.2)) {
  mat.defines = { ...(mat.defines || {}), AV_SSS: '' };
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    if (prev) prev(sh, r);
    sh.uniforms.avSSS = { value: sss };
    sh.fragmentShader = 'uniform vec3 avSSS;\n' + sh.fragmentShader.replace('#include <lights_physical_pars_fragment>', SSS_CHUNK);
  };
  mat.customProgramCacheKey = () => 'avSkin';
  return mat;
}

// Augenmaterial: sehr glatte Hornhaut + fester Glanzpunkt (Spiegelung des Himmels)
export function makeEyeMaterial(tex) {
  const m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.12, metalness: 0 });
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `
      {
        vec3 n = normalize( vNormal );
        vec3 L = normalize( vec3( -0.35, 0.55, 0.75 ) );
        vec3 V = vec3( 0.0, 0.0, 1.0 );
        vec3 H = normalize( L + V );
        float sp = pow( max( dot( n, H ), 0.0 ), 260.0 );
        outgoingLight += vec3( 1.0, 0.98, 0.95 ) * sp * 1.6;
        float rim = pow( 1.0 - max( dot( n, V ), 0.0 ), 3.0 );
        outgoingLight += vec3( 0.6, 0.7, 0.85 ) * rim * 0.12;
      }
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'avEye';
  return m;
}

let _noiseTex = null;
// feines Rauschen (Normalen) für Hautporen
export function skinDetailNormal() {
  if (_noiseTex) return _noiseTex;
  const N = 256, cv = document.createElement('canvas'); cv.width = cv.height = N;
  const g = cv.getContext('2d');
  const h = new Float32Array(N * N);
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 1400; i++) {
    const x = rnd() * N, y = rnd() * N, r = 0.8 + rnd() * 1.6;
    for (let yy = Math.floor(y - r - 1); yy <= y + r + 1; yy++) for (let xx = Math.floor(x - r - 1); xx <= x + r + 1; xx++) {
      const d = Math.hypot(xx - x, yy - y) / r;
      if (d < 1) h[((yy + N) % N) * N + ((xx + N) % N)] -= (1 - d * d) * 0.8;
    }
  }
  for (let i = 0; i < N * N; i++) h[i] += (rnd() - 0.5) * 0.25;
  const img = g.createImageData(N, N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = h[y * N + (x + 1) % N] - h[y * N + (x - 1 + N) % N];
    const dy = h[((y + 1) % N) * N + x] - h[((y - 1 + N) % N) * N + x];
    let nx = -dx * 0.8, ny = -dy * 0.8, nz = 1;
    const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    const o = (y * N + x) * 4;
    img.data[o] = (nx * 0.5 + 0.5) * 255; img.data[o + 1] = (ny * 0.5 + 0.5) * 255; img.data[o + 2] = (nz * 0.5 + 0.5) * 255; img.data[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  _noiseTex = t;
  return t;
}
