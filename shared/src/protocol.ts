import type {
  BattleImageRule,
  BattleModeType,
  BotDifficulty,
  GridSize,
  MatchStateSnapshot,
} from './types.js';

export type ClientWsMessage =
  | {
      type: 'auth';
      playerId: string;
      sessionToken: string;
      nickname: string;
      avatarId: string;
    }
  | {
      type: 'join_queue';
      mode: BattleModeType;
      imageRule?: BattleImageRule;
      gridSize?: GridSize | 'random';
      artworkId: string;
      artworkUrl: string;
      artworkTitle: string;
      preferredBotDifficulty?: BotDifficulty;
    }
  | {
      type: 'leave_queue';
    }
  | {
      type: 'move';
      matchId: string;
      tileIndex: number;
    }
  | {
      type: 'reconnect_match';
      matchId: string;
    }
  | {
      type: 'forfeit_match';
      matchId: string;
    }
  | {
      type: 'ping';
      ts: number;
    };

export type ServerWsMessage =
  | {
      type: 'auth_ok';
      playerId: string;
      onlineCount: number;
      activeMatchId?: string | null;
    }
  | {
      type: 'presence';
      onlineCount: number;
      queues: { '1v1': number; '2v2': number };
    }
  | {
      type: 'queue_status';
      inQueue: boolean;
      mode?: BattleModeType;
      gridSize?: GridSize;
      queuedPlayers?: number;
      requiredPlayers?: number;
      botFallbackInMs?: number;
    }
  | {
      type: 'match_found';
      match: MatchStateSnapshot;
    }
  | {
      type: 'match_update';
      match: MatchStateSnapshot;
    }
  | {
      type: 'move_rejected';
      matchId: string;
      reason: string;
      authoritativeBoard: number[];
      authoritativeMoves: number;
    }
  | {
      type: 'match_finished';
      match: MatchStateSnapshot;
    }
  | {
      type: 'error';
      code: string;
      message: string;
    }
  | {
      type: 'pong';
      ts: number;
      serverTime: number;
    };

export function isValidGridSize(v: unknown): v is GridSize {
  return v === 3 || v === 4 || v === 5 || v === 6;
}

export function isValidBattleMode(v: unknown): v is BattleModeType {
  return v === '1v1' || v === '2v2';
}

export function isValidBattleImageRule(v: unknown): v is BattleImageRule {
  return v === 'exchange' || v === 'keep_own';
}

export function isValidBotDifficulty(v: unknown): v is BotDifficulty {
  return v === 'easy' || v === 'medium' || v === 'hard';
}

export function sanitizeNickname(raw: unknown): string {
  if (typeof raw !== 'string') return 'Royal Guest';
  const cleaned = raw
    .replace(/[\u0000-\u001F\u007F<>]/g, '')
    .trim()
    .slice(0, 20);
  return cleaned.length >= 2 ? cleaned : 'Royal Guest';
}

export function parseClientWsMessage(raw: string): ClientWsMessage | null {
  try {
    if (raw.length > 8192) return null;
    const obj = JSON.parse(raw) as Record<string, unknown>;
    if (!obj || typeof obj !== 'object' || typeof obj.type !== 'string') return null;

    switch (obj.type) {
      case 'auth':
        if (typeof obj.playerId !== 'string' || typeof obj.sessionToken !== 'string') return null;
        return {
          type: 'auth',
          playerId: obj.playerId.slice(0, 64),
          sessionToken: obj.sessionToken.slice(0, 128),
          nickname: sanitizeNickname(obj.nickname),
          avatarId: typeof obj.avatarId === 'string' ? obj.avatarId.slice(0, 32) : 'squire',
        };
      case 'join_queue': {
        if (!isValidBattleMode(obj.mode)) return null;
        const parsedGrid: GridSize | 'random' =
          obj.gridSize === undefined || obj.gridSize === 'random'
            ? 'random'
            : isValidGridSize(obj.gridSize)
              ? obj.gridSize
              : 'random';
        if (typeof obj.artworkId !== 'string' || typeof obj.artworkUrl !== 'string') return null;
        // Restrict artwork URL to safe relative gallery/uploads paths
        if (
          !obj.artworkUrl.startsWith('/gallery/') &&
          !obj.artworkUrl.startsWith('/uploads/')
        ) {
          return null;
        }
        return {
          type: 'join_queue',
          mode: obj.mode,
          imageRule: isValidBattleImageRule(obj.imageRule) ? obj.imageRule : 'exchange',
          gridSize: parsedGrid,
          artworkId: obj.artworkId.slice(0, 64),
          artworkUrl: obj.artworkUrl.slice(0, 256),
          artworkTitle:
            typeof obj.artworkTitle === 'string' ? obj.artworkTitle.slice(0, 64) : 'Royal Relic',
          preferredBotDifficulty: isValidBotDifficulty(obj.preferredBotDifficulty)
            ? obj.preferredBotDifficulty
            : undefined,
        };
      }
      case 'leave_queue':
        return { type: 'leave_queue' };
      case 'move':
        if (
          typeof obj.matchId !== 'string' ||
          typeof obj.tileIndex !== 'number' ||
          !Number.isInteger(obj.tileIndex) ||
          obj.tileIndex < 0 ||
          obj.tileIndex >= 36
        ) {
          return null;
        }
        return { type: 'move', matchId: obj.matchId.slice(0, 64), tileIndex: obj.tileIndex };
      case 'reconnect_match':
        if (typeof obj.matchId !== 'string') return null;
        return { type: 'reconnect_match', matchId: obj.matchId.slice(0, 64) };
      case 'forfeit_match':
        if (typeof obj.matchId !== 'string') return null;
        return { type: 'forfeit_match', matchId: obj.matchId.slice(0, 64) };
      case 'ping':
        return { type: 'ping', ts: typeof obj.ts === 'number' ? obj.ts : Date.now() };
      default:
        return null;
    }
  } catch {
    return null;
  }
}
