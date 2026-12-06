// Cubie model for a 3x3x3, matching the contest facelet order and face turns.
// Faces U R F D L B. A move number is face * 3 + power (0 quarter, 1 half, 2 inverse).
// Multiplication is "this cube, then m". perm[i] is the piece in slot i.
// After m, slot i holds the piece that was in slot m.perm[i].

export const FACES = "URFDLB";

const URF = 0, UFL = 1, ULB = 2, UBR = 3, DFR = 4, DLF = 5, DBL = 6, DRB = 7;
const UR = 0, UF = 1, UL = 2, UB = 3, DR = 4, DF = 5, DL = 6, DB = 7, FR = 8, FL = 9, BL = 10, BR = 11;

const f = (face: string, n: number) => 9 * FACES.indexOf(face) + n - 1;

export const CORNER_FACELET = [
  [f("U", 9), f("R", 1), f("F", 3)], [f("U", 7), f("F", 1), f("L", 3)],
  [f("U", 1), f("L", 1), f("B", 3)], [f("U", 3), f("B", 1), f("R", 3)],
  [f("D", 3), f("F", 9), f("R", 7)], [f("D", 1), f("L", 9), f("F", 7)],
  [f("D", 7), f("B", 9), f("L", 7)], [f("D", 9), f("R", 9), f("B", 7)],
];
export const EDGE_FACELET = [
  [f("U", 6), f("R", 2)], [f("U", 8), f("F", 2)], [f("U", 4), f("L", 2)], [f("U", 2), f("B", 2)],
  [f("D", 6), f("R", 8)], [f("D", 2), f("F", 8)], [f("D", 4), f("L", 8)], [f("D", 8), f("B", 8)],
  [f("F", 6), f("R", 4)], [f("F", 4), f("L", 6)], [f("B", 6), f("L", 4)], [f("B", 4), f("R", 6)],
];
const CORNER_COLOR = ["URF", "UFL", "ULB", "UBR", "DFR", "DLF", "DBL", "DRB"];
const EDGE_COLOR = ["UR", "UF", "UL", "UB", "DR", "DF", "DL", "DB", "FR", "FL", "BL", "BR"];

export interface CubieMove {
  cp: number[];
  co: number[];
  ep: number[];
  eo: number[];
}

/** Six clockwise face turns, in face order U R F D L B. */
export const BASIC: readonly CubieMove[] = [
  { cp: [UBR, URF, UFL, ULB, DFR, DLF, DBL, DRB], co: [0, 0, 0, 0, 0, 0, 0, 0], ep: [UB, UR, UF, UL, DR, DF, DL, DB, FR, FL, BL, BR], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [DFR, UFL, ULB, URF, DRB, DLF, DBL, UBR], co: [2, 0, 0, 1, 1, 0, 0, 2], ep: [FR, UF, UL, UB, BR, DF, DL, DB, DR, FL, BL, UR], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [UFL, DLF, ULB, UBR, URF, DFR, DBL, DRB], co: [1, 2, 0, 0, 2, 1, 0, 0], ep: [UR, FL, UL, UB, DR, FR, DL, DB, UF, DF, BL, BR], eo: [0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0] },
  { cp: [URF, UFL, ULB, UBR, DLF, DBL, DRB, DFR], co: [0, 0, 0, 0, 0, 0, 0, 0], ep: [UR, UF, UL, UB, DF, DL, DB, DR, FR, FL, BL, BR], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [URF, ULB, DBL, UBR, DFR, UFL, DLF, DRB], co: [0, 1, 2, 0, 0, 2, 1, 0], ep: [UR, UF, BL, UB, DR, DF, FL, DB, FR, UL, DL, BR], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [URF, UFL, UBR, DRB, DFR, DLF, ULB, DBL], co: [0, 0, 1, 2, 0, 0, 2, 1], ep: [UR, UF, UL, BR, DR, DF, DL, BL, FR, FL, UB, DB], eo: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1] },
];

export class Cube {
  cp: number[];
  co: number[];
  ep: number[];
  eo: number[];

