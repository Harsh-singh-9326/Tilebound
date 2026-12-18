import type {
  AchievementDef,
  BoardSkinDef,
  LocalPlayerProgress,
  PixelAvatarDef,
  RoyalTitleDef,
} from '../types.js';

export const ROYAL_TITLES: RoyalTitleDef[] = [
  { id: 'apprentice', name: 'Apprentice', minCrowns: 0, minSolved: 0, badgeColor: '#a6967a' },
  { id: 'kingdom_explorer', name: 'Kingdom Explorer', minCrowns: 4, minSolved: 3, badgeColor: '#5f9a67' },
  { id: 'royal_strategist', name: 'Royal Strategist', minCrowns: 12, minSolved: 8, badgeColor: '#5882c4' },
  { id: 'master_of_riddles', name: 'Master of Riddles', minCrowns: 24, minSolved: 16, badgeColor: '#b5445e' },
  { id: 'grand_monarch', name: 'Grand Monarch', minCrowns: 40, minSolved: 28, badgeColor: '#e0b34c' },
];

export const PIXEL_AVATARS: PixelAvatarDef[] = [
  { id: 'squire', name: 'Royal Squire', role: 'Apprentice Knight', costCoins: 0 },
  { id: 'mage', name: 'Arcane Scholar', role: 'Court Enchanter', costCoins: 0 },
  { id: 'ranger', name: 'Glade Ranger', role: 'Forest Scout', costCoins: 0 },
  { id: 'bard', name: 'Velvet Bard', role: 'Palace Chronicler', costCoins: 0 },
  { id: 'alchemist', name: 'Crimson Alchemist', role: 'Potion Master', costCoins: 200 },
  { id: 'royal_knight', name: 'Gilded Paladin', role: 'Shield of the Keep', costCoins: 350 },
  { id: 'dragon_tamer', name: 'Wyrm Keeper', role: 'Vault Guardian', costCoins: 450 },
  { id: 'grand_monarch', name: 'Grand Monarch', role: 'Sovereign of Riddles', costCoins: 700 },
];

export const BOARD_SKINS: BoardSkinDef[] = [
  {
    id: 'royal_oak',
    name: 'Royal Oak & Gold',
    description: 'Classic gilded oak frame forged in the royal workshop.',
    costCoins: 0,
  },
  {
    id: 'crimson_velvet',
    name: 'Crimson Velvet Keep',
    description: 'Deep burgundy royal velvet lined with hammered brass rivets.',
    costCoins: 220,
  },
  {
    id: 'forest_emerald',
    name: 'Enchanted Emerald',
    description: 'Moss-carved woodland stone inlaid with elven gold.',
    costCoins: 320,
    unlockNote: 'Also unlocked at Adventure Level 5',
  },
  {
    id: 'midnight_astral',
    name: 'Midnight Astrolabe',
    description: 'Starlit midnight blue frame etched with celestial runes.',
    costCoins: 420,
  },
  {
    id: 'dragon_obsidian',
    name: 'Obsidian Wyrmscale',
    description: 'Charcoal volcanic stone veined with molten ember trim.',
    costCoins: 550,
    unlockNote: 'Also unlocked at Adventure Level 9',
  },
  {
    id: 'sovereign_gold',
    name: 'Sovereign Relic Gold',
    description: 'Pure antique gold filigree reserved for Masters of the Realm.',
    costCoins: 800,
    unlockNote: 'Also unlocked at Adventure Level 10',
  },
];

