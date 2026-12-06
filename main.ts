// Deterministic two-pass entry. Pass 1 finds a replay-verified solution for every
// cube before any cube is shortened. Pass 2 spends a shared node budget on each
// cube, forward and on the inverse, and keeps a candidate only when the replay
// is solved and the move string is shorter, or the same length and lexicographically smaller.
// The search stops on a node count, never on the clock.
//
// Pass 1's job is coverage, not length. A 24-move wall can miss a legal solution
// inside the node cap and abort the whole set. The first attempt is therefore
// allowed to run to 30 moves. If it finds nothing, the inverse is tried, then a
// larger fixed node cap at 30, then the same cap at 32, then one last pair at 40.
// Only a miss on every one of those fixed attempts throws.
//
// One remaining-node budget covers the whole set. It is exactly the Pass 1
// ladder for 10 cubes. Coverage runs first and is never skipped to save nodes
// for shortening. Pass 2 receives only what coverage did not spend.

import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Cube, parseMoves } from "./cube.ts";
import { prepare, solveCube, invertMoves, movesToString, cancelJoin } from "./solve.ts";

/**
 * Fixed scramble whose forward search misses the first Pass 1 cap. The inverse
 * attempt finds a solution. The self-check runs the real ladder on it and never
 * writes it as an answer.
 */
const RETRY_SCRAMBLE = "U' L2 R F R2 B2 R' U L' B U2 B R' B' L' B2 R2 L D L2 U R D2";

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
/** Last length on the original ladder, still a fixed length, still clock-free. */
const PASS1_LAST_MAX = 32;
/** Final coverage length. A two-phase split can need more than 32 moves before a solution appears inside a small cap. */
const PASS1_FINAL_MAX = 40;
/** Fixed cap for that final pair. Smaller than the retry cap so a total miss stays inside the set budget. */
const PASS1_FINAL_CAP = 1500000;
const PASS2_MAX = 22;
/**
 * Nodes reserved so every cube can still run the full Pass 1 ladder after the
 * cubes before it have spent their own caps. 128 million nodes. A miss expands
 * about 15 to 30 million nodes per second locally, so burning the whole reserve
 * is under 10 seconds of search here. Pass 2 may spend only what Pass 1 did
 * not, so that path cannot add a second full shortening pass, and it stays far
 * from the 60 second wall.
 */
const PASS1_RESERVE = 10 * (2 * PASS1_CAP + 4 * PASS1_RETRY_CAP + 2 * PASS1_FINAL_CAP);
const GLOBAL_NODES = PASS1_RESERVE;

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

/** Nodes still allowed for the rest of this run. Decreased by every search. */
let nodesLeft = GLOBAL_NODES;

function searchOne(cube: Cube, cap: number, maxLength: number, inverse: boolean, first: boolean, current: Answer | null): Answer | null {
  const allowed = cap < nodesLeft ? cap : nodesLeft;
  if (allowed <= 0) return current;
  const target = inverse ? cube.inverse() : cube;
  const found = solveCube(target, { nodeCap: allowed, maxLength, first });
  nodesLeft -= found.nodes;
  if (nodesLeft < 0) nodesLeft = 0;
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
  { cap: PASS1_FINAL_CAP, max: PASS1_FINAL_MAX, inverse: false },
  { cap: PASS1_FINAL_CAP, max: PASS1_FINAL_MAX, inverse: true },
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

/**
 * Run the real Pass 1 ladder on a scramble whose first attempt misses.
 * Restores the node budget so the check cannot change a later cube's search.
 */
function selfCheckRetry(): void {
  const moves = parseMoves(RETRY_SCRAMBLE);
  if (moves === null) throw new Error("self-check scramble");
  const cube = new Cube().apply(moves);
  const saved = nodesLeft;
  let answer: Answer | null = null;
  for (const attempt of PASS1_ATTEMPTS) {
    answer = searchOne(cube, attempt.cap, attempt.max, attempt.inverse, true, answer);
    if (answer !== null) break;
  }
  const spent = saved - nodesLeft;
  nodesLeft = saved;
  if (spent <= PASS1_CAP) throw new Error("self-check did not retry");
  if (answer === null || !replay(cube, answer.text)) throw new Error("self-check retry missed");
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
selfCheckRetry();

const answers = new Map<string, Answer>();
for (const id of ids) {
  const answer = firstVerified(cubes.get(id)!);
  if (answer === null) throw new Error("no verified solution for " + id);
  answers.set(id, answer);
}

// Whatever coverage left is shared evenly. On a short Pass 1 this is still the
// full per-search cap. On a long Pass 1 it shrinks, and a spent budget skips
// shortening rather than cutting a cube that still has no solution.
const shortenIds = ids.filter((id) => answers.get(id)!.length > 1);
const slots = shortenIds.length * 2;
const pass2Each = slots === 0 || nodesLeft <= 0 ? 0 : Math.min(PASS2_CAP, Math.floor(nodesLeft / slots));

for (const id of shortenIds) {
  const cube = cubes.get(id)!;
  let answer = answers.get(id)!;
  const forwardBound = Math.min(PASS2_MAX, answer.length - 1);
  answer = searchOne(cube, pass2Each, forwardBound, false, false, answer) ?? answer;
  if (answer.length > 1) {
    const inverseBound = Math.min(PASS2_MAX, answer.length - 1);
    answer = searchOne(cube, pass2Each, inverseBound, true, false, answer) ?? answer;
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
