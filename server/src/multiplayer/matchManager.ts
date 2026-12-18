import crypto from 'node:crypto';
import {
  applyMove,
  countCorrectTiles,
  generateScrambledBoard,
  isLegalMove,
  isSolved,
  PuzzleSolverBot,
  type BattleImageRule,
  type BattleModeType,
  type BotDifficulty,
  type GridSize,
  type MatchParticipantState,
  type MatchStateSnapshot,
  type ServerWsMessage,
} from '@royal-puzzle/shared';
import type { RoyalDatabase } from '../db.js';

export interface RosterEntryInput {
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
  assignedArtworkId: string;
  assignedArtworkUrl: string;
  assignedArtworkTitle: string;
  assignedFromNickname: string;
}

interface ActiveMatchInternal {
  matchId: string;
  mode: BattleModeType;
  imageRule: BattleImageRule;
  gridSize: GridSize;
  status: 'countdown' | 'active' | 'finished';
  countdownEndAt: number;
  startedAt: number | null;
  finishedAt: number | null;
  winnerId: string | null;
  winnerTeam: 'A' | 'B' | 'draw' | null;
  participants: MatchParticipantState[];
  bots: Map<string, { solver: PuzzleSolverBot; timer?: NodeJS.Timeout }>;
  countdownTimer?: NodeJS.Timeout;
  cleanupTimer?: NodeJS.Timeout;
  resultsRecorded: boolean;
}

export type SendToPlayerFn = (playerId: string, msg: ServerWsMessage) => void;

export class MatchManager {
  private readonly matches = new Map<string, ActiveMatchInternal>();
  private readonly playerToMatch = new Map<string, string>();
  private readonly db: RoyalDatabase;
  private readonly sendToPlayer: SendToPlayerFn;
  private readonly countdownMs: number;

  constructor(db: RoyalDatabase, sendToPlayer: SendToPlayerFn, countdownMs = 3200) {
    this.db = db;
    this.sendToPlayer = sendToPlayer;
    this.countdownMs = countdownMs;
  }

  public getPlayerActiveMatchId(playerId: string): string | null {
    const matchId = this.playerToMatch.get(playerId);
    if (!matchId) return null;
    const match = this.matches.get(matchId);
    if (!match || match.status === 'finished') {
      this.playerToMatch.delete(playerId);
      return null;
    }
    return matchId;
  }

  public getSnapshot(matchId: string): MatchStateSnapshot | null {
    const m = this.matches.get(matchId);
    if (!m) return null;
    return this.buildSnapshot(m);
  }

  public createMatch(
    mode: BattleModeType,
    gridSize: GridSize,
    roster: RosterEntryInput[],
    imageRule: BattleImageRule = 'exchange'
  ): MatchStateSnapshot {
    const matchId = `m_${crypto.randomBytes(6).toString('hex')}`;
    const shuffleMoves = gridSize === 3 ? 24 : gridSize === 4 ? 42 : gridSize === 5 ? 60 : 80;
    // All participants receive the exact same scramble complexity & board layout for strict competitive fairness
    const seed = crypto.randomInt(1, 2_000_000_000);
    const { board: initialBoard } = generateScrambledBoard(gridSize, shuffleMoves, seed);
    const totalTiles = gridSize * gridSize - 1;
    const initialCorrect = countCorrectTiles(initialBoard);

    const participants: MatchParticipantState[] = roster.map((entry) => ({
      ...entry,
      board: initialBoard.slice(),
      moves: 0,
      correctTiles: initialCorrect,
      totalTiles,
      completed: false,
      completionTimeMs: null,
      connected: true,
    }));

    const bots = new Map<string, { solver: PuzzleSolverBot; timer?: NodeJS.Timeout }>();
    for (const p of participants) {
      if (p.isBot) {
        bots.set(p.id, { solver: new PuzzleSolverBot(p.botDifficulty ?? 'medium', gridSize) });
      } else {
        this.playerToMatch.set(p.id, matchId);
      }
    }

    const now = Date.now();
    const match: ActiveMatchInternal = {
      matchId,
      mode,
      imageRule,
      gridSize,
      status: 'countdown',
      countdownEndAt: now + this.countdownMs,
      startedAt: null,
      finishedAt: null,
      winnerId: null,
      winnerTeam: null,
      participants,
      bots,
      resultsRecorded: false,
    };

    this.matches.set(matchId, match);
    const snap = this.buildSnapshot(match);
    this.broadcastToMatch(match, { type: 'match_found', match: snap });

    match.countdownTimer = setTimeout(() => {
      this.startMatch(matchId);
    }, this.countdownMs);

    return snap;
  }

