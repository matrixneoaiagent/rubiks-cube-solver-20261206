// Fast deterministic search kernels:
//   1. twoPhase6AxisFST: 6-tree (UD/RL/FB x fwd/inv) Kociemba two-phase with FST(<=9).
//   2. beamSearchK7: zero-allocation flat typed-array beam search into the K=7
//      48-fold symmetry perimeter around Solved, ranked by max(FST, Corner, 6-Edge) + sum.
//   3. solveTailExact: exact <=7-move IDA* from any K=7 perimeter hit to Solved.

import { Cube } from './cube.mjs';
import { N_SLICE, N_SP, P2IDX, MOVES2, twistOf, flipOf, sliceOf } from './tables.mjs';
import { N_TWIST, PERIM_K, INV_FACE, permRank8, permRank4 } from './sym.mjs';

export function nextLists() {
  const isG1 = new Uint8Array(18);
  for (const m of MOVES2) isG1[m] = 1;
  const n1 = [], n1Last = [], n2 = [];
  for (let last = 0; last < 7; last++) {
    const a = [], aLast = [], b = [];
    for (let face = 0; face < 6; face++) {
      if (last !== 6 && (face === last || face === last - 3)) continue;
      for (let p = 0; p < 3; p++) {
        const m = face * 3 + p;
        a.push(m);
        if (!isG1[m]) aLast.push(m);
      }
    }
    for (const m of MOVES2) {
      const face = (m / 3) | 0;
      if (last !== 6 && (face === last || face === last - 3)) continue;
      b.push(m);
    }
    n1.push(Int8Array.from(a));
    n1Last.push(Int8Array.from(aLast));
    n2.push(Int8Array.from(b));
  }
  return { n1, n1Last, n2 };
}

export const NEXT = nextLists();

export function inverseCube(c) {
  const inv = new Cube();
  for (let to = 0; to < 8; to++) {
    const from = c.cp[to];
    inv.cp[from] = to;
    inv.co[from] = (3 - c.co[to]) % 3;
  }
  for (let to = 0; to < 12; to++) {
    const from = c.ep[to];
    inv.ep[from] = to;
    inv.eo[from] = c.eo[to];
  }
  return inv;
}

export function invertMoves(moves) {
  return moves.slice().reverse().map((m) => ((m / 3) | 0) * 3 + (2 - (m % 3)));
}

