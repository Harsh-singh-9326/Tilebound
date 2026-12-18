import type { Server as HttpServer } from 'node:http';
import { WebSocketServer, WebSocket } from 'ws';
import {
  parseClientWsMessage,
  type ServerWsMessage,
} from '@royal-puzzle/shared';
import type { RoyalDatabase } from '../db.js';
import { MatchManager } from './matchManager.js';
import { MatchmakingService } from './matchmaking.js';

interface SocketMeta {
  ws: WebSocket;
  playerId: string | null;
  nickname: string;
  avatarId: string;
  msgTimestamps: number[];
  isAlive: boolean;
}

export class MultiplayerWsServer {
  public readonly wss: WebSocketServer;
  public readonly matchManager: MatchManager;
  public readonly matchmaking: MatchmakingService;

  private readonly socketsByPlayer = new Map<string, SocketMeta>();
  private readonly allSockets = new Set<SocketMeta>();
  private readonly db: RoyalDatabase;
  private readonly heartbeatTimer: NodeJS.Timeout;
  private presenceTimer: NodeJS.Timeout | null = null;
  private lastPresencePayload = '';

  constructor(
    httpServer: HttpServer,
    db: RoyalDatabase,
    options?: { botFallbackTimeoutMs?: number; countdownMs?: number }
  ) {
    this.db = db;
    this.wss = new WebSocketServer({ server: httpServer, path: '/ws', maxPayload: 16 * 1024 });

    const sendToPlayer = (playerId: string, msg: ServerWsMessage) => {
      const meta = this.socketsByPlayer.get(playerId);
      if (meta && meta.ws.readyState === WebSocket.OPEN) {
        meta.ws.send(JSON.stringify(msg));
      }
    };

    this.matchManager = new MatchManager(db, sendToPlayer, options?.countdownMs ?? 3200);
    this.matchmaking = new MatchmakingService(
      this.matchManager,
      sendToPlayer,
      options?.botFallbackTimeoutMs
    );

    this.wss.on('connection', (ws) => this.handleConnection(ws));

    this.heartbeatTimer = setInterval(() => {
      for (const meta of this.allSockets) {
        if (!meta.isAlive) {
          meta.ws.terminate();
          continue;
        }
        meta.isAlive = false;
        meta.ws.ping();
      }
    }, 25_000);
  }

  private handleConnection(ws: WebSocket): void {
    const meta: SocketMeta = {
      ws,
      playerId: null,
      nickname: 'Royal Guest',
      avatarId: 'squire',
      msgTimestamps: [],
      isAlive: true,
    };
    this.allSockets.add(meta);

    ws.on('pong', () => {
      meta.isAlive = true;
    });

    ws.on('message', (data) => {
      // Rate limit per socket: max 30 messages / second
      const now = Date.now();
      meta.msgTimestamps = meta.msgTimestamps.filter((t) => now - t < 1000);
      if (meta.msgTimestamps.length >= 30) {
        this.sendRaw(ws, { type: 'error', code: 'RATE_LIMITED', message: 'Sending moves too rapidly.' });
        return;
      }
      meta.msgTimestamps.push(now);

      const text = typeof data === 'string' ? data : data.toString('utf8');
      const msg = parseClientWsMessage(text);
      if (!msg) {
        this.sendRaw(ws, { type: 'error', code: 'INVALID_MESSAGE', message: 'Malformed message payload.' });
        return;
      }

      this.routeMessage(meta, msg);
    });

    ws.on('close', () => {
      this.allSockets.delete(meta);
      if (meta.playerId && this.socketsByPlayer.get(meta.playerId) === meta) {
        this.socketsByPlayer.delete(meta.playerId);
        this.matchmaking.dequeue(meta.playerId, false);
        this.matchManager.handlePlayerDisconnect(meta.playerId);
        this.broadcastPresence();
      }
    });
  }

