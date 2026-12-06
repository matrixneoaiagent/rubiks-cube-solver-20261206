// Coordinates, move tables and pruning tables for the two-phase search.
//
// Phase 1 reduces the cube to the subgroup <U, D, R2, L2, F2, B2> (G1):
//   twist  0..2186  corner orientation (7 corners, base 3)
//   flip   0..2047  edge orientation (11 edges, base 2)
//   slice  0..494   which four positions hold the FR, FL, BL, BR edges
// Phase 2 solves the cube inside G1 with the ten moves U, U2, U', D, D2, D',
// R2, L2, F2, B2:
//   cp     0..40319 corner permutation
//   ep8    0..40319 permutation of the eight U/D edges in the U/D slots
//   sp     0..23    permutation of the four slice edges in the slice slots

import { Cube } from './cube.mjs';

export const N_TWIST = 2187;
export const N_FLIP = 2048;
export const N_SLICE = 495;
export const N_CP = 40320;
export const N_EP8 = 40320;
export const N_SP = 24;
export const N_MOVE = 18;

export const MOVES2 = [0, 1, 2, 9, 10, 11, 4, 13, 7, 16];
export const P2IDX = new Int8Array(18).fill(-1);
MOVES2.forEach((m, i) => { P2IDX[m] = i; });

export const Cnk = (n, k) => {
  if (n < k) return 0;
  let s = 1;
  for (let i = 0; i < k; i++) s = (s * (n - i)) / (i + 1);
  return s;
};

export function permRank(arr, n) {
  let rank = 0;
  for (let i = 0; i < n; i++) {
    let r = arr[i];
    for (let j = 0; j < i; j++) if (arr[j] < arr[i]) r--;
    rank = rank * (n - i) + r;
  }
  return rank;
}

export function permUnrank(rank, n, out) {
  const rem = [];
  for (let i = 0; i < n; i++) rem.push(i);
  const place = new Array(n + 1);
  place[n] = 1;
  for (let i = n - 1; i >= 0; i--) place[i] = place[i + 1] * (n - i);
  for (let i = 0; i < n; i++) {
    const r = Math.floor(rank / place[i + 1]);
    rank -= r * place[i + 1];
    out[i] = rem[r];
    rem.splice(r, 1);
  }
  return out;
}

export const twistOf = (co) => { let t = 0; for (let i = 0; i < 7; i++) t = 3 * t + co[i]; return t; };
export const coOf = (t) => {
  const a = new Array(8);
  let s = 0;
  for (let i = 6; i >= 0; i--) { a[i] = t % 3; s += a[i]; t = (t / 3) | 0; }
  a[7] = (3 - (s % 3)) % 3;
  return a;
};
export const flipOf = (eo) => { let t = 0; for (let i = 0; i < 11; i++) t = 2 * t + eo[i]; return t; };
export const eoOf = (f) => {
  const a = new Array(12);
  let s = 0;
  for (let i = 10; i >= 0; i--) { a[i] = f & 1; s += a[i]; f >>= 1; }
  a[11] = s & 1;
  return a;
};
export const sliceOf = (ep) => {
  let a = 0, x = 0;
  for (let j = 11; j >= 0; j--) if (ep[j] >= 8) { a += Cnk(11 - j, x + 1); x++; }
  return a;
};

// The 18 moves as full cubie permutations (one, two or three quarter turns).
const FULL = [];
for (let m = 0; m < 18; m++) { const c = new Cube(); c.turn(m); FULL.push(c); }

const mulCorner = (cp, co, m) => {
  const b = FULL[m];
  const ncp = cp ? new Array(8) : null;
  const nco = co ? new Array(8) : null;
  for (let to = 0; to < 8; to++) {
    const from = b.cp[to];
    if (ncp) ncp[to] = cp[from];
    if (nco) nco[to] = (co[from] + b.co[to]) % 3;
  }
  return [ncp, nco];
};
const mulEdge = (ep, eo, m) => {
  const b = FULL[m];
  const nep = ep ? new Array(12) : null;
  const neo = eo ? new Array(12) : null;
  for (let to = 0; to < 12; to++) {
    const from = b.ep[to];
    if (nep) nep[to] = ep[from];
    if (neo) neo[to] = (eo[from] + b.eo[to]) % 2;
  }
  return [nep, neo];
};

