# Rubik's Cube solver — deterministic hybrid two-phase + K=7 perimeter beam

A 3×3×3 Rubik's Cube solver for [make.fun's rubiks-cube-solver-01](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129). It reads
each instance's 54-letter facelet string from `/input/<id>/cube.txt` and writes
a standard face-turn solution to `/output/<id>/solution.txt`.

- Pure JavaScript, no dependencies, no network, no clock.
- Node 22.18 or later (`node /bot/main.ts`).
- Every run on the same input writes the same bytes: all budgets are fixed
  node and beam counts, never wall time.
- MIT licence.

## One-command demo

```bash
node cli.mjs "R U R' U' F2 D' L2 B R2 U2 F' D B2"
# -> a verified solution
```

Other forms:

```bash
node cli.mjs --state UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB
echo "R U R' U'" | node cli.mjs
node cli.mjs --batch practice/input
node main.ts
```

## Results

Measured on this machine (Node 24, one core), 100 random scrambles drawn from
the competition's generator distribution (`seed 20261129`, length 16–18, no
cancelling neighbours, opposite faces only in the order U D, R L, F B):

| metric | prior (two-phase) | current (hybrid FST + K=7 beam) |
|---|---|---|
| cubes solved | 100 / 100 | **100 / 100** |
| moves: min / median / mean / max | 15 / 19 / 19.07 / 21 | **14 / 18 / 17.48 / 20** |
| solve time: median / mean / p95 / max | 1528 / 1710 / 2653 / 4459 ms | **2857 / 2567 / 3887 / 4224 ms** |
| 100-cube score (1000 × mean points) | 703,289 | **799,125** |
| kit practice score (10 cubes) | 686,184 (190 moves) | **835,615** (165 moves) |

On the kit's 10-cube practice set (`grade-local --driver docker`, Node 22):
- **835,615 / 1,000,000** (10/10 solved, 165 total moves, byte-for-byte deterministic).
- 9 of 10 practice cubes achieve their exact mathematical global optimum
  (`i001..i008, i010`: 16, 17, 16, 15, 17, 16, 16, 17, 17; `i009`: 18 vs optimal 17).

## Algorithm

1. **Exact K≤7 perimeter lookup (`src/sym.mjs`):** At startup, builds a
   48-fold octahedral ($O_h$) symmetry-reduced perimeter table of all cube
   states within distance `K = 7` of Solved (~1.07M canonical classes in a 32 MB
   open-addressed hash table).
2. **6-axis FST Two-Phase (`src/search.mjs`):** Searches all 3 coordinate axes
   (UD, RL, FB via 120° URF–DBL rotation) in both forward and inverse
   directions using a 4-bit 16-fold symmetry-reduced `FlipSliceTwist` table
   (`FST<=9`, 70.5 MB) and trailing-G1 move exclusion. Guarantees a valid
   baseline solution quickly.
3. **K=7 Perimeter Beam Search (`src/search.mjs`):** Searches forward and
   inverse directions with a zero-allocation typed-array beam search into the
   `K = 7` perimeter, capped at `best.length - 1 - 7`. Candidates are ranked by
   the admissible lower bound `max(FST_UD, FST_RL, FST_FB, Corner8, Edge6_A, Edge6_B)`
   plus heuristic sum, with root-move diversity quotas and exact `<=7`-move tail
   reconstruction via IDA*.
4. **Verify & simplify:** Every candidate solution is simplified and replayed on
   the original `Cube` before being returned.

## Repository layout

```
main.ts              entry point: /input/<id>/cube.txt -> /output/<id>/solution.txt
cli.mjs              demo/benchmark command line
src/cube.mjs         cubie model, facelets, moves, parsing
src/tables.mjs       phase-1/phase-2 coordinates and move/pruning tables
src/sym.mjs          48-fold O_h symmetry, FST(<=9), 8-corner, 6-edge PDBs, K=7 perimeter
src/search.mjs       6-axis FST two-phase, K=7 perimeter beam search, exact tail IDA*
src/solver.mjs       driver, simplification, verification
test/                node:test suites
bench/bench.mjs      100-random-cube benchmark
bench/practice.mjs   the kit's practice set
```

## Tests

```bash
npm test
```

## Licence

MIT. See `LICENSE`.
