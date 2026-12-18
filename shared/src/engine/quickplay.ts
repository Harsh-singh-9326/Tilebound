import { CURATED_ARTWORK } from '../galleryCatalog.js';
import type {
  ArtworkVariant,
  ChallengeModifier,
  DifficultyTier,
  GridSize,
  QuickPlayRound,
} from '../types.js';
import { createSeededRng } from './puzzle.js';

const ALL_VARIANTS: ArtworkVariant[] = [
  'original',
  'anime',
  'retro',
  'pixel',
  'watercolor',
  'oil',
  'dark_fantasy',
];

const EARLY_MODIFIERS: ChallengeModifier[] = ['none', 'fog_of_mystery', 'mystery_reveal'];
const MID_MODIFIERS: ChallengeModifier[] = [
  'fog_of_mystery',
  'memory_challenge',
  'limited_moves',
  'time_attack',
  'hidden_reference',
  'mystery_reveal',
  'image_distortion',
];
const ADVANCED_MODIFIERS: ChallengeModifier[] = [
  'fog_of_mystery',
  'memory_challenge',
  'limited_moves',
  'time_attack',
  'hidden_reference',
  'mystery_reveal',
  'image_distortion',
  'blind_challenge',
];

/**
 * Dynamically generates a fair, smoothly scaling Quick Play Endless round for any level >= 1.
 */
export function generateQuickPlayRound(
  level: number,
  seed?: number,
  artworkIds?: string[]
): QuickPlayRound {
  const safeLevel = Math.max(1, Math.floor(level));
  const actualSeed = seed ?? ((Date.now() ^ (safeLevel * 2654435761)) >>> 0);
  const rng = createSeededRng(actualSeed);

  const pool = artworkIds && artworkIds.length > 0 ? artworkIds : CURATED_ARTWORK.map((a) => a.id);
  const artworkId = pool[Math.floor(rng() * pool.length)];

  let gridSize: GridSize;
  let difficulty: DifficultyTier;
  let modifier: ChallengeModifier;
  let shuffleMoves: number;
  let variant: ArtworkVariant;

  if (safeLevel <= 3) {
    gridSize = safeLevel <= 2 ? 3 : 4;
    difficulty = safeLevel === 1 ? 'Apprentice' : 'Standard';
    modifier = safeLevel === 1 ? 'none' : EARLY_MODIFIERS[Math.floor(rng() * EARLY_MODIFIERS.length)];
    shuffleMoves = gridSize === 3 ? 16 + safeLevel * 6 : 30 + safeLevel * 4;
    variant = rng() < 0.6 ? 'original' : ALL_VARIANTS[Math.floor(rng() * ALL_VARIANTS.length)];
  } else if (safeLevel <= 6) {
    gridSize = safeLevel <= 5 ? 4 : 5;
    difficulty = 'Adept';
    modifier = MID_MODIFIERS[Math.floor(rng() * MID_MODIFIERS.length)];
    shuffleMoves = gridSize === 4 ? 42 + safeLevel * 3 : 52 + safeLevel * 2;
    variant = ALL_VARIANTS[Math.floor(rng() * ALL_VARIANTS.length)];
  } else if (safeLevel <= 10) {
    gridSize = 5;
    difficulty = 'Expert';
    modifier = MID_MODIFIERS[Math.floor(rng() * MID_MODIFIERS.length)];
    shuffleMoves = 58 + (safeLevel - 6) * 5;
    variant = ALL_VARIANTS[Math.floor(rng() * ALL_VARIANTS.length)];
  } else if (safeLevel <= 15) {
    gridSize = safeLevel % 3 === 0 ? 6 : 5;
    difficulty = 'Master';
    modifier = ADVANCED_MODIFIERS[Math.floor(rng() * ADVANCED_MODIFIERS.length)];
    shuffleMoves = gridSize === 5 ? 72 + (safeLevel - 10) * 4 : 80 + (safeLevel - 10) * 4;
    variant = ALL_VARIANTS[Math.floor(rng() * ALL_VARIANTS.length)];
  } else if (safeLevel <= 20) {
    gridSize = 6;
    difficulty = 'Master';
    modifier = ADVANCED_MODIFIERS[Math.floor(rng() * ADVANCED_MODIFIERS.length)];
    shuffleMoves = 92 + (safeLevel - 15) * 4;
    variant = ALL_VARIANTS[Math.floor(rng() * ALL_VARIANTS.length)];
  } else {
    gridSize = 6;
    difficulty = 'Grandmaster';
    modifier = ADVANCED_MODIFIERS[Math.floor(rng() * ADVANCED_MODIFIERS.length)];
    shuffleMoves = Math.min(160, 112 + (safeLevel - 20) * 3);
    variant = ALL_VARIANTS[Math.floor(rng() * ALL_VARIANTS.length)];
  }

  // Fair par & restriction calculation proportional to gridSize and shuffleMoves
  const parMoves = Math.round(shuffleMoves * (gridSize === 3 ? 1.35 : gridSize === 4 ? 1.55 : gridSize === 5 ? 1.95 : 2.3));
  const parTimeSec = gridSize === 3 ? 45 : gridSize === 4 ? 115 : gridSize === 5 ? 225 : 360;

  let timeLimitSec: number | undefined;
  let moveLimit: number | undefined;

  if (modifier === 'time_attack') {
    timeLimitSec = Math.round(parTimeSec * 1.45);
  }
  if (modifier === 'limited_moves') {
    moveLimit = Math.round(parMoves * 1.55);
  }

  return {
    level: safeLevel,
    seed: actualSeed,
    artworkId,
    variant,
    gridSize,
    shuffleMoves,
    difficulty,
    modifier,
    timeLimitSec,
    moveLimit,
    parMoves,
    parTimeSec,
  };
}

/**
 * Generates the shared Daily Royal Challenge for a given YYYY-MM-DD UTC date string.
 * Every player worldwide receives the exact same artwork, grid, scramble seed, and modifier!
 */
export function getDailyDateKey(now = new Date()): string {
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function generateDailyRoyalChallenge(dateKey = getDailyDateKey()): QuickPlayRound & { dateKey: string } {
  let hash = 2166136261;
  for (let i = 0; i < dateKey.length; i++) {
    hash ^= dateKey.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const seed = hash >>> 0;
  const rng = createSeededRng(seed);

  const artwork = CURATED_ARTWORK[Math.floor(rng() * CURATED_ARTWORK.length)];
  const variant: ArtworkVariant = rng() < 0.55 ? 'original' : ALL_VARIANTS[Math.floor(rng() * ALL_VARIANTS.length)];
  const gridSize: GridSize = 4;
  const dailyMods: ChallengeModifier[] = ['none', 'fog_of_mystery', 'mystery_reveal', 'memory_challenge', 'time_attack'];
  const modifier = dailyMods[Math.floor(rng() * dailyMods.length)];
  const shuffleMoves = 46;
  const parMoves = 74;
  const parTimeSec = 115;

  return {
    dateKey,
    level: 1,
    seed,
    artworkId: artwork.id,
    variant,
    gridSize,
    shuffleMoves,
    difficulty: 'Adept',
    modifier,
    timeLimitSec: modifier === 'time_attack' ? 175 : undefined,
    parMoves,
    parTimeSec,
  };
}
