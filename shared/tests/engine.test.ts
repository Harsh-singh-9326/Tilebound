import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyDirectionMove,
  applyMove,
  calculateAdventureStars,
  calculateScore,
  CHAPTER_1_LEVELS,
  createSolvedBoard,
  CURATED_ARTWORK,
  generateDailyRoyalChallenge,
  generateQuickPlayRound,
  generateScrambledBoard,
  getBestHintMove,
  getEmptyIndex,
  getLegalMoveIndices,
  getTileSliceMetrics,
  isLegalMove,
  isSolvable,
  isSolved,
  PuzzleSolverBot,
  solvePuzzle,
  verifyMoveSequence,
} from '../src/index.js';
import type { GridSize } from '../src/index.js';

test('Guaranteed solvable puzzle generation & shuffle correctness across 3x3, 4x4, 5x5, 6x6', () => {
  const sizes: GridSize[] = [3, 4, 5, 6];
  for (const size of sizes) {
    for (let s = 1; s <= 15; s++) {
      const { board, manhattan, appliedMoves } = generateScrambledBoard(size, size * 10, s * 997);
      assert.equal(board.length, size * size);
      assert.equal(isSolvable(board, size), true, `Board size ${size} seed ${s} must be solvable`);
      assert.equal(isSolved(board), false, `Scrambled board must not start solved`);
      assert.ok(manhattan >= 4, `Scrambled board should have meaningful displacement`);
      assert.ok(appliedMoves >= size * 10);
      // Determinism check for identical seed (critical for Daily Challenge & fair multiplayer)
      const again = generateScrambledBoard(size, size * 10, s * 997);
      assert.deepEqual(board, again.board);
    }
  }
});

test('Unsolvable permutations and malformed boards are rejected by solvability verifier', () => {
  assert.equal(isSolvable([2, 1, 3, 4, 5, 6, 7, 8, 0], 3), false);
  assert.equal(
    isSolvable([2, 1, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 0], 4),
    false
  );
  // Duplicate tile or missing zero must be rejected
  assert.equal(isSolvable([1, 1, 3, 4, 5, 6, 7, 8, 0], 3), false);
  assert.equal(isSolvable([1, 2, 3, 4, 5, 6, 7, 8, 9], 3), false);
  assert.equal(isSolvable(createSolvedBoard(4), 4), true);
  assert.equal(isSolvable(createSolvedBoard(5), 5), true);
  assert.equal(isSolvable(createSolvedBoard(6), 6), true);
});

test('Legal moves, illegal moves, corner/edge cases, move counting, and restart across all grid sizes', () => {
  for (const size of [3, 4, 5, 6] as GridSize[]) {
    const solved = createSolvedBoard(size);
    const empty = getEmptyIndex(solved);
    assert.equal(empty, size * size - 1);

    // Corner empty tile has exactly 2 legal neighbors
    const legal = getLegalMoveIndices(solved, size);
    assert.equal(legal.length, 2);
    assert.ok(legal.includes(empty - 1));
    assert.ok(legal.includes(empty - size));

    // Illegal moves: empty itself, diagonal, out-of-bounds, negative
    assert.equal(isLegalMove(solved, size, empty), false);
    assert.equal(isLegalMove(solved, size, empty - size - 1), false);
    assert.equal(isLegalMove(solved, size, -1), false);
    assert.equal(isLegalMove(solved, size, size * size), false);
    assert.equal(applyMove(solved, size, 0), null);

    // Legal move, count increment, and restart back to initial state
    const m1 = applyMove(solved, size, empty - 1);
    assert.ok(m1);
    assert.equal(isSolved(m1.board), false);
    const m2 = applyMove(m1.board, size, empty);
    assert.ok(m2);
    assert.equal(isSolved(m2.board), true);

    // Direction moves
    const dirRight = applyDirectionMove(solved, size, 'right');
    assert.ok(dirRight);
    assert.equal(dirRight.tileIndex, empty - 1);
    // Cannot slide tile from below bottom edge up into bottom-right empty
    assert.equal(applyDirectionMove(solved, size, 'up'), null);
    assert.equal(applyDirectionMove(solved, size, 'left'), null);
  }
});

test('Image slicing metrics map every tile to exact grid coordinates for 3x3, 4x4, 5x5, 6x6', () => {
  for (const size of [3, 4, 5, 6] as GridSize[]) {
    const topLeft = getTileSliceMetrics(1, size);
    assert.equal(topLeft.goalRow, 0);
    assert.equal(topLeft.goalCol, 0);
    assert.equal(topLeft.bgSizePct, size * 100);
    assert.equal(topLeft.bgPosXPct, 0);
    assert.equal(topLeft.bgPosYPct, 0);

    const topRight = getTileSliceMetrics(size, size);
    assert.equal(topRight.goalRow, 0);
    assert.equal(topRight.goalCol, size - 1);
    assert.equal(topRight.bgPosXPct, 100);
    assert.equal(topRight.bgPosYPct, 0);

    const lastTile = getTileSliceMetrics(size * size - 1, size);
    assert.equal(lastTile.goalRow, size - 1);
    assert.equal(lastTile.goalCol, size - 2);
    assert.equal(lastTile.bgPosYPct, 100);
    assert.ok(lastTile.bgPosXPct > 40 && lastTile.bgPosXPct < 100);
  }
});