  private startMatch(matchId: string): void {
    const match = this.matches.get(matchId);
    if (!match || match.status !== 'countdown') return;

    match.status = 'active';
    match.startedAt = Date.now();
    this.broadcastToMatch(match, { type: 'match_update', match: this.buildSnapshot(match) });

    // Launch real AI bot solvers on server timers
    for (const [botId] of match.bots) {
      this.scheduleNextBotStep(matchId, botId);
    }
  }

  private scheduleNextBotStep(matchId: string, botId: string): void {
    const match = this.matches.get(matchId);
    if (!match || match.status !== 'active') return;
    const botEntry = match.bots.get(botId);
    const participant = match.participants.find((p) => p.id === botId);
    if (!botEntry || !participant || participant.completed) return;

    const delay = botEntry.solver.nextDelayMs();
    botEntry.timer = setTimeout(() => {
      this.executeBotMove(matchId, botId);
    }, delay);
  }

  private executeBotMove(matchId: string, botId: string): void {
    const match = this.matches.get(matchId);
    if (!match || match.status !== 'active') return;
    const botEntry = match.bots.get(botId);
    const participant = match.participants.find((p) => p.id === botId);
    if (!botEntry || !participant || participant.completed) return;

    const step = botEntry.solver.stepBoard(participant.board);
    if (!step) return;

    // Validate bot move with the exact same legal move check used for humans
    if (!isLegalMove(participant.board, match.gridSize, step.tileIndex)) {
      return;
    }

    participant.board = step.board;
    participant.moves += 1;
    participant.correctTiles = countCorrectTiles(participant.board);

    if (isSolved(participant.board)) {
      participant.completed = true;
      participant.completionTimeMs = Math.max(100, Date.now() - (match.startedAt ?? Date.now()));
    }

    const finished = this.checkMatchCompletion(match);
    if (!finished) {
      this.broadcastToMatch(match, { type: 'match_update', match: this.buildSnapshot(match) });
      if (!participant.completed) {
        this.scheduleNextBotStep(matchId, botId);
      }
    }
  }

  public handlePlayerMove(playerId: string, matchId: string, tileIndex: number): void {
    const match = this.matches.get(matchId);
    if (!match) {
      this.sendToPlayer(playerId, { type: 'error', code: 'MATCH_NOT_FOUND', message: 'Match not found.' });
      return;
    }
    const participant = match.participants.find((p) => p.id === playerId && !p.isBot);
    if (!participant) {
      this.sendToPlayer(playerId, { type: 'error', code: 'NOT_IN_MATCH', message: 'You are not in this match.' });
      return;
    }
    if (match.status !== 'active') {
      this.sendToPlayer(playerId, {
        type: 'move_rejected',
        matchId,
        reason: match.status === 'countdown' ? 'Match countdown still in progress.' : 'Match has already ended.',
        authoritativeBoard: participant.board.slice(),
        authoritativeMoves: participant.moves,
      });
      return;
    }
    if (participant.completed) {
      return;
    }

    const applied = applyMove(participant.board, match.gridSize, tileIndex);
    if (!applied) {
      this.sendToPlayer(playerId, {
        type: 'move_rejected',
        matchId,
        reason: 'Illegal sliding move.',
        authoritativeBoard: participant.board.slice(),
        authoritativeMoves: participant.moves,
      });
      return;
    }

    participant.board = applied.board;
    participant.moves += 1;
    participant.correctTiles = countCorrectTiles(participant.board);

    if (isSolved(participant.board)) {
      participant.completed = true;
      participant.completionTimeMs = Math.max(100, Date.now() - (match.startedAt ?? Date.now()));
    }

    const finished = this.checkMatchCompletion(match);
    if (!finished) {
      this.broadcastToMatch(match, { type: 'match_update', match: this.buildSnapshot(match) });
    }
  }

