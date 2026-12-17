// Haare und Bärte (vorläufig)
import * as THREE from 'three';
export function hairMaterial() { return new THREE.MeshStandardMaterial({ color: 0x3a2618, roughness: 0.6 }); }
export function buildHair(av) { return { dynamic: false, dispose() {}, setLod() {}, setHidden() {} }; }
