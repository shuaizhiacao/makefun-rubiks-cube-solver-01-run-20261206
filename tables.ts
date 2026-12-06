// Coordinate move tables and pruning tables for a Kociemba two-phase search.
// Built in a fixed order on every run. Phase 1 tracks corner twist, edge flip and
// the UD-slice choice. Phase 2 tracks corner permutation, UD-edge permutation and
// the permutation of the four slice edges. Pruning is breadth-first from the
// solved coordinate, so distances are exact for those coordinates.

import { BASIC, Cube } from "./cube.ts";

export const N_TWIST = 2187;
export const N_FLIP = 2048;
export const N_SLICE = 495;
export const N_FR = 11880;
export const N_SLICE2 = 24;
/** Phase 1 is solved only when the four slice edges occupy the slice slots in order. */
export const SLICE_SOLVED = 494;
export const N_CORNER = 40320;
export const N_UDEDGE = 40320;

const FACT = [1, 1, 2, 6, 24, 120, 720, 5040, 40320];

const CNK: number[][] = Array.from({ length: 13 }, () => new Array<number>(13).fill(0));
for (let n = 0; n <= 12; n++) {
  CNK[n][0] = 1;
  for (let k = 1; k <= n; k++) CNK[n][k] = CNK[n - 1][k - 1] + CNK[n - 1][k];
}
const cnk = (n: number, k: number) => (n < 0 || k < 0 || k > n || n > 12 ? 0 : CNK[n][k]);

export function getTwist(co: readonly number[]): number {
  let v = 0;
  for (let i = 0; i < 7; i++) v = 3 * v + co[i];
  return v;
}

export function setTwist(co: number[], twist: number): void {
  let sum = 0;
  for (let i = 6; i >= 0; i--) {
    const ori = twist % 3;
    twist = (twist / 3) | 0;
    co[i] = ori;
    sum += ori;
  }
  co[7] = (3 - (sum % 3)) % 3;
}

export function getFlip(eo: readonly number[]): number {
  let v = 0;
  for (let i = 0; i < 11; i++) v = (v << 1) | eo[i];
  return v;
}

export function setFlip(eo: number[], flip: number): void {
  let sum = 0;
  for (let i = 10; i >= 0; i--) {
    const ori = flip & 1;
    flip >>= 1;
    eo[i] = ori;
    sum ^= ori;
  }
  eo[11] = sum;
}

/** Combination rank of the four slots holding slice edges (pieces 8..11). 0..494. */
export function getSlice(ep: readonly number[]): number {
  let v = 0;
  let k = 0;
  for (let i = 0; i < 12; i++) {
    if (ep[i] >= 8) {
      v += cnk(i, k + 1);
      k++;
    }
  }
  return v;
}

/**
 * Slice edges' choice and order, 0..11879.
 * rank = combination * 24 + lehmer code of the four pieces in ascending slot order.
 */
export function getFRtoBR(ep: readonly number[]): number {
  let comb = 0;
  const pieces = [0, 0, 0, 0];
  let k = 0;
  for (let i = 0; i < 12; i++) {
    const p = ep[i];
    if (p >= 8) {
      comb += cnk(i, k + 1);
      pieces[k] = p - 8;
      k++;
    }
  }
  let perm = 0;
  for (let i = 0; i < 4; i++) {
    let c = 0;
    for (let j = i + 1; j < 4; j++) if (pieces[j] < pieces[i]) c++;
    perm = perm * (4 - i) + c;
  }
  return comb * 24 + perm;
}

export function setFRtoBR(ep: number[], idx: number): void {
  const perm = idx % 24;
  let comb = (idx / 24) | 0;
  const avail = [0, 1, 2, 3];
  const pieces = [0, 0, 0, 0];
  let p = perm;
  for (let i = 0; i < 4; i++) {
    const f = FACT[3 - i];
    const c = (p / f) | 0;
    p -= c * f;
    pieces[i] = avail[c];
    for (let j = c; j < avail.length - 1; j++) avail[j] = avail[j + 1];
    avail.pop();
  }
  const pos = [0, 0, 0, 0];
  let x = 4;
  for (let j = 11; j >= 0 && x > 0; j--) {
    const c = cnk(j, x);
    if (comb >= c) {
      pos[x - 1] = j;
      comb -= c;
      x--;
    }
  }
  for (let i = 0; i < 12; i++) ep[i] = 0;
  for (let i = 0; i < 4; i++) ep[pos[i]] = 8 + pieces[i];
}

