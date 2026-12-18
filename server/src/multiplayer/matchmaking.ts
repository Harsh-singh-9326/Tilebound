import crypto from 'node:crypto';
import {
  CURATED_ARTWORK,
  type BattleImageRule,
  type BattleModeType,
  type BotDifficulty,
  type GridSize,
  type ServerWsMessage,
} from '@royal-puzzle/shared';
import type { MatchManager, RosterEntryInput, SendToPlayerFn } from './matchManager.js';

export interface QueueTicket {
  playerId: string;
  nickname: string;
  avatarId: string;
  mode: BattleModeType;
  imageRule: BattleImageRule;
  gridSize: GridSize | 'random';
  artworkId: string;
  artworkUrl: string;
  artworkTitle: string;
  preferredBotDifficulty?: BotDifficulty;
  enqueuedAt: number;
  fallbackTimer?: NodeJS.Timeout;
}

const BOT_PROFILES: { name: string; avatarId: string }[] = [
  { name: 'Sir Gideon', avatarId: 'royal_knight' },
  { name: 'Lady Lyra', avatarId: 'mage' },
  { name: 'VaneTheAlchemist', avatarId: 'alchemist' },
  { name: 'RangerThorne', avatarId: 'ranger' },
  { name: 'MiraVelvet', avatarId: 'bard' },
  { name: 'Kaelen_94', avatarId: 'dragon_tamer' },
  { name: 'LordRowan', avatarId: 'squire' },
  { name: 'DuchessClara', avatarId: 'grand_monarch' },
];

export class MatchmakingService {
  private readonly queues = new Map<string, QueueTicket[]>();
  private readonly playerQueueKey = new Map<string, string>();
  private readonly matchManager: MatchManager;
  private readonly sendToPlayer: SendToPlayerFn;
  public readonly botFallbackTimeoutMs: number;

  constructor(
    matchManager: MatchManager,
    sendToPlayer: SendToPlayerFn,
    botFallbackTimeoutMs = Number(process.env.MATCHMAKING_TIMEOUT_MS ?? 10_000)
  ) {
    this.matchManager = matchManager;
    this.sendToPlayer = sendToPlayer;
    this.botFallbackTimeoutMs = Math.max(500, botFallbackTimeoutMs);
  }

  private queueKey(mode: BattleModeType, gridSize: GridSize | 'random', imageRule: BattleImageRule): string {
    return `${mode}:${gridSize}:${imageRule}`;
  }

  private resolveGridSize(requested: GridSize | 'random'): GridSize {
    if (requested !== 'random') return requested;
    // Randomly choose a fair match grid size (weighted toward exciting 3x3 & 4x4 battles, occasional 5x5)
    const r = crypto.randomInt(0, 100);
    if (r < 48) return 3;
    if (r < 90) return 4;
    return 5;
  }

  public getQueueCounts(): { '1v1': number; '2v2': number } {
    let q1 = 0;
    let q2 = 0;
    for (const [key, list] of this.queues) {
      if (key.startsWith('1v1:')) q1 += list.length;
      if (key.startsWith('2v2:')) q2 += list.length;
    }
    return { '1v1': q1, '2v2': q2 };
  }

  public enqueue(ticket: Omit<QueueTicket, 'enqueuedAt' | 'fallbackTimer'>): void {
    // Prevent queuing if already in an active match
    const activeMatchId = this.matchManager.getPlayerActiveMatchId(ticket.playerId);
    if (activeMatchId) {
      const snap = this.matchManager.getSnapshot(activeMatchId);
      if (snap) {
        this.sendToPlayer(ticket.playerId, { type: 'match_found', match: snap });
      }
      return;
    }

    // Prevent duplicate queue entries
    if (this.playerQueueKey.has(ticket.playerId)) {
      this.dequeue(ticket.playerId, false);
    }

    const key = this.queueKey(ticket.mode, ticket.gridSize, ticket.imageRule);
    const list = this.queues.get(key) ?? [];
    const entry: QueueTicket = {
      ...ticket,
      enqueuedAt: Date.now(),
    };

    list.push(entry);
    this.queues.set(key, list);
    this.playerQueueKey.set(ticket.playerId, key);

    const required = ticket.mode === '1v1' ? 2 : 4;

    if (list.length >= required) {
      // Immediate full human match!
      const matched = list.splice(0, required);
      this.clearTickets(matched);
      this.launchMatch(ticket.mode, this.resolveGridSize(ticket.gridSize), ticket.imageRule, matched);
      return;
    }

    // Schedule matchmaking fill if enough players don't arrive within timeout
    entry.fallbackTimer = setTimeout(() => {
      this.triggerBotFallback(key, entry.playerId);
    }, this.botFallbackTimeoutMs);

    // Notify everyone in this bucket of queue status
    this.broadcastQueueStatus(key, ticket.mode, ticket.gridSize);
  }

