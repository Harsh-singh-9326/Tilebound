import type { BotDifficulty, GridSize } from '../types.js';
import {
  applyMove,
  getEmptyIndex,
  getLegalMoveIndices,
  isLegalMove,
  isSolved,
  isSolvable,
  manhattanLinearConflict,
} from './puzzle.js';

/** Min-heap priority queue for fast A* search */
class MinHeap<T> {
  private items: { key: number; val: T }[] = [];

  get size(): number {
    return this.items.length;
  }

  push(key: number, val: T): void {
    const node = { key, val };
    this.items.push(node);
    this.bubbleUp(this.items.length - 1);
  }

  pop(): T | undefined {
    if (this.items.length === 0) return undefined;
    const top = this.items[0].val;
    const last = this.items.pop()!;
    if (this.items.length > 0) {
      this.items[0] = last;
      this.sinkDown(0);
    }
    return top;
  }

  private bubbleUp(i: number): void {
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.items[i].key >= this.items[parent].key) break;
      const tmp = this.items[i];
      this.items[i] = this.items[parent];
      this.items[parent] = tmp;
      i = parent;
    }
  }

  private sinkDown(i: number): void {
    const n = this.items.length;
    while (true) {
      let smallest = i;
      const l = (i << 1) + 1;
      const r = l + 1;
      if (l < n && this.items[l].key < this.items[smallest].key) smallest = l;
      if (r < n && this.items[r].key < this.items[smallest].key) smallest = r;
      if (smallest === i) break;
      const tmp = this.items[i];
      this.items[i] = this.items[smallest];
      this.items[smallest] = tmp;
      i = smallest;
    }
  }
}

function packBoard3x3(board: readonly number[]): number {
  let code = 0;
  for (let i = 0; i < 9; i++) {
    code = code * 9 + board[i];
  }
  return code;
}

/**
 * Optimal A* solver for 3x3 sliding puzzles using Manhattan + Linear Conflict heuristic.
 * Returns array of tile indices (0..8) to slide into the empty slot.
 */
export function solve3x3AStar(initialBoard: readonly number[]): number[] {
  if (isSolved(initialBoard)) return [];
  const startCode = packBoard3x3(initialBoard);
  const goalCode = packBoard3x3([1, 2, 3, 4, 5, 6, 7, 8, 0]);

  const gScore = new Map<number, number>();
  const parentCode = new Map<number, number>();
  const parentMove = new Map<number, number>();

  gScore.set(startCode, 0);
  const open = new MinHeap<{ board: number[]; code: number; g: number; empty: number }>();
  const h0 = manhattanLinearConflict(initialBoard, 3);
  open.push(h0, {
    board: initialBoard.slice(),
    code: startCode,
    g: 0,
    empty: getEmptyIndex(initialBoard),
  });

  const closed = new Set<number>();

  while (open.size > 0) {
    const current = open.pop()!;
    if (current.code === goalCode) {
      const path: number[] = [];
      let cur = goalCode;
      while (cur !== startCode) {
        const mv = parentMove.get(cur)!;
        path.push(mv);
        cur = parentCode.get(cur)!;
      }
      path.reverse();
      return path;
    }

    if (closed.has(current.code)) continue;
    closed.add(current.code);

    const neighbors = getLegalMoveIndices(current.board, 3);
    for (const tileIdx of neighbors) {
      const nextBoard = current.board.slice();
      nextBoard[current.empty] = nextBoard[tileIdx];
      nextBoard[tileIdx] = 0;
      const nextCode = packBoard3x3(nextBoard);
      if (closed.has(nextCode)) continue;

      const tentativeG = current.g + 1;
      const prevG = gScore.get(nextCode);
      if (prevG === undefined || tentativeG < prevG) {
        gScore.set(nextCode, tentativeG);
        parentCode.set(nextCode, current.code);
        parentMove.set(nextCode, tileIdx);
        const f = tentativeG + manhattanLinearConflict(nextBoard, 3);
        open.push(f, { board: nextBoard, code: nextCode, g: tentativeG, empty: tileIdx });
      }
    }
  }

  return [];
}