export function solveTailExact(cube, maxTail, solver) {
  const { tables, sym, opt } = solver;
  const { twistMove, flipMove, sliceMove } = tables;
  const { rotCube, rotMove1, rotMove2 } = sym;
  const {
    twistConj, fsSymClass, fsSymIdx, fstDist,
    cpMove18, cpSymClass, cpSymIdx, cornerDist,
    pos6Move, ori6Flip, dist6, x2Move, edge6AOf, edge6BOf,
  } = opt;
  const n1 = NEXT.n1;

  const c1 = rotCube(cube, 1);
  const c2 = rotCube(cube, 2);
  const cp0 = permRank8(cube.cp);
  const tw0 = twistOf(cube.co), fl0 = flipOf(cube.eo), sl0 = sliceOf(cube.ep);
  const tw1 = twistOf(c1.co), fl1 = flipOf(c1.eo), sl1 = sliceOf(c1.ep);
  const tw2 = twistOf(c2.co), fl2 = flipOf(c2.eo), sl2 = sliceOf(c2.ep);
  const eA = edge6AOf(cube);
  const eB = edge6BOf(cube);
  const path = new Int8Array(10);

  function dfs(d, maxD, cp, tw0, fl0, sl0, tw1, fl1, sl1, tw2, fl2, sl2, pA, oA, pB, oB, lastF) {
    if (d === maxD) {
      if (cp !== 0 || tw0 !== 0 || fl0 !== 0 || sl0 !== 0 ||
          tw1 !== 0 || fl1 !== 0 || sl1 !== 0 ||
          tw2 !== 0 || fl2 !== 0 || sl2 !== 0) return false;
      return dist6[(pA << 6) | oA] === 0 && dist6[(pB << 6) | oB] === 0;
    }
    const fs0 = fl0 * N_SLICE + sl0;
    const f0 = fsSymClass[fs0] * N_TWIST + twistConj[tw0 * 16 + fsSymIdx[fs0]];
    if (d + ((fstDist[f0 >> 1] >> ((f0 & 1) << 2)) & 15) > maxD) return false;

    const fs1 = fl1 * N_SLICE + sl1;
    const f1 = fsSymClass[fs1] * N_TWIST + twistConj[tw1 * 16 + fsSymIdx[fs1]];
    if (d + ((fstDist[f1 >> 1] >> ((f1 & 1) << 2)) & 15) > maxD) return false;

    const fs2 = fl2 * N_SLICE + sl2;
    const f2 = fsSymClass[fs2] * N_TWIST + twistConj[tw2 * 16 + fsSymIdx[fs2]];
    if (d + ((fstDist[f2 >> 1] >> ((f2 & 1) << 2)) & 15) > maxD) return false;

    if (d + cornerDist[cpSymClass[cp] * N_TWIST + twistConj[tw0 * 16 + cpSymIdx[cp]]] > maxD) return false;

    if (d + dist6[(pA << 6) | oA] > maxD) return false;
    if (d + dist6[(pB << 6) | oB] > maxD) return false;

    const moves = n1[lastF];
    for (let k = 0; k < moves.length; k++) {
      const m0 = moves[k];
      const m1 = rotMove1[m0];
      const m2 = rotMove2[m0];
      const xm = x2Move[m0];
      path[d] = m0;
      if (dfs(
        d + 1, maxD,
        cpMove18[cp * 18 + m0],
        twistMove[tw0 * 18 + m0], flipMove[fl0 * 18 + m0], sliceMove[sl0 * 18 + m0],
        twistMove[tw1 * 18 + m1], flipMove[fl1 * 18 + m1], sliceMove[sl1 * 18 + m1],
        twistMove[tw2 * 18 + m2], flipMove[fl2 * 18 + m2], sliceMove[sl2 * 18 + m2],
        pos6Move[pA * 18 + m0], oA ^ ori6Flip[pA * 18 + m0],
        pos6Move[pB * 18 + xm], oB ^ ori6Flip[pB * 18 + xm],
        (m0 / 3) | 0,
      )) return true;
    }
    return false;
  }

  for (let md = 0; md <= maxTail; md++) {
    if (dfs(0, md, cp0, tw0, fl0, sl0, tw1, fl1, sl1, tw2, fl2, sl2, eA.pos, eA.ori, eB.pos, eB.ori, 6)) {
      return Array.from(path.subarray(0, md));
    }
  }
  return null;
}