  private routeMessage(meta: SocketMeta, msg: ReturnType<typeof parseClientWsMessage> & object): void {
    if (msg.type === 'ping') {
      this.sendRaw(meta.ws, { type: 'pong', ts: msg.ts, serverTime: Date.now() });
      return;
    }

    if (msg.type === 'auth') {
      const player = this.db.verifySession(msg.playerId, msg.sessionToken);
      if (!player) {
        this.sendRaw(meta.ws, {
          type: 'error',
          code: 'AUTH_FAILED',
          message: 'Anonymous session token could not be verified.',
        });
        return;
      }
      // Update latest nickname & avatar
      this.db.updatePlayerProfile(player.playerId, msg.nickname, msg.avatarId);

      // Replace previous socket for this player if reconnecting
      const prev = this.socketsByPlayer.get(player.playerId);
      if (prev && prev !== meta && prev.ws.readyState === WebSocket.OPEN) {
        prev.playerId = null;
        prev.ws.close(1000, 'Replaced by newer session');
      }

      meta.playerId = player.playerId;
      meta.nickname = msg.nickname;
      meta.avatarId = msg.avatarId;
      this.socketsByPlayer.set(player.playerId, meta);

      const activeMatchId = this.matchManager.getPlayerActiveMatchId(player.playerId);
      this.sendRaw(meta.ws, {
        type: 'auth_ok',
        playerId: player.playerId,
        onlineCount: this.socketsByPlayer.size,
        activeMatchId,
      });

      if (activeMatchId) {
        const snap = this.matchManager.handlePlayerReconnect(player.playerId, activeMatchId);
        if (snap) {
          this.sendRaw(meta.ws, { type: 'match_found', match: snap });
        }
      }

      this.broadcastPresence();
      return;
    }

    if (!meta.playerId) {
      this.sendRaw(meta.ws, {
        type: 'error',
        code: 'UNAUTHENTICATED',
        message: 'Authenticate anonymous session first.',
      });
      return;
    }

    switch (msg.type) {
      case 'join_queue':
        this.matchmaking.enqueue({
          playerId: meta.playerId,
          nickname: meta.nickname,
          avatarId: meta.avatarId,
          mode: msg.mode,
          imageRule: msg.imageRule ?? 'exchange',
          gridSize: msg.gridSize,
          artworkId: msg.artworkId,
          artworkUrl: msg.artworkUrl,
          artworkTitle: msg.artworkTitle,
          preferredBotDifficulty: msg.preferredBotDifficulty ?? 'medium',
        });
        this.broadcastPresence();
        break;
      case 'leave_queue':
        this.matchmaking.dequeue(meta.playerId, true);
        this.broadcastPresence();
        break;
      case 'move':
        this.matchManager.handlePlayerMove(meta.playerId, msg.matchId, msg.tileIndex);
        break;
      case 'reconnect_match': {
        const snap = this.matchManager.handlePlayerReconnect(meta.playerId, msg.matchId);
        if (snap) {
          this.sendRaw(meta.ws, { type: 'match_found', match: snap });
        } else {
          this.sendRaw(meta.ws, {
            type: 'error',
            code: 'MATCH_NOT_FOUND',
            message: 'Match is no longer active.',
          });
        }
        break;
      }
      case 'forfeit_match':
        this.matchManager.handlePlayerForfeit(meta.playerId, msg.matchId);
        break;
    }
  }

  /** Coalesces rapid join/leave presence updates to avoid O(N^2) broadcast storms under load */
  private broadcastPresence(): void {
    if (this.presenceTimer) return;
    this.presenceTimer = setTimeout(() => {
      this.presenceTimer = null;
      const msg: ServerWsMessage = {
        type: 'presence',
        onlineCount: this.socketsByPlayer.size,
        queues: this.matchmaking.getQueueCounts(),
      };
      const payload = JSON.stringify(msg);
      if (payload === this.lastPresencePayload) return;
      this.lastPresencePayload = payload;
      for (const meta of this.socketsByPlayer.values()) {
        if (meta.ws.readyState === WebSocket.OPEN) {
          meta.ws.send(payload);
        }
      }
    }, 350);
  }

  private sendRaw(ws: WebSocket, msg: ServerWsMessage): void {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  }

  public close(): void {
    clearInterval(this.heartbeatTimer);
    if (this.presenceTimer) {
      clearTimeout(this.presenceTimer);
      this.presenceTimer = null;
    }
    this.matchmaking.disposeAll();
    this.matchManager.disposeAll();
    this.wss.close();
  }
}