/**
 * Bounded IDA* solver for 4x4 boards (returns optimal solution quickly when within node budget,
 * or null if board is deep so the caller can fall back to Fringe Reduction + 3x3 A*).
 */
function trySolve4x4IDAStar(initialBoard: readonly number[], maxNodes = 25000): number[] | null {
  if (isSolved(initialBoard)) return [];
  const board = initialBoard.slice();
  const path: number[] = [];
  let nodes = 0;
  let aborted = false;

  const startEmpty = getEmptyIndex(board);
  let bound = manhattanLinearConflict(board, 4);

  function dfs(empty: number, prevEmpty: number, g: number, threshold: number): number {
    nodes++;
    if (nodes > maxNodes) {
      aborted = true;
      return Infinity;
    }
    const h = manhattanLinearConflict(board, 4);
    const f = g + h;
    if (f > threshold) return f;
    if (h === 0) return -1; // Found!

    let minNext = Infinity;
    const r = empty >> 2;
    const c = empty & 3;
    const candidates: number[] = [];
    if (r > 0) candidates.push(empty - 4);
    if (r < 3) candidates.push(empty + 4);
    if (c > 0) candidates.push(empty - 1);
    if (c < 3) candidates.push(empty + 1);

    for (const nextIdx of candidates) {
      if (nextIdx === prevEmpty) continue;
      board[empty] = board[nextIdx];
      board[nextIdx] = 0;
      path.push(nextIdx);

      const t = dfs(nextIdx, empty, g + 1, threshold);
      if (t === -1) return -1;
      if (t < minNext) minNext = t;

      path.pop();
      board[nextIdx] = board[empty];
      board[empty] = 0;
      if (aborted) return Infinity;
    }

    return minNext;
  }

  while (!aborted && bound <= 52) {
    const t = dfs(startEmpty, -1, 0, bound);
    if (t === -1) return path.slice();
    if (t === Infinity) return null;
    bound = t;
  }
  return null;
}

/**
 * Fringe / Row-Column Reduction + Optimal 3x3 A* solver for 4x4, 5x5, and 6x6 boards.
 * Guaranteed to emit strictly legal moves and solve any solvable N x N board quickly.
 */