  public handlePlayerDisconnect(playerId: string): void {
    const matchId = this.playerToMatch.get(playerId);
    if (!matchId) return;
    const match = this.matches.get(matchId);
    if (!match || match.status === 'finished') return;

    const participant = match.participants.find((p) => p.id === playerId);
    if (!participant) return;
    participant.connected = false;
    this.broadcastToMatch(match, { type: 'match_update', match: this.buildSnapshot(match) });

    // If ALL human participants have disconnected, clean up match after grace window
    const anyHumanConnected = match.participants.some((p) => !p.isBot && p.connected);
    if (!anyHumanConnected) {
      const grace = setTimeout(() => {
        const current = this.matches.get(matchId);
        if (!current || current.status === 'finished') return;
        const stillAnyConnected = current.participants.some((p) => !p.isBot && p.connected);
        if (!stillAnyConnected) {
          this.finalizeMatch(current, null, 'draw');
        }
      }, 25_000);
      grace.unref?.();
    }
  }

  public handlePlayerReconnect(playerId: string, matchId: string): MatchStateSnapshot | null {
    const match = this.matches.get(matchId);
    if (!match) return null;
    const participant = match.participants.find((p) => p.id === playerId && !p.isBot);
    if (!participant) return null;

    participant.connected = true;
    const snap = this.buildSnapshot(match);
    this.broadcastToMatch(match, { type: 'match_update', match: snap });
    return snap;
  }

  public handlePlayerForfeit(playerId: string, matchId: string): void {
    const match = this.matches.get(matchId);
    if (!match || match.status === 'finished') return;
    const participant = match.participants.find((p) => p.id === playerId && !p.isBot);
    if (!participant) return;

    if (match.mode === '1v1') {
      const opp = match.participants.find((p) => p.id !== playerId);
      this.finalizeMatch(match, opp?.id ?? null, opp?.team ?? null);
    } else {
      const oppTeam: 'A' | 'B' = participant.team === 'A' ? 'B' : 'A';
      this.finalizeMatch(match, null, oppTeam);
    }
  }

  private checkMatchCompletion(match: ActiveMatchInternal): boolean {
    if (match.status === 'finished' || match.resultsRecorded) return true;

    if (match.mode === '1v1') {
      const winner = match.participants.find((p) => p.completed);
      if (winner) {
        this.finalizeMatch(match, winner.id, winner.team);
        return true;
      }
      return false;
    }

    // 2v2 Team Battle: Both teammates must complete their puzzles; lowest combined time wins!
    const teamA = match.participants.filter((p) => p.team === 'A');
    const teamB = match.participants.filter((p) => p.team === 'B');
    const aDone = teamA.every((p) => p.completed && p.completionTimeMs !== null);
    const bDone = teamB.every((p) => p.completed && p.completionTimeMs !== null);
    const elapsedNow = Math.max(100, Date.now() - (match.startedAt ?? Date.now()));

    const sumTeam = (team: MatchParticipantState[]) =>
      team.reduce((acc, p) => acc + (p.completionTimeMs ?? 0), 0);

    const minPossibleTeamTime = (team: MatchParticipantState[]) =>
      team.reduce((acc, p) => acc + (p.completed && p.completionTimeMs !== null ? p.completionTimeMs : elapsedNow), 0);

    if (aDone && bDone) {
      const timeA = sumTeam(teamA);
      const timeB = sumTeam(teamB);
      const winnerTeam = timeA < timeB ? 'A' : timeB < timeA ? 'B' : 'draw';
      this.finalizeMatch(match, null, winnerTeam);
      return true;
    }

    // Early decisive finish: if one team has BOTH players done and the other team's minimum possible combined time already exceeds it
    if (aDone && minPossibleTeamTime(teamB) > sumTeam(teamA)) {
      this.finalizeMatch(match, null, 'A');
      return true;
    }
    if (bDone && minPossibleTeamTime(teamA) > sumTeam(teamB)) {
      this.finalizeMatch(match, null, 'B');
      return true;
    }

    return false;
  }

