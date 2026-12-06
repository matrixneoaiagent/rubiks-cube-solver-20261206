// Hybrid deterministic Rubik's Cube solver:
//   - 6-axis (UD/RL/FB x fwd/inv) Kociemba two-phase with FST(<=9) pruning
//   - K=7 48-fold symmetry perimeter + root-diverse beam search ranked by
//     3-axis FST(<=9), 16-sym 8-corner PDB, and dual 6-edge PDBs.
// Deterministic: fixed node/beam budgets, zero wall clock, zero RNG.

import { Cube } from './cube.mjs';
import { buildTables, buildPruning } from './tables.mjs';
import { PERIM_K, buildSymmetries, buildOptimalTables } from './sym.mjs';
import {
  inverseCube,
  invertMoves,
  solveTailExact,
  twoPhase6AxisFST,
  createBeamScratch,
  beamSearchK7,
} from './search.mjs';

export function buildSolver() {
  const tables = buildTables();
  const pruning = buildPruning(tables);
  const sym = buildSymmetries();
  const opt = buildOptimalTables(tables, sym);
  const beam = createBeamScratch(55000, 14);
  return { tables, pruning, sym, opt, beam };
}

/** Reverse a solution: reverse the order and invert every turn. */
export function invertSolution(moves) {
  return moves.slice().reverse().map((m) => ((m / 3) | 0) * 3 + (2 - (m % 3)));
}

/** Cancel adjacent turns of the same face (U U' -> nothing, U U -> U2, ...). */
export function simplify(moves) {
  const out = [];
  for (const m of moves) {
    if (out.length && (((out[out.length - 1] / 3) | 0) === ((m / 3) | 0))) {
      const face = (m / 3) | 0;
      const q = ((out.pop() % 3) + (m % 3) + 2) % 4;
      if (q === 1) out.push(face * 3);
      else if (q === 2) out.push(face * 3 + 1);
      else if (q === 3) out.push(face * 3 + 2);
    } else out.push(m);
  }
  return out;
}

function solves(cube, moves) {
  const c = new Cube(cube);
  c.apply(moves);
  return c.isSolved();
}

export function solveCube(cube, solver, opts = {}) {
  if (cube.isSolved()) return [];

  // Exact <=7-move optimal check via K=7 symmetry perimeter.
  {
    const td = solver.opt.htLookup(...solver.opt.canonicalHash48(cube.cp, cube.co, cube.ep, cube.eo));
    if (td <= PERIM_K) {
      const exact = solveTailExact(cube, td, solver);
      if (exact && solves(cube, exact)) return simplify(exact);
    }
  }

  const maxLength = opts.maxLength ?? 22;
  const tpBudget = opts.tpBudget ?? 500000;
  let best = null;

  const consider = (moves) => {
    if (!moves) return;
    const s = simplify(moves);
    if ((!best || s.length < best.length) && solves(cube, s)) best = s;
  };

  // Stage 1: Fast 6-axis FST two-phase search (guaranteed solution).
  consider(twoPhase6AxisFST(cube, solver, tpBudget, maxLength));
  if (!best) consider(twoPhase6AxisFST(cube, solver, 15000000, 22));

  // Stage 2: K=7 perimeter beam search (both forward and inverse directions).
  if (best && best.length > PERIM_K) {
    const scale = opts.baseNodes && opts.baseNodes < 15e6 ? opts.baseNodes / 15e6 : 1;
    const defaultBw = best.length >= 18 ? 14000 : best.length === 17 ? 9000 : 6000;
    const bw = opts.beamWidth ?? Math.max(8000, Math.round(defaultBw * scale));

    const fSol = beamSearchK7(cube, solver, bw, best.length - 1 - PERIM_K, 64, 6);
    consider(fSol);

    if (best.length > PERIM_K) {
      const invSol = beamSearchK7(inverseCube(cube), solver, bw, best.length - 1 - PERIM_K, 64, 6);
      if (invSol) consider(invertMoves(invSol));
    }
  }

  return best;
}
