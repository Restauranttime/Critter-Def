// Ich-Sicht-Arme (vorläufig)
import * as THREE from 'three';
export class FirstPersonRig {
  constructor(av) { this.av = av; this.root = new THREE.Group(); }
  rebuild() {} refreshLook() {} refreshEquipment() {}
  update(dt, st) {}
  setHeld(obj, kind) {}
}