  constructor(o?: Cube | CubieMove) {
    this.cp = o ? o.cp.slice() : [0, 1, 2, 3, 4, 5, 6, 7];
    this.co = o ? o.co.slice() : [0, 0, 0, 0, 0, 0, 0, 0];
    this.ep = o ? o.ep.slice() : [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
    this.eo = o ? o.eo.slice() : [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  }

  clone(): Cube {
    return new Cube(this);
  }

  cornerMultiply(m: CubieMove | Cube): this {
    const cp = new Array<number>(8);
    const co = new Array<number>(8);
    for (let to = 0; to < 8; to++) {
      const from = m.cp[to];
      cp[to] = this.cp[from];
      const ori = this.co[from] + m.co[to];
      co[to] = ori >= 3 ? ori - 3 : ori;
    }
    this.cp = cp;
    this.co = co;
    return this;
  }

  edgeMultiply(m: CubieMove | Cube): this {
    const ep = new Array<number>(12);
    const eo = new Array<number>(12);
    for (let to = 0; to < 12; to++) {
      const from = m.ep[to];
      ep[to] = this.ep[from];
      eo[to] = (this.eo[from] + m.eo[to]) & 1;
    }
    this.ep = ep;
    this.eo = eo;
    return this;
  }

  multiply(m: CubieMove | Cube): this {
    return this.cornerMultiply(m).edgeMultiply(m);
  }

  /** Inverse of this cube: applying this, then the inverse, is solved. */
  inverse(): Cube {
    const c = new Cube();
    for (let i = 0; i < 8; i++) {
      c.cp[this.cp[i]] = i;
      c.co[this.cp[i]] = (3 - this.co[i]) % 3;
    }
    for (let i = 0; i < 12; i++) {
      c.ep[this.ep[i]] = i;
      c.eo[this.ep[i]] = this.eo[i];
    }
    return c;
  }

  turn(m: number): this {
    const face = BASIC[(m / 3) | 0];
    const power = m % 3;
    for (let k = 0; k <= power; k++) this.cornerMultiply(face).edgeMultiply(face);
    return this;
  }

  apply(moves: readonly number[]): this {
    for (const m of moves) this.turn(m);
    return this;
  }

  isSolved(): boolean {
    for (let i = 0; i < 8; i++) if (this.cp[i] !== i || this.co[i] !== 0) return false;
    for (let i = 0; i < 12; i++) if (this.ep[i] !== i || this.eo[i] !== 0) return false;
    return true;
  }

  toFacelets(): string {
    const out = new Array<string>(54);
    for (let i = 0; i < 6; i++) out[9 * i + 4] = FACES[i];
    for (let i = 0; i < 8; i++) {
      for (let n = 0; n < 3; n++) out[CORNER_FACELET[i][(n + this.co[i]) % 3]] = CORNER_COLOR[this.cp[i]][n];
    }
    for (let i = 0; i < 12; i++) {
      for (let n = 0; n < 2; n++) out[EDGE_FACELET[i][(n + this.eo[i]) % 2]] = EDGE_COLOR[this.ep[i]][n];
    }
    return out.join("");
  }

  static fromFacelets(s: string): Cube | null {
    if (!/^[URFDLB]{54}$/.test(s)) return null;
    for (let i = 0; i < 6; i++) if (s[9 * i + 4] !== FACES[i]) return null;
    const c = new Cube();
    const seenC = new Array<boolean>(8).fill(false);
    for (let i = 0; i < 8; i++) {
      let ori = 0;
      while (ori < 3 && s[CORNER_FACELET[i][ori]] !== "U" && s[CORNER_FACELET[i][ori]] !== "D") ori++;
      if (ori === 3) return null;
      const col1 = s[CORNER_FACELET[i][(ori + 1) % 3]];
      const col2 = s[CORNER_FACELET[i][(ori + 2) % 3]];
      let j = -1;
      for (let k = 0; k < 8; k++) {
        if (CORNER_COLOR[k][0] === s[CORNER_FACELET[i][ori]] && CORNER_COLOR[k][1] === col1 && CORNER_COLOR[k][2] === col2) {
          j = k;
          break;
        }
      }
      if (j < 0 || seenC[j]) return null;
      seenC[j] = true;
      c.cp[i] = j;
      c.co[i] = ori;
    }
    const seenE = new Array<boolean>(12).fill(false);
    for (let i = 0; i < 12; i++) {
      const a = s[EDGE_FACELET[i][0]];
      const b = s[EDGE_FACELET[i][1]];
      let j = -1;
      let o = 0;
      for (let k = 0; k < 12; k++) {
        if (EDGE_COLOR[k][0] === a && EDGE_COLOR[k][1] === b) { j = k; o = 0; break; }
        if (EDGE_COLOR[k][0] === b && EDGE_COLOR[k][1] === a) { j = k; o = 1; }
      }
      if (j < 0 || seenE[j]) return null;
      seenE[j] = true;
      c.ep[i] = j;
      c.eo[i] = o;
    }
    if (c.toFacelets() !== s) return null;
    return c;
  }
}

export const MOVE_NAME = (m: number) => FACES[(m / 3) | 0] + ["", "2", "'"][m % 3];

export function parseMoves(text: string): number[] | null {
  const out: number[] = [];
  for (const tok of text.split(/\s+/)) {
    if (tok === "") continue;
    const m = /^([URFDLB])([2']?)$/.exec(tok);
    if (m === null) return null;
    out.push(FACES.indexOf(m[1]) * 3 + (m[2] === "" ? 0 : m[2] === "2" ? 1 : 2));
  }
  return out;
}

/** Inverse of a move number: quarter becomes inverse quarter, half stays half. */
export function invertMove(m: number): number {
  const p = m % 3;
  return m - p + (p === 1 ? 1 : 2 - p);
}
