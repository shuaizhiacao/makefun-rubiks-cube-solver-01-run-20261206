// Deterministic two-pass entry. Pass 1 finds a replay-verified solution for every
// cube before any cube is shortened. Pass 2 spends an equal node budget on each
// cube, forward and on the inverse, and keeps a candidate only when the replay
// is solved and the move string is shorter, or the same length and lexicographically smaller.
// The search stops on a node count, never on the clock.
//
// Pass 1's job is coverage, not length. A 24-move wall can miss a legal solution
// inside the node cap and abort the whole set. The first attempt is therefore
// allowed to run to 30 moves. If it finds nothing, the inverse is tried, then a
// larger fixed node cap at 30, then the same cap at 32. Only a miss on every
// one of those fixed attempts throws.

import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Cube, parseMoves } from "./cube.ts";
import { prepare, solveCube, invertMoves, movesToString, cancelJoin } from "./solve.ts";

const INPUT = process.env.MAKEFUN_INPUT_DIR ?? "/input";
const OUTPUT = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

/** Nodes for the first verified solution of one orientation. */
const PASS1_CAP = 900000;
/** Larger fixed cap used only after the first attempt and its inverse both miss. */
const PASS1_RETRY_CAP = 2000000;
/** Extra nodes, per cube and per orientation, after every cube has a fallback. */
const PASS2_CAP = 5000000;
/** First-solution length. God's number in HTM is 20; 30 leaves room for a long maneuver. */
const PASS1_MAX = 30;
/** Last coverage attempt, still a fixed length, still clock-free. */
const PASS1_LAST_MAX = 32;
const PASS2_MAX = 22;

interface Answer {
  text: string;
  length: number;
}

function better(candidate: string, current: Answer | null): boolean {
  if (current === null) return true;
  const n = candidate.split(" ").filter((t) => t !== "").length;
  if (n < current.length) return true;
  if (n === current.length && candidate < current.text) return true;
  return false;
}

function replay(cube: Cube, text: string): boolean {
  const moves = parseMoves(text);
  if (moves === null) return false;
  return new Cube(cube).apply(moves).isSolved();
}

function tidy(moves: readonly number[]): number[] {
  return cancelJoin(moves);
}

function consider(cube: Cube, moves: readonly number[] | null, current: Answer | null): Answer | null {
  if (moves === null) return current;
  const cleaned = tidy(moves);
  const text = movesToString(cleaned);
  if (!better(text, current)) return current;
  if (!replay(cube, text)) return current;
  const length = text === "" ? 0 : text.split(" ").length;
  return { text, length };
}

function searchOne(cube: Cube, cap: number, maxLength: number, inverse: boolean, first: boolean, current: Answer | null): Answer | null {
  const target = inverse ? cube.inverse() : cube;
  const found = solveCube(target, { nodeCap: cap, maxLength, first });
  if (found.moves === null) return current;
  const moves = inverse ? invertMoves(found.moves) : found.moves;
  return consider(cube, moves, current);
}

/** Fixed, ordered coverage attempts. Each is deterministic and independent of the clock. */
const PASS1_ATTEMPTS: readonly { cap: number; max: number; inverse: boolean }[] = [
  { cap: PASS1_CAP, max: PASS1_MAX, inverse: false },
  { cap: PASS1_CAP, max: PASS1_MAX, inverse: true },
  { cap: PASS1_RETRY_CAP, max: PASS1_MAX, inverse: false },
  { cap: PASS1_RETRY_CAP, max: PASS1_MAX, inverse: true },
  { cap: PASS1_RETRY_CAP, max: PASS1_LAST_MAX, inverse: false },
  { cap: PASS1_RETRY_CAP, max: PASS1_LAST_MAX, inverse: true },
];

function firstVerified(cube: Cube): Answer | null {
  if (cube.isSolved()) return { text: "", length: 0 };
  let answer: Answer | null = null;
  for (const attempt of PASS1_ATTEMPTS) {
    answer = searchOne(cube, attempt.cap, attempt.max, attempt.inverse, true, answer);
    if (answer !== null) return answer;
  }
  return null;
}

const ids = readdirSync(INPUT).sort();
const cubes = new Map<string, Cube>();
for (const id of ids) {
  const text = readFileSync(join(INPUT, id, "cube.txt"), "utf8").trim();
  const cube = Cube.fromFacelets(text);
  if (cube === null) throw new Error("unreadable cube " + id);
  cubes.set(id, cube);
}

prepare();

const answers = new Map<string, Answer>();
for (const id of ids) {
  const answer = firstVerified(cubes.get(id)!);
  if (answer === null) throw new Error("no verified solution for " + id);
  answers.set(id, answer);
}

for (const id of ids) {
  const cube = cubes.get(id)!;
  let answer = answers.get(id)!;
  if (answer.length <= 1) continue;
  const forwardBound = Math.min(PASS2_MAX, answer.length - 1);
  answer = searchOne(cube, PASS2_CAP, forwardBound, false, false, answer) ?? answer;
  if (answer.length > 1) {
    const inverseBound = Math.min(PASS2_MAX, answer.length - 1);
    answer = searchOne(cube, PASS2_CAP, inverseBound, true, false, answer) ?? answer;
  }
  answers.set(id, answer);
}

for (const id of ids) {
  const answer = answers.get(id)!;
  const body = answer.text === "" ? "\n" : answer.text + "\n";
  if (Buffer.byteLength(body) > 1024) throw new Error("solution too long for " + id);
  mkdirSync(join(OUTPUT, id), { recursive: true });
  writeFileSync(join(OUTPUT, id, "solution.txt"), body);
}