/** Build every move table once.  About half a second. */
export function buildTables() {
  const twistMove = new Uint16Array(N_TWIST * N_MOVE);
  const flipMove = new Uint16Array(N_FLIP * N_MOVE);
  const sliceMove = new Uint16Array(N_SLICE * N_MOVE);
  const cpMove = new Uint16Array(N_CP * 10);
  const ep8Move = new Uint16Array(N_EP8 * 10);
  const spMove = new Uint8Array(N_SP * 10);

  for (let i = 0; i < N_TWIST; i++) {
    const co = coOf(i);
    for (let m = 0; m < 18; m++) twistMove[i * 18 + m] = twistOf(mulCorner(null, co, m)[1]);
  }
  for (let i = 0; i < N_FLIP; i++) {
    const eo = eoOf(i);
    for (let m = 0; m < 18; m++) flipMove[i * 18 + m] = flipOf(mulEdge(null, eo, m)[1]);
  }
  // One representative edge permutation per slice combination.
  const sliceReps = new Array(N_SLICE);
  for (let a = 0; a < 12; a++) for (let b = a + 1; b < 12; b++)
    for (let c = b + 1; c < 12; c++) for (let d = c + 1; d < 12; d++) {
      const probe = new Array(12).fill(-1);
      probe[a] = 8; probe[b] = 9; probe[c] = 10; probe[d] = 11;
      let u = 0;
      for (let p = 0; p < 12; p++) if (probe[p] === -1) probe[p] = u++;
      sliceReps[sliceOf(probe)] = probe;
    }
  for (let i = 0; i < N_SLICE; i++) {
    for (let m = 0; m < 18; m++) sliceMove[i * 18 + m] = sliceOf(mulEdge(sliceReps[i], null, m)[0]);
  }

  const cp = new Array(8);
  for (let i = 0; i < N_CP; i++) {
    permUnrank(i, 8, cp);
    for (let mi = 0; mi < 10; mi++) cpMove[i * 10 + mi] = permRank(mulCorner(cp, null, MOVES2[mi])[0], 8);
  }
  const ep = new Array(12).fill(0);
  for (let i = 0; i < N_EP8; i++) {
    permUnrank(i, 8, ep);
    for (let mi = 0; mi < 10; mi++) ep8Move[i * 10 + mi] = permRank(mulEdge(ep, null, MOVES2[mi])[0].slice(0, 8), 8);
  }
  const sp = [0, 1, 2, 3];
  const epProbe = new Array(12);
  for (let i = 0; i < N_SP; i++) {
    permUnrank(i, 4, sp);
    for (let p = 0; p < 8; p++) epProbe[p] = p;
    for (let p = 0; p < 4; p++) epProbe[8 + p] = 8 + sp[p];
    for (let mi = 0; mi < 10; mi++) {
      const nep = mulEdge(epProbe, null, MOVES2[mi])[0];
      spMove[i * 10 + mi] = permRank([nep[8] - 8, nep[9] - 8, nep[10] - 8, nep[11] - 8], 4);
    }
  }
  return { twistMove, flipMove, sliceMove, cpMove, ep8Move, spMove };
}

/** A pruning table over two coordinates, by breadth-first search from the goal. */
function buildPrune(sizeA, sizeB, moveA, strideA, moveB, strideB, nmove) {
  const N = sizeA * sizeB;
  const dist = new Uint8Array(N).fill(255);
  dist[0] = 0;
  let frontier = new Int32Array(4096);
  let next = new Int32Array(4096);
  let fn = 1, nn = 0, depth = 0;
  frontier[0] = 0;
  while (fn > 0) {
    for (let q = 0; q < fn; q++) {
      const s = frontier[q];
      const a = (s / sizeB) | 0, b = s - a * sizeB;
      for (let m = 0; m < nmove; m++) {
        const t = moveA[a * strideA + m] * sizeB + moveB[b * strideB + m];
        if (dist[t] === 255) {
          dist[t] = depth + 1;
          if (nn === next.length) { const x = new Int32Array(next.length * 2); x.set(next); next = x; }
          next[nn++] = t;
        }
      }
    }
    const tmp = frontier; frontier = next; next = tmp;
    fn = nn; nn = 0; depth++;
  }
  return { dist, depth };
}

/** Build the four pruning tables.  About a second in total. */
export function buildPruning(t) {
  return {
    twistSlice: buildPrune(N_TWIST, N_SLICE, t.twistMove, 18, t.sliceMove, 18, 18),
    flipSlice: buildPrune(N_FLIP, N_SLICE, t.flipMove, 18, t.sliceMove, 18, 18),
    cpSp: buildPrune(N_CP, N_SP, t.cpMove, 10, t.spMove, 10, 10),
    ep8Sp: buildPrune(N_EP8, N_SP, t.ep8Move, 10, t.spMove, 10, 10),
  };
}

/** Phase-1 coordinates of a cube state. */
export function phase1Coords(cube) {
  return { twist: twistOf(cube.co), flip: flipOf(cube.eo), slice: sliceOf(cube.ep) };
}

/** Phase-2 coordinates of a cube already in G1. */
export function phase2Coords(cube) {
  return {
    cp: permRank(cube.cp, 8),
    ep8: permRank(cube.ep.slice(0, 8), 8),
    sp: permRank([cube.ep[8] - 8, cube.ep[9] - 8, cube.ep[10] - 8, cube.ep[11] - 8], 4),
  };
}
