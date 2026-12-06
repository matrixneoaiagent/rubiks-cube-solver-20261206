// Entry point for rubiks-cube-solver-01: read every /input/<id>/cube.txt,
// solve it, and write /output/<id>/solution.txt.  Node 22, no dependencies.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, moveName } from './src/cube.mjs';
import { buildSolver, solveCube } from './src/solver.mjs';

const INPUT = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const OUTPUT = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const solver = buildSolver();
const ids = readdirSync(INPUT).sort();

for (const id of ids) {
  const text = readFileSync(join(INPUT, id, 'cube.txt'), 'utf8').trim();
  const cube = Cube.fromFacelets(text);
  if (cube === null) throw new Error(`${id}/cube.txt is not a valid cube`);
  const moves = solveCube(cube, solver);
  if (moves === null) throw new Error(`${id}: no solution found`);
  mkdirSync(join(OUTPUT, id), { recursive: true });
  writeFileSync(join(OUTPUT, id, 'solution.txt'), moves.map(moveName).join(' ') + '\n');
}
