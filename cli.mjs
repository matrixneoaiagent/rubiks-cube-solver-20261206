#!/usr/bin/env node
// Command line for the solver.
//
//   node cli.mjs "R U R' U'"          solve a scramble (applied to a solved cube)
//   node cli.mjs --state UUU...       solve a 54-letter facelet string
//   node cli.mjs --batch <dir>        solve /input/<id>/cube.txt under <dir>
//   echo "R U R' U'" | node cli.mjs   read the scramble from stdin
//
// Prints the solution as standard face turns.  --json prints the move count
// and the search time as well; --verify checks the answer before printing it.

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, moveName, parseMoves } from './src/cube.mjs';
import { buildSolver, solveCube } from './src/solver.mjs';

const argv = process.argv.slice(2);
const flag = (name) => argv.includes(name);
const value = (name) => {
  const i = argv.indexOf(name);
  return i >= 0 ? argv[i + 1] : null;
};

const solver = buildSolver();

function fromScramble(text) {
  const moves = parseMoves(text);
  if (moves === null) throw new Error(`not a move string: ${text}`);
  return new Cube().apply(moves);
}

function solve(cube) {
  const t0 = Date.now();
  const moves = solveCube(cube, solver);
  const ms = Date.now() - t0;
  if (moves === null) throw new Error('no solution found');
  const check = new Cube(cube);
  check.apply(moves);
  if (!check.isSolved()) throw new Error('internal error: solution does not solve the cube');
  return { moves, ms };
}

function print(moves, ms, cube) {
  if (flag('--json')) {
    console.log(JSON.stringify({ moves: moves.length, solution: moves.map(moveName).join(' '), ms }));
    return;
  }
  console.log(moves.map(moveName).join(' '));
  if (flag('--stats')) console.error(`${moves.length} moves, ${ms} ms`);
}

const batch = value('--batch');
if (batch) {
  const ids = readdirSync(batch).sort();
  let total = 0;
  let totalMs = 0;
  for (const id of ids) {
    const p = join(batch, id, 'cube.txt');
    if (!statSync(p).isFile()) continue;
    const cube = Cube.fromFacelets(readFileSync(p, 'utf8').trim());
    if (cube === null) throw new Error(`${p} is not a valid cube`);
    const { moves, ms } = solve(cube);
    total += moves.length;
    totalMs += ms;
    console.log(`${id}: ${String(moves.length).padStart(2)} moves ${String(ms).padStart(6)} ms  ${moves.map(moveName).join(' ')}`);
  }
  console.log(`total: ${ids.length} cubes, ${total} moves, ${totalMs} ms, mean ${(total / ids.length).toFixed(2)} moves`);
  process.exit(0);
}

const state = value('--state');
if (state) {
  const cube = Cube.fromFacelets(state.trim());
  if (cube === null) throw new Error('--state is not a valid 54-letter facelet string');
  const { moves, ms } = solve(cube);
  print(moves, ms, cube);
  process.exit(0);
}

const words = argv.filter((a) => !a.startsWith('--'));
let text = words.join(' ');
if (!text && !process.stdin.isTTY) {
  text = readFileSync(0, 'utf8');
}
if (!text.trim()) {
  console.error('usage: node cli.mjs "<scramble>" | --state <54 letters> | --batch <dir>');
  process.exit(2);
}
const cube = fromScramble(text.trim());
const { moves, ms } = solve(cube);
print(moves, ms, cube);