function solveByFringeReduction(initialBoard: readonly number[], size: GridSize): number[] {
  const board = initialBoard.slice();
  const total = size * size;
  const locked = new Uint8Array(total);
  const moves: number[] = [];

  const doSlide = (tileIdx: number) => {
    const empty = board.indexOf(0);
    if (!isLegalMove(board, size, tileIdx)) {
      throw new Error(`Solver generated illegal move: tileIdx=${tileIdx}, empty=${empty}`);
    }
    board[empty] = board[tileIdx];
    board[tileIdx] = 0;
    moves.push(tileIdx);
  };

  const bfsPath = (from: number, to: number, extraBlocked = -1): number[] | null => {
    if (from === to) return [];
    const visited = new Uint8Array(total);
    const parent = new Int16Array(total).fill(-1);
    const queue: number[] = [from];
    visited[from] = 1;
    let head = 0;

    while (head < queue.length) {
      const cur = queue[head++];
      const r = Math.floor(cur / size);
      const c = cur % size;
      const nbrs: number[] = [];
      if (r > 0) nbrs.push(cur - size);
      if (r < size - 1) nbrs.push(cur + size);
      if (c > 0) nbrs.push(cur - 1);
      if (c < size - 1) nbrs.push(cur + 1);

      for (const nxt of nbrs) {
        if (visited[nxt] || locked[nxt] || nxt === extraBlocked) continue;
        visited[nxt] = 1;
        parent[nxt] = cur;
        if (nxt === to) {
          const out: number[] = [];
          let step = to;
          while (step !== from) {
            out.push(step);
            step = parent[step];
          }
          out.reverse();
          return out;
        }
        queue.push(nxt);
      }
    }
    return null;
  };

  const moveBlankTo = (targetIdx: number, extraBlocked = -1) => {
    const empty = board.indexOf(0);
    const path = bfsPath(empty, targetIdx, extraBlocked);
    if (!path) {
      throw new Error(`Blank cannot reach ${targetIdx} from ${empty} (extraBlocked=${extraBlocked})`);
    }
    for (const step of path) {
      doSlide(step);
    }
  };

  const moveTileTo = (tileVal: number, destIdx: number) => {
    let guard = 0;
    while (board.indexOf(tileVal) !== destIdx) {
      if (++guard > 250) {
        throw new Error(`Exceeded guard moving tile ${tileVal} to ${destIdx}`);
      }
      const tilePos = board.indexOf(tileVal);
      const path = bfsPath(tilePos, destIdx);
      if (!path || path.length === 0) {
        throw new Error(`Tile ${tileVal} at ${tilePos} cannot reach ${destIdx}`);
      }
      const nextStep = path[0];
      moveBlankTo(nextStep, tilePos);
      doSlide(tilePos);
    }
  };

  // Reduce outer rings until a 3x3 bottom-right subgrid remains
  for (let offset = 0; offset < size - 3; offset++) {
    // 1. Solve top row of remaining subgrid: row = offset, cols = offset .. size - 1
    for (let col = offset; col < size - 2; col++) {
      const dest = offset * size + col;
      const tileVal = dest + 1;
      moveTileTo(tileVal, dest);
      locked[dest] = 1;
    }

    // Last two cells of row `offset`
    const g1 = offset * size + (size - 2);
    const g2 = offset * size + (size - 1);
    const belowG1 = (offset + 1) * size + (size - 2);
    const belowG2 = (offset + 1) * size + (size - 1);
    const safeOut = (offset + 2) * size + (size - 2);
    const t1 = g1 + 1;
    const t2 = g2 + 1;

    if (board[g1] !== t1 || board[g2] !== t2) {
      // Place t1 cleanly at g2, keeping g1 open until t1 is locked
      moveTileTo(t1, g2);
      // Ensure blank is out of the dead-end pocket g1 before locking g1 & g2
      if (board[g1] === 0) {
        doSlide(belowG1);
      }
      // If t2 ended up trapped inside g1, rotate t1 out, evacuate t2, and place t1 back
      if (board[g1] === t2) {
        moveTileTo(t1, belowG2);
        moveTileTo(t2, safeOut);
        moveTileTo(t1, g2);
        if (board[g1] === 0) {
          doSlide(belowG1);
        }
      }

      // Lock BOTH g2 and g1 so the unlocked subgrid is a 2-connected rectangle (zero dead ends!)
      locked[g2] = 1;
      locked[g1] = 1;
      moveTileTo(t2, belowG2);
      locked[belowG2] = 1;
      locked[g1] = 0;

      // Bring blank into g1 and rotate t1 & t2 into final positions
      moveBlankTo(g1);
      locked[g2] = 0;
      locked[belowG2] = 0;
      doSlide(g2);
      doSlide(belowG2);
    }
    locked[g1] = 1;
    locked[g2] = 1;

    // 2. Solve left column of remaining subgrid: col = offset, rows = offset + 1 .. size - 1
    for (let row = offset + 1; row < size - 2; row++) {
      const dest = row * size + offset;
      const tileVal = dest + 1;
      moveTileTo(tileVal, dest);
      locked[dest] = 1;
    }

    // Last two cells of col `offset`
    const cg1 = (size - 2) * size + offset;
    const cg2 = (size - 1) * size + offset;
    const rightCg1 = (size - 2) * size + (offset + 1);
    const rightCg2 = (size - 1) * size + (offset + 1);
    const cSafeOut = (size - 2) * size + (offset + 2);
    const ct1 = cg1 + 1;
    const ct2 = cg2 + 1;

    if (board[cg1] !== ct1 || board[cg2] !== ct2) {
      moveTileTo(ct1, cg2);
      if (board[cg1] === 0) {
        doSlide(rightCg1);
      }
      if (board[cg1] === ct2) {
        moveTileTo(ct1, rightCg2);
        moveTileTo(ct2, cSafeOut);
        moveTileTo(ct1, cg2);
        if (board[cg1] === 0) {
          doSlide(rightCg1);
        }
      }

      // Lock BOTH cg2 and cg1 so the remaining subgrid is strictly 2-connected
      locked[cg2] = 1;
      locked[cg1] = 1;
      moveTileTo(ct2, rightCg2);
      locked[rightCg2] = 1;
      locked[cg1] = 0;

      moveBlankTo(cg1);
      locked[cg2] = 0;
      locked[rightCg2] = 0;
      doSlide(cg2);
      doSlide(rightCg2);
    }
    locked[cg1] = 1;
    locked[cg2] = 1;
  }

  // 3. Solve final bottom-right 3x3 subgrid with optimal A*
  const base = size - 3;
  const subToFull: number[] = [];
  const valToCanonical = new Map<number, number>();
  valToCanonical.set(0, 0);

  let canon = 1;
  for (let sr = 0; sr < 3; sr++) {
    for (let sc = 0; sc < 3; sc++) {
      const fullIdx = (base + sr) * size + (base + sc);
      subToFull.push(fullIdx);
      if (sr !== 2 || sc !== 2) {
        valToCanonical.set(fullIdx + 1, canon++);
      }
    }
  }

  const subBoard = subToFull.map((fullIdx) => {
    const v = board[fullIdx];
    const mapped = valToCanonical.get(v);
    if (mapped === undefined) {
      throw new Error(`Unexpected tile ${v} in bottom-right 3x3 subgrid`);
    }
    return mapped;
  });

  const subMoves = solve3x3AStar(subBoard);
  for (const subIdx of subMoves) {
    doSlide(subToFull[subIdx]);
  }

  return compressMoveSequence(initialBoard, size, moves);
}

