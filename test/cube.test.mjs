// Cube model tests: facelets, moves, parsing, simplification, inverses.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Cube, moveName, parseMoves } from '../src/cube.mjs';
import { invertSolution, simplify } from '../src/solver.mjs';

const SOLVED = 'UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB';

test('solved facelet string round-trips', () => {
  const c = Cube.fromFacelets(SOLVED);
  assert.ok(c);
  assert.equal(c.toFacelets(), SOLVED);
  assert.ok(c.isSolved());
});

test('facelet parser rejects malformed strings', () => {
  assert.equal(Cube.fromFacelets(SOLVED.slice(0, 53)), null);
  assert.equal(Cube.fromFacelets(SOLVED + 'U'), null);
  assert.equal(Cube.fromFacelets(SOLVED.replace('U', 'X')), null);
  // wrong centre
  assert.equal(Cube.fromFacelets(SOLVED.replace(SOLVED[4], 'R')), null);
  // duplicate corner piece
  const dup = SOLVED.split('');
  dup[0] = 'R';
  assert.equal(Cube.fromFacelets(dup.join('')), null);
});

test('move parser accepts exactly the 18 moves', () => {
  const all = ["U", "U2", "U'", 'R', 'R2', "R'", 'F', 'F2', "F'", 'D', 'D2', "D'", 'L', 'L2', "L'", 'B', 'B2', "B'"];
  const parsed = parseMoves(all.join(' '));
  assert.deepEqual(parsed.map(moveName), all);
  assert.equal(parseMoves("U X"), null);
  assert.equal(parseMoves("U2'"), null);
});

test('a scramble followed by its inverse is solved', () => {
  const scramble = parseMoves("R U R' U' F2 D' L2 B R2 U2 F' D B2");
  const inverse = invertSolution(scramble);
  const c = new Cube().apply(scramble).apply(inverse);
  assert.ok(c.isSolved());
});

test('simplify cancels adjacent turns of one face', () => {
  assert.deepEqual(simplify(parseMoves("U U'")), []);
  assert.deepEqual(simplify(parseMoves("U U")), parseMoves("U2"));
  assert.deepEqual(simplify(parseMoves("U U U")), parseMoves("U'"));
  assert.deepEqual(simplify(parseMoves("U2 U2")), []);
  assert.deepEqual(simplify(parseMoves("R U U' F")), parseMoves("R F"));
});

test('random sequences round-trip through facelets', () => {
  // Deterministic LCG so the test is reproducible.
  let s = 123456789;
  const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  for (let t = 0; t < 500; t++) {
    const n = 1 + Math.floor(rnd() * 30);
    const moves = Array.from({ length: n }, () => Math.floor(rnd() * 18));
    const c = new Cube().apply(moves);
    const text = c.toFacelets();
    const back = Cube.fromFacelets(text);
    assert.ok(back);
    assert.equal(back.toFacelets(), text);
    const inverse = invertSolution(moves);
    assert.ok(new Cube(c).apply(inverse).isSolved());
  }
});
