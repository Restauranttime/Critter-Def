// Fisch (vorläufig)
import * as THREE from 'three';
export function createFish() {
  const root = new THREE.Group();
  return { root, info: {}, update() {}, setSaddle() {}, setLod() {}, dispose() {} };
}