  public dequeue(playerId: string, notify = true): void {
    const key = this.playerQueueKey.get(playerId);
    if (!key) {
      if (notify) {
        this.sendToPlayer(playerId, { type: 'queue_status', inQueue: false });
      }
      return;
    }
    const list = this.queues.get(key);
    if (list) {
      const idx = list.findIndex((t) => t.playerId === playerId);
      if (idx >= 0) {
        const [removed] = list.splice(idx, 1);
        if (removed.fallbackTimer) clearTimeout(removed.fallbackTimer);
      }
      if (list.length === 0) {
        this.queues.delete(key);
      } else {
        const [mode, gridStr] = key.split(':') as [BattleModeType, string];
        const parsedGrid: GridSize | 'random' = gridStr === 'random' ? 'random' : (Number(gridStr) as GridSize);
        this.broadcastQueueStatus(key, mode, parsedGrid);
      }
    }
    this.playerQueueKey.delete(playerId);
    if (notify) {
      this.sendToPlayer(playerId, { type: 'queue_status', inQueue: false });
    }
  }

  private triggerBotFallback(key: string, triggeringPlayerId: string): void {
    const list = this.queues.get(key);
    if (!list || list.length === 0) return;
    if (!list.some((t) => t.playerId === triggeringPlayerId)) return;

    const [mode, gridStr, ruleStr] = key.split(':') as [BattleModeType, string, BattleImageRule];
    const requestedGrid: GridSize | 'random' = gridStr === 'random' ? 'random' : (Number(gridStr) as GridSize);
    const gridSize = this.resolveGridSize(requestedGrid);
    const imageRule: BattleImageRule = ruleStr === 'keep_own' ? 'keep_own' : 'exchange';
    const required = mode === '1v1' ? 2 : 4;

    const humans = list.splice(0, required);
    this.clearTickets(humans);
    if (list.length === 0) this.queues.delete(key);

    this.launchMatch(mode, gridSize, imageRule, humans);
  }

  private clearTickets(tickets: QueueTicket[]): void {
    for (const t of tickets) {
      if (t.fallbackTimer) clearTimeout(t.fallbackTimer);
      this.playerQueueKey.delete(t.playerId);
    }
  }

  private broadcastQueueStatus(key: string, mode: BattleModeType, gridSize: GridSize | 'random'): void {
    const list = this.queues.get(key) ?? [];
    const required = mode === '1v1' ? 2 : 4;
    const now = Date.now();
    for (const t of list) {
      const remaining = Math.max(0, this.botFallbackTimeoutMs - (now - t.enqueuedAt));
      const msg: ServerWsMessage = {
        type: 'queue_status',
        inQueue: true,
        mode,
        gridSize: gridSize === 'random' ? undefined : gridSize,
        queuedPlayers: list.length,
        requiredPlayers: required,
        botFallbackInMs: remaining,
      };
      this.sendToPlayer(t.playerId, msg);
    }
  }

  private pickBotArtwork(avoidIds: Set<string>) {
    const candidates = CURATED_ARTWORK.filter((a) => !avoidIds.has(a.id));
    const pool = candidates.length > 0 ? candidates : CURATED_ARTWORK;
    const picked = pool[crypto.randomInt(0, pool.length)];
    avoidIds.add(picked.id);
    return {
      id: picked.id,
      url: picked.variants.original,
      title: picked.title,
    };
  }

