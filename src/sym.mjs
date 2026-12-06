// Symmetries, pattern databases (FST<=9, 8-corner, 6-edge), and K=7 symmetry-reduced
// perimeter table for the hybrid optimal/beam Rubik's Cube solver.
// Pure deterministic integer typed arrays; zero clock, network, or RNG use.

import { Cube, FACES } from './cube.mjs';
import { N_SLICE, permUnrank, twistOf, coOf, flipOf, eoOf, sliceOf } from './tables.mjs';

export const N_TWIST = 2187;
export const N_FLIP = 2048;
export const N_CP = 40320;
export const PERIM_K = 7;

export const INV_FACE = [
  [0, 1, 2, 3, 4, 5],
  [2, 0, 1, 5, 3, 4],
  [1, 2, 0, 4, 5, 3],
];

const CF = [
  [8, 9, 20], [6, 18, 38], [0, 36, 47], [2, 45, 11],
  [29, 26, 15], [27, 44, 24], [33, 53, 42], [35, 17, 51],
];
const EF = [
  [5, 10], [7, 19], [3, 37], [1, 46],
  [32, 16], [28, 25], [30, 43], [34, 52],
  [23, 12], [21, 41], [50, 39], [48, 14],
];

function faceletCoords(idx) {
  const f = (idx / 9) | 0;
  const r = ((idx % 9) / 3) | 0;
  const c = idx % 3;
  if (f === 0) return [c - 1, 1, r - 1, 0, 1, 0];
  if (f === 1) return [1, 1 - r, 1 - c, 1, 0, 0];
  if (f === 2) return [c - 1, 1 - r, 1, 0, 0, 1];
  if (f === 3) return [c - 1, -1, 1 - r, 0, -1, 0];
  if (f === 4) return [-1, 1 - r, c - 1, -1, 0, 0];
  return [1 - c, 1 - r, -1, 0, 0, -1];
}

export function permRank8(a) {
  let rank = 0;
  for (let i = 0; i < 8; i++) {
    let r = a[i];
    for (let j = 0; j < i; j++) if (a[j] < a[i]) r--;
    rank = rank * (8 - i) + r;
  }
  return rank;
}

export function permRank4(a8, a9, a10, a11) {
  let rank = a8 - 8;
  let r = a9 - 8;
  if (a8 < a9) r--;
  rank = rank * 3 + r;
  r = a10 - 8;
  if (a8 < a10) r--;
  if (a9 < a10) r--;
  return rank * 2 + r;
}

