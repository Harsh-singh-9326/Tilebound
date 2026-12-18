export type GridSize = 3 | 4 | 5 | 6;

export type MoveDirection = 'up' | 'down' | 'left' | 'right';

export type ArtworkVariant =
  | 'original'
  | 'anime'
  | 'retro'
  | 'pixel'
  | 'watercolor'
  | 'oil'
  | 'dark_fantasy';

export type ArtworkCategory =
  | 'Fantasy'
  | 'Castles'
  | 'Royalty'
  | 'Dragons'
  | 'Magical Potions'
  | 'Fantasy Creatures'
  | 'Enchanted Forests'
  | 'Medieval Worlds'
  | 'Anime'
  | 'Historical Art'
  | 'Nature'
  | 'Animals'
  | 'Architecture'
  | 'Retro'
  | 'Pixel Art'
  | 'Mystery'
  | 'Abstract Art';

export interface ArtworkItem {
  id: string;
  title: string;
  category: ArtworkCategory;
  description: string;
  tags: string[];
  attribution: string;
  license: string;
  thumbnailUrl: string;
  downloadUrl: string;
  variants: Partial<Record<ArtworkVariant, string>> & { original: string };
  isCustom?: boolean;
  uploadedBy?: string;
}

export type ChallengeModifier =
  | 'none'
  | 'fog_of_mystery'
  | 'memory_challenge'
  | 'limited_moves'
  | 'time_attack'
  | 'hidden_reference'
  | 'mystery_reveal'
  | 'image_distortion'
  | 'blind_challenge';

export interface ModifierMeta {
  id: ChallengeModifier;
  name: string;
  shortLabel: string;
  description: string;
  scoreMultiplier: number;
}

export type DifficultyTier = 'Apprentice' | 'Standard' | 'Adept' | 'Expert' | 'Master' | 'Grandmaster';

export interface AdventureLevel {
  id: number;
  chapterId: number;
  name: string;
  locationName: string;
  locationType: 'village' | 'forest' | 'bridge' | 'tower' | 'cave' | 'ruins' | 'sanctuary' | 'citadel' | 'lair' | 'throne';
  mapX: number; // 0..100 percentage on retro fantasy world map
  mapY: number; // 0..100 percentage on retro fantasy world map
  artworkId: string;
  variant: ArtworkVariant;
  gridSize: GridSize;
  shuffleMoves: number;
  difficulty: DifficultyTier;
  modifier: ChallengeModifier;
  timeTargetSec: number;
  timeLimitSec?: number;
  moveTarget: number;
  moveLimit?: number;
  starThresholds: {
    threeStarTimeSec: number;
    twoStarTimeSec: number;
    threeStarMoves: number;
    twoStarMoves: number;
  };
  rewards: {
    coins: number;
    crowns: number;
    unlockBoardSkin?: string;
    unlockAvatar?: string;
  };
  lore: string;
}

export interface AdventureChapter {
  id: number;
  title: string;
  subtitle: string;
  levels: AdventureLevel[];
}

export interface QuickPlayRound {
  level: number;
  seed: number;
  artworkId: string;
  variant: ArtworkVariant;
  gridSize: GridSize;
  shuffleMoves: number;
  difficulty: DifficultyTier;
  modifier: ChallengeModifier;
  timeLimitSec?: number;
  moveLimit?: number;
  parMoves: number;
  parTimeSec: number;
}

export interface ScoreInput {
  gridSize: GridSize;
  elapsedMs: number;
  moves: number;
  parMoves: number;
  parTimeSec: number;
  modifier: ChallengeModifier;
  hintsUsed: number;
  peeksUsed: number;
  isPerfect?: boolean;
}

export interface ScoreBreakdown {
  basePoints: number;
  speedBonus: number;
  efficiencyBonus: number;
  modifierBonus: number;
  perfectBonus: number;
  hintPenalty: number;
  totalScore: number;
}

export type BotDifficulty = 'easy' | 'medium' | 'hard';

export type BattleModeType = '1v1' | '2v2';

export type BattleImageRule = 'exchange' | 'keep_own';

export interface PlayerIdentity {
  playerId: string;
  sessionToken: string;
  nickname: string;
  avatarId: string;
  referralCode?: string;
  referredByNickname?: string | null;
  createdAt: number;
}