  /**
   * Builds the match roster with automatic bot filling (if fewer humans than required)
   * and executes the signature ROYAL PUZZLE artwork exchange:
   * - 1v1: Direct opponent swap (Slot 0 <-> Slot 1)
   * - 2v2: Cross-team swap (Team A Slot 0 <-> Team B Slot 2, Team A Slot 1 <-> Team B Slot 3)
   */
  private launchMatch(
    mode: BattleModeType,
    gridSize: GridSize,
    imageRule: BattleImageRule,
    humans: QueueTicket[]
  ): void {
    const required = mode === '1v1' ? 2 : 4;
    const usedArtIds = new Set(humans.map((h) => h.artworkId));
    const autoDifficulties: BotDifficulty[] = ['easy', 'medium', 'medium', 'hard'];
    const pickInternalDifficulty = (): BotDifficulty =>
      humans[0]?.preferredBotDifficulty ?? autoDifficulties[crypto.randomInt(0, autoDifficulties.length)];

    interface RawSlot {
      id: string;
      nickname: string;
      avatarId: string;
      isBot: boolean;
      botDifficulty?: BotDifficulty;
      team: 'A' | 'B';
      slotIndex: number;
      selectedArtworkId: string;
      selectedArtworkUrl: string;
      selectedArtworkTitle: string;
    }

    const slots: RawSlot[] = [];

    // Place humans first
    for (let i = 0; i < humans.length; i++) {
      const h = humans[i];
      // For 2v2 with 2 humans, put them on opposing teams (slots 0 & 2) so they compete head-to-head with bot allies,
      // or fill naturally: slot 0 (A1), slot 2 (B1), slot 1 (A2), slot 3 (B2)
      const orderMap = mode === '2v2' ? [0, 2, 1, 3] : [0, 1];
      const slotIndex = orderMap[i];
      const team: 'A' | 'B' = mode === '1v1' ? (slotIndex === 0 ? 'A' : 'B') : slotIndex < 2 ? 'A' : 'B';
      slots[slotIndex] = {
        id: h.playerId,
        nickname: h.nickname,
        avatarId: h.avatarId,
        isBot: false,
        team,
        slotIndex,
        selectedArtworkId: h.artworkId,
        selectedArtworkUrl: h.artworkUrl,
        selectedArtworkTitle: h.artworkTitle,
      };
    }

    // Fill any empty slots with clearly labeled AI bots
    let botCursor = crypto.randomInt(0, BOT_PROFILES.length);
    for (let s = 0; s < required; s++) {
      if (slots[s]) continue;
      const profile = BOT_PROFILES[botCursor++ % BOT_PROFILES.length];
      const art = this.pickBotArtwork(usedArtIds);
      const team: 'A' | 'B' = mode === '1v1' ? (s === 0 ? 'A' : 'B') : s < 2 ? 'A' : 'B';
      slots[s] = {
        id: `bot_${crypto.randomBytes(4).toString('hex')}`,
        nickname: profile.name,
        avatarId: profile.avatarId,
        isBot: true,
        botDifficulty: pickInternalDifficulty(),
        team,
        slotIndex: s,
        selectedArtworkId: art.id,
        selectedArtworkUrl: art.url,
        selectedArtworkTitle: art.title,
      };
    }

    // Perform image assignment based on imageRule:
    // - 'exchange': 1v1 direct swap (0 <-> 1); 2v2 cross-team opponent swap (A1 <-> B1, A2 <-> B2)
    // - 'keep_own': each player solves their own chosen/uploaded fixed picture
    const exchangePartner = (slotIndex: number): number => {
      if (imageRule === 'keep_own') return slotIndex;
      if (mode === '1v1') return slotIndex === 0 ? 1 : 0;
      return (slotIndex + 2) % 4;
    };

    const roster: RosterEntryInput[] = slots.map((slot) => {
      const partner = slots[exchangePartner(slot.slotIndex)];
      return {
        ...slot,
        assignedArtworkId: partner.selectedArtworkId,
        assignedArtworkUrl: partner.selectedArtworkUrl,
        assignedArtworkTitle: partner.selectedArtworkTitle,
        assignedFromNickname:
          imageRule === 'keep_own' ? 'Your Chosen Image' : partner.nickname,
      };
    });

    this.matchManager.createMatch(mode, gridSize, roster, imageRule);
  }

  public disposeAll(): void {
    for (const list of this.queues.values()) {
      for (const t of list) {
        if (t.fallbackTimer) clearTimeout(t.fallbackTimer);
      }
    }
    this.queues.clear();
    this.playerQueueKey.clear();
  }
}
