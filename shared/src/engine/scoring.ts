import type { ChallengeModifier, ModifierMeta, ScoreBreakdown, ScoreInput } from '../types.js';

export const CHALLENGE_MODIFIERS: Record<ChallengeModifier, ModifierMeta> = {
  none: {
    id: 'none',
    name: 'Classic Royal',
    shortLabel: 'Classic',
    description: 'Standard sliding image puzzle with full reference artwork.',
    scoreMultiplier: 1.0,
  },
  fog_of_mystery: {
    id: 'fog_of_mystery',
    name: 'Fog of Mystery',
    shortLabel: 'Fog',
    description: 'Swirling ancient mist obscures portions of the reference artwork.',
    scoreMultiplier: 1.18,
  },
  memory_challenge: {
    id: 'memory_challenge',
    name: 'Memory Challenge',
    shortLabel: 'Memory',
    description: 'Study the original painting for 6 seconds before it fades into shadow.',
    scoreMultiplier: 1.32,
  },
  limited_moves: {
    id: 'limited_moves',
    name: 'Limited Moves',
    shortLabel: 'Move Cap',
    description: 'Restore the painting within a strict move allowance.',
    scoreMultiplier: 1.28,
  },
  time_attack: {
    id: 'time_attack',
    name: 'Time Attack',
    shortLabel: 'Timed',
    description: 'Complete the puzzle before the royal hourglass runs dry.',
    scoreMultiplier: 1.25,
  },
  hidden_reference: {
    id: 'hidden_reference',
    name: 'Hidden Reference',
    shortLabel: 'Brief Peek',
    description: 'Reference image stays veiled unless briefly summoned.',
    scoreMultiplier: 1.22,
  },
  mystery_reveal: {
    id: 'mystery_reveal',
    name: 'Mystery Reveal',
    shortLabel: 'Reveal',
    description: 'Each sector of the reference unlocks as its tile reaches its true position.',
    scoreMultiplier: 1.24,
  },
  image_distortion: {
    id: 'image_distortion',
    name: 'Image Distortion',
    shortLabel: 'Enchanted',
    description: 'An arcane parchment sepia/mirror lens warps the reference artwork.',
    scoreMultiplier: 1.2,
  },
  blind_challenge: {
    id: 'blind_challenge',
    name: 'Blind Challenge',
    shortLabel: 'Blind',
    description: 'No permanent reference image—rely on visual intuition and tile edges.',
    scoreMultiplier: 1.4,
  },
};

export function calculateScore(input: ScoreInput): ScoreBreakdown {
  const gridBaseMap: Record<number, number> = {
    3: 600,
    4: 1200,
    5: 2200,
    6: 3600,
  };
  const basePoints = gridBaseMap[input.gridSize] ?? 1000;

  const elapsedSec = Math.max(1, input.elapsedMs / 1000);
  const speedRatio = Math.max(0, Math.min(1.6, input.parTimeSec / elapsedSec));
  const speedBonus = Math.round(basePoints * 0.45 * Math.min(1.25, speedRatio));

  const moveRatio = Math.max(0, Math.min(1.5, input.parMoves / Math.max(1, input.moves)));
  const efficiencyBonus = Math.round(basePoints * 0.4 * Math.min(1.25, moveRatio));

  const modMeta = CHALLENGE_MODIFIERS[input.modifier] ?? CHALLENGE_MODIFIERS.none;
  const subTotal = basePoints + speedBonus + efficiencyBonus;
  const modifierBonus = Math.round(subTotal * (modMeta.scoreMultiplier - 1));

  const isPerfect =
    input.isPerfect ??
    (input.hintsUsed === 0 &&
      input.peeksUsed === 0 &&
      input.moves <= input.parMoves &&
      elapsedSec <= input.parTimeSec);
  const perfectBonus = isPerfect ? Math.round(basePoints * 0.25) : 0;

  const hintPenalty = input.hintsUsed * 140 + input.peeksUsed * 45;
  const totalScore = Math.max(
    100,
    basePoints + speedBonus + efficiencyBonus + modifierBonus + perfectBonus - hintPenalty
  );

  return {
    basePoints,
    speedBonus,
    efficiencyBonus,
    modifierBonus,
    perfectBonus,
    hintPenalty,
    totalScore,
  };
}