export function buildSymmetries() {
  const fullCp = [];
  const fullCo = [];
  const fullEp = [];
  const fullEo = [];
  const epMove = Array.from({ length: 18 }, () => new Uint8Array(12));
  const eoMove = Array.from({ length: 18 }, () => new Uint8Array(12));
  for (let m = 0; m < 18; m++) {
    const c = new Cube().turn(m);
    fullCp.push(Uint8Array.from(c.cp));
    fullCo.push(Uint8Array.from(c.co));
    fullEp.push(Uint8Array.from(c.ep));
    fullEo.push(Uint8Array.from(c.eo));
    for (let to = 0; to < 12; to++) {
      epMove[m][c.ep[to]] = to;
      eoMove[m][c.ep[to]] = c.eo[to];
    }
  }

  const coordMap = new Map();
  for (let i = 0; i < 54; i++) coordMap.set(faceletCoords(i).join(','), i);

  const sym48Facelet = [];
  const sym48IsMirror = new Uint8Array(48);
  const sym16Indices = [];
  const perms3 = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
  const permParity = [0, 1, 1, 0, 0, 1];
  let si = 0;
  for (let pi = 0; pi < 6; pi++) {
    const p = perms3[pi];
    for (let signs = 0; signs < 8; signs++) {
      const sx = (signs & 1) ? -1 : 1;
      const sy = (signs & 2) ? -1 : 1;
      const sz = (signs & 4) ? -1 : 1;
      const det = (permParity[pi] ? -1 : 1) * sx * sy * sz;
      const fperm = new Int8Array(54);
      for (let i = 0; i < 54; i++) {
        const v = faceletCoords(i);
        fperm[i] = coordMap.get(
          `${sx * v[p[0]]},${sy * v[p[1]]},${sz * v[p[2]]},${sx * v[3 + p[0]]},${sy * v[3 + p[1]]},${sz * v[3 + p[2]]}`,
        );
      }
      sym48Facelet.push(fperm);
      sym48IsMirror[si] = det === -1 ? 1 : 0;
      if (p[1] === 1) sym16Indices.push(si);
      si++;
    }
  }

  const rotFacelet = new Int8Array(54);
  const rotColor = [1, 2, 0, 4, 5, 3];
  for (let i = 0; i < 54; i++) {
    const [x, y, z, nx, ny, nz] = faceletCoords(i);
    rotFacelet[i] = coordMap.get(`${y},${z},${x},${ny},${nz},${nx}`);
  }
  const rotCube = (cube, times) => {
    let f = cube.toFacelets();
    for (let t = 0; t < times; t++) {
      const o = new Array(54);
      for (let i = 0; i < 54; i++) o[rotFacelet[i]] = FACES[rotColor[FACES.indexOf(f[i])]];
      f = o.join('');
    }
    return Cube.fromFacelets(f);
  };

  const rotFace1 = [1, 2, 0, 4, 5, 3];
  const rotFace2 = [2, 0, 1, 5, 3, 4];
  const rotMove1 = new Int8Array(18);
  const rotMove2 = new Int8Array(18);
  for (let m = 0; m < 18; m++) {
    rotMove1[m] = rotFace1[(m / 3) | 0] * 3 + (m % 3);
    rotMove2[m] = rotFace2[(m / 3) | 0] * 3 + (m % 3);
  }

  const f2c = new Int8Array(54).fill(-1);
  const f2co = new Int8Array(54).fill(-1);
  const f2e = new Int8Array(54).fill(-1);
  const f2eo = new Int8Array(54).fill(-1);
  for (let c = 0; c < 8; c++) for (let o = 0; o < 3; o++) { f2c[CF[c][o]] = c; f2co[CF[c][o]] = o; }
  for (let e = 0; e < 12; e++) for (let o = 0; o < 2; o++) { f2e[EF[e][o]] = e; f2eo[EF[e][o]] = o; }

  const gCornSlot = Array.from({ length: 48 }, () => new Uint8Array(8));
  const gCornOri = Array.from({ length: 48 }, () => new Uint8Array(8));
  const gEdgeSlot = Array.from({ length: 48 }, () => new Uint8Array(12));
  const gEdgeOri = Array.from({ length: 48 }, () => new Uint8Array(12));
  const gInv = new Uint8Array(48);
  for (let s = 0; s < 48; s++) {
    const perm = sym48Facelet[s];
    for (let c = 0; c < 8; c++) { gCornSlot[s][c] = f2c[perm[CF[c][0]]]; gCornOri[s][c] = f2co[perm[CF[c][0]]]; }
    for (let e = 0; e < 12; e++) { gEdgeSlot[s][e] = f2e[perm[EF[e][0]]]; gEdgeOri[s][e] = f2eo[perm[EF[e][0]]]; }
    for (let t = 0; t < 48; t++) {
      let ok = true;
      for (let i = 0; i < 54; i++) if (sym48Facelet[t][perm[i]] !== i) { ok = false; break; }
      if (ok) { gInv[s] = t; break; }
    }
  }

  const s16Inv = new Uint8Array(16);
  const s16Mir = new Uint8Array(16);
  const s16Corn = [];
  const s16Edge = [];
  const s16EdgeOri = [];
  for (let i = 0; i < 16; i++) {
    const s = sym16Indices[i];
    s16Mir[i] = sym48IsMirror[s];
    s16Corn.push(gCornSlot[s]);
    s16Edge.push(gEdgeSlot[s]);
    s16EdgeOri.push(gEdgeOri[s]);
    s16Inv[i] = sym16Indices.indexOf(gInv[s]);
  }

  const flatMapC = new Uint8Array(48 * 8);
  const flatInvC = new Uint8Array(48 * 8);
  const flatOriC = new Uint8Array(48 * 8);
  const flatMapE = new Uint8Array(48 * 12);
  const flatInvE = new Uint8Array(48 * 12);
  const flatOriE = new Uint8Array(48 * 12);
  for (let s = 0; s < 48; s++) {
    flatMapC.set(gCornSlot[s], s * 8);
    flatInvC.set(gCornSlot[gInv[s]], s * 8);
    flatOriC.set(gCornOri[s], s * 8);
    flatMapE.set(gEdgeSlot[s], s * 12);
    flatInvE.set(gEdgeSlot[gInv[s]], s * 12);
    flatOriE.set(gEdgeOri[s], s * 12);
  }

  return {
    fullCp, fullCo, fullEp, fullEo, epMove, eoMove,
    rotCube, rotMove1, rotMove2,
    sym48IsMirror, flatMapC, flatInvC, flatOriC, flatMapE, flatInvE, flatOriE,
    s16Inv, s16Mir, s16Corn, s16Edge, s16EdgeOri,
  };
}

