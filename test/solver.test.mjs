// Solver tests: known cubes, random suites, determinism and answer verification.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Cube, moveName, parseMoves } from '../src/cube.mjs';
import { buildSolver, solveCube } from '../src/solver.mjs';

const solver = buildSolver();

function randomScramble(rng) {
  const L = 16 + Math.floor(rng() * 3);
  const moves = [];
  let last = -1;
  while (moves.length < L) {
    const m = Math.floor(rng() * 18);
    const face = (m / 3) | 0;
    if (last !== -1 && (face === last || face === last - 3)) continue;
    moves.push(m);
    last = face;
  }
  return new Cube().apply(moves);
}

function makeRng(seed) {
  let s = seed >>> 0;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}

function assertSolves(cube, moves, label) {
  assert.ok(moves, `${label}: no solution`);
  assert.ok(moves.length <= 22, `${label}: ${moves.length} moves`);
  const check = new Cube(cube);
  check.apply(moves);
  assert.ok(check.isSolved(), `${label}: solution does not solve the cube: ${moves.map(moveName).join(' ')}`);
}

// The practice set the kit ships with the competition (public data).
const PRACTICE = [
  'LDDUULLLRUFFRRDBBDBDBUFFDFDFDLBDRFUBURULLBRLRLRFBBURFU',
  'RULUUBBRURDFLRFFRRUBFFFUFFLRRDDDDBLDUBLLLUDFDURBLBDBBL',
  'BLDFUFBUDLRBLRBFDRUBFUFUURRFBULDFBDFLULLLRUDLRBDDBFDRR',
];

test('solves the kit practice cubes', () => {
  for (const [i, text] of PRACTICE.entries()) {
    const cube = Cube.fromFacelets(text);
    assert.ok(cube);
    const moves = solveCube(cube, solver);
    assertSolves(cube, moves, `practice ${i + 1}`);
  }
});

test('solves one-move and short scrambles', () => {
  for (const scramble of ['R', "R U R' U'", "F2 D' L2 B", 'R U2 F\' L D2 B\' R2 U']) {
    const cube = new Cube().apply(parseMoves(scramble));
    const moves = solveCube(cube, solver);
    assertSolves(cube, moves, scramble);
    assert.ok(moves.length <= parseMoves(scramble).length, `${scramble}: ${moves.length} moves`);
  }
});

test('solves 40 random competition-distribution scrambles', () => {
  const rng = makeRng(20261129);
  for (let i = 0; i < 40; i++) {
    const cube = randomScramble(rng);
    const moves = solveCube(cube, solver, { baseNodes: 8e6, extraNodes: 4e6 });
    assertSolves(cube, moves, `random ${i}`);
  }
});

test('is deterministic: two runs give the same bytes', () => {
  const cube = randomScramble(makeRng(7));
  const a = solveCube(cube, solver).map(moveName).join(' ');
  const b = solveCube(cube, solver).map(moveName).join(' ');
  assert.equal(a, b);
});