export function twoPhase6AxisFST(cube, solver, perTreeBudget = 900000, maxLength = 22) {
  const { tables, pruning, sym, opt } = solver;
  const { twistMove, flipMove, sliceMove, cpMove, ep8Move, spMove } = tables;
  const cpDist = pruning.cpSp.dist;
  const epDist = pruning.ep8Sp.dist;
  const { fullEp, rotCube } = sym;
  const { twistConj, fsSymClass, fsSymIdx, fstDist, cpMove18 } = opt;
  const { n1, n1Last, n2 } = NEXT;

  const trees = [];
  for (let k = 0; k < 3; k++) {
    const rc = rotCube(cube, k);
    trees.push({ c: rc, k, inv: false });
    trees.push({ c: inverseCube(rc), k, inv: true });
  }

  let best = null;
  let bestLen = maxLength + 1;
  const path = new Int8Array(32);
  const tmpEp = new Uint8Array(12);
  const tmpEp2 = new Uint8Array(12);

  for (const tr of trees) {
    const c = tr.c;
    const cp0 = permRank8(c.cp);
    const baseEp = Uint8Array.from(c.ep);
    const tw0 = twistOf(c.co);
    const fl0 = flipOf(c.eo);
    const sl0 = sliceOf(c.ep);
    let nodes = 0;
    let stop = false;

    function p2(d, togo, cp, ep8, sp, last) {
      if (++nodes > perTreeBudget) { stop = true; return false; }
      if (togo === 0) return cp === 0 && ep8 === 0 && sp === 0;
      const a = cpDist[cp * N_SP + sp];
      const b = epDist[ep8 * N_SP + sp];
      if ((a > b ? a : b) > togo) return false;
      const mvs = n2[last];
      for (let k = 0; k < mvs.length; k++) {
        const m = mvs[k];
        const mi = P2IDX[m];
        path[d] = m;
        if (p2(d + 1, togo - 1, cpMove[cp * 10 + mi], ep8Move[ep8 * 10 + mi], spMove[sp * 10 + mi], (m / 3) | 0)) return true;
        if (stop) return false;
      }
      return false;
    }

    function leaf(d1, cp) {
      tmpEp.set(baseEp);
      for (let i = 0; i < d1; i++) {
        const f = fullEp[path[i]];
        for (let k = 0; k < 12; k++) tmpEp2[k] = tmpEp[f[k]];
        tmpEp.set(tmpEp2);
      }
      const ep8 = permRank8(tmpEp);
      const sp = permRank4(tmpEp[8], tmpEp[9], tmpEp[10], tmpEp[11]);
      const a = cpDist[cp * N_SP + sp];
      const b = epDist[ep8 * N_SP + sp];
      const h = a > b ? a : b;
      if (d1 + h >= bestLen) return;
      const last = d1 ? ((path[d1 - 1] / 3) | 0) : 6;
      for (let d2 = h; d1 + d2 < bestLen; d2++) {
        if (p2(d1, d2, cp, ep8, sp, last)) {
          let m = Array.from(path.subarray(0, d1 + d2));
          if (tr.inv) m = invertMoves(m);
          m = m.map((mv) => INV_FACE[tr.k][(mv / 3) | 0] * 3 + (mv % 3));
          best = m;
          bestLen = m.length;
          return;
        }
        if (stop) return;
      }
    }

    function p1(d, togo, tw, fl, sl, cp, last) {
      if (++nodes > perTreeBudget) { stop = true; return; }
      if (togo === 0) { if (tw === 0 && fl === 0 && sl === 0) leaf(d, cp); return; }
      const fs = fl * N_SLICE + sl;
      const idx = fsSymClass[fs] * N_TWIST + twistConj[tw * 16 + fsSymIdx[fs]];
      if (((fstDist[idx >> 1] >> ((idx & 1) << 2)) & 15) > togo) return;
      const mvs = togo === 1 ? n1Last[last] : n1[last];
      for (let k = 0; k < mvs.length; k++) {
        const m = mvs[k];
        path[d] = m;
        p1(d + 1, togo - 1, twistMove[tw * 18 + m], flipMove[fl * 18 + m], sliceMove[sl * 18 + m], cpMove18[cp * 18 + m], (m / 3) | 0);
        if (stop) return;
      }
    }

    for (let d1 = 0; d1 <= 12 && d1 < bestLen && !stop; d1++) p1(0, d1, tw0, fl0, sl0, cp0, 6);
  }
  return best;
}

