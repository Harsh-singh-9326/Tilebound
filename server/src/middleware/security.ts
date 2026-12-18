import type { NextFunction, Request, Response } from 'express';
import type { RoyalDatabase, PlayerRecord } from '../db.js';

export interface AuthedRequest extends Request {
  player?: PlayerRecord;
}

/** Sliding-window in-memory rate limiter with periodic stale-entry pruning (prevents memory leaks) */
export function createRateLimiter(windowMs: number, maxRequests: number) {
  const hits = new Map<string, number[]>();
  let lastPrune = Date.now();

  return (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();

    if (now - lastPrune > windowMs * 2 && hits.size > 128) {
      lastPrune = now;
      for (const [k, ts] of hits) {
        if (ts.length === 0 || now - ts[ts.length - 1] >= windowMs) {
          hits.delete(k);
        }
      }
    }

    const list = hits.get(ip) ?? [];
    const recent = list.filter((t) => now - t < windowMs);
    if (recent.length >= maxRequests) {
      res.status(429).json({ error: 'Too many requests. Please slow down.' });
      return;
    }
    recent.push(now);
    hits.set(ip, recent);
    next();
  };
}

/** Verifies X-Player-Id and X-Session-Token against SQLite */
export function requireAnonymousSession(db: RoyalDatabase) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    const playerId = req.header('x-player-id');
    const sessionToken = req.header('x-session-token');
    if (!playerId || !sessionToken) {
      res.status(401).json({ error: 'Missing anonymous session credentials' });
      return;
    }
    const player = db.verifySession(playerId, sessionToken);
    if (!player) {
      res.status(401).json({ error: 'Invalid session credentials' });
      return;
    }
    req.player = player;
    next();
  };
}

/**
 * Inspects file magic bytes to validate genuine JPG/JPEG, PNG, or WebP images.
 * Prevents disguised non-image uploads regardless of client-provided Content-Type.
 */
export function detectImageMagic(buf: Buffer): { ext: string; mime: string } | null {
  if (buf.length < 12) return null;

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { ext: '.jpg', mime: 'image/jpeg' };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { ext: '.png', mime: 'image/png' };
  }

  // WebP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { ext: '.webp', mime: 'image/webp' };
  }

  return null;
}
