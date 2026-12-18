// Netz-Vereinfachung mit Fehlerquadriken (nach dem „Fast Quadric Mesh Simplification“-Verfahren).
// Eingabe: geschlossenes Dreiecksnetz. importance(x,y,z) > 1 bewahrt Details (Kopf, Füße).

export function simplify(positions, indices, target, importance = null, aggressiveness = 7) {
  const nv = positions.length / 3;
  let nt = indices.length / 3;
  const vp = new Float64Array(positions);
  const vq = new Float64Array(nv * 10);
  const vts = new Int32Array(nv), vtc = new Int32Array(nv);
  let tv = new Int32Array(indices);
  let terr = new Float64Array(nt * 4);
  let tdel = new Uint8Array(nt), tdirty = new Uint8Array(nt);
  let tn = new Float64Array(nt * 3);
  let rcap = nt * 6, rtid = new Int32Array(rcap), rtv = new Int32Array(rcap), rlen = 0;
  const pushRef = (tid, tvx) => {
    if (rlen >= rcap) {
      rcap *= 2;
      const a = new Int32Array(rcap); a.set(rtid); rtid = a;
      const b = new Int32Array(rcap); b.set(rtv); rtv = b;
    }
    rtid[rlen] = tid; rtv[rlen] = tvx; rlen++;
  };
  const q = new Float64Array(10);
  const det = (m, a11, a12, a13, a21, a22, a23, a31, a32, a33) =>
    m[a11] * m[a22] * m[a33] + m[a13] * m[a21] * m[a32] + m[a12] * m[a23] * m[a31]
    - m[a13] * m[a22] * m[a31] - m[a11] * m[a23] * m[a32] - m[a12] * m[a21] * m[a33];
  const vErr = (m, x, y, z) => m[0] * x * x + 2 * m[1] * x * y + 2 * m[2] * x * z + 2 * m[3] * x + m[4] * y * y
    + 2 * m[5] * y * z + 2 * m[6] * y + m[7] * z * z + 2 * m[8] * z + m[9];
  const res = [0, 0, 0];
  function calcError(i0, i1) {
    for (let k = 0; k < 10; k++) q[k] = vq[i0 * 10 + k] + vq[i1 * 10 + k];
    const d = det(q, 0, 1, 2, 1, 4, 5, 2, 5, 7);
    if (Math.abs(d) > 1e-15) {
      res[0] = -1 / d * det(q, 1, 2, 3, 4, 5, 6, 5, 7, 8);
      res[1] = 1 / d * det(q, 0, 2, 3, 1, 5, 6, 2, 7, 8);
      res[2] = -1 / d * det(q, 0, 1, 3, 1, 4, 6, 2, 5, 8);
      // Sicherheit: Punkt darf nicht weit weg von der Kante liegen
      const mx = (vp[i0 * 3] + vp[i1 * 3]) / 2, my = (vp[i0 * 3 + 1] + vp[i1 * 3 + 1]) / 2, mz = (vp[i0 * 3 + 2] + vp[i1 * 3 + 2]) / 2;
      const el = Math.hypot(vp[i0 * 3] - vp[i1 * 3], vp[i0 * 3 + 1] - vp[i1 * 3 + 1], vp[i0 * 3 + 2] - vp[i1 * 3 + 2]);
      if (Math.hypot(res[0] - mx, res[1] - my, res[2] - mz) < el * 2) return vErr(q, res[0], res[1], res[2]);
    }
    const x1 = vp[i0 * 3], y1 = vp[i0 * 3 + 1], z1 = vp[i0 * 3 + 2];
    const x2 = vp[i1 * 3], y2 = vp[i1 * 3 + 1], z2 = vp[i1 * 3 + 2];
    const x3 = (x1 + x2) / 2, y3 = (y1 + y2) / 2, z3 = (z1 + z2) / 2;
    const e1 = vErr(q, x1, y1, z1), e2 = vErr(q, x2, y2, z2), e3 = vErr(q, x3, y3, z3);
    const e = Math.min(e1, e2, e3);
    if (e === e1) { res[0] = x1; res[1] = y1; res[2] = z1; }
    else if (e === e2) { res[0] = x2; res[1] = y2; res[2] = z2; }
    else { res[0] = x3; res[1] = y3; res[2] = z3; }
    return e;
  }

  function updateMesh(iteration) {
    if (iteration > 0) {
      let dst = 0;
      for (let i = 0; i < nt; i++) {
        if (tdel[i]) continue;
        if (dst !== i) {
          tv[dst * 3] = tv[i * 3]; tv[dst * 3 + 1] = tv[i * 3 + 1]; tv[dst * 3 + 2] = tv[i * 3 + 2];
          for (let k = 0; k < 4; k++) terr[dst * 4 + k] = terr[i * 4 + k];
          tn[dst * 3] = tn[i * 3]; tn[dst * 3 + 1] = tn[i * 3 + 1]; tn[dst * 3 + 2] = tn[i * 3 + 2];
          tdirty[dst] = tdirty[i];
        }
        tdel[dst] = 0;
        dst++;
      }
      nt = dst;
    }
    if (iteration === 0) {
      vq.fill(0);
      for (let i = 0; i < nt; i++) {
        const a = tv[i * 3], b = tv[i * 3 + 1], c = tv[i * 3 + 2];
        const ux = vp[b * 3] - vp[a * 3], uy = vp[b * 3 + 1] - vp[a * 3 + 1], uz = vp[b * 3 + 2] - vp[a * 3 + 2];
        const wx = vp[c * 3] - vp[a * 3], wy = vp[c * 3 + 1] - vp[a * 3 + 1], wz = vp[c * 3 + 2] - vp[a * 3 + 2];
        let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
        const l = Math.hypot(nx, ny, nz) || 1;
        nx /= l; ny /= l; nz /= l;
        tn[i * 3] = nx; tn[i * 3 + 1] = ny; tn[i * 3 + 2] = nz;
        const dd = -(nx * vp[a * 3] + ny * vp[a * 3 + 1] + nz * vp[a * 3 + 2]);
        let w = 1;
        if (importance) w = importance((vp[a * 3] + vp[b * 3] + vp[c * 3]) / 3, (vp[a * 3 + 1] + vp[b * 3 + 1] + vp[c * 3 + 1]) / 3, (vp[a * 3 + 2] + vp[b * 3 + 2] + vp[c * 3 + 2]) / 3);
        const m0 = nx * nx * w, m1 = nx * ny * w, m2 = nx * nz * w, m3 = nx * dd * w, m4 = ny * ny * w, m5 = ny * nz * w, m6 = ny * dd * w, m7 = nz * nz * w, m8 = nz * dd * w, m9 = dd * dd * w;
        for (const v of [a, b, c]) {
          const o = v * 10;
          vq[o] += m0; vq[o + 1] += m1; vq[o + 2] += m2; vq[o + 3] += m3; vq[o + 4] += m4;
          vq[o + 5] += m5; vq[o + 6] += m6; vq[o + 7] += m7; vq[o + 8] += m8; vq[o + 9] += m9;
        }
      }
      for (let i = 0; i < nt; i++) {
        for (let j = 0; j < 3; j++) terr[i * 4 + j] = calcError(tv[i * 3 + j], tv[i * 3 + (j + 1) % 3]);
        terr[i * 4 + 3] = Math.min(terr[i * 4], terr[i * 4 + 1], terr[i * 4 + 2]);
      }
    }
    vts.fill(0); vtc.fill(0);
    for (let i = 0; i < nt; i++) for (let j = 0; j < 3; j++) vtc[tv[i * 3 + j]]++;
    let ts = 0;
    for (let i = 0; i < nv; i++) { vts[i] = ts; ts += vtc[i]; vtc[i] = 0; }
    rlen = 0;
    if (rcap < nt * 3) { rcap = nt * 6; rtid = new Int32Array(rcap); rtv = new Int32Array(rcap); }
    rlen = nt * 3;
    for (let i = 0; i < nt; i++) for (let j = 0; j < 3; j++) {
      const v = tv[i * 3 + j];
      const r = vts[v] + vtc[v];
      rtid[r] = i; rtv[r] = j;
      vtc[v]++;
    }
  }

  let deleted0 = new Uint8Array(64), deleted1 = new Uint8Array(64);
  function flipped(px, py, pz, i0, i1, del) {
    const start = vts[i0], cnt = vtc[i0];
    for (let k = 0; k < cnt; k++) {
      const t = rtid[start + k];
      if (tdel[t]) continue;
      const s = rtv[start + k];
      const id1 = tv[t * 3 + (s + 1) % 3], id2 = tv[t * 3 + (s + 2) % 3];
      if (id1 === i1 || id2 === i1) { del[k] = 1; continue; }
      let d1x = vp[id1 * 3] - px, d1y = vp[id1 * 3 + 1] - py, d1z = vp[id1 * 3 + 2] - pz;
      let l = Math.hypot(d1x, d1y, d1z) || 1; d1x /= l; d1y /= l; d1z /= l;
      let d2x = vp[id2 * 3] - px, d2y = vp[id2 * 3 + 1] - py, d2z = vp[id2 * 3 + 2] - pz;
      l = Math.hypot(d2x, d2y, d2z) || 1; d2x /= l; d2y /= l; d2z /= l;
      if (Math.abs(d1x * d2x + d1y * d2y + d1z * d2z) > 0.999) return true;
      let nx = d1y * d2z - d1z * d2y, ny = d1z * d2x - d1x * d2z, nz = d1x * d2y - d1y * d2x;
      l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      del[k] = 0;
      if (nx * tn[t * 3] + ny * tn[t * 3 + 1] + nz * tn[t * 3 + 2] < 0.3) return true;
    }
    return false;
  }
  let deletedTris = 0;
  function updateTris(i0, v, del) {
    const start = vts[v], cnt = vtc[v];
    for (let k = 0; k < cnt; k++) {
      const t = rtid[start + k], tvx = rtv[start + k];
      if (tdel[t]) continue;
      if (del[k]) { tdel[t] = 1; deletedTris++; continue; }
      tv[t * 3 + tvx] = i0;
      tdirty[t] = 1;
      terr[t * 4] = calcError(tv[t * 3], tv[t * 3 + 1]);
      terr[t * 4 + 1] = calcError(tv[t * 3 + 1], tv[t * 3 + 2]);
      terr[t * 4 + 2] = calcError(tv[t * 3 + 2], tv[t * 3]);
      terr[t * 4 + 3] = Math.min(terr[t * 4], terr[t * 4 + 1], terr[t * 4 + 2]);
      pushRef(t, tvx);
    }
  }

  const startCount = nt;
  // Fehlerschwelle an die Größe anpassen (Fehler sind Abstandsquadrate)
  let ext = 0;
  for (let i = 0; i < nv; i++) ext = Math.max(ext, Math.abs(vp[i * 3]), Math.abs(vp[i * 3 + 1]), Math.abs(vp[i * 3 + 2]));
  const scale2 = Math.max(1e-6, ext * ext);
  for (let iteration = 0; iteration < 120; iteration++) {
    if (startCount - deletedTris <= target) break;
    if (iteration % 5 === 0) updateMesh(iteration);
    tdirty.fill(0, 0, nt);
    const threshold = 1e-9 * Math.pow(iteration + 3, aggressiveness) * scale2 * 1e-2;
    for (let i = 0; i < nt; i++) {
      if (terr[i * 4 + 3] > threshold || tdel[i] || tdirty[i]) continue;
      for (let j = 0; j < 3; j++) {
        if (terr[i * 4 + j] >= threshold) continue;
        const i0 = tv[i * 3 + j], i1 = tv[i * 3 + (j + 1) % 3];
        calcError(i0, i1);
        const px = res[0], py = res[1], pz = res[2];
        if (deleted0.length < vtc[i0]) deleted0 = new Uint8Array(vtc[i0] * 2);
        if (deleted1.length < vtc[i1]) deleted1 = new Uint8Array(vtc[i1] * 2);
        deleted0.fill(0, 0, vtc[i0]); deleted1.fill(0, 0, vtc[i1]);
        if (flipped(px, py, pz, i0, i1, deleted0)) continue;
        if (flipped(px, py, pz, i1, i0, deleted1)) continue;
        vp[i0 * 3] = px; vp[i0 * 3 + 1] = py; vp[i0 * 3 + 2] = pz;
        for (let k = 0; k < 10; k++) vq[i0 * 10 + k] += vq[i1 * 10 + k];
        const tstart = rlen;
        updateTris(i0, i0, deleted0);
        updateTris(i0, i1, deleted1);
        const tcount = rlen - tstart;
        if (tcount <= vtc[i0]) {
          for (let k = 0; k < tcount; k++) { rtid[vts[i0] + k] = rtid[tstart + k]; rtv[vts[i0] + k] = rtv[tstart + k]; }
        } else vts[i0] = tstart;
        vtc[i0] = tcount;
        break;
      }
      if (startCount - deletedTris <= target) break;
    }
  }
  // zusammenpacken
  const remap = new Int32Array(nv).fill(-1);
  const outP = [], outI = [];
  for (let i = 0; i < nt; i++) {
    if (tdel[i]) continue;
    const a = tv[i * 3], b = tv[i * 3 + 1], c = tv[i * 3 + 2];
    if (a === b || b === c || a === c) continue;
    for (const v of [a, b, c]) {
      if (remap[v] < 0) { remap[v] = outP.length / 3; outP.push(vp[v * 3], vp[v * 3 + 1], vp[v * 3 + 2]); }
      outI.push(remap[v]);
    }
  }
  return { positions: new Float32Array(outP), indices: new Uint32Array(outI) };
}