export interface ReferralSummary {
  referralCode: string;
  referralCount: number;
  unclaimedCount: number;
  recentReferrals: {
    nickname: string;
    avatarId: string;
    joinedAt: number;
  }[];
}

export interface LocalPlayerProgress {
  coins: number;
  crowns: number;
  selectedBoardSkin: string;
  unlockedBoardSkins: string[];
  unlockedAvatars: string[];
  unlockedAchievements: string[];
  claimedChestMilestones: number[];
  adventureCompletions: Record<
    number,
    {
      stars: number;
      bestTimeMs: number;
      bestMoves: number;
      bestScore: number;
      completedAt: number;
    }
  >;
  quickPlay: {
    highestLevel: number;
    bestScore: number;
    bestTimeMs: number | null;
    totalSolved: number;
  };
  battleLocal: {
    duelWins: number;
    duelLosses: number;
    duelStreak: number;
    bestDuelTimeMs: number | null;
    teamWins: number;
    teamLosses: number;
    bestTeamCombinedMs: number | null;
  };
  solvedArtworks: Record<
    string,
    {
      artworkId: string;
      firstSolvedAt: number;
      solveCount: number;
      bestTimeMs: number;
      bestMoves: number;
      gridSize: GridSize;
    }
  >;
  ghostRuns: Record<
    string,
    {
      key: string;
      gridSize: GridSize;
      totalTimeMs: number;
      totalMoves: number;
      /** Millisecond timestamps for each move index (1..totalMoves) */
      moveTimestampsMs: number[];
      recordedAt: number;
    }
  >;
  dailyCompletedDates: Record<
    string,
    {
      timeMs: number;
      moves: number;
      score: number;
    }
  >;
  totalPuzzlesSolved: number;
  totalHintsUsed: number;
}

export interface GameSettings {
  musicVolume: number; // 0..1
  sfxVolume: number; // 0..1
  muted: boolean;
  reducedMotion: boolean;
  animationSpeed: 'snappy' | 'classic' | 'smooth';
  showTileNumbers: boolean;
  boardSkin: string;
}

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  icon: 'crown' | 'sword' | 'chest' | 'potion' | 'dragon' | 'star' | 'scroll' | 'shield' | 'key';
  coinReward: number;
  crownReward: number;
}

export interface RoyalTitleDef {
  id: string;
  name: string;
  minCrowns: number;
  minSolved: number;
  badgeColor: string;
}

export interface BoardSkinDef {
  id: string;
  name: string;
  description: string;
  costCoins: number;
  unlockNote?: string;
}

export interface PixelAvatarDef {
  id: string;
  name: string;
  role: string;
  costCoins: number;
}

// Multiplayer & Leaderboard Types

export interface MatchParticipantState {
  id: string; // playerId or botId
  nickname: string;
  avatarId: string;
  isBot: boolean;
  botDifficulty?: BotDifficulty;
  team: 'A' | 'B';
  slotIndex: number; // 0,1 for 1v1; 0,1,2,3 for 2v2
  selectedArtworkId: string;
  selectedArtworkUrl: string;
  selectedArtworkTitle: string;
  assignedArtworkId: string;
  assignedArtworkUrl: string;
  assignedArtworkTitle: string;
  assignedFromNickname: string;
  board: number[];
  moves: number;
  correctTiles: number;
  totalTiles: number;
  completed: boolean;
  completionTimeMs: number | null;
  connected: boolean;
}

export interface MatchStateSnapshot {
  matchId: string;
  mode: BattleModeType;
  imageRule: BattleImageRule;
  gridSize: GridSize;
  status: 'countdown' | 'active' | 'finished';
  countdownEndAt: number;
  startedAt: number | null;
  finishedAt: number | null;
  winnerId: string | null; // for 1v1
  winnerTeam: 'A' | 'B' | 'draw' | null; // for 2v2 or 1v1
  teamTimesMs?: { A: number | null; B: number | null };
  participants: MatchParticipantState[];
}

export type LeaderboardCategory = 'adventure' | 'quickplay' | '1v1' | '2v2' | 'daily';

export interface LeaderboardEntry {
  rank: number;
  playerId: string;
  nickname: string;
  avatarId: string;
  primaryValue: number;
  secondaryValue: number;
  tertiaryValue?: number;
  bestTimeMs?: number | null;
  updatedAt: number;
}