export function createBeamScratch(beamMax = 60000, maxD = 14) {
  const candMax = beamMax * 15;
  const dedupSize = 1 << 20;
  return {
    beamMax,
    maxD,
    histParent: Array.from({ length: maxD + 1 }, () => new Int32Array(beamMax)),
    histMove: Array.from({ length: maxD + 1 }, () => new Uint8Array(beamMax)),
    bCp: new Uint8Array(beamMax * 8), bCo: new Uint8Array(beamMax * 8),
    bEp: new Uint8Array(beamMax * 12), bEo: new Uint8Array(beamMax * 12),
    nCp: new Uint8Array(beamMax * 8), nCo: new Uint8Array(beamMax * 8),
    nEp: new Uint8Array(beamMax * 12), nEo: new Uint8Array(beamMax * 12),
    bCpIdx: new Uint16Array(beamMax), nCpIdx: new Uint16Array(beamMax),
    bTw0: new Uint16Array(beamMax), bFl0: new Uint16Array(beamMax), bSl0: new Uint16Array(beamMax),
    bTw1: new Uint16Array(beamMax), bFl1: new Uint16Array(beamMax), bSl1: new Uint16Array(beamMax),
    bTw2: new Uint16Array(beamMax), bFl2: new Uint16Array(beamMax), bSl2: new Uint16Array(beamMax),
    bPA: new Int32Array(beamMax), bOA: new Uint8Array(beamMax),
    bPB: new Int32Array(beamMax), bOB: new Uint8Array(beamMax),
    bLastF: new Uint8Array(beamMax), bRoot: new Uint8Array(beamMax),
    nTw0: new Uint16Array(beamMax), nFl0: new Uint16Array(beamMax), nSl0: new Uint16Array(beamMax),
    nTw1: new Uint16Array(beamMax), nFl1: new Uint16Array(beamMax), nSl1: new Uint16Array(beamMax),
    nTw2: new Uint16Array(beamMax), nFl2: new Uint16Array(beamMax), nSl2: new Uint16Array(beamMax),
    nPA: new Int32Array(beamMax), nOA: new Uint8Array(beamMax),
    nPB: new Int32Array(beamMax), nOB: new Uint8Array(beamMax),
    nLastF: new Uint8Array(beamMax), nRoot: new Uint8Array(beamMax),
    cPar: new Int32Array(candMax), cMove: new Uint8Array(candMax), cNext: new Int32Array(candMax),
    bucketHead: new Int32Array(2048),
    dedupMask: dedupSize - 1,
    ddH1: new Uint32Array(dedupSize), ddH2: new Uint32Array(dedupSize), ddUsed: new Uint8Array(dedupSize),
    ddClearList: new Int32Array(beamMax * 2),
    tmpLCp: new Uint8Array(8), tmpLCo: new Uint8Array(8),
    tmpLEp: new Uint8Array(12), tmpLEo: new Uint8Array(12),
    rootCnt: new Int32Array(18),
  };
}

