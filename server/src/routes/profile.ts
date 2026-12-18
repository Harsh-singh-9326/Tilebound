import { Router } from 'express';
import { sanitizeNickname } from '@royal-puzzle/shared';
import type { RoyalDatabase } from '../db.js';
import { requireAnonymousSession, type AuthedRequest } from '../middleware/security.js';

export function createProfileRouter(db: RoyalDatabase): Router {
  const router = Router();

  /** Create or verify anonymous player identity without registration (supports ?ref= referralCode) */
  router.post('/session', (req, res) => {
    const body = req.body as Record<string, unknown>;
    const nickname = sanitizeNickname(body?.nickname);
    const avatarId = typeof body?.avatarId === 'string' ? body.avatarId.slice(0, 32) : 'squire';
    const requestedPlayerId = typeof body?.playerId === 'string' ? body.playerId : undefined;
    const requestedToken = typeof body?.sessionToken === 'string' ? body.sessionToken : undefined;
    const referralCode = typeof body?.referralCode === 'string' ? body.referralCode : undefined;

    const record = db.createOrVerifyPlayer(
      requestedPlayerId,
      requestedToken,
      nickname,
      avatarId,
      referralCode
    );
    res.json({
      playerId: record.playerId,
      sessionToken: record.sessionToken,
      nickname: record.nickname,
      avatarId: record.avatarId,
      referralCode: record.referralCode,
      referredByNickname: record.referredByNickname,
      createdAt: record.createdAt,
    });
  });

  router.get('/referrals', requireAnonymousSession(db), (req: AuthedRequest, res) => {
    const summary = db.getReferralSummary(req.player!.playerId);
    if (!summary) {
      res.status(404).json({ error: 'Player not found' });
      return;
    }
    res.json(summary);
  });

  router.post('/referrals/claim', requireAnonymousSession(db), (req: AuthedRequest, res) => {
    const result = db.claimReferralRewards(req.player!.playerId);
    res.json(result);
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