export const ACHIEVEMENTS: AchievementDef[] = [
  {
    id: 'first_solve',
    title: 'First Seal Restored',
    description: 'Complete your very first sliding image puzzle.',
    icon: 'key',
    coinReward: 80,
    crownReward: 1,
  },
  {
    id: 'three_star_tactician',
    title: 'Flawless Sovereign',
    description: 'Earn a 3-star rating on any Adventure Mode level.',
    icon: 'star',
    coinReward: 120,
    crownReward: 2,
  },
  {
    id: 'adventure_halfway',
    title: 'Warden of the Bridge',
    description: 'Complete at least 5 levels in Adventure Mode.',
    icon: 'shield',
    coinReward: 200,
    crownReward: 3,
  },
  {
    id: 'adventure_master',
    title: 'Conqueror of Chapter I',
    description: 'Complete all 10 levels in Adventure Mode Chapter I.',
    icon: 'crown',
    coinReward: 500,
    crownReward: 6,
  },
  {
    id: 'quickplay_streak_5',
    title: 'Endless Voyager',
    description: 'Reach Level 5 in Quick Play Endless Mode.',
    icon: 'scroll',
    coinReward: 180,
    crownReward: 2,
  },
  {
    id: 'duel_victor',
    title: 'Champion of the Duel',
    description: 'Win your first 1v1 Instant Duel match.',
    icon: 'sword',
    coinReward: 160,
    crownReward: 2,
  },
  {
    id: 'team_victor',
    title: 'Banner of Unity',
    description: 'Win a 2v2 Team Battle alongside your ally.',
    icon: 'dragon',
    coinReward: 220,
    crownReward: 3,
  },
  {
    id: 'daily_challenger',
    title: 'Keeper of the Daily Seal',
    description: 'Complete a Daily Royal Challenge.',
    icon: 'potion',
    coinReward: 140,
    crownReward: 2,
  },
  {
    id: 'collector_6',
    title: 'Royal Archivist',
    description: 'Collect 6 unique solved artworks in your Collection Book.',
    icon: 'chest',
    coinReward: 250,
    crownReward: 3,
  },
];

export interface MysteryChestMilestone {
  puzzlesRequired: number;
  name: string;
  coins: number;
  crowns: number;
  bonusSkinId?: string;
  bonusAvatarId?: string;
}

export const MYSTERY_CHEST_MILESTONES: MysteryChestMilestone[] = [
  { puzzlesRequired: 3, name: 'Bronze Squire Chest', coins: 150, crowns: 2 },
  { puzzlesRequired: 7, name: 'Silver Knight Chest', coins: 260, crowns: 3, bonusSkinId: 'crimson_velvet' },
  { puzzlesRequired: 12, name: 'Emerald Relic Chest', coins: 400, crowns: 5, bonusAvatarId: 'dragon_tamer' },
  { puzzlesRequired: 20, name: 'Astral Sovereign Chest', coins: 600, crowns: 7, bonusSkinId: 'midnight_astral' },
];

export function getRoyalTitle(crowns: number, totalSolved: number): RoyalTitleDef {
  let current = ROYAL_TITLES[0];
  for (const title of ROYAL_TITLES) {
    if (crowns >= title.minCrowns && totalSolved >= title.minSolved) {
      current = title;
    }
  }
  return current;
}

export function createInitialLocalProgress(): LocalPlayerProgress {
  return {
    coins: 120,
    crowns: 0,
    selectedBoardSkin: 'royal_oak',
    unlockedBoardSkins: ['royal_oak'],
    unlockedAvatars: ['squire', 'mage', 'ranger', 'bard'],
    unlockedAchievements: [],
    claimedChestMilestones: [],
    adventureCompletions: {},
    quickPlay: {
      highestLevel: 0,
      bestScore: 0,
      bestTimeMs: null,
      totalSolved: 0,
    },
    battleLocal: {
      duelWins: 0,
      duelLosses: 0,
      duelStreak: 0,
      bestDuelTimeMs: null,
      teamWins: 0,
      teamLosses: 0,
      bestTeamCombinedMs: null,
    },
    solvedArtworks: {},
    ghostRuns: {},
    dailyCompletedDates: {},
    totalPuzzlesSolved: 0,
    totalHintsUsed: 0,
  };
}

export function evaluateNewAchievements(progress: LocalPlayerProgress): AchievementDef[] {
  const already = new Set(progress.unlockedAchievements);
  const newlyUnlocked: AchievementDef[] = [];

  const check = (id: string, condition: boolean) => {
    if (condition && !already.has(id)) {
      const def = ACHIEVEMENTS.find((a) => a.id === id);
      if (def) newlyUnlocked.push(def);
    }
  };

  const adventureIds = Object.keys(progress.adventureCompletions).map(Number);
  const hasThreeStar = Object.values(progress.adventureCompletions).some((c) => c.stars >= 3);

  check('first_solve', progress.totalPuzzlesSolved >= 1);
  check('three_star_tactician', hasThreeStar);
  check('adventure_halfway', adventureIds.length >= 5);
  check('adventure_master', adventureIds.length >= 10);
  check('quickplay_streak_5', progress.quickPlay.highestLevel >= 5);
  check('duel_victor', progress.battleLocal.duelWins >= 1);
  check('team_victor', progress.battleLocal.teamWins >= 1);
  check('daily_challenger', Object.keys(progress.dailyCompletedDates).length >= 1);
  check('collector_6', Object.keys(progress.solvedArtworks).length >= 6);

  return newlyUnlocked;
}