export function buildOptimalTables(baseTables, sym) {
  const {
    fullCp, fullCo, fullEp, fullEo, epMove, eoMove,
    sym48IsMirror, flatMapC, flatInvC, flatOriC, flatMapE, flatInvE, flatOriE,
    s16Inv, s16Mir, s16Corn, s16Edge, s16EdgeOri,
  } = sym;
  const { twistMove, flipMove, sliceMove } = baseTables;

  // 1. 16-fold UD conjugation tables
  const sliceReps = new Array(N_SLICE);
  for (let a = 0; a < 12; a++) for (let b = a + 1; b < 12; b++) {
    for (let c = b + 1; c < 12; c++) for (let d = c + 1; d < 12; d++) {
      const p = new Uint8Array(12);
      p[a] = 8; p[b] = 9; p[c] = 10; p[d] = 11;
      sliceReps[sliceOf(p)] = p;
    }
  }
  const sliceConj = new Uint16Array(N_SLICE * 16);
  {
    const nep = new Uint8Array(12);
    for (let sl = 0; sl < N_SLICE; sl++) {
      const ep = sliceReps[sl];
      for (let s = 0; s < 16; s++) {
        const inv = s16Edge[s16Inv[s]];
        for (let to = 0; to < 12; to++) nep[to] = ep[inv[to]] >= 8 ? 8 : 0;
        sliceConj[sl * 16 + s] = sliceOf(nep);
      }
    }
  }
  const twistConj = new Uint16Array(N_TWIST * 16);
  {
    const nco = new Uint8Array(8);
    for (let t = 0; t < N_TWIST; t++) {
      const co = coOf(t);
      for (let s = 0; s < 16; s++) {
        const invMap = s16Corn[s16Inv[s]];
        const mir = s16Mir[s];
        for (let to = 0; to < 8; to++) {
          const v = co[invMap[to]];
          nco[to] = mir ? (3 - v) % 3 : v;
        }
        twistConj[t * 16 + s] = twistOf(nco);
      }
    }
  }

  // 2. FlipSlice symmetry classes (64,430) & 4-bit FST(<=9) (70.45 MB)
  const N_FS = N_FLIP * N_SLICE;
  const fsSymClass = new Int32Array(N_FS).fill(-1);
  const fsSymIdx = new Uint8Array(N_FS);
  const classRepFs = [];
  const classSelfFs = [];
  {
    const neo = new Uint8Array(12);
    for (let i = 0; i < N_FS; i++) {
      if (fsSymClass[i] !== -1) continue;
      const cid = classRepFs.length;
      classRepFs.push(i);
      const f = (i / N_SLICE) | 0;
      const sl = i - f * N_SLICE;
      const eoArr = eoOf(f);
      const epArr = sliceReps[sl];
      const selfs = [];
      for (let s = 0; s < 16; s++) {
        const inv = s16Edge[s16Inv[s]];
        const ori = s16EdgeOri[s];
        for (let to = 0; to < 12; to++) {
          const from = inv[to];
          neo[to] = eoArr[from] ^ ori[from] ^ (epArr[from] >= 8 ? ori[8] : 0);
        }
        const j = flipOf(neo) * N_SLICE + sliceConj[sl * 16 + s];
        if (j === i) selfs.push(s);
        if (fsSymClass[j] === -1) { fsSymClass[j] = cid; fsSymIdx[j] = s16Inv[s]; }
      }
      classSelfFs.push(Uint8Array.from(selfs));
    }
  }
  const N_FS_SYM = classRepFs.length;
  const fsNbase = new Int32Array(N_FS_SYM * 18);
  const fsNsym = new Uint8Array(N_FS_SYM * 18);
  const fsHasSelf = new Uint8Array(N_FS_SYM);
  for (let cid = 0; cid < N_FS_SYM; cid++) {
    fsHasSelf[cid] = classSelfFs[cid].length > 1 ? 1 : 0;
    const fs = classRepFs[cid];
    const fl = (fs / N_SLICE) | 0;
    const sl = fs - fl * N_SLICE;
    const flB = fl * 18;
    const slB = sl * 18;
    const base = cid * 18;
    for (let m = 0; m < 18; m++) {
      const nfs = flipMove[flB + m] * N_SLICE + sliceMove[slB + m];
      fsNbase[base + m] = fsSymClass[nfs] * N_TWIST;
      fsNsym[base + m] = fsSymIdx[nfs];
    }
  }

  const N_FST = N_FS_SYM * N_TWIST;
  const fstDist = new Uint8Array((N_FST + 1) >> 1).fill(0xAA);
  const getFst = (idx) => (fstDist[idx >> 1] >> ((idx & 1) << 2)) & 15;
  const setFst = (idx, v) => {
    const b = idx >> 1;
    if (idx & 1) fstDist[b] = (fstDist[b] & 0x0F) | (v << 4);
    else fstDist[b] = (fstDist[b] & 0xF0) | v;
  };
  {
    const goalCid = fsSymClass[0];
    setFst(goalCid * N_TWIST, 0);
    let frontier = new Int32Array(8100000);
    let next = new Int32Array(8100000);
    frontier[0] = goalCid * N_TWIST;
    let fn = 1;
    let depth = 0;
    while (fn > 0 && depth < 8) {
      let nn = 0;
      for (let q = 0; q < fn; q++) {
        const idx = frontier[q];
        const cid = (idx / N_TWIST) | 0;
        const tw = idx - cid * N_TWIST;
        const cidB = cid * 18;
        const twB = tw * 18;
        for (let m = 0; m < 18; m++) {
          const baseN = fsNbase[cidB + m];
          const rtw = twistConj[twistMove[twB + m] * 16 + fsNsym[cidB + m]];
          const nidx = baseN + rtw;
          if (getFst(nidx) === 10) {
            const ncid = (baseN / N_TWIST) | 0;
            if (!fsHasSelf[ncid]) {
              setFst(nidx, depth + 1);
              next[nn++] = nidx;
            } else {
              const selfs = classSelfFs[ncid];
              for (let k = 0; k < selfs.length; k++) {
                const sidx = baseN + twistConj[rtw * 16 + selfs[k]];
                if (getFst(sidx) === 10) { setFst(sidx, depth + 1); next[nn++] = sidx; }
              }
            }
          }
        }
      }
      const tmp = frontier; frontier = next; next = tmp;
      fn = nn;
      depth++;
    }
    for (let q = 0; q < fn; q++) {
      const idx = frontier[q];
      const cid = (idx / N_TWIST) | 0;
      const tw = idx - cid * N_TWIST;
      const cidB = cid * 18;
      const twB = tw * 18;
      for (let m = 0; m < 18; m++) {
        const baseN = fsNbase[cidB + m];
        const rtw = twistConj[twistMove[twB + m] * 16 + fsNsym[cidB + m]];
        const nidx = baseN + rtw;
        if (getFst(nidx) === 10) {
          setFst(nidx, 9);
          const ncid = (baseN / N_TWIST) | 0;
          if (fsHasSelf[ncid]) {
            const selfs = classSelfFs[ncid];
            for (let k = 0; k < selfs.length; k++) {
              setFst(baseN + twistConj[rtw * 16 + selfs[k]], 9);
            }
          }
        }
      }
    }
    frontier = null;
    next = null;
  }

  // 3. 8-Corner PDB (16-fold sym, ~6 MB)
  const cpMove18 = new Uint16Array(N_CP * 18);
  {
    const cp = new Uint8Array(8);
    const ncp = new Uint8Array(8);
    for (let i = 0; i < N_CP; i++) {
      permUnrank(i, 8, cp);
      for (let m = 0; m < 18; m++) {
        const fcp = fullCp[m];
        for (let to = 0; to < 8; to++) ncp[to] = cp[fcp[to]];
        cpMove18[i * 18 + m] = permRank8(ncp);
      }
    }
  }
  const cpSymClass = new Uint16Array(N_CP).fill(65535);
  const cpSymIdx = new Uint8Array(N_CP);
  const classRepCp = [];
  const classSelfCp = [];
  {
    const cp = new Uint8Array(8);
    const conj = new Uint8Array(8);
    for (let i = 0; i < N_CP; i++) {
      if (cpSymClass[i] !== 65535) continue;
      const cid = classRepCp.length;
      classRepCp.push(i);
      permUnrank(i, 8, cp);
      const selfs = [];
      for (let s = 0; s < 16; s++) {
        const sm = s16Corn[s];
        const im = s16Corn[s16Inv[s]];
        for (let to = 0; to < 8; to++) conj[to] = sm[cp[im[to]]];
        const j = permRank8(conj);
        if (j === i) selfs.push(s);
        if (cpSymClass[j] === 65535) { cpSymClass[j] = cid; cpSymIdx[j] = s16Inv[s]; }
      }
      classSelfCp.push(Uint8Array.from(selfs));
    }
  }
  const N_CP_SYM = classRepCp.length;
  const N_CORNER = N_CP_SYM * N_TWIST;
  const cornerDist = new Uint8Array(N_CORNER).fill(255);
  {
    cornerDist[cpSymClass[0] * N_TWIST] = 0;
    let frontier = new Int32Array(2500000);
    let next = new Int32Array(2500000);
    frontier[0] = cpSymClass[0] * N_TWIST;
    let fn = 1;
    let depth = 0;
    let visited = 1;
    while (fn > 0 && depth < 8) {
      let nn = 0;
      for (let q = 0; q < fn; q++) {
        const idx = frontier[q];
        const cid = (idx / N_TWIST) | 0;
        const tw = idx - cid * N_TWIST;
        const cpB = classRepCp[cid] * 18;
        const twB = tw * 18;
        for (let m = 0; m < 18; m++) {
          const ncp = cpMove18[cpB + m];
          const ntw = twistMove[twB + m];
          const ncid = cpSymClass[ncp];
          const rtw = twistConj[ntw * 16 + cpSymIdx[ncp]];
          const baseN = ncid * N_TWIST;
          if (cornerDist[baseN + rtw] === 255) {
            const selfs = classSelfCp[ncid];
            if (selfs.length === 1) {
              cornerDist[baseN + rtw] = depth + 1;
              next[nn++] = baseN + rtw;
            } else {
              for (let k = 0; k < selfs.length; k++) {
                const stw = twistConj[rtw * 16 + selfs[k]];
                if (cornerDist[baseN + stw] === 255) {
                  cornerDist[baseN + stw] = depth + 1;
                  next[nn++] = baseN + stw;
                }
              }
            }
          }
        }
      }
      const tmp = frontier; frontier = next; next = tmp;
      fn = nn;
      depth++;
      visited += fn;
    }
    while (visited < N_CORNER) {
      let nn = 0;
      for (let cid = 0; cid < N_CP_SYM; cid++) {
        const cpB = classRepCp[cid] * 18;
        const base = cid * N_TWIST;
        for (let tw = 0; tw < N_TWIST; tw++) {
          if (cornerDist[base + tw] !== 255) continue;
          const twB = tw * 18;
          for (let m = 0; m < 18; m++) {
            const ncp = cpMove18[cpB + m];
            const ntw = twistMove[twB + m];
            if (cornerDist[cpSymClass[ncp] * N_TWIST + twistConj[ntw * 16 + cpSymIdx[ncp]]] === depth) {
              cornerDist[base + tw] = depth + 1;
              nn++;
              break;
            }
          }
        }
      }
      depth++;
      visited += nn;
      if (nn === 0) break;
    }
  }

  // 4. 6-Edge PDB (1-byte Uint8Array = 42.6 MB, x2 covers all 12 edges)
  const N_POS6 = 665280;
  const maskToComb = new Int16Array(4096).fill(-1);
  const combMasks = new Int16Array(924);
  {
    let ci = 0;
    for (let m = 0; m < 4096; m++) {
      let p = 0;
      for (let b = 0; b < 12; b++) if ((m >> b) & 1) p++;
      if (p === 6) { maskToComb[m] = ci; combMasks[ci++] = m; }
    }
  }
  const fact6 = [720, 120, 24, 6, 2, 1, 1];
  const rankLookup6 = new Int16Array(46656).fill(-1);
  const unrank6 = Array.from({ length: 720 }, () => new Uint8Array(6));
  for (let r = 0; r < 720; r++) {
    const av = [0, 1, 2, 3, 4, 5];
    let x = r;
    let code = 0;
    for (let i = 0; i < 6; i++) {
      const q = (x / fact6[i + 1]) | 0;
      x -= q * fact6[i + 1];
      const v = av.splice(q, 1)[0];
      unrank6[r][i] = v;
      code = code * 6 + v;
    }
    rankLookup6[code] = r;
  }
  const combSlots = Array.from({ length: 924 }, () => new Uint8Array(6));
  for (let c = 0; c < 924; c++) {
    const m = combMasks[c];
    let k = 0;
    for (let b = 0; b < 12; b++) if ((m >> b) & 1) combSlots[c][k++] = b;
  }
  const pos6Move = new Int32Array(N_POS6 * 18);
  const ori6Flip = new Uint8Array(N_POS6 * 18);
  {
    const np6 = new Uint8Array(6);
    for (let c = 0; c < 924; c++) {
      const slots = combSlots[c];
      for (let r = 0; r < 720; r++) {
        const u = unrank6[r];
        const base = (c * 720 + r) * 18;
        for (let m = 0; m < 18; m++) {
          const em = epMove[m];
          const om = eoMove[m];
          let nmask = 0;
          let flip = 0;
          for (let k = 0; k < 6; k++) {
            const s = slots[u[k]];
            const ns = em[s];
            nmask |= 1 << ns;
            if (om[s]) flip |= 1 << k;
            np6[k] = ns;
          }
          let code = 0;
          for (let k = 0; k < 6; k++) {
            let sub = nmask & ((1 << np6[k]) - 1);
            sub = sub - ((sub >> 1) & 0x555);
            sub = (sub & 0x333) + ((sub >> 2) & 0x333);
            code = code * 6 + ((sub + (sub >> 4) + (sub >> 8)) & 0xF);
          }
          pos6Move[base + m] = maskToComb[nmask] * 720 + rankLookup6[code];
          ori6Flip[base + m] = flip;
        }
      }
    }
  }
  const N6 = N_POS6 * 64;
  const dist6 = new Uint8Array(N6).fill(255);
  {
    const goalPos = maskToComb[783] * 720;
    dist6[goalPos * 64] = 0;
    let frontier = new Int32Array(13500000);
    let next = new Int32Array(13500000);
    frontier[0] = goalPos * 64;
    let fn = 1;
    let depth = 0;
    let visited = 1;
    while (fn > 0 && depth < 7) {
      let nn = 0;
      for (let q = 0; q < fn; q++) {
        const s = frontier[q];
        const p = s >> 6;
        const o = s & 63;
        const base = p * 18;
        for (let m = 0; m < 18; m++) {
          const ns = (pos6Move[base + m] << 6) | (o ^ ori6Flip[base + m]);
          if (dist6[ns] === 255) { dist6[ns] = depth + 1; next[nn++] = ns; }
        }
      }
      const tmp = frontier; frontier = next; next = tmp;
      fn = nn;
      depth++;
      visited += fn;
    }
    frontier = null;
    next = null;
    const nBase6 = new Int32Array(18);
    const oFlip6 = new Uint8Array(18);
    while (visited < N6) {
      let nn = 0;
      for (let p = 0; p < N_POS6; p++) {
        const sBase = p << 6;
        const mBase = p * 18;
        for (let m = 0; m < 18; m++) {
          nBase6[m] = pos6Move[mBase + m] << 6;
          oFlip6[m] = ori6Flip[mBase + m];
        }
        for (let o = 0; o < 64; o++) {
          if (dist6[sBase + o] !== 255) continue;
          for (let m = 0; m < 18; m++) {
            if (dist6[nBase6[m] | (o ^ oFlip6[m])] === depth) { dist6[sBase + o] = depth + 1; nn++; break; }
          }
        }
      }
      depth++;
      visited += nn;
      if (nn === 0) break;
    }
  }

  const x2Edge = [4, 7, 6, 5, 0, 3, 2, 1, 11, 10, 9, 8];
  const x2Face = [3, 1, 5, 0, 4, 2];
  const x2Move = new Int8Array(18);
  for (let m = 0; m < 18; m++) x2Move[m] = x2Face[(m / 3) | 0] * 3 + (m % 3);

  const edge6AOf = (cube) => {
    const slotOf = new Uint8Array(12);
    for (let s = 0; s < 12; s++) slotOf[cube.ep[s]] = s;
    let mask = 0;
    let ori = 0;
    const slots = new Uint8Array(6);
    const list = [0, 1, 2, 3, 8, 9];
    for (let k = 0; k < 6; k++) {
      const s = slotOf[list[k]];
      slots[k] = s;
      mask |= 1 << s;
      if (cube.eo[s]) ori |= 1 << k;
    }
    let code = 0;
    for (let k = 0; k < 6; k++) {
      let sub = mask & ((1 << slots[k]) - 1);
      sub = sub - ((sub >> 1) & 0x555);
      sub = (sub & 0x333) + ((sub >> 2) & 0x333);
      code = code * 6 + ((sub + (sub >> 4) + (sub >> 8)) & 0xF);
    }
    return { pos: maskToComb[mask] * 720 + rankLookup6[code], ori };
  };

  const edge6BOf = (cube) => {
    const slotOf = new Uint8Array(12);
    for (let s = 0; s < 12; s++) slotOf[cube.ep[s]] = s;
    let mask = 0;
    let ori = 0;
    const slots = new Uint8Array(6);
    const list = [0, 1, 2, 3, 8, 9];
    for (let k = 0; k < 6; k++) {
      const origSlot = slotOf[x2Edge[list[k]]];
      const cs = x2Edge[origSlot];
      slots[k] = cs;
      mask |= 1 << cs;
      if (cube.eo[origSlot]) ori |= 1 << k;
    }
    let code = 0;
    for (let k = 0; k < 6; k++) {
      let sub = mask & ((1 << slots[k]) - 1);
      sub = sub - ((sub >> 1) & 0x555);
      sub = (sub & 0x333) + ((sub >> 2) & 0x333);
      code = code * 6 + ((sub + (sub >> 4) + (sub >> 8)) & 0xF);
    }
    return { pos: maskToComb[mask] * 720 + rankLookup6[code], ori };
  };

  // 5. Zobrist + K=7 48-fold symmetry perimeter (32 MB)
  const z1C = new Uint32Array(8 * 24);
  const z2C = new Uint32Array(8 * 24);
  const z1E = new Uint32Array(12 * 24);
  const z2E = new Uint32Array(12 * 24);
  {
    let s = 0x12345678;
    const rnd = () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return s >>> 0; };
    for (let i = 0; i < z1C.length; i++) { z1C[i] = rnd(); z2C[i] = rnd(); }
    for (let i = 0; i < z1E.length; i++) { z1E[i] = rnd(); z2E[i] = rnd(); }
  }

  const bestCp = new Uint8Array(8);
  const bestCo = new Uint8Array(8);
  const bestEp = new Uint8Array(12);
  const bestEo = new Uint8Array(12);

  const canonicalHash48 = (cp, co, ep, eo) => {
    let b0 = 8;
    let bestS = 0;
    let tieLo = 0;
    let tieHi = 0;
    for (let s = 0; s < 48; s++) {
      const s8 = s << 3;
      const v0 = flatMapC[s8 + cp[flatInvC[s8]]];
      if (v0 < b0) {
        b0 = v0;
        bestS = s;
        if (s < 32) { tieLo = 1 << s; tieHi = 0; }
        else { tieLo = 0; tieHi = 1 << (s - 32); }
      } else if (v0 === b0) {
        if (s < 32) tieLo |= 1 << s;
        else tieHi |= 1 << (s - 32);
      }
    }
    {
      const s8 = bestS << 3;
      const s12 = bestS * 12;
      const mir = sym48IsMirror[bestS];
      for (let to = 0; to < 8; to++) {
        const from = flatInvC[s8 + to];
        bestCp[to] = flatMapC[s8 + cp[from]];
        bestCo[to] = ((mir ? (3 - co[from]) % 3 : co[from]) + flatOriC[s8 + from] + 3 - flatOriC[s8 + cp[from]]) % 3;
      }
      for (let to = 0; to < 12; to++) {
        const from = flatInvE[s12 + to];
        bestEp[to] = flatMapE[s12 + ep[from]];
        bestEo[to] = eo[from] ^ flatOriE[s12 + from] ^ flatOriE[s12 + ep[from]];
      }
    }
    for (let s = bestS + 1; s < 48; s++) {
      if (!(s < 32 ? (tieLo & (1 << s)) : (tieHi & (1 << (s - 32))))) continue;
      const s8 = s << 3;
      let cmp = 0;
      for (let to = 1; to < 8; to++) {
        const v = flatMapC[s8 + cp[flatInvC[s8 + to]]];
        if (v > bestCp[to]) { cmp = 1; break; }
        if (v < bestCp[to]) { cmp = -1; break; }
      }
      if (cmp > 0) continue;
      const mir = sym48IsMirror[s];
      if (cmp === 0) {
        for (let to = 0; to < 8; to++) {
          const from = flatInvC[s8 + to];
          const v = ((mir ? (3 - co[from]) % 3 : co[from]) + flatOriC[s8 + from] + 3 - flatOriC[s8 + cp[from]]) % 3;
          if (v > bestCo[to]) { cmp = 1; break; }
          if (v < bestCo[to]) { cmp = -1; break; }
        }
        if (cmp > 0) continue;
      }
      const s12 = s * 12;
      if (cmp === 0) {
        for (let to = 0; to < 12; to++) {
          const v = flatMapE[s12 + ep[flatInvE[s12 + to]]];
          if (v > bestEp[to]) { cmp = 1; break; }
          if (v < bestEp[to]) { cmp = -1; break; }
        }
        if (cmp > 0) continue;
      }
      if (cmp === 0) {
        for (let to = 0; to < 12; to++) {
          const from = flatInvE[s12 + to];
          const v = eo[from] ^ flatOriE[s12 + from] ^ flatOriE[s12 + ep[from]];
          if (v > bestEo[to]) { cmp = 1; break; }
          if (v < bestEo[to]) { cmp = -1; break; }
        }
        if (cmp >= 0) continue;
      }
      for (let to = 0; to < 8; to++) {
        const from = flatInvC[s8 + to];
        bestCp[to] = flatMapC[s8 + cp[from]];
        bestCo[to] = ((mir ? (3 - co[from]) % 3 : co[from]) + flatOriC[s8 + from] + 3 - flatOriC[s8 + cp[from]]) % 3;
      }
      for (let to = 0; to < 12; to++) {
        const from = flatInvE[s12 + to];
        bestEp[to] = flatMapE[s12 + ep[from]];
        bestEo[to] = eo[from] ^ flatOriE[s12 + from] ^ flatOriE[s12 + ep[from]];
      }
    }
    let h1 = 0;
    let h2 = 0;
    for (let i = 0; i < 8; i++) { const k = i * 24 + bestCp[i] * 3 + bestCo[i]; h1 ^= z1C[k]; h2 ^= z2C[k]; }
    for (let i = 0; i < 12; i++) { const k = i * 24 + bestEp[i] * 2 + bestEo[i]; h1 ^= z1E[k]; h2 ^= z2E[k]; }
    return [h1 >>> 0, h2 >>> 0];
  };

  const HT_SIZE = 1 << 22;
  const HT_MASK = HT_SIZE - 1;
  const htH1 = new Uint32Array(HT_SIZE);
  const htH2D = new Uint32Array(HT_SIZE).fill(15);
  const htInsert = (h1, h2, d) => {
    const tag = ((h2 >>> 4) << 4) | d;
    let idx = h1 & HT_MASK;
    while ((htH2D[idx] & 15) !== 15) {
      if (htH1[idx] === h1 && (htH2D[idx] >>> 4) === (h2 >>> 4)) return false;
      idx = (idx + 1) & HT_MASK;
    }
    htH1[idx] = h1;
    htH2D[idx] = tag;
    return true;
  };
  const htLookup = (h1, h2) => {
    const hi = h2 >>> 4;
    let idx = h1 & HT_MASK;
    while ((htH2D[idx] & 15) !== 15) {
      if (htH1[idx] === h1 && (htH2D[idx] >>> 4) === hi) return htH2D[idx] & 15;
      idx = (idx + 1) & HT_MASK;
    }
    return 15;
  };

  const packState = (buf, off, cp, co, ep, eo) => {
    let w0 = 0; let w1 = 0; let w2 = 0; let w3 = 0;
    for (let i = 0; i < 8; i++) w0 |= cp[i] << (i * 3);
    for (let i = 0; i < 8; i++) w0 |= (co[i] & 1) << (24 + i);
    for (let i = 0; i < 8; i++) w1 |= (co[i] >> 1) << i;
    for (let i = 0; i < 12; i++) w1 |= eo[i] << (8 + i);
    for (let i = 0; i < 8; i++) w2 |= ep[i] << (i * 4);
    for (let i = 0; i < 4; i++) w3 |= ep[8 + i] << (i * 4);
    buf[off] = w0 >>> 0; buf[off + 1] = w1 >>> 0; buf[off + 2] = w2 >>> 0; buf[off + 3] = w3 >>> 0;
  };
  const unpackState = (buf, off, cp, co, ep, eo) => {
    const w0 = buf[off]; const w1 = buf[off + 1]; const w2 = buf[off + 2]; const w3 = buf[off + 3];
    for (let i = 0; i < 8; i++) {
      cp[i] = (w0 >>> (i * 3)) & 7;
      co[i] = ((w0 >>> (24 + i)) & 1) | (((w1 >>> i) & 1) << 1);
    }
    for (let i = 0; i < 12; i++) eo[i] = (w1 >>> (8 + i)) & 1;
    for (let i = 0; i < 8; i++) ep[i] = (w2 >>> (i * 4)) & 15;
    for (let i = 0; i < 4; i++) ep[8 + i] = (w3 >>> (i * 4)) & 15;
  };

  {
    let fBuf = new Uint32Array(100000 * 4);
    let nBuf = new Uint32Array(100000 * 4);
    const cp = new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7]);
    const co = new Uint8Array(8);
    const ep = new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    const eo = new Uint8Array(12);
    const ncp = new Uint8Array(8);
    const nco = new Uint8Array(8);
    const nep = new Uint8Array(12);
    const neo = new Uint8Array(12);
    const [a0, b0] = canonicalHash48(cp, co, ep, eo);
    htInsert(a0, b0, 0);
    packState(fBuf, 0, cp, co, ep, eo);
    let fn = 1;
    for (let d = 0; d < PERIM_K; d++) {
      let nn = 0;
      for (let q = 0; q < fn; q++) {
        unpackState(fBuf, q * 4, cp, co, ep, eo);
        for (let m = 0; m < 18; m++) {
          const fcp = fullCp[m]; const fco = fullCo[m];
          const fep = fullEp[m]; const feo = fullEo[m];
          for (let i = 0; i < 8; i++) { ncp[i] = cp[fcp[i]]; nco[i] = (co[fcp[i]] + fco[i]) % 3; }
          for (let i = 0; i < 12; i++) { nep[i] = ep[fep[i]]; neo[i] = eo[fep[i]] ^ feo[i]; }
          const [h1, h2] = canonicalHash48(ncp, nco, nep, neo);
          if (htInsert(h1, h2, d + 1)) {
            if (d < PERIM_K - 1) {
              if (nn * 4 >= nBuf.length) {
                const x = new Uint32Array(nBuf.length * 2);
                x.set(nBuf);
                nBuf = x;
              }
              packState(nBuf, nn * 4, ncp, nco, nep, neo);
            }
            nn++;
          }
        }
      }
      const tmp = fBuf; fBuf = nBuf; nBuf = tmp;
      fn = nn;
    }
  }

  return {
    twistConj, fsSymClass, fsSymIdx, fstDist, getFst,
    cpMove18, cpSymClass, cpSymIdx, cornerDist,
    pos6Move, ori6Flip, dist6, x2Move, edge6AOf, edge6BOf,
    z1C, z2C, z1E, z2E, canonicalHash48, htLookup,
  };
}