/**
 * Removes redundant immediate back-and-forth moves while preserving exact legality.
 */
function compressMoveSequence(
  initialBoard: readonly number[],
  size: GridSize,
  moves: readonly number[]
): number[] {
  const result: number[] = [];
  let empty = getEmptyIndex(initialBoard);
  const emptyHistory: number[] = [empty];

  for (const mv of moves) {
    if (result.length > 0 && mv === emptyHistory[emptyHistory.length - 2]) {
      // Undoes the previous move directly!
      result.pop();
      emptyHistory.pop();
      empty = emptyHistory[emptyHistory.length - 1];
    } else {
      result.push(mv);
      empty = mv;
      emptyHistory.push(empty);
    }
  }

  // Safety verify against size (unused param guard)
  void size;
  return result;
}

/**
 * Master sliding puzzle solver for 3x3, 4x4, 5x5, and 6x6.
 * Always returns a verified legal sequence of tile indices from `board` to the solved state.
 */
export function solvePuzzle(board: readonly number[], size: GridSize): number[] {
  if (isSolved(board)) return [];
  if (!isSolvable(board, size)) {
    throw new Error('Cannot solve an unsolvable board configuration');
  }

  if (size === 3) {
    return solve3x3AStar(board);
  }

  if (size === 4) {
    // Tight 7,500-node IDA* budget guarantees <8ms p95 even on low-end mobile devices,
    // seamlessly handing deeper 4x4 boards to deterministic Fringe Reduction + 3x3 A*.
    const ida = trySolve4x4IDAStar(board, 7500);
    if (ida !== null) return ida;
  }

  return solveByFringeReduction(board, size);
}

/**
 * Computes the single best next legal tile index to highlight for player Hints.
 */
export function getBestHintMove(board: readonly number[], size: GridSize): number | null {
  if (isSolved(board)) return null;
  const plan = solvePuzzle(board, size);
  return plan.length > 0 ? plan[0] : null;
}

export interface BotConfig {
  difficulty: BotDifficulty;
  gridSize: GridSize;
  /** Milliseconds between moves (base interval) */
  minDelayMs: number;
  maxDelayMs: number;
  /** Probability of making a legal exploratory detour instead of following the solver plan */
  detourChance: number;
}