export function beamSearchK7(cube, solver, beamWidth, maxDepth, hmWeight = 64, rootQuotaFrac = 6) {
  if (maxDepth < 0) return null;
  const { tables, sym, opt, beam } = solver;
  const { twistMove, flipMove, sliceMove } = tables;
  const { fullCp, fullCo, fullEp, fullEo, rotCube, rotMove1, rotMove2 } = sym;
  const {
    twistConj, fsSymClass, fsSymIdx, fstDist,
    cpMove18, cpSymClass, cpSymIdx, cornerDist,
    pos6Move, ori6Flip, dist6, x2Move, edge6AOf, edge6BOf,
    z1C, z2C, z1E, z2E, canonicalHash48, htLookup,
  } = opt;
  const n1 = NEXT.n1;

  {
    const td = htLookup(...canonicalHash48(cube.cp, cube.co, cube.ep, cube.eo));
    if (td <= PERIM_K && td <= maxDepth + PERIM_K) {
      const t = solveTailExact(cube, td, solver);
      if (t) return t;
    }
  }
  if (maxDepth === 0) return null;

  const bw = Math.min(beamWidth, beam.beamMax);
  const md = Math.min(maxDepth, beam.maxD);
  const {
    histParent, histMove, cPar, cMove, cNext, bucketHead,
    dedupMask, ddH1, ddH2, ddUsed, ddClearList,
    tmpLCp, tmpLCo, tmpLEp, tmpLEo, rootCnt,
  } = beam;

  let {
    bCp, bCo, bEp, bEo, nCp, nCo, nEp, nEo,
    bCpIdx, nCpIdx,
    bTw0, bFl0, bSl0, bTw1, bFl1, bSl1, bTw2, bFl2, bSl2,
    bPA, bOA, bPB, bOB, bLastF, bRoot,
    nTw0, nFl0, nSl0, nTw1, nFl1, nSl1, nTw2, nFl2, nSl2,
    nPA, nOA, nPB, nOB, nLastF, nRoot,
  } = beam;

  const c1 = rotCube(cube, 1);
  const c2 = rotCube(cube, 2);
  bCp.set(cube.cp, 0); bCo.set(cube.co, 0); bEp.set(cube.ep, 0); bEo.set(cube.eo, 0);
  bCpIdx[0] = permRank8(cube.cp);
  bTw0[0] = twistOf(cube.co); bFl0[0] = flipOf(cube.eo); bSl0[0] = sliceOf(cube.ep);
  bTw1[0] = twistOf(c1.co); bFl1[0] = flipOf(c1.eo); bSl1[0] = sliceOf(c1.ep);
  bTw2[0] = twistOf(c2.co); bFl2[0] = flipOf(c2.eo); bSl2[0] = sliceOf(c2.ep);
  const eA = edge6AOf(cube);
  const eB = edge6BOf(cube);
  bPA[0] = eA.pos; bOA[0] = eA.ori;
  bPB[0] = eB.pos; bOB[0] = eB.ori;
  bLastF[0] = 6; bRoot[0] = 0;
  let bn = 1;

  for (let d = 0; d < md; d++) {
    bucketHead.fill(-1);
    let cn = 0;
    let minSc = 2047;
    for (let i = 0; i < bn; i++) {
      const moves = n1[bLastF[i]];
      const cpB = bCpIdx[i] * 18;
      const tw0B = bTw0[i] * 18, fl0B = bFl0[i] * 18, sl0B = bSl0[i] * 18;
      const tw1B = bTw1[i] * 18, fl1B = bFl1[i] * 18, sl1B = bSl1[i] * 18;
      const tw2B = bTw2[i] * 18, fl2B = bFl2[i] * 18, sl2B = bSl2[i] * 18;
      const pAB = bPA[i] * 18, oA = bOA[i];
      const pBB = bPB[i] * 18, oB = bOB[i];
      for (let k = 0; k < moves.length; k++) {
        const m0 = moves[k];
        const m1 = rotMove1[m0];
        const m2 = rotMove2[m0];
        const xm = x2Move[m0];
        const tw0 = twistMove[tw0B + m0], fl0 = flipMove[fl0B + m0], sl0 = sliceMove[sl0B + m0];
        const tw1 = twistMove[tw1B + m1], fl1 = flipMove[fl1B + m1], sl1 = sliceMove[sl1B + m1];
        const tw2 = twistMove[tw2B + m2], fl2 = flipMove[fl2B + m2], sl2 = sliceMove[sl2B + m2];
        const cpIdx = cpMove18[cpB + m0];

        const fs0 = fl0 * N_SLICE + sl0;
        const i0 = fsSymClass[fs0] * N_TWIST + twistConj[tw0 * 16 + fsSymIdx[fs0]];
        const h0 = (fstDist[i0 >> 1] >> ((i0 & 1) << 2)) & 15;

        const fs1 = fl1 * N_SLICE + sl1;
        const i1 = fsSymClass[fs1] * N_TWIST + twistConj[tw1 * 16 + fsSymIdx[fs1]];
        const h1 = (fstDist[i1 >> 1] >> ((i1 & 1) << 2)) & 15;

        const fs2 = fl2 * N_SLICE + sl2;
        const i2 = fsSymClass[fs2] * N_TWIST + twistConj[tw2 * 16 + fsSymIdx[fs2]];
        const h2 = (fstDist[i2 >> 1] >> ((i2 & 1) << 2)) & 15;

        const hC = cornerDist[cpSymClass[cpIdx] * N_TWIST + twistConj[tw0 * 16 + cpSymIdx[cpIdx]]];
        const hA = dist6[(pos6Move[pAB + m0] << 6) | (oA ^ ori6Flip[pAB + m0])];
        const hB = dist6[(pos6Move[pBB + xm] << 6) | (oB ^ ori6Flip[pBB + xm])];

        let hm = h0 > h1 ? h0 : h1;
        if (h2 > hm) hm = h2;
        if (hC > hm) hm = hC;
        if (hA > hm) hm = hA;
        if (hB > hm) hm = hB;
        const sc = hm * hmWeight + h0 + h1 + h2 + hC + hA + hB;
        if (sc < minSc) minSc = sc;
        cPar[cn] = i;
        cMove[cn] = m0;
        cNext[cn] = bucketHead[sc];
        bucketHead[sc] = cn;
        cn++;
      }
    }

    const hitBound = 7 * hmWeight + 42;
    for (let sc = minSc; sc <= hitBound; sc++) {
      let cIdx = bucketHead[sc];
      while (cIdx !== -1) {
        const pi = cPar[cIdx];
        const m0 = cMove[cIdx];
        cIdx = cNext[cIdx];
        const cpOff = pi * 8;
        const epOff = pi * 12;
        const fcp = fullCp[m0], fco = fullCo[m0], fep = fullEp[m0], feo = fullEo[m0];
        for (let t = 0; t < 8; t++) {
          tmpLCp[t] = bCp[cpOff + fcp[t]];
          tmpLCo[t] = (bCo[cpOff + fcp[t]] + fco[t]) % 3;
        }
        for (let t = 0; t < 12; t++) {
          tmpLEp[t] = bEp[epOff + fep[t]];
          tmpLEo[t] = bEo[epOff + fep[t]] ^ feo[t];
        }
        const td = htLookup(...canonicalHash48(tmpLCp, tmpLCo, tmpLEp, tmpLEo));
        if (td <= PERIM_K) {
          const lc = new Cube();
          lc.cp = Array.from(tmpLCp);
          lc.co = Array.from(tmpLCo);
          lc.ep = Array.from(tmpLEp);
          lc.eo = Array.from(tmpLEo);
          const tail = solveTailExact(lc, td, solver);
          if (tail) {
            const pref = [];
            let cur = pi;
            for (let step = d - 1; step >= 0; step--) {
              pref.push(histMove[step][cur]);
              cur = histParent[step][cur];
            }
            pref.reverse();
            pref.push(m0, ...tail);
            return pref;
          }
        }
      }
    }
    if (d === md - 1) break;

    let nn = 0;
    let ddClearN = 0;
    const hp = histParent[d];
    const hmArr = histMove[d];
    const quota = d >= 2 && rootQuotaFrac > 0 ? ((bw / rootQuotaFrac) | 0) : bw;
    rootCnt.fill(0);

    outer: for (let sc = minSc; sc < 2048; sc++) {
      let cIdx = bucketHead[sc];
      while (cIdx !== -1) {
        const pi = cPar[cIdx];
        const m0 = cMove[cIdx];
        cIdx = cNext[cIdx];
        const r = d === 0 ? m0 : bRoot[pi];
        if (rootCnt[r] >= quota) continue;

        const cpOff = pi * 8, epOff = pi * 12;
        const ncpOff = nn * 8, nepOff = nn * 12;
        const fcp = fullCp[m0], fco = fullCo[m0], fep = fullEp[m0], feo = fullEo[m0];
        let h1 = 0;
        let h2 = 0;
        for (let t = 0; t < 8; t++) {
          const vcp = bCp[cpOff + fcp[t]];
          const vco = (bCo[cpOff + fcp[t]] + fco[t]) % 3;
          nCp[ncpOff + t] = vcp;
          nCo[ncpOff + t] = vco;
          const k = t * 24 + vcp * 3 + vco;
          h1 ^= z1C[k]; h2 ^= z2C[k];
        }
        for (let t = 0; t < 12; t++) {
          const vep = bEp[epOff + fep[t]];
          const veo = bEo[epOff + fep[t]] ^ feo[t];
          nEp[nepOff + t] = vep;
          nEo[nepOff + t] = veo;
          const k = t * 24 + vep * 2 + veo;
          h1 ^= z1E[k]; h2 ^= z2E[k];
        }
        h1 >>>= 0;
        h2 >>>= 0;

        let slot = h1 & dedupMask;
        let dup = false;
        while (ddUsed[slot]) {
          if (ddH1[slot] === h1 && ddH2[slot] === h2) { dup = true; break; }
          slot = (slot + 1) & dedupMask;
        }
        if (dup) continue;
        ddUsed[slot] = 1;
        ddH1[slot] = h1;
        ddH2[slot] = h2;
        ddClearList[ddClearN++] = slot;

        rootCnt[r]++;
        nRoot[nn] = r;
        hp[nn] = pi;
        hmArr[nn] = m0;
        const m1 = rotMove1[m0];
        const m2 = rotMove2[m0];
        const xm = x2Move[m0];
        nCpIdx[nn] = cpMove18[bCpIdx[pi] * 18 + m0];
        nTw0[nn] = twistMove[bTw0[pi] * 18 + m0]; nFl0[nn] = flipMove[bFl0[pi] * 18 + m0]; nSl0[nn] = sliceMove[bSl0[pi] * 18 + m0];
        nTw1[nn] = twistMove[bTw1[pi] * 18 + m1]; nFl1[nn] = flipMove[bFl1[pi] * 18 + m1]; nSl1[nn] = sliceMove[bSl1[pi] * 18 + m1];
        nTw2[nn] = twistMove[bTw2[pi] * 18 + m2]; nFl2[nn] = flipMove[bFl2[pi] * 18 + m2]; nSl2[nn] = sliceMove[bSl2[pi] * 18 + m2];
        const pAB = bPA[pi] * 18, pBB = bPB[pi] * 18;
        nPA[nn] = pos6Move[pAB + m0]; nOA[nn] = bOA[pi] ^ ori6Flip[pAB + m0];
        nPB[nn] = pos6Move[pBB + xm]; nOB[nn] = bOB[pi] ^ ori6Flip[pBB + xm];
        nLastF[nn] = (m0 / 3) | 0;
        nn++;
        if (nn >= bw) break outer;
      }
    }
    for (let z = 0; z < ddClearN; z++) ddUsed[ddClearList[z]] = 0;

    let t;
    t = bCp; bCp = nCp; nCp = t; t = bCo; bCo = nCo; nCo = t;
    t = bEp; bEp = nEp; nEp = t; t = bEo; bEo = nEo; nEo = t;
    t = bCpIdx; bCpIdx = nCpIdx; nCpIdx = t;
    t = bTw0; bTw0 = nTw0; nTw0 = t; t = bFl0; bFl0 = nFl0; nFl0 = t; t = bSl0; bSl0 = nSl0; nSl0 = t;
    t = bTw1; bTw1 = nTw1; nTw1 = t; t = bFl1; bFl1 = nFl1; nFl1 = t; t = bSl1; bSl1 = nSl1; nSl1 = t;
    t = bTw2; bTw2 = nTw2; nTw2 = t; t = bFl2; bFl2 = nFl2; nFl2 = t; t = bSl2; bSl2 = nSl2; nSl2 = t;
    t = bPA; bPA = nPA; nPA = t; t = bOA; bOA = nOA; nOA = t;
    t = bPB; bPB = nPB; nPB = t; t = bOB; bOB = nOB; nOB = t;
    t = bLastF; bLastF = nLastF; nLastF = t; t = bRoot; bRoot = nRoot; nRoot = t;
    bn = nn;
  }
  return null;
}