  private finalizeMatch(
    match: ActiveMatchInternal,
    winnerId: string | null,
    winnerTeam: 'A' | 'B' | 'draw' | null
  ): void {
    if (match.resultsRecorded) return;
    match.resultsRecorded = true;
    match.status = 'finished';
    match.finishedAt = Date.now();
    match.winnerId = winnerId;
    match.winnerTeam = winnerTeam;

    if (match.countdownTimer) clearTimeout(match.countdownTimer);
    for (const bot of match.bots.values()) {
      if (bot.timer) clearTimeout(bot.timer);
    }

    const snap = this.buildSnapshot(match);

    // Record validated multiplayer statistics & match history atomically in a single SQLite transaction
    try {
      this.db.runTransaction(() => {
        this.db.saveMatchHistory(
          match.matchId,
          match.mode,
          match.gridSize,
          winnerId,
          winnerTeam,
          match.startedAt ?? match.countdownEndAt,
          match.finishedAt!,
          JSON.stringify({
            participants: match.participants.map((p) => ({
              id: p.id,
              nickname: p.nickname,
              isBot: p.isBot,
              team: p.team,
              moves: p.moves,
              completed: p.completed,
              completionTimeMs: p.completionTimeMs,
            })),
          })
        );

        for (const p of match.participants) {
          if (p.isBot) continue;
          if (match.mode === '1v1') {
            if (winnerId) {
              this.db.recordDuelResult(p.id, p.id === winnerId, p.completionTimeMs);
            }
          } else if (match.mode === '2v2') {
            if (winnerTeam === 'A' || winnerTeam === 'B') {
              const teamTime = snap.teamTimesMs?.[p.team] ?? null;
              this.db.recordTeamResult(p.id, p.team === winnerTeam, teamTime);
            }
          }
        }
      });
    } catch {
      // Non-fatal persistence error should never block finish broadcast
    }

    this.broadcastToMatch(match, { type: 'match_finished', match: snap });

    // Free players from active match mapping & schedule memory cleanup
    for (const p of match.participants) {
      if (!p.isBot && this.playerToMatch.get(p.id) === match.matchId) {
        this.playerToMatch.delete(p.id);
      }
    }

    match.cleanupTimer = setTimeout(() => {
      this.matches.delete(match.matchId);
    }, 60_000);
  }

  private buildSnapshot(match: ActiveMatchInternal): MatchStateSnapshot {
    const teamA = match.participants.filter((p) => p.team === 'A');
    const teamB = match.participants.filter((p) => p.team === 'B');
    const teamATime = teamA.every((p) => p.completionTimeMs !== null)
      ? teamA.reduce((acc, p) => acc + (p.completionTimeMs ?? 0), 0)
      : null;
    const teamBTime = teamB.every((p) => p.completionTimeMs !== null)
      ? teamB.reduce((acc, p) => acc + (p.completionTimeMs ?? 0), 0)
      : null;

    return {
      matchId: match.matchId,
      mode: match.mode,
      imageRule: match.imageRule,
      gridSize: match.gridSize,
      status: match.status,
      countdownEndAt: match.countdownEndAt,
      startedAt: match.startedAt,
      finishedAt: match.finishedAt,
      winnerId: match.winnerId,
      winnerTeam: match.winnerTeam,
      teamTimesMs: match.mode === '2v2' ? { A: teamATime, B: teamBTime } : undefined,
      participants: match.participants.map((p) => ({
        ...p,
        board: p.board.slice(),
      })),
    };
  }

  private broadcastToMatch(match: ActiveMatchInternal, msg: ServerWsMessage): void {
    for (const p of match.participants) {
      if (!p.isBot) {
        this.sendToPlayer(p.id, msg);
      }
    }
  }

  public disposeAll(): void {
    for (const match of this.matches.values()) {
      if (match.countdownTimer) clearTimeout(match.countdownTimer);
      if (match.cleanupTimer) clearTimeout(match.cleanupTimer);
      for (const bot of match.bots.values()) {
        if (bot.timer) clearTimeout(bot.timer);
      }
    }
    this.matches.clear();
    this.playerToMatch.clear();
  }
}