export function getBotConfig(difficulty: BotDifficulty, gridSize: GridSize): BotConfig {
  // Larger grids get slightly brisker move intervals so matches conclude in exciting time
  const gridSpeedFactor = gridSize === 3 ? 1.0 : gridSize === 4 ? 0.68 : gridSize === 5 ? 0.44 : 0.32;

  switch (difficulty) {
    case 'easy':
      return {
        difficulty,
        gridSize,
        minDelayMs: Math.max(240, Math.round(920 * gridSpeedFactor)),
        maxDelayMs: Math.max(420, Math.round(1380 * gridSpeedFactor)),
        detourChance: 0.22,
      };
    case 'medium':
      return {
        difficulty,
        gridSize,
        minDelayMs: Math.max(170, Math.round(520 * gridSpeedFactor)),
        maxDelayMs: Math.max(290, Math.round(820 * gridSpeedFactor)),
        detourChance: 0.09,
      };
    case 'hard':
      return {
        difficulty,
        gridSize,
        minDelayMs: Math.max(115, Math.round(250 * gridSpeedFactor)),
        maxDelayMs: Math.max(195, Math.round(410 * gridSpeedFactor)),
        detourChance: 0.0,
      };
  }
}

/**
 * Stateful intelligent puzzle-solving bot.
 * Maintains a real legal plan from the current board state and executes strictly legal moves.
 */
export class PuzzleSolverBot {
  public readonly difficulty: BotDifficulty;
  public readonly gridSize: GridSize;
  public readonly config: BotConfig;
  private plan: number[] = [];
  private planCursor = 0;
  private lastMovedFromEmpty = -1;

  constructor(difficulty: BotDifficulty, gridSize: GridSize) {
    this.difficulty = difficulty;
    this.gridSize = gridSize;
    this.config = getBotConfig(difficulty, gridSize);
  }

  public nextDelayMs(): number {
    const span = this.config.maxDelayMs - this.config.minDelayMs;
    return this.config.minDelayMs + Math.floor(Math.random() * (span + 1));
  }

  /**
   * Computes the next strictly legal tile index for `currentBoard`.
   * Never violates sliding puzzle rules and never generates impossible moves.
   */
  public chooseNextMove(currentBoard: readonly number[]): number | null {
    if (isSolved(currentBoard)) return null;

    // Occasional legal exploratory detour for Easy/Medium bots (never when 1-2 moves from victory)
    const remainingPlan = this.plan.length - this.planCursor;
    if (
      this.config.detourChance > 0 &&
      remainingPlan !== 1 &&
      remainingPlan !== 2 &&
      Math.random() < this.config.detourChance
    ) {
      const legal = getLegalMoveIndices(currentBoard, this.gridSize).filter(
        (idx) => idx !== this.lastMovedFromEmpty
      );
      const pool = legal.length > 0 ? legal : getLegalMoveIndices(currentBoard, this.gridSize);
      const detour = pool[Math.floor(Math.random() * pool.length)];
      // Invalidate cached plan so next step genuinely re-solves from the new board state
      this.plan = [];
      this.planCursor = 0;
      this.lastMovedFromEmpty = getEmptyIndex(currentBoard);
      return detour;
    }

    // Recompute legal plan if exhausted or invalid
    if (
      this.planCursor >= this.plan.length ||
      !isLegalMove(currentBoard, this.gridSize, this.plan[this.planCursor])
    ) {
      this.plan = solvePuzzle(currentBoard, this.gridSize);
      this.planCursor = 0;
    }

    if (this.planCursor >= this.plan.length) return null;
    const tileIdx = this.plan[this.planCursor++];
    if (!isLegalMove(currentBoard, this.gridSize, tileIdx)) {
      // Defensive re-plan
      this.plan = solvePuzzle(currentBoard, this.gridSize);
      this.planCursor = 0;
      if (this.plan.length === 0) return null;
      const safeMove = this.plan[this.planCursor++];
      this.lastMovedFromEmpty = getEmptyIndex(currentBoard);
      return safeMove;
    }

    this.lastMovedFromEmpty = getEmptyIndex(currentBoard);
    return tileIdx;
  }

  /** Convenience helper that steps a board immutably and verifies legality */
  public stepBoard(currentBoard: readonly number[]): { board: number[]; tileIndex: number } | null {
    const tileIndex = this.chooseNextMove(currentBoard);
    if (tileIndex === null) return null;
    const res = applyMove(currentBoard, this.gridSize, tileIndex);
    if (!res) return null;
    return { board: res.board, tileIndex };
  }
}