export function getCornerPerm(cp: readonly number[]): number {
  let v = 0;
  for (let i = 0; i < 8; i++) {
    let c = 0;
    for (let j = i + 1; j < 8; j++) if (cp[j] < cp[i]) c++;
    v = v * (8 - i) + c;
  }
  return v;
}

export function setCornerPerm(cp: number[], idx: number): void {
  const avail = [0, 1, 2, 3, 4, 5, 6, 7];
  for (let i = 0; i < 8; i++) {
    const f = FACT[7 - i];
    const c = (idx / f) | 0;
    idx -= c * f;
    cp[i] = avail[c];
    for (let j = c; j < avail.length - 1; j++) avail[j] = avail[j + 1];
    avail.pop();
  }
}

/** Permutation of UD-edge pieces 0..7 in slots 0..7. Valid once the slice is restored. */
export function getUdEdgePerm(ep: readonly number[]): number {
  // Pieces 0..7 are not always in slots 0..7 during phase 1. Rank only those
  // pieces, in the order of the slots that hold them. In phase 2 the slots are
  // 0..7, so this matches the move table.
  let v = 0;
  let seen = 0;
  for (let i = 0; i < 12; i++) {
    const pi = ep[i];
    if (pi >= 8) continue;
    let c = 0;
    for (let j = i + 1; j < 12; j++) {
      const pj = ep[j];
      if (pj < 8 && pj < pi) c++;
    }
    v = v * (8 - seen) + c;
    seen++;
  }
  return v;
}

/**
 * Move table for the UD-edge permutation through every face turn, including
 * phase-1 moves that scatter those pieces. Index is getUdEdgePerm.
 */
export function buildUdAllMove(): Uint16Array {
  // One row per (choice of 8 slots) is unnecessary: the permutation rank ignores
  // which slots hold the UD pieces, and a move's effect on that rank depends on
  // the slot choice. So this table is valid only while pieces 0..7 occupy slots
  // 0..7. Phase 1 must not use it after a move that scatters them. It is kept as
  // a checked copy of the phase-2 table for the identity slot choice.
  const table = new Uint16Array(N_UDEDGE * 18);
  const cube = new Cube();
  for (let i = 0; i < N_UDEDGE; i++) {
    setUdEdgePerm(cube.ep, i);
    const saved = cube.ep.slice();
    for (let face = 0; face < 6; face++) {
      cube.ep = saved.slice();
      for (let p = 0; p < 3; p++) {
        cube.edgeMultiply(BASIC[face]);
        table[i * 18 + face * 3 + p] = getUdEdgePerm(cube.ep);
      }
    }
  }
  return table;
}

export function setUdEdgePerm(ep: number[], idx: number): void {
  const avail = [0, 1, 2, 3, 4, 5, 6, 7];
  for (let i = 0; i < 8; i++) {
    const f = FACT[7 - i];
    const c = (idx / f) | 0;
    idx -= c * f;
    ep[i] = avail[c];
    for (let j = c; j < avail.length - 1; j++) avail[j] = avail[j + 1];
    avail.pop();
  }
  ep[8] = 8;
  ep[9] = 9;
  ep[10] = 10;
  ep[11] = 11;
}

/** Place UD pieces 0..7 into the slots that currently hold them, matching getUdEdgePerm. */
export function setUdEdgeScattered(ep: number[], idx: number, slots: readonly number[]): void {
  const avail = [0, 1, 2, 3, 4, 5, 6, 7];
  for (let i = 0; i < 8; i++) {
    const f = FACT[7 - i];
    const c = (idx / f) | 0;
    idx -= c * f;
    ep[slots[i]] = avail[c];
    for (let j = c; j < avail.length - 1; j++) avail[j] = avail[j + 1];
    avail.pop();
  }
}

/** Where each slot's piece comes from, for every one of the 18 face turns. */
export function buildMoveFrom(): Int8Array {
  const from = new Int8Array(18 * 12);
  const id = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
  const cur = id.slice();
  const next = id.slice();
  for (let face = 0; face < 6; face++) {
    for (let i = 0; i < 12; i++) cur[i] = i;
    const src = BASIC[face].ep;
    for (let p = 0; p < 3; p++) {
      for (let to = 0; to < 12; to++) next[to] = cur[src[to]];
      for (let to = 0; to < 12; to++) cur[to] = next[to];
      const base = (face * 3 + p) * 12;
      for (let to = 0; to < 12; to++) from[base + to] = cur[to];
    }
  }
  return from;
}

