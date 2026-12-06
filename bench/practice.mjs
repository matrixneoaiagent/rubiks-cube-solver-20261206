#!/usr/bin/env node
// Solve the kit's practice set and print per-cube moves and time.
//
//   node bench/practice.mjs --dir practice/input [--reference practice/reference/manifest.json]
//
// With --reference it also prints the competition score: each cube earns
// 200 + 800 * min(1, par / moves)^2 points, where par = scramble length - 2.

import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, moveName } from '../src/cube.mjs';
import { buildSolver, solveCube } from '../src/solver.mjs';

const argv = process.argv.slice(2);
const get = (name, def) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : def; };
const dir = get('--dir', 'practice/input');
const ref = get('--reference', null);

let par = {};
if (ref) {
  const doc = JSON.parse(readFileSync(ref, 'utf8'));
  for (const inst of doc.instances) par[inst.id] = inst.key.par;
}

const solver = buildSolver();
let total = 0, totalMs = 0, totalPoints = 0;
for (const id of readdirSync(dir).sort()) {
  const cube = Cube.fromFacelets(readFileSync(join(dir, id, 'cube.txt'), 'utf8').trim());
  const t0 = Date.now();
  const moves = solveCube(cube, solver);
  const ms = Date.now() - t0;
  const check = new Cube(cube); check.apply(moves);
  if (!check.isSolved()) throw new Error(`${id}: solution does not solve`);
  total += moves.length; totalMs += ms;
  let line = `${id}: ${String(moves.length).padStart(2)} moves ${String(ms).padStart(5)} ms  ${moves.map(moveName).join(' ')}`;
  if (par[id] !== undefined) {
    const p = 200 + 800 * Math.min(1, par[id] / moves.length) ** 2;
    totalPoints += p;
    line += `  (par ${par[id]}, ${p.toFixed(1)} pts)`;
  }
  console.log(line);
}
console.log(`total: ${readdirSync(dir).length} cubes, ${total} moves, ${totalMs} ms`);
if (ref) console.log(`score: ${Math.round((totalPoints / readdirSync(dir).length) * 1000)} / 1000000`);
