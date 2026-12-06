#!/usr/bin/env node
// Benchmark: solve N random 16-18 move scrambles (the competition's generator
// distribution), verify every answer, and print timing and move statistics.
//
//   node bench/bench.mjs --n 100 --base 25e6 --extra 0
//   node bench/bench.mjs --n 100 --base 12e6 --extra 8e6
//
// The scramble is the generator's: length 16-18, no same face twice in a row,
// opposite faces only in the order U D, R L, F B.  par is length - 2.

import { Cube, moveName } from '../src/cube.mjs';
import { buildSolver, solveCube } from '../src/solver.mjs';

function args() {
  const a = process.argv.slice(2);
  const get = (name, def) => {
    const i = a.indexOf(name);
    return i >= 0 ? a[i + 1] : def;
  };
  return {
    n: Number(get('--n', 100)),
    base: Number(get('--base', 12e6)),
    extra: Number(get('--extra', 8e6)),
    seed: Number(get('--seed', 12345)),
    quiet: a.includes('--quiet'),
  };
}

function splitmix(seed) {
  let s = BigInt(seed);
  const M = (1n << 64n) - 1n;
  return () => {
    s = (s + 0x9E3779B97F4A7C15n) & M;
    let z = s;
    z = ((z ^ (z >> 30n)) * 0xBF58476D1CE4E5B9n) & M;
    z = ((z ^ (z >> 27n)) * 0x94D049BB133111EBn) & M;
    z = z ^ (z >> 31n);
    return Number(z >> 11n) / 9007199254740992;
  };
}

function scramble(rng) {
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
  return { cube: new Cube().apply(moves), L, par: L - 2 };
}

function points(moves, par) {
  const share = moves === 0 ? 1 : Math.min(1, par / moves);
  return 200 + 800 * share * share;
}

const opt = args();
const solver = buildSolver();
const rng = splitmix(opt.seed);
const lens = [], times = [], pts = [];
let fails = 0;

for (let i = 0; i < opt.n; i++) {
  const { cube, L, par } = scramble(rng);
  const t0 = process.hrtime.bigint();
  const moves = solveCube(cube, solver, { baseNodes: opt.base, extraNodes: opt.extra });
  const ms = Number(process.hrtime.bigint() - t0) / 1e6;
  if (!moves) { fails++; console.error(`instance ${i}: no solution`); continue; }
  const check = new Cube(cube);
  check.apply(moves);
  if (!check.isSolved()) { fails++; console.error(`instance ${i}: solution does not solve`); continue; }
  lens.push(moves.length);
  times.push(ms);
  pts.push(points(moves.length, par));
  if (!opt.quiet) console.log(`${i + 1}\t${L}\t${moves.length}\t${points(moves.length, par).toFixed(1)}\t${ms.toFixed(0)} ms`);
}

const sorted = (a) => a.slice().sort((x, y) => x - y);
const median = (a) => { const s = sorted(a); return s.length ? s[Math.floor(s.length / 2)] : 0; };
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const pct = (a, p) => { const s = sorted(a); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
const hist = {};
for (const l of lens) hist[l] = (hist[l] || 0) + 1;

const report = {
  n: opt.n,
  baseNodes: opt.base,
  extraNodes: opt.extra,
  seed: opt.seed,
  fails,
  successRate: +((lens.length / opt.n) * 100).toFixed(1),
  score: Math.round(mean(pts) * 1000),
  meanPoints: +mean(pts).toFixed(1),
  moves: { min: Math.min(...lens), median: median(lens), mean: +mean(lens).toFixed(2), max: Math.max(...lens) },
  ms: { min: Math.round(Math.min(...times)), median: Math.round(median(times)), mean: Math.round(mean(times)), p95: Math.round(pct(times, 0.95)), max: Math.round(Math.max(...times)) },
  hist,
};
console.log(JSON.stringify(report));