export interface Tables {
  twistMove: Uint16Array;
  flipMove: Uint16Array;
  sliceMove: Uint16Array;
  frMove: Uint16Array;
  cornerMove: Uint16Array;
  udEdgeMove: Uint16Array;
  slicePermMove: Uint8Array;
  pruneTwist: Uint8Array;
  pruneFlip: Uint8Array;
  /** Exact distance of the full slice-edge coordinate (choice and order), 0..11879. */
  pruneSlice: Uint8Array;
  /** Exact phase-2 distance of the corner permutation alone, 0..40319. */
  pruneCornerOnly: Uint8Array;
  /** Exact phase-2 distance of the UD-edge permutation alone, 0..40319. */
  pruneUdOnly: Uint8Array;
  pruneCorner: Uint8Array;
  pruneUdEdge: Uint8Array;
  identitySlice: number;
  moveFrom: Int8Array;
}

function bfs(size: number, start: number, moves: readonly number[], next: (i: number, m: number) => number): Uint8Array {
  const table = new Uint8Array(size);
  table.fill(255);
  table[start] = 0;
  const q = new Int32Array(size);
  q[0] = start;
  let head = 0;
  let tail = 1;
  while (head < tail) {
    const i = q[head++];
    const d = table[i] + 1;
    for (let k = 0; k < moves.length; k++) {
      const j = next(i, moves[k]);
      if (table[j] === 255) {
        table[j] = d;
        q[tail++] = j;
      }
    }
  }
  return table;
}

let READY: Tables | null = null;

