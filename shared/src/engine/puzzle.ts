import type { GridSize, MoveDirection } from '../types.js';

/** Mulberry32 deterministic PRNG */
export function createSeededRng(seed: number): () => number {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Create the solved board representation for an N x N sliding puzzle.
 * Values 1..(N*N - 1) occupy indices 0..(N*N - 2), and 0 (the empty slot) is at index N*N - 1.
 */
export function createSolvedBoard(size: GridSize): number[] {
  const total = size * size;
  const board = new Array<number>(total);
  for (let i = 0; i < total - 1; i++) {
    board[i] = i + 1;
  }
  board[total - 1] = 0;
  return board;
}

export function getEmptyIndex(board: readonly number[]): number {
  return board.indexOf(0);
}

export function isSolved(board: readonly number[]): boolean {
  const total = board.length;
  for (let i = 0; i < total - 1; i++) {
    if (board[i] !== i + 1) return false;
  }
  return board[total - 1] === 0;
}

/**
 * Returns the indices of tiles adjacent to the empty slot (legal tiles that can slide into 0).
 */
export function getLegalMoveIndices(board: readonly number[], size: GridSize): number[] {
  const empty = getEmptyIndex(board);
  if (empty < 0) return [];
  const row = Math.floor(empty / size);
  const col = empty % size;
  const moves: number[] = [];
  if (row > 0) moves.push(empty - size);
  if (row < size - 1) moves.push(empty + size);
  if (col > 0) moves.push(empty - 1);
  if (col < size - 1) moves.push(empty + 1);
  return moves;
}

export function isLegalMove(board: readonly number[], size: GridSize, tileIndex: number): boolean {
  if (tileIndex < 0 || tileIndex >= board.length) return false;
  const empty = getEmptyIndex(board);
  if (empty < 0 || tileIndex === empty) return false;
  const r1 = Math.floor(tileIndex / size);
  const c1 = tileIndex % size;
  const r2 = Math.floor(empty / size);
  const c2 = empty % size;
  return Math.abs(r1 - r2) + Math.abs(c1 - c2) === 1;
}

/**
 * Slides the tile at `tileIndex` into the adjacent empty slot.
 * Returns a new board array + moved tile value, or null if the move is illegal.
 */
export function applyMove(
  board: readonly number[],
  size: GridSize,
  tileIndex: number
): { board: number[]; movedTile: number; emptyIndex: number } | null {
  if (!isLegalMove(board, size, tileIndex)) return null;
  const empty = getEmptyIndex(board);
  const next = board.slice();
  const movedTile = next[tileIndex];
  next[empty] = movedTile;
  next[tileIndex] = 0;
  return { board: next, movedTile, emptyIndex: tileIndex };
}

/**
 * Keyboard movement helper:
 * Pressing 'up' slides the tile BELOW the empty slot UP into the empty slot, etc.
 */
export function getTileIndexForDirection(
  board: readonly number[],
  size: GridSize,
  direction: MoveDirection
): number | null {
  const empty = getEmptyIndex(board);
  if (empty < 0) return null;
  const row = Math.floor(empty / size);
  const col = empty % size;
  switch (direction) {
    case 'up':
      return row < size - 1 ? empty + size : null;
    case 'down':
      return row > 0 ? empty - size : null;
    case 'left':
      return col < size - 1 ? empty + 1 : null;
    case 'right':
      return col > 0 ? empty - 1 : null;
  }
}

export function applyDirectionMove(
  board: readonly number[],
  size: GridSize,
  direction: MoveDirection
): { board: number[]; movedTile: number; tileIndex: number } | null {
  const tileIndex = getTileIndexForDirection(board, size, direction);
  if (tileIndex === null) return null;
  const res = applyMove(board, size, tileIndex);
  if (!res) return null;
  return { board: res.board, movedTile: res.movedTile, tileIndex };
}

/**
 * Mathematical solvability verification for N x N sliding puzzles:
 * - Odd N: solvable iff inversion count is even.
 * - Even N: solvable iff (inversions + blankRowFromBottom_1indexed) is odd
 *   (equivalently, blank on odd row from bottom => even inversions; blank on even row from bottom => odd inversions).
 */
export function isSolvable(board: readonly number[], size: GridSize): boolean {
  const total = size * size;
  if (board.length !== total) return false;

  // Verify permutation contains every value 0..(total - 1) exactly once
  const seen = new Uint8Array(total);
  let emptyIndex = -1;
  for (let i = 0; i < total; i++) {
    const val = board[i];
    if (!Number.isInteger(val) || val < 0 || val >= total || seen[val]) return false;
    seen[val] = 1;
    if (val === 0) emptyIndex = i;
  }
  if (emptyIndex < 0) return false;

  let inversions = 0;
  for (let i = 0; i < total; i++) {
    const a = board[i];
    if (a === 0) continue;
    for (let j = i + 1; j < total; j++) {
      const b = board[j];
      if (b !== 0 && a > b) inversions++;
    }
  }

  if (size % 2 === 1) {
    return inversions % 2 === 0;
  } else {
    const emptyRowFromTop = Math.floor(emptyIndex / size);
    const emptyRowFromBottom = size - emptyRowFromTop; // 1-indexed from bottom
    return (inversions + emptyRowFromBottom) % 2 === 1;
  }
}

export function manhattanDistance(board: readonly number[], size: GridSize): number {
  let dist = 0;
  for (let i = 0; i < board.length; i++) {
    const val = board[i];
    if (val === 0) continue;
    const goal = val - 1;
    const r1 = Math.floor(i / size);
    const c1 = i % size;
    const r2 = Math.floor(goal / size);
    const c2 = goal % size;
    dist += Math.abs(r1 - r2) + Math.abs(c1 - c2);
  }
  return dist;
}

/**
 * Admissible Manhattan Distance + Linear Conflict heuristic.
 */
export function manhattanLinearConflict(board: readonly number[], size: GridSize): number {
  let h = manhattanDistance(board, size);

  // Row conflicts
  for (let r = 0; r < size; r++) {
    for (let c1 = 0; c1 < size; c1++) {
      const v1 = board[r * size + c1];
      if (v1 === 0) continue;
      const goalR1 = Math.floor((v1 - 1) / size);
      if (goalR1 !== r) continue;
      const goalC1 = (v1 - 1) % size;
      for (let c2 = c1 + 1; c2 < size; c2++) {
        const v2 = board[r * size + c2];
        if (v2 === 0) continue;
        const goalR2 = Math.floor((v2 - 1) / size);
        if (goalR2 !== r) continue;
        const goalC2 = (v2 - 1) % size;
        if (goalC1 > goalC2) h += 2;
      }
    }
  }

  // Column conflicts
  for (let c = 0; c < size; c++) {
    for (let r1 = 0; r1 < size; r1++) {
      const v1 = board[r1 * size + c];
      if (v1 === 0) continue;
      const goalC1 = (v1 - 1) % size;
      if (goalC1 !== c) continue;
      const goalR1 = Math.floor((v1 - 1) / size);
      for (let r2 = r1 + 1; r2 < size; r2++) {
        const v2 = board[r2 * size + c];
        if (v2 === 0) continue;
        const goalC2 = (v2 - 1) % size;
        if (goalC2 !== c) continue;
        const goalR2 = Math.floor((v2 - 1) / size);
        if (goalR1 > goalR2) h += 2;
      }
    }
  }

  return h;
}

export function countCorrectTiles(board: readonly number[]): number {
  let correct = 0;
  for (let i = 0; i < board.length - 1; i++) {
    if (board[i] === i + 1) correct++;
  }
  return correct;
}

export interface TileSliceMetrics {
  tileValue: number;
  goalIndex: number;
  goalRow: number;
  goalCol: number;
  bgSizePct: number;
  bgPosXPct: number;
  bgPosYPct: number;
}

/**
 * Computes exact CSS background-size and background-position slicing percentages
 * for a given tile value (1 .. N*N - 1) on an N x N sliding puzzle grid.
 */
export function getTileSliceMetrics(tileValue: number, size: GridSize): TileSliceMetrics {
  const goalIndex = tileValue === 0 ? size * size - 1 : tileValue - 1;
  const goalRow = Math.floor(goalIndex / size);
  const goalCol = goalIndex % size;
  const denom = Math.max(1, size - 1);
  return {
    tileValue,
    goalIndex,
    goalRow,
    goalCol,
    bgSizePct: size * 100,
    bgPosXPct: (goalCol / denom) * 100,
    bgPosYPct: (goalRow / denom) * 100,
  };
}

/**
 * Authoritative move-sequence replay verifier.
 * Prevents clients from forging puzzle completion by modifying frontend state:
 * verifies `startBoard` is a valid non-solved solvable configuration, replays every
 * move index strictly via `applyMove`, and confirms the resulting board is solved.
 */
export function verifyMoveSequence(
  startBoard: readonly number[],
  size: GridSize,
  moveIndices: readonly number[]
): { valid: boolean; reason?: string; finalBoard?: number[] } {
  if (!Array.isArray(startBoard) || startBoard.length !== size * size) {
    return { valid: false, reason: 'Invalid start board dimensions.' };
  }
  if (!isSolvable(startBoard, size)) {
    return { valid: false, reason: 'Start board is not a valid solvable configuration.' };
  }
  if (isSolved(startBoard)) {
    return { valid: false, reason: 'Start board cannot already be solved.' };
  }
  if (!Array.isArray(moveIndices) || moveIndices.length === 0 || moveIndices.length > 5000) {
    return { valid: false, reason: 'Invalid move sequence length.' };
  }

  let current = startBoard.slice();
  for (let i = 0; i < moveIndices.length; i++) {
    const idx = moveIndices[i];
    if (!Number.isInteger(idx) || idx < 0 || idx >= size * size) {
      return { valid: false, reason: `Out-of-bounds move index at step ${i}.` };
    }
    const res = applyMove(current, size, idx);
    if (!res) {
      return { valid: false, reason: `Illegal sliding move at step ${i}.` };
    }
    current = res.board;
  }

  if (!isSolved(current)) {
    return { valid: false, reason: 'Move sequence did not reach the solved board state.' };
  }
  return { valid: true, finalBoard: current };
}

/**
 * Generates a guaranteed-solvable scrambled puzzle by performing legal random moves
 * starting from the solved state.
 * - Never immediately reverses the previous move.
 * - Ensures the resulting board is not solved and meets a minimum Manhattan displacement.
 * - Verifies solvability before returning.
 */
export function generateScrambledBoard(
  size: GridSize,
  shuffleMoves: number,
  seed?: number
): { board: number[]; manhattan: number; appliedMoves: number } {
  const rng = seed !== undefined ? createSeededRng(seed) : Math.random;
  const minMoves = Math.max(8, shuffleMoves);
  const minManhattan = Math.max(
    4,
    Math.min(Math.floor(minMoves * 0.45), size * size * 2 - 4)
  );

  let bestBoard = createSolvedBoard(size);
  let bestManhattan = 0;
  let bestApplied = 0;

  for (let attempt = 0; attempt < 8; attempt++) {
    const board = createSolvedBoard(size);
    let empty = size * size - 1;
    let prevEmpty = -1;
    let steps = 0;

    // Extra moves on retry attempts if needed
    const targetSteps = minMoves + attempt * 6;
    while (steps < targetSteps) {
      const neighbors = getLegalMoveIndices(board, size).filter((idx) => idx !== prevEmpty);
      const pick = neighbors[Math.floor(rng() * neighbors.length)];
      prevEmpty = empty;
      board[empty] = board[pick];
      board[pick] = 0;
      empty = pick;
      steps++;
    }

    const m = manhattanDistance(board, size);
    if (!isSolved(board) && m > bestManhattan) {
      bestBoard = board;
      bestManhattan = m;
      bestApplied = steps;
    }
    if (!isSolved(board) && m >= minManhattan) {
      break;
    }
  }

  if (!isSolvable(bestBoard, size)) {
    throw new Error('Generated board failed solvability invariant');
  }

  return { board: bestBoard, manhattan: bestManhattan, appliedMoves: bestApplied };
}
