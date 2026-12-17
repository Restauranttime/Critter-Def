// Gemeinsame GLSL-Bausteine für alle prozeduralen Texturen und Shader der Landschaft.
// Alle Rausch-Funktionen gibt es in einer kachelbaren Variante (Periode p in Zellen),
// damit erzeugte Texturen nahtlos wiederholt werden können.

export const NOISE_GLSL = /* glsl */`
float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec2 hash22(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }
vec3 hash32(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); p3 += dot(p3, p3.yxz + 33.33); return fract((p3.xxy + p3.yzz) * p3.zyx); }
float hash13(vec3 p3) { p3 = fract(p3 * 0.1031); p3 += dot(p3, p3.zyx + 31.32); return fract((p3.x + p3.y) * p3.z); }

// Wertrauschen, kachelbar mit Periode per (in Zellen)
float vnoiseP(vec2 x, vec2 per) {
  vec2 i = floor(x), f = fract(x);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash12(mod(i, per)), b = hash12(mod(i + vec2(1, 0), per));
  float c = hash12(mod(i + vec2(0, 1), per)), d = hash12(mod(i + vec2(1, 1), per));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
// Gradientenrauschen, kachelbar, Ergebnis etwa -1..1
float gnoiseP(vec2 x, vec2 per) {
  vec2 i = floor(x), f = fract(x);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  vec2 ga = hash22(mod(i, per)) * 2.0 - 1.0, gb = hash22(mod(i + vec2(1, 0), per)) * 2.0 - 1.0;
  vec2 gc = hash22(mod(i + vec2(0, 1), per)) * 2.0 - 1.0, gd = hash22(mod(i + vec2(1, 1), per)) * 2.0 - 1.0;
  float va = dot(ga, f), vb = dot(gb, f - vec2(1, 0)), vc = dot(gc, f - vec2(0, 1)), vd = dot(gd, f - vec2(1, 1));
  return 1.6 * mix(mix(va, vb, u.x), mix(vc, vd, u.x), u.y);
}
float fbmP(vec2 x, vec2 per, int oct) {
  float s = 0.0, a = 0.5, n = 0.0;
  for (int o = 0; o < 8; o++) { if (o >= oct) break; s += a * gnoiseP(x, per); n += a; x *= 2.0; per *= 2.0; a *= 0.5; }
  return s / n;
}
float ridgeP(vec2 x, vec2 per, int oct) {
  float s = 0.0, a = 0.5, n = 0.0, w = 1.0;
  for (int o = 0; o < 8; o++) { if (o >= oct) break; float r = 1.0 - abs(gnoiseP(x, per)); r *= r; s += a * r * w; w = clamp(r * 1.6, 0.0, 1.0); n += a; x *= 2.0; per *= 2.0; a *= 0.5; }
  return s / n;
}
// Zellrauschen (Worley), kachelbar. x = Abstand nächster Punkt, y = zweitnächster, z = Zell-Zufall
vec3 worleyP(vec2 x, vec2 per, float jitter) {
  vec2 i = floor(x), f = fract(x);
  float d1 = 8.0, d2 = 8.0, id = 0.0;
  for (int y = -1; y <= 1; y++) for (int xx = -1; xx <= 1; xx++) {
    vec2 g = vec2(float(xx), float(y));
    vec2 c = mod(i + g, per);
    vec2 o = hash22(c) * jitter + (1.0 - jitter) * 0.5;
    vec2 r = g + o - f;
    float d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; id = hash12(c + 17.0); } else if (d < d2) d2 = d;
  }
  return vec3(sqrt(d1), sqrt(d2), id);
}
// nicht kachelbares Wertrauschen (für Laufzeit-Shader)
float vnoise(vec2 x) {
  vec2 i = floor(x), f = fract(x);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1, 0)), u.x), mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), u.x), u.y);
}
`;

// Farbhilfen
export const COLOR_GLSL = /* glsl */`
vec3 srgb2lin(vec3 c) { return pow(c, vec3(2.2)); }
float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
vec3 hueShift(vec3 c, float s) { float l = luma(c); return mix(vec3(l), c, 1.0) + s; }
`;
