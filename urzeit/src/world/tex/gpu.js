// Hilfen zum Erzeugen von Texturen auf der Grafikkarte (Vollbild-Dreieck in ein Renderziel).
import * as THREE from 'three';
import { NOISE_GLSL, COLOR_GLSL } from './glsl.js';

let _quad = null, _cam = null, _scene = null;
function quad() {
  if (!_quad) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    _quad = new THREE.Mesh(g, null);
    _quad.frustumCulled = false;
    _cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    _scene = new THREE.Scene();
    _scene.add(_quad);
  }
  return _quad;
}

const VERT = /* glsl */`
out vec2 vUv;
void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

// Erzeugt ein ShaderMaterial für einen Vollbild-Durchgang. body muss "vec4 shade(vec2 uv)" definieren.
export function passMaterial(body, uniforms = {}, defines = {}) {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    uniforms,
    defines,
    vertexShader: VERT,
    fragmentShader: /* glsl */`
precision highp float;
precision highp int;
precision highp sampler2DArray;
in vec2 vUv;
out vec4 outColor;
${NOISE_GLSL}
${COLOR_GLSL}
${body}
void main() { outColor = shade(vUv); }
`,
    depthTest: false,
    depthWrite: false,
  });
}

// Rendert einen Durchgang in ein Ziel (oder eine Ebene eines Array-Ziels)
export function runPass(renderer, material, target, layer = 0) {
  const q = quad();
  q.material = material;
  const prevT = renderer.getRenderTarget(), prevAC = renderer.autoClear, prevXR = renderer.xr.enabled;
  const prevSM = renderer.shadowMap.autoUpdate;
  renderer.xr.enabled = false;
  renderer.shadowMap.autoUpdate = false;
  renderer.autoClear = false;
  renderer.setRenderTarget(target, layer);
  renderer.render(_scene, _cam);
  renderer.setRenderTarget(prevT);
  renderer.autoClear = prevAC;
  renderer.xr.enabled = prevXR;
  renderer.shadowMap.autoUpdate = prevSM;
}

// Array-Textur aus mehreren Shader-Ebenen. layers: [{ body, uniforms }] oder ein gemeinsamer body mit uniform int uLayer
export function makeArrayTarget(size, count, { srgb = false, mip = true, type = THREE.UnsignedByteType } = {}) {
  const rt = new THREE.WebGLArrayRenderTarget(size, size, count, {
    type,
    format: THREE.RGBAFormat,
    depthBuffer: false,
    stencilBuffer: false,
    generateMipmaps: false,
    minFilter: mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    wrapS: THREE.RepeatWrapping,
    wrapT: THREE.RepeatWrapping,
  });
  rt.texture.wrapS = rt.texture.wrapT = THREE.RepeatWrapping;
  if (srgb) rt.texture.colorSpace = THREE.SRGBColorSpace;
  return rt;
}

export function makeTarget(w, h, { srgb = false, mip = true, type = THREE.UnsignedByteType, wrap = THREE.RepeatWrapping, filter = THREE.LinearFilter } = {}) {
  const rt = new THREE.WebGLRenderTarget(w, h, {
    type,
    format: THREE.RGBAFormat,
    depthBuffer: false,
    stencilBuffer: false,
    generateMipmaps: mip,
    minFilter: mip ? THREE.LinearMipmapLinearFilter : filter,
    magFilter: filter,
    wrapS: wrap,
    wrapT: wrap,
  });
  if (srgb) rt.texture.colorSpace = THREE.SRGBColorSpace;
  return rt;
}

// Mipmaps einer Array-Textur einmalig erzeugen (nachdem alle Ebenen gefüllt sind)
export function finishArrayTarget(renderer, rt, aniso = 8) {
  const tex = rt.texture;
  const props = renderer.properties.get(tex);
  const gl = renderer.getContext();
  if (props.__webglTexture) {
    renderer.state.bindTexture(gl.TEXTURE_2D_ARRAY, props.__webglTexture);
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    const ext = renderer.extensions.get('EXT_texture_filter_anisotropic');
    if (ext && aniso > 1) gl.texParameterf(gl.TEXTURE_2D_ARRAY, ext.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(aniso, renderer.capabilities.getMaxAnisotropy()));
    renderer.state.bindTexture(gl.TEXTURE_2D_ARRAY, null);
  }
}