test('Authoritative move-sequence replay verifier blocks tampered completions', () => {
  const { board: start } = generateScrambledBoard(3, 20, 777);
  const validMoves = solvePuzzle(start, 3);
  assert.equal(verifyMoveSequence(start, 3, validMoves).valid, true);

  // Truncated move list (does not reach solved state) rejected
  assert.equal(verifyMoveSequence(start, 3, validMoves.slice(0, -1)).valid, false);
  // Illegal teleport move rejected
  assert.equal(verifyMoveSequence(start, 3, [start.indexOf(0)]).valid, false);
  // Already-solved start board rejected
  assert.equal(verifyMoveSequence(createSolvedBoard(3), 3, [7, 8]).valid, false);
});

test('AI solver solves 3x3, 4x4, 5x5, and 6x6 with 100% legal moves', () => {
  const cases: { size: GridSize; shuffle: number; runs: number }[] = [
    { size: 3, shuffle: 35, runs: 10 },
    { size: 4, shuffle: 55, runs: 8 },
    { size: 5, shuffle: 75, runs: 6 },
    { size: 6, shuffle: 95, runs: 4 },
  ];

  for (const c of cases) {
    for (let i = 0; i < c.runs; i++) {
      const { board: start } = generateScrambledBoard(c.size, c.shuffle, 1000 + c.size * 100 + i);
      const moves = solvePuzzle(start, c.size);
      assert.ok(moves.length > 0, `Solver must return moves for scrambled ${c.size}x${c.size}`);
      assert.equal(
        verifyMoveSequence(start, c.size, moves).valid,
        true,
        `Solver sequence must replay legally to solved state for ${c.size}x${c.size}`
      );
    }
  }
});

test('PuzzleSolverBot Easy/Medium/Hard step legally to completion', () => {
  for (const difficulty of ['easy', 'medium', 'hard'] as const) {
    const { board: start } = generateScrambledBoard(3, 24, 555);
    const bot = new PuzzleSolverBot(difficulty, 3);
    let cur = start.slice();
    let steps = 0;
    while (!isSolved(cur) && steps < 300) {
      const res = bot.stepBoard(cur);
      assert.ok(res, `Bot (${difficulty}) returned null before solving`);
      cur = res.board;
      steps++;
    }
    assert.equal(isSolved(cur), true, `Bot (${difficulty}) must genuinely finish puzzle`);
  }

  const { board } = generateScrambledBoard(4, 30, 888);
  const hint = getBestHintMove(board, 4);
  assert.ok(hint !== null && isLegalMove(board, 4, hint));
});

test('Adventure Mode has 10 valid levels with unique artwork and star scoring', () => {
  assert.equal(CHAPTER_1_LEVELS.length, 10);
  const artworkSet = new Set(CHAPTER_1_LEVELS.map((l) => l.artworkId));
  assert.equal(artworkSet.size, 10, 'Every Adventure level should have unique artwork');
  const catalogIds = new Set(CURATED_ARTWORK.map((a) => a.id));
  for (const lvl of CHAPTER_1_LEVELS) {
    assert.ok(catalogIds.has(lvl.artworkId), `Artwork ${lvl.artworkId} must exist in catalog`);
  }
  assert.equal(calculateAdventureStars(CHAPTER_1_LEVELS[0], 20_000, 18, 0), 3);
  assert.equal(calculateAdventureStars(CHAPTER_1_LEVELS[0], 45_000, 35, 0), 2);
  assert.equal(calculateAdventureStars(CHAPTER_1_LEVELS[0], 90_000, 60, 1), 1);
});

test('Gallery catalog has 7 pre-generated variants per curated artwork', () => {
  assert.ok(CURATED_ARTWORK.length >= 16);
  for (const art of CURATED_ARTWORK) {
    assert.equal(Object.keys(art.variants).length, 7);
    assert.ok(art.thumbnailUrl.endsWith('/thumb.webp'));
    assert.ok(art.downloadUrl.endsWith('/original.jpg'));
  }
});

test('Quick Play progression, Daily Challenge determinism, and scoring', () => {
  const r1 = generateQuickPlayRound(1, 1234);
  const r20 = generateQuickPlayRound(20, 1234);
  assert.equal(r1.gridSize, 3);
  assert.equal(r20.gridSize, 6);

  const dA = generateDailyRoyalChallenge('2026-12-18');
  const dB = generateDailyRoyalChallenge('2026-12-18');
  assert.deepEqual(dA, dB);

  const scoreNoHint = calculateScore({
    gridSize: 4,
    elapsedMs: 60_000,
    moves: 50,
    parMoves: 65,
    parTimeSec: 115,
    modifier: 'fog_of_mystery',
    hintsUsed: 0,
    peeksUsed: 0,
  });
  const scoreWithHint = calculateScore({
    gridSize: 4,
    elapsedMs: 60_000,
    moves: 50,
    parMoves: 65,
    parTimeSec: 115,
    modifier: 'fog_of_mystery',
    hintsUsed: 2,
    peeksUsed: 1,
  });
  assert.ok(scoreNoHint.totalScore > scoreWithHint.totalScore);
});