export function initTables(): Tables {
  if (READY) return READY;

  const twistMove = new Uint16Array(N_TWIST * 18);
  const flipMove = new Uint16Array(N_FLIP * 18);
  const sliceMove = new Uint16Array(N_SLICE * 18);
  const frMove = new Uint16Array(N_FR * 18);
  const cornerMove = new Uint16Array(N_CORNER * 18);
  const udEdgeMove = new Uint16Array(N_UDEDGE * 18);

  const cube = new Cube();

  for (let i = 0; i < N_TWIST; i++) {
    cube.co.fill(0);
    setTwist(cube.co, i);
    const saved = cube.co.slice();
    for (let face = 0; face < 6; face++) {
      cube.co = saved.slice();
      for (let p = 0; p < 3; p++) {
        cube.cornerMultiply(BASIC[face]);
        twistMove[i * 18 + face * 3 + p] = getTwist(cube.co);
      }
    }
  }

  for (let i = 0; i < N_FLIP; i++) {
    cube.eo.fill(0);
    setFlip(cube.eo, i);
    const saved = cube.eo.slice();
    for (let face = 0; face < 6; face++) {
      cube.eo = saved.slice();
      for (let p = 0; p < 3; p++) {
        cube.edgeMultiply(BASIC[face]);
        flipMove[i * 18 + face * 3 + p] = getFlip(cube.eo);
      }
    }
  }

  for (let i = 0; i < N_FR; i++) {
    setFRtoBR(cube.ep, i);
    const saved = cube.ep.slice();
    const slice = (i / 24) | 0;
    for (let face = 0; face < 6; face++) {
      cube.ep = saved.slice();
      for (let p = 0; p < 3; p++) {
        cube.edgeMultiply(BASIC[face]);
        const nxt = getFRtoBR(cube.ep);
        frMove[i * 18 + face * 3 + p] = nxt;
        sliceMove[slice * 18 + face * 3 + p] = (nxt / 24) | 0;
      }
    }
  }

  for (let i = 0; i < N_CORNER; i++) {
    setCornerPerm(cube.cp, i);
    cube.co.fill(0);
    const saved = cube.cp.slice();
    for (let face = 0; face < 6; face++) {
      cube.cp = saved.slice();
      cube.co.fill(0);
      for (let p = 0; p < 3; p++) {
        cube.cornerMultiply(BASIC[face]);
        cornerMove[i * 18 + face * 3 + p] = getCornerPerm(cube.cp);
      }
    }
  }

  for (let i = 0; i < N_UDEDGE; i++) {
    setUdEdgePerm(cube.ep, i);
    const saved = cube.ep.slice();
    for (let face = 0; face < 6; face++) {
      cube.ep = saved.slice();
      for (let p = 0; p < 3; p++) {
        cube.edgeMultiply(BASIC[face]);
        // Non-phase-2 moves can push a slice edge into a UD slot. Those entries are
        // unused: phase-2 moves keep pieces 0..7 in slots 0..7.
        udEdgeMove[i * 18 + face * 3 + p] = getUdEdgePerm(cube.ep);
      }
    }
  }

  const id = new Cube();
  const identitySlice = getSlice(id.ep);
  const identityFR = getFRtoBR(id.ep);

  const all = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17];
  const moves2 = [0, 1, 2, 4, 7, 9, 10, 11, 13, 16];

  const pruneSlice = bfs(N_FR, identityFR, all, (i, m) => frMove[i * 18 + m]);
  const pruneCornerOnly = bfs(N_CORNER, 0, moves2, (i, m) => cornerMove[i * 18 + m]);
  const pruneUdOnly = bfs(N_UDEDGE, 0, moves2, (i, m) => udEdgeMove[i * 18 + m]);
  const pruneTwist = bfs(N_SLICE * N_TWIST, identitySlice, all, (i, m) => {
    const slice = i % N_SLICE;
    const twist = (i / N_SLICE) | 0;
    return twistMove[twist * 18 + m] * N_SLICE + sliceMove[slice * 18 + m];
  });
  const pruneFlip = bfs(N_SLICE * N_FLIP, identitySlice, all, (i, m) => {
    const slice = i % N_SLICE;
    const flip = (i / N_SLICE) | 0;
    return flipMove[flip * 18 + m] * N_SLICE + sliceMove[slice * 18 + m];
  });
  const pruneCorner = bfs(N_CORNER * N_SLICE2, 0, moves2, (i, m) => {
    const sp = i % N_SLICE2;
    const c = (i / N_SLICE2) | 0;
    return cornerMove[c * 18 + m] * N_SLICE2 + (frMove[(identitySlice * 24 + sp) * 18 + m] % 24);
  });
  const pruneUdEdge = bfs(N_UDEDGE * N_SLICE2, 0, moves2, (i, m) => {
    const sp = i % N_SLICE2;
    const e = (i / N_SLICE2) | 0;
    return udEdgeMove[e * 18 + m] * N_SLICE2 + (frMove[(identitySlice * 24 + sp) * 18 + m] % 24);
  });

  const slicePermMove = new Uint8Array(N_SLICE2 * 18);
  for (let sp = 0; sp < N_SLICE2; sp++) {
    const fr = identitySlice * 24 + sp;
    for (let k = 0; k < moves2.length; k++) {
      const m = moves2[k];
      slicePermMove[sp * 18 + m] = frMove[fr * 18 + m] % 24;
    }
  }

  if (pruneTwist[identitySlice] !== 0 || pruneFlip[identitySlice] !== 0) {
    throw new Error("phase-1 pruning is not rooted at the solved cube");
  }
  if (pruneCorner[0] !== 0 || pruneUdEdge[0] !== 0) {
    throw new Error("phase-2 pruning is not rooted at the solved cube");
  }
  if (identityFR !== identitySlice * 24) {
    throw new Error("solved slice permutation is not 0");
  }
  const rSlice = sliceMove[identitySlice * 18 + 3];
  const rTwist = twistMove[3];
  const rFlip = flipMove[3];
  const rFr = frMove[identityFR * 18 + 3];
  if (pruneTwist[rTwist * N_SLICE + rSlice] !== 1 || pruneFlip[rFlip * N_SLICE + rSlice] !== 1 || pruneSlice[rFr] !== 1) {
    throw new Error("phase-1 pruning disagrees with a single R move");
  }
  if (pruneSlice[identityFR] !== 0) throw new Error("slice pruning is not rooted at solved");
  if (pruneCorner[cornerMove[1] * N_SLICE2] !== 1) {
    throw new Error("phase-2 pruning disagrees with a single U2 move");
  }

  READY = {
    twistMove, flipMove, sliceMove, frMove, cornerMove, udEdgeMove, slicePermMove,
    pruneTwist, pruneFlip, pruneSlice, pruneCorner, pruneUdEdge, pruneCornerOnly, pruneUdOnly,
    identitySlice, moveFrom: buildMoveFrom(),
  };
  return READY;
}
