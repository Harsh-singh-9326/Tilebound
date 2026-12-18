import { Router } from 'express';
import { sanitizeNickname } from '@royal-puzzle/shared';
import type { RoyalDatabase } from '../db.js';
import { requireAnonymousSession, type AuthedRequest } from '../middleware/security.js';

export function createProfileRouter(db: RoyalDatabase): Router {
  const router = Router();

  /** Create or verify anonymous player identity without registration */
  router.post('/session', (req, res) => {
    const body = req.body as Record<string, unknown>;
    const nickname = sanitizeNickname(body?.nickname);
    const avatarId = typeof body?.avatarId === 'string' ? body.avatarId.slice(0, 32) : 'squire';
    const requestedPlayerId = typeof body?.playerId === 'string' ? body.playerId : undefined;
    const requestedToken = typeof body?.sessionToken === 'string' ? body.sessionToken : undefined;

    const record = db.createOrVerifyPlayer(requestedPlayerId, requestedToken, nickname, avatarId);
    res.json({
      playerId: record.playerId,
      sessionToken: record.sessionToken,
      nickname: record.nickname,
      avatarId: record.avatarId,
      createdAt: record.createdAt,
    });
  });

  router.patch('/', requireAnonymousSession(db), (req: AuthedRequest, res) => {
    const body = req.body as Record<string, unknown>;
    const nickname = sanitizeNickname(body?.nickname ?? req.player!.nickname);
    const avatarId =
      typeof body?.avatarId === 'string' ? body.avatarId.slice(0, 32) : req.player!.avatarId;
    db.updatePlayerProfile(req.player!.playerId, nickname, avatarId);
    res.json({
      playerId: req.player!.playerId,
      nickname,
      avatarId,
    });
  });

  router.get('/stats', requireAnonymousSession(db), (req: AuthedRequest, res) => {
    const stats = db.getGlobalPlayerStats(req.player!.playerId);
    res.json({
      playerId: req.player!.playerId,
      nickname: req.player!.nickname,
      avatarId: req.player!.avatarId,
      globalStats: stats,
    });
  });

  return router;
}
