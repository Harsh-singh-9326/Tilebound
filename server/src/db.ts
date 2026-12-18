import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { LeaderboardCategory, LeaderboardEntry, ReferralSummary } from '@royal-puzzle/shared';

export interface PlayerRecord {
  playerId: string;
  sessionToken: string;
  nickname: string;
  avatarId: string;
  referralCode: string;
  referredBy: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface UploadedArtworkRecord {
  id: string;
  playerId: string;
  title: string;
  category: string;
  filename: string;
  mimeType: string;
  createdAt: number;
}

export class RoyalDatabase {
  public readonly db: DatabaseSync;

  constructor(dbPath: string) {
    if (dbPath !== ':memory:') {
      fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    }
    this.db = new DatabaseSync(dbPath);
    this.initSchema();
  }

  private initSchema(): void {
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA foreign_keys = ON;

      CREATE TABLE IF NOT EXISTS players (
        player_id TEXT PRIMARY KEY,
        session_token TEXT NOT NULL,
        nickname TEXT NOT NULL,
        avatar_id TEXT NOT NULL DEFAULT 'squire',
        referral_code TEXT,
        referred_by TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS referrals (
        referrer_id TEXT NOT NULL,
        referred_id TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        reward_claimed INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (referrer_id, referred_id),
        FOREIGN KEY (referrer_id) REFERENCES players(player_id),
        FOREIGN KEY (referred_id) REFERENCES players(player_id)
      );

      CREATE TABLE IF NOT EXISTS adventure_records (
        player_id TEXT PRIMARY KEY,
        highest_chapter INTEGER NOT NULL DEFAULT 1,
        highest_level INTEGER NOT NULL DEFAULT 0,
        total_stars INTEGER NOT NULL DEFAULT 0,
        best_completion_ms INTEGER,
        updated_at INTEGER NOT NULL,
        FOREIGN KEY (player_id) REFERENCES players(player_id)
      );

      CREATE TABLE IF NOT EXISTS quickplay_records (
        player_id TEXT PRIMARY KEY,
        highest_level INTEGER NOT NULL DEFAULT 0,
        highest_score INTEGER NOT NULL DEFAULT 0,
        best_time_ms INTEGER,
        total_solved INTEGER NOT NULL DEFAULT 0,
        updated_at INTEGER NOT NULL,
        FOREIGN KEY (player_id) REFERENCES players(player_id)
      );

      CREATE TABLE IF NOT EXISTS daily_records (
        date_key TEXT NOT NULL,
        player_id TEXT NOT NULL,
        time_ms INTEGER NOT NULL,
        moves INTEGER NOT NULL,
        score INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        PRIMARY KEY (date_key, player_id),
        FOREIGN KEY (player_id) REFERENCES players(player_id)
      );

      CREATE TABLE IF NOT EXISTS battle_stats (
        player_id TEXT PRIMARY KEY,
        duel_wins INTEGER NOT NULL DEFAULT 0,
        duel_losses INTEGER NOT NULL DEFAULT 0,
        duel_streak INTEGER NOT NULL DEFAULT 0,
        best_duel_streak INTEGER NOT NULL DEFAULT 0,
        best_duel_time_ms INTEGER,
        team_wins INTEGER NOT NULL DEFAULT 0,
        team_losses INTEGER NOT NULL DEFAULT 0,
        team_matches INTEGER NOT NULL DEFAULT 0,
        best_team_combined_ms INTEGER,
        updated_at INTEGER NOT NULL,
        FOREIGN KEY (player_id) REFERENCES players(player_id)
      );

      CREATE TABLE IF NOT EXISTS matches (
        match_id TEXT PRIMARY KEY,
        mode TEXT NOT NULL,
        grid_size INTEGER NOT NULL,
        winner_id TEXT,
        winner_team TEXT,
        started_at INTEGER NOT NULL,
        finished_at INTEGER NOT NULL,
        summary_json TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS uploaded_artworks (
        id TEXT PRIMARY KEY,
        player_id TEXT NOT NULL,
        title TEXT NOT NULL,
        category TEXT NOT NULL,
        filename TEXT NOT NULL,
        mime_type TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );

      -- Composite performance indexes eliminating full-table scans & temp B-tree sorts
      CREATE INDEX IF NOT EXISTS idx_adventure_rank
        ON adventure_records(total_stars DESC, highest_level DESC, best_completion_ms ASC);
      CREATE INDEX IF NOT EXISTS idx_quickplay_rank
        ON quickplay_records(highest_score DESC, highest_level DESC, best_time_ms ASC);
      CREATE INDEX IF NOT EXISTS idx_daily_rank
        ON daily_records(date_key, time_ms ASC, score DESC);
      CREATE INDEX IF NOT EXISTS idx_battle_duel_rank
        ON battle_stats(duel_wins DESC, best_duel_streak DESC, best_duel_time_ms ASC);
      CREATE INDEX IF NOT EXISTS idx_battle_team_rank
        ON battle_stats(team_wins DESC, best_team_combined_ms ASC);
      CREATE INDEX IF NOT EXISTS idx_matches_mode_finished
        ON matches(mode, finished_at DESC);
      CREATE INDEX IF NOT EXISTS idx_uploads_cat_created
        ON uploaded_artworks(category, created_at DESC);
      CREATE UNIQUE INDEX IF NOT EXISTS idx_players_referral_code
        ON players(referral_code);
      CREATE INDEX IF NOT EXISTS idx_referrals_referrer
        ON referrals(referrer_id, created_at DESC);
    `);

    // Safe migration for pre-existing databases created before referral columns existed
    const cols = this.db.prepare('PRAGMA table_info(players)').all() as { name: string }[];
    const colNames = new Set(cols.map((c) => c.name));
    if (!colNames.has('referral_code')) {
      this.db.exec('ALTER TABLE players ADD COLUMN referral_code TEXT');
    }
    if (!colNames.has('referred_by')) {
      this.db.exec('ALTER TABLE players ADD COLUMN referred_by TEXT');
    }
  }

  private generateReferralCode(): string {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    for (let attempt = 0; attempt < 10; attempt++) {
      let code = 'RP-';
      const bytes = crypto.randomBytes(6);
      for (let i = 0; i < 6; i++) {
        code += alphabet[bytes[i] % alphabet.length];
      }
      const exists = this.db.prepare('SELECT 1 FROM players WHERE referral_code = ?').get(code);
      if (!exists) return code;
    }
    return `RP-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  }

  /** Atomic transaction helper for multi-table writes (e.g. match completion + stats) */
  public runTransaction<T>(fn: () => T): T {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const result = fn();
      this.db.exec('COMMIT');
      return result;
    } catch (err) {
      try {
        this.db.exec('ROLLBACK');
      } catch {
        // Already rolled back
      }
      throw err;
    }
  }

  public close(): void {
    this.db.close();
  }

  public createOrVerifyPlayer(
    requestedPlayerId: string | undefined,
    requestedToken: string | undefined,
    nickname: string,
    avatarId: string,
    referralCodeInput?: string
  ): PlayerRecord & { referredByNickname: string | null } {
    const now = Date.now();
    if (requestedPlayerId && requestedToken) {
      const existing = this.getPlayer(requestedPlayerId);
      if (existing && existing.sessionToken === requestedToken) {
        let code = existing.referralCode;
        if (!code) {
          code = this.generateReferralCode();
          this.db.prepare('UPDATE players SET referral_code = ? WHERE player_id = ?').run(code, requestedPlayerId);
        }
        this.db
          .prepare('UPDATE players SET nickname = ?, avatar_id = ?, updated_at = ? WHERE player_id = ?')
          .run(nickname, avatarId, now, requestedPlayerId);
        return { ...existing, nickname, avatarId, referralCode: code, updatedAt: now, referredByNickname: null };
      }
    }

    const playerId =
      requestedPlayerId && /^[a-zA-Z0-9_-]{8,48}$/.test(requestedPlayerId) && !this.getPlayer(requestedPlayerId)
        ? requestedPlayerId
        : `rp_${crypto.randomBytes(10).toString('hex')}`;
    const sessionToken = crypto.randomBytes(24).toString('hex');
    const referralCode = this.generateReferralCode();

    // Validate optional inviter referral code (prevent self-referral)
    let referrer: PlayerRecord | null = null;
    if (typeof referralCodeInput === 'string' && referralCodeInput.trim().length >= 5) {
      const normalized = referralCodeInput.trim().toUpperCase().slice(0, 16);
      const found = this.getPlayerByReferralCode(normalized);
      if (found && found.playerId !== playerId) {
        referrer = found;
      }
    }

    this.runTransaction(() => {
      this.db
        .prepare(
          'INSERT INTO players (player_id, session_token, nickname, avatar_id, referral_code, referred_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
        )
        .run(playerId, sessionToken, nickname, avatarId, referralCode, referrer?.playerId ?? null, now, now);

      if (referrer) {
        this.db
          .prepare('INSERT OR IGNORE INTO referrals (referrer_id, referred_id, created_at, reward_claimed) VALUES (?, ?, ?, 0)')
          .run(referrer.playerId, playerId, now);
      }
    });

    return {
      playerId,
      sessionToken,
      nickname,
      avatarId,
      referralCode,
      referredBy: referrer?.playerId ?? null,
      referredByNickname: referrer?.nickname ?? null,
      createdAt: now,
      updatedAt: now,
    };
  }

  public getPlayer(playerId: string): PlayerRecord | null {
    const row = this.db
      .prepare('SELECT player_id, session_token, nickname, avatar_id, referral_code, referred_by, created_at, updated_at FROM players WHERE player_id = ?')
      .get(playerId) as Record<string, unknown> | undefined;
    if (!row) return null;
    return {
      playerId: String(row.player_id),
      sessionToken: String(row.session_token),
      nickname: String(row.nickname),
      avatarId: String(row.avatar_id),
      referralCode: row.referral_code ? String(row.referral_code) : '',
      referredBy: row.referred_by ? String(row.referred_by) : null,
      createdAt: Number(row.created_at),
      updatedAt: Number(row.updated_at),
    };
  }

  public getPlayerByReferralCode(code: string): PlayerRecord | null {
    const row = this.db
      .prepare('SELECT player_id, session_token, nickname, avatar_id, referral_code, referred_by, created_at, updated_at FROM players WHERE referral_code = ?')
      .get(code) as Record<string, unknown> | undefined;
    if (!row) return null;
    return {
      playerId: String(row.player_id),
      sessionToken: String(row.session_token),
      nickname: String(row.nickname),
      avatarId: String(row.avatar_id),
      referralCode: String(row.referral_code),
      referredBy: row.referred_by ? String(row.referred_by) : null,
      createdAt: Number(row.created_at),
      updatedAt: Number(row.updated_at),
    };
  }

  public getReferralSummary(playerId: string): ReferralSummary | null {
    const player = this.getPlayer(playerId);
    if (!player) return null;
    let code = player.referralCode;
    if (!code) {
      code = this.generateReferralCode();
      this.db.prepare('UPDATE players SET referral_code = ? WHERE player_id = ?').run(code, playerId);
    }

    const totalRow = this.db
      .prepare('SELECT COUNT(*) AS total, SUM(CASE WHEN reward_claimed = 0 THEN 1 ELSE 0 END) AS unclaimed FROM referrals WHERE referrer_id = ?')
      .get(playerId) as { total: number; unclaimed: number | null };

    const recentRows = this.db
      .prepare(
        `SELECT p.nickname, p.avatar_id, r.created_at
         FROM referrals r
         JOIN players p ON p.player_id = r.referred_id
         WHERE r.referrer_id = ?
         ORDER BY r.created_at DESC
         LIMIT 20`
      )
      .all(playerId) as Record<string, unknown>[];

    return {
      referralCode: code,
      referralCount: Number(totalRow.total ?? 0),
      unclaimedCount: Number(totalRow.unclaimed ?? 0),
      recentReferrals: recentRows.map((r) => ({
        nickname: String(r.nickname),
        avatarId: String(r.avatar_id),
        joinedAt: Number(r.created_at),
      })),
    };
  }

  public claimReferralRewards(playerId: string): {
    claimedCount: number;
    coinsAwarded: number;
    crownsAwarded: number;
  } {
    return this.runTransaction(() => {
      const row = this.db
        .prepare('SELECT COUNT(*) AS cnt FROM referrals WHERE referrer_id = ? AND reward_claimed = 0')
        .get(playerId) as { cnt: number };
      const claimedCount = Number(row.cnt ?? 0);
      if (claimedCount > 0) {
        this.db
          .prepare('UPDATE referrals SET reward_claimed = 1 WHERE referrer_id = ? AND reward_claimed = 0')
          .run(playerId);
      }
      return {
        claimedCount,
        coinsAwarded: claimedCount * 200,
        crownsAwarded: claimedCount * 2,
      };
    });
  }

  public verifySession(playerId: string, sessionToken: string): PlayerRecord | null {
    const player = this.getPlayer(playerId);
    if (!player) return null;
    const a = Buffer.from(player.sessionToken);
    const b = Buffer.from(sessionToken);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    return player;
  }

  public updatePlayerProfile(playerId: string, nickname: string, avatarId: string): void {
    this.db
      .prepare('UPDATE players SET nickname = ?, avatar_id = ?, updated_at = ? WHERE player_id = ?')
      .run(nickname, avatarId, Date.now(), playerId);
  }

  public upsertAdventureRecord(
    playerId: string,
    highestChapter: number,
    highestLevel: number,
    totalStars: number,
    completionTimeMs: number
  ): void {
    const now = Date.now();
    const existing = this.db
      .prepare('SELECT highest_chapter, highest_level, total_stars, best_completion_ms FROM adventure_records WHERE player_id = ?')
      .get(playerId) as Record<string, unknown> | undefined;

    if (!existing) {
      this.db
        .prepare(
          'INSERT INTO adventure_records (player_id, highest_chapter, highest_level, total_stars, best_completion_ms, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
        )
        .run(playerId, highestChapter, highestLevel, totalStars, completionTimeMs, now);
    } else {
      const nextChapter = Math.max(Number(existing.highest_chapter), highestChapter);
      const nextLevel = Math.max(Number(existing.highest_level), highestLevel);
      const nextStars = Math.max(Number(existing.total_stars), totalStars);
      const prevBest = existing.best_completion_ms === null ? Infinity : Number(existing.best_completion_ms);
      const nextBest = Math.min(prevBest, completionTimeMs);
      this.db
        .prepare(
          'UPDATE adventure_records SET highest_chapter = ?, highest_level = ?, total_stars = ?, best_completion_ms = ?, updated_at = ? WHERE player_id = ?'
        )
        .run(nextChapter, nextLevel, nextStars, nextBest, now, playerId);
    }
  }

  public upsertQuickPlayRecord(
    playerId: string,
    levelReached: number,
    score: number,
    timeMs: number
  ): void {
    const now = Date.now();
    const existing = this.db
      .prepare('SELECT highest_level, highest_score, best_time_ms, total_solved FROM quickplay_records WHERE player_id = ?')
      .get(playerId) as Record<string, unknown> | undefined;

    if (!existing) {
      this.db
        .prepare(
          'INSERT INTO quickplay_records (player_id, highest_level, highest_score, best_time_ms, total_solved, updated_at) VALUES (?, ?, ?, ?, 1, ?)'
        )
        .run(playerId, levelReached, score, timeMs, now);
    } else {
      const nextLevel = Math.max(Number(existing.highest_level), levelReached);
      const nextScore = Math.max(Number(existing.highest_score), score);
      const prevTime = existing.best_time_ms === null ? Infinity : Number(existing.best_time_ms);
      const nextTime = Math.min(prevTime, timeMs);
      const nextSolved = Number(existing.total_solved) + 1;
      this.db
        .prepare(
          'UPDATE quickplay_records SET highest_level = ?, highest_score = ?, best_time_ms = ?, total_solved = ?, updated_at = ? WHERE player_id = ?'
        )
        .run(nextLevel, nextScore, nextTime, nextSolved, now, playerId);
    }
  }

  public upsertDailyRecord(
    dateKey: string,
    playerId: string,
    timeMs: number,
    moves: number,
    score: number
  ): void {
    const now = Date.now();
    const existing = this.db
      .prepare('SELECT time_ms, score FROM daily_records WHERE date_key = ? AND player_id = ?')
      .get(dateKey, playerId) as Record<string, unknown> | undefined;

    if (!existing) {
      this.db
        .prepare(
          'INSERT INTO daily_records (date_key, player_id, time_ms, moves, score, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
        )
        .run(dateKey, playerId, timeMs, moves, score, now);
    } else if (timeMs < Number(existing.time_ms) || (timeMs === Number(existing.time_ms) && score > Number(existing.score))) {
      this.db
        .prepare(
          'UPDATE daily_records SET time_ms = ?, moves = ?, score = ?, updated_at = ? WHERE date_key = ? AND player_id = ?'
        )
        .run(timeMs, moves, score, now, dateKey, playerId);
    }
  }

  public recordDuelResult(playerId: string, won: boolean, completionTimeMs: number | null): void {
    if (!this.getPlayer(playerId)) return;
    const now = Date.now();
    const existing = this.db
      .prepare('SELECT * FROM battle_stats WHERE player_id = ?')
      .get(playerId) as Record<string, unknown> | undefined;

    if (!existing) {
      this.db
        .prepare(
          `INSERT INTO battle_stats (
            player_id, duel_wins, duel_losses, duel_streak, best_duel_streak, best_duel_time_ms, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          playerId,
          won ? 1 : 0,
          won ? 0 : 1,
          won ? 1 : 0,
          won ? 1 : 0,
          won && completionTimeMs !== null ? completionTimeMs : null,
          now
        );
    } else {
      const wins = Number(existing.duel_wins) + (won ? 1 : 0);
      const losses = Number(existing.duel_losses) + (won ? 0 : 1);
      const streak = won ? Number(existing.duel_streak) + 1 : 0;
      const bestStreak = Math.max(Number(existing.best_duel_streak), streak);
      const prevBest =
        existing.best_duel_time_ms === null ? Infinity : Number(existing.best_duel_time_ms);
      const bestTime =
        won && completionTimeMs !== null
          ? Math.min(prevBest, completionTimeMs)
          : prevBest === Infinity
            ? null
            : prevBest;

      this.db
        .prepare(
          `UPDATE battle_stats
           SET duel_wins = ?, duel_losses = ?, duel_streak = ?, best_duel_streak = ?, best_duel_time_ms = ?, updated_at = ?
           WHERE player_id = ?`
        )
        .run(wins, losses, streak, bestStreak, bestTime, now, playerId);
    }
  }

  public recordTeamResult(playerId: string, won: boolean, teamCombinedMs: number | null): void {
    if (!this.getPlayer(playerId)) return;
    const now = Date.now();
    const existing = this.db
      .prepare('SELECT * FROM battle_stats WHERE player_id = ?')
      .get(playerId) as Record<string, unknown> | undefined;

    if (!existing) {
      this.db
        .prepare(
          `INSERT INTO battle_stats (
            player_id, team_wins, team_losses, team_matches, best_team_combined_ms, updated_at
          ) VALUES (?, ?, ?, 1, ?, ?)`
        )
        .run(playerId, won ? 1 : 0, won ? 0 : 1, won ? teamCombinedMs : null, now);
    } else {
      const wins = Number(existing.team_wins) + (won ? 1 : 0);
      const losses = Number(existing.team_losses) + (won ? 0 : 1);
      const matches = Number(existing.team_matches) + 1;
      const prevBest =
        existing.best_team_combined_ms === null ? Infinity : Number(existing.best_team_combined_ms);
      const bestCombined =
        won && teamCombinedMs !== null
          ? Math.min(prevBest, teamCombinedMs)
          : prevBest === Infinity
            ? null
            : prevBest;

      this.db
        .prepare(
          `UPDATE battle_stats
           SET team_wins = ?, team_losses = ?, team_matches = ?, best_team_combined_ms = ?, updated_at = ?
           WHERE player_id = ?`
        )
        .run(wins, losses, matches, bestCombined, now, playerId);
    }
  }

  public saveMatchHistory(
    matchId: string,
    mode: string,
    gridSize: number,
    winnerId: string | null,
    winnerTeam: string | null,
    startedAt: number,
    finishedAt: number,
    summaryJson: string
  ): void {
    this.db
      .prepare(
        `INSERT OR IGNORE INTO matches
         (match_id, mode, grid_size, winner_id, winner_team, started_at, finished_at, summary_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(matchId, mode, gridSize, winnerId, winnerTeam, startedAt, finishedAt, summaryJson);
  }

  public addUploadedArtwork(rec: UploadedArtworkRecord): void {
    this.db
      .prepare(
        `INSERT INTO uploaded_artworks (id, player_id, title, category, filename, mime_type, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(rec.id, rec.playerId, rec.title, rec.category, rec.filename, rec.mimeType, rec.createdAt);
  }

  public listUploadedArtworks(limit = 50): UploadedArtworkRecord[] {
    const rows = this.db
      .prepare('SELECT id, player_id, title, category, filename, mime_type, created_at FROM uploaded_artworks ORDER BY created_at DESC LIMIT ?')
      .all(limit) as Record<string, unknown>[];
    return rows.map((r) => ({
      id: String(r.id),
      playerId: String(r.player_id),
      title: String(r.title),
      category: String(r.category),
      filename: String(r.filename),
      mimeType: String(r.mime_type),
      createdAt: Number(r.created_at),
    }));
  }

  public getGlobalPlayerStats(playerId: string): Record<string, unknown> {
    const adv = this.db
      .prepare('SELECT * FROM adventure_records WHERE player_id = ?')
      .get(playerId) as Record<string, unknown> | undefined;
    const qp = this.db
      .prepare('SELECT * FROM quickplay_records WHERE player_id = ?')
      .get(playerId) as Record<string, unknown> | undefined;
    const battle = this.db
      .prepare('SELECT * FROM battle_stats WHERE player_id = ?')
      .get(playerId) as Record<string, unknown> | undefined;

    return {
      adventure: adv
        ? {
            highestChapter: Number(adv.highest_chapter),
            highestLevel: Number(adv.highest_level),
            totalStars: Number(adv.total_stars),
            bestCompletionMs: adv.best_completion_ms === null ? null : Number(adv.best_completion_ms),
          }
        : null,
      quickPlay: qp
        ? {
            highestLevel: Number(qp.highest_level),
            highestScore: Number(qp.highest_score),
            bestTimeMs: qp.best_time_ms === null ? null : Number(qp.best_time_ms),
            totalSolved: Number(qp.total_solved),
          }
        : null,
      battle: battle
        ? {
            duelWins: Number(battle.duel_wins),
            duelLosses: Number(battle.duel_losses),
            duelStreak: Number(battle.duel_streak),
            bestDuelStreak: Number(battle.best_duel_streak),
            bestDuelTimeMs: battle.best_duel_time_ms === null ? null : Number(battle.best_duel_time_ms),
            teamWins: Number(battle.team_wins),
            teamLosses: Number(battle.team_losses),
            teamMatches: Number(battle.team_matches),
            bestTeamCombinedMs:
              battle.best_team_combined_ms === null ? null : Number(battle.best_team_combined_ms),
          }
        : null,
    };
  }

  public getLeaderboard(
    category: LeaderboardCategory,
    dateKey?: string,
    limit = 50,
    offset = 0
  ): LeaderboardEntry[] {
    const safeLimit = Math.max(1, Math.min(100, limit));
    const safeOffset = Math.max(0, Math.min(10_000, offset));
    let rows: Record<string, unknown>[] = [];
    if (category === 'adventure') {
      rows = this.db
        .prepare(
          `SELECT a.player_id, p.nickname, p.avatar_id, a.total_stars AS primary_val,
                  a.highest_level AS secondary_val, a.highest_chapter AS tertiary_val,
                  a.best_completion_ms AS best_time, a.updated_at
           FROM adventure_records a
           JOIN players p ON p.player_id = a.player_id
           ORDER BY a.total_stars DESC, a.highest_level DESC, a.best_completion_ms ASC
           LIMIT ? OFFSET ?`
        )
        .all(safeLimit, safeOffset) as Record<string, unknown>[];
    } else if (category === 'quickplay') {
      rows = this.db
        .prepare(
          `SELECT q.player_id, p.nickname, p.avatar_id, q.highest_score AS primary_val,
                  q.highest_level AS secondary_val, q.total_solved AS tertiary_val,
                  q.best_time_ms AS best_time, q.updated_at
           FROM quickplay_records q
           JOIN players p ON p.player_id = q.player_id
           ORDER BY q.highest_score DESC, q.highest_level DESC, q.best_time_ms ASC
           LIMIT ? OFFSET ?`
        )
        .all(safeLimit, safeOffset) as Record<string, unknown>[];
    } else if (category === '1v1') {
      rows = this.db
        .prepare(
          `SELECT b.player_id, p.nickname, p.avatar_id, b.duel_wins AS primary_val,
                  b.duel_losses AS secondary_val, b.best_duel_streak AS tertiary_val,
                  b.best_duel_time_ms AS best_time, b.updated_at
           FROM battle_stats b
           JOIN players p ON p.player_id = b.player_id
           WHERE (b.duel_wins + b.duel_losses) > 0
           ORDER BY b.duel_wins DESC, b.best_duel_streak DESC, b.best_duel_time_ms ASC
           LIMIT ? OFFSET ?`
        )
        .all(safeLimit, safeOffset) as Record<string, unknown>[];
    } else if (category === '2v2') {
      rows = this.db
        .prepare(
          `SELECT b.player_id, p.nickname, p.avatar_id, b.team_wins AS primary_val,
                  b.team_losses AS secondary_val, b.team_matches AS tertiary_val,
                  b.best_team_combined_ms AS best_time, b.updated_at
           FROM battle_stats b
           JOIN players p ON p.player_id = b.player_id
           WHERE b.team_matches > 0
           ORDER BY b.team_wins DESC, b.best_team_combined_ms ASC
           LIMIT ? OFFSET ?`
        )
        .all(safeLimit, safeOffset) as Record<string, unknown>[];
    } else if (category === 'daily') {
      const targetDate = dateKey ?? new Date().toISOString().slice(0, 10);
      rows = this.db
        .prepare(
          `SELECT d.player_id, p.nickname, p.avatar_id, d.score AS primary_val,
                  d.moves AS secondary_val, 0 AS tertiary_val,
                  d.time_ms AS best_time, d.updated_at
           FROM daily_records d
           JOIN players p ON p.player_id = d.player_id
           WHERE d.date_key = ?
           ORDER BY d.time_ms ASC, d.score DESC
           LIMIT ? OFFSET ?`
        )
        .all(targetDate, safeLimit, safeOffset) as Record<string, unknown>[];
    }

    return rows.map((r, idx) => ({
      rank: safeOffset + idx + 1,
      playerId: String(r.player_id),
      nickname: String(r.nickname),
      avatarId: String(r.avatar_id),
      primaryValue: Number(r.primary_val ?? 0),
      secondaryValue: Number(r.secondary_val ?? 0),
      tertiaryValue: Number(r.tertiary_val ?? 0),
      bestTimeMs: r.best_time === null || r.best_time === undefined ? null : Number(r.best_time),
      updatedAt: Number(r.updated_at ?? 0),
    }));
  }
}
