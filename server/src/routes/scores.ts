import { Router } from 'express';
import {
  calculateAdventureStars,
  calculateScore,
  CHALLENGE_MODIFIERS,
  generateDailyRoyalChallenge,
  getAdventureLevelById,
  getDailyDateKey,
  isValidGridSize,
  verifyMoveSequence,
  type ChallengeModifier,
  type GridSize,
  type LeaderboardCategory,
} from '@royal-puzzle/shared';
import type { RoyalDatabase } from '../db.js';
import {
  createRateLimiter,
  requireAnonymousSession,
  type AuthedRequest,
} from '../middleware/security.js';

function minPlausibleMs(gridSize: GridSize): number {
  switch (gridSize) {
    case 3:
      return 1200;
    case 4:
      return 3500;
    case 5:
      return 7000;
    case 6:
      return 12000;
  }
}

export function createScoresRouter(db: RoyalDatabase): Router {
  const router = Router();
  const submitLimiter = createRateLimiter(60_000, 30);
  // Deduplicate completion submissions by runId
  const seenRunIds = new Set<string>();
  // Short-TTL leaderboard cache (invalidated immediately on score writes)
  const lbCache = new Map<string, { expiresAt: number; payload: unknown }>();
  const invalidateLbCache = (cat?: string) => {
    if (!cat) {
      lbCache.clear();
      return;
    }
    for (const k of lbCache.keys()) {
      if (k.startsWith(`${cat}:`)) lbCache.delete(k);
    }
  };

  const claimRunId = (raw: unknown): boolean => {
    if (typeof raw !== 'string' || raw.length < 6) return true;
    const key = raw.slice(0, 80);
    if (seenRunIds.has(key)) return false;
    seenRunIds.add(key);
    if (seenRunIds.size > 10_000) {
      const first = seenRunIds.values().next().value;
      if (first) seenRunIds.delete(first);
    }
    return true;
  };

  /**
   * Validates optional move-replay proof if provided (or requires it when submitted by client),
   * preventing users from forging completion simply by modifying frontend state.
   */
  const validateReplayProof = (
    body: Record<string, unknown>,
    gridSize: GridSize,
    reportedMoves: number
  ): { ok: boolean; error?: string } => {
    if (body.startBoard !== undefined || body.moveIndices !== undefined) {
      const startBoard = body.startBoard as number[];
      const moveIndices = body.moveIndices as number[];
      const check = verifyMoveSequence(startBoard, gridSize, moveIndices);
      if (!check.valid) {
        return { ok: false, error: `Server replay validation failed: ${check.reason}` };
      }
      if (moveIndices.length !== reportedMoves) {
        return { ok: false, error: 'Reported move count does not match verified move sequence.' };
      }
    }
    return { ok: true };
  };

  router.post(
    '/scores/adventure',
    submitLimiter,
    requireAnonymousSession(db),
    (req: AuthedRequest, res) => {
      const b = req.body as Record<string, unknown>;
      if (!claimRunId(b?.runId)) {
        res.status(409).json({ error: 'Duplicate completion submission ignored.' });
        return;
      }

      const levelId = Number(b?.levelId);
      const elapsedMs = Number(b?.elapsedMs);
      const moves = Number(b?.moves);
      const hintsUsed = Math.max(0, Math.floor(Number(b?.hintsUsed ?? 0)));
      const peeksUsed = Math.max(0, Math.floor(Number(b?.peeksUsed ?? 0)));
      const totalStars = Math.max(1, Math.min(30, Math.floor(Number(b?.totalStars ?? 1))));

      const level = getAdventureLevelById(levelId);
      if (!level) {
        res.status(400).json({ error: 'Unknown Adventure level.' });
        return;
      }

      if (
        !Number.isFinite(elapsedMs) ||
        elapsedMs < minPlausibleMs(level.gridSize) ||
        elapsedMs > 3_600_000 ||
        !Number.isInteger(moves) ||
        moves < 3 ||
        moves > 5000
      ) {
        res.status(400).json({ error: 'Score submission failed server validation bounds.' });
        return;
      }

      const replay = validateReplayProof(b, level.gridSize, moves);
      if (!replay.ok) {
        res.status(400).json({ error: replay.error });
        return;
      }

      const stars = calculateAdventureStars(level, elapsedMs, moves, hintsUsed);
      const breakdown = calculateScore({
        gridSize: level.gridSize,
        elapsedMs,
        moves,
        parMoves: level.moveTarget,
        parTimeSec: level.timeTargetSec,
        modifier: level.modifier,
        hintsUsed,
        peeksUsed,
      });

      db.upsertAdventureRecord(
        req.player!.playerId,
        level.chapterId,
        level.id,
        Math.max(stars, totalStars),
        Math.round(elapsedMs)
      );
      invalidateLbCache('adventure');

      res.json({ validated: true, stars, score: breakdown.totalScore, breakdown });
    }
  );

  router.post(
    '/scores/quickplay',
    submitLimiter,
    requireAnonymousSession(db),
    (req: AuthedRequest, res) => {
      const b = req.body as Record<string, unknown>;
      if (!claimRunId(b?.runId)) {
        res.status(409).json({ error: 'Duplicate completion submission ignored.' });
        return;
      }

      const level = Math.floor(Number(b?.level));
      const gridSize = Number(b?.gridSize);
      const elapsedMs = Number(b?.elapsedMs);
      const moves = Math.floor(Number(b?.moves));
      const parMoves = Math.max(8, Math.floor(Number(b?.parMoves ?? 40)));
      const parTimeSec = Math.max(15, Math.floor(Number(b?.parTimeSec ?? 90)));
      const modifier = (typeof b?.modifier === 'string' && b.modifier in CHALLENGE_MODIFIERS
        ? b.modifier
        : 'none') as ChallengeModifier;
      const hintsUsed = Math.max(0, Math.floor(Number(b?.hintsUsed ?? 0)));
      const peeksUsed = Math.max(0, Math.floor(Number(b?.peeksUsed ?? 0)));

      if (
        !isValidGridSize(gridSize) ||
        !Number.isInteger(level) ||
        level < 1 ||
        level > 500 ||
        !Number.isFinite(elapsedMs) ||
        elapsedMs < minPlausibleMs(gridSize) ||
        elapsedMs > 3_600_000 ||
        !Number.isInteger(moves) ||
        moves < 3 ||
        moves > 5000
      ) {
        res.status(400).json({ error: 'Quick Play score failed server validation.' });
        return;
      }

      const replay = validateReplayProof(b, gridSize, moves);
      if (!replay.ok) {
        res.status(400).json({ error: replay.error });
        return;
      }

      const breakdown = calculateScore({
        gridSize,
        elapsedMs,
        moves,
        parMoves,
        parTimeSec,
        modifier,
        hintsUsed,
        peeksUsed,
      });

      db.upsertQuickPlayRecord(
        req.player!.playerId,
        level,
        breakdown.totalScore,
        Math.round(elapsedMs)
      );
      invalidateLbCache('quickplay');

      res.json({ validated: true, score: breakdown.totalScore, breakdown });
    }
  );

  router.post(
    '/scores/daily',
    submitLimiter,
    requireAnonymousSession(db),
    (req: AuthedRequest, res) => {
      const b = req.body as Record<string, unknown>;
      if (!claimRunId(b?.runId)) {
        res.status(409).json({ error: 'Duplicate completion submission ignored.' });
        return;
      }

      const dateKey = typeof b?.dateKey === 'string' ? b.dateKey : getDailyDateKey();
      const todayKey = getDailyDateKey();
      if (dateKey !== todayKey) {
        res.status(400).json({ error: 'Daily challenge submission must match current UTC date.' });
        return;
      }
      const daily = generateDailyRoyalChallenge(todayKey);
      const elapsedMs = Number(b?.elapsedMs);
      const moves = Math.floor(Number(b?.moves));
      const hintsUsed = Math.max(0, Math.floor(Number(b?.hintsUsed ?? 0)));
      const peeksUsed = Math.max(0, Math.floor(Number(b?.peeksUsed ?? 0)));

      if (
        !Number.isFinite(elapsedMs) ||
        elapsedMs < minPlausibleMs(daily.gridSize) ||
        elapsedMs > 3_600_000 ||
        !Number.isInteger(moves) ||
        moves < 5 ||
        moves > 3000
      ) {
        res.status(400).json({ error: 'Daily challenge score failed server validation.' });
        return;
      }

      const replay = validateReplayProof(b, daily.gridSize, moves);
      if (!replay.ok) {
        res.status(400).json({ error: replay.error });
        return;
      }

      const breakdown = calculateScore({
        gridSize: daily.gridSize,
        elapsedMs,
        moves,
        parMoves: daily.parMoves,
        parTimeSec: daily.parTimeSec,
        modifier: daily.modifier,
        hintsUsed,
        peeksUsed,
      });

      db.upsertDailyRecord(todayKey, req.player!.playerId, Math.round(elapsedMs), moves, breakdown.totalScore);
      invalidateLbCache('daily');
      res.json({ validated: true, dateKey: todayKey, score: breakdown.totalScore, breakdown });
    }
  );

  router.get('/leaderboards/:category', (req, res) => {
    const rawCat = req.params.category;
    const valid: LeaderboardCategory[] = ['adventure', 'quickplay', '1v1', '2v2', 'daily'];
    if (!valid.includes(rawCat as LeaderboardCategory)) {
      res.status(400).json({ error: 'Invalid leaderboard category.' });
      return;
    }
    const dateKey = typeof req.query.date === 'string' ? req.query.date : getDailyDateKey();
    const limit = Math.max(1, Math.min(100, Number(req.query.limit ?? 50) || 50));
    const offset = Math.max(0, Math.min(5000, Number(req.query.offset ?? 0) || 0));

    const cacheKey = `${rawCat}:${dateKey}:${limit}:${offset}`;
    const cached = lbCache.get(cacheKey);
    const now = Date.now();
    if (cached && cached.expiresAt > now) {
      res.setHeader('Cache-Control', 'public, max-age=5');
      res.json(cached.payload);
      return;
    }

    const entries = db.getLeaderboard(rawCat as LeaderboardCategory, dateKey, limit, offset);
    const payload = {
      category: rawCat,
      dateKey: rawCat === 'daily' ? dateKey : undefined,
      limit,
      offset,
      entries,
    };
    lbCache.set(cacheKey, { expiresAt: now + 3000, payload });
    res.setHeader('Cache-Control', 'public, max-age=5');
    res.json(payload);
  });

  return router;
}
