import React, { useMemo, useState } from 'react';
import {
  calculateScore,
  CHALLENGE_MODIFIERS,
  generateDailyRoyalChallenge,
  generateQuickPlayRound,
  getDailyDateKey,
  type ArtworkItem,
  type ArtworkVariant,
  type GridSize,
} from '@royal-puzzle/shared';
import { useGame } from '../state/GameContext';
import { submitDailyScore, submitQuickPlayScore } from '../services/api';
import { PuzzleBoard, formatTimeMs, type PuzzleCompletionStats } from './PuzzleBoard';
import { ShareResultModal } from './ShareResultModal';
import { PixelCoin, PixelCrown, PixelPotion, PixelStar } from './PixelSprites';
import { soundEngine } from '../audio/soundEngine';

interface Props {
  mode: 'endless' | 'daily' | 'custom';
  customConfig?: {
    artwork: ArtworkItem;
    variant: ArtworkVariant;
    gridSize: GridSize;
  } | null;
  onBack: () => void;
}

const QP_RUN_STORAGE_KEY = 'rp_active_endless_run';

type QuickPlayTwistStyle = 'anime' | 'retro' | 'game_pixel' | 'black_and_white';

const TWIST_STYLE_META: Record<QuickPlayTwistStyle, { label: string; variant?: ArtworkVariant }> = {
  anime: { label: 'ANIME STYLE', variant: 'anime' },
  retro: { label: 'RETRO STYLE', variant: 'retro' },
  game_pixel: { label: '16-BIT GAME STYLE', variant: 'pixel' },
  black_and_white: { label: 'BLACK & WHITE NOIR' },
};

function pickRandomTwistLevel(): number {
  return 5 + Math.floor(Math.random() * 6); // Exactly ONE random level between 5 and 10
}

function pickRandomTwistStyle(): QuickPlayTwistStyle {
  const styles: QuickPlayTwistStyle[] = ['anime', 'retro', 'game_pixel', 'black_and_white'];
  return styles[Math.floor(Math.random() * styles.length)];
}

function loadSavedEndlessRun(): {
  level: number;
  seedSalt: number;
  totalRunScore: number;
  styleTwistLevel: number;
  styleTwistType: QuickPlayTwistStyle;
} | null {
  try {
    const raw = localStorage.getItem(QP_RUN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      level?: number;
      seedSalt?: number;
      totalRunScore?: number;
      styleTwistLevel?: number;
      styleTwistType?: QuickPlayTwistStyle;
    };
    if (typeof parsed.level === 'number' && parsed.level >= 1) {
      return {
        level: parsed.level,
        seedSalt: typeof parsed.seedSalt === 'number' ? parsed.seedSalt : 4242,
        totalRunScore: typeof parsed.totalRunScore === 'number' ? parsed.totalRunScore : 0,
        styleTwistLevel:
          typeof parsed.styleTwistLevel === 'number' && parsed.styleTwistLevel >= 5 && parsed.styleTwistLevel <= 10
            ? parsed.styleTwistLevel
            : pickRandomTwistLevel(),
        styleTwistType:
          parsed.styleTwistType && parsed.styleTwistType in TWIST_STYLE_META
            ? parsed.styleTwistType
            : pickRandomTwistStyle(),
      };
    }
  } catch {
    // Ignore storage read errors
  }
  return null;
}

export const QuickPlayMode: React.FC<Props> = ({ mode, customConfig, onBack }) => {
  const {
    identity,
    progress,
    settings,
    artworks,
    mutateProgress,
    recordSolvedArtwork,
    refreshGlobalStats,
    uploadCustomArtwork,
  } = useGame();

  const savedRun = mode === 'endless' ? loadSavedEndlessRun() : null;
  const [level, setLevel] = useState(savedRun?.level ?? 1);
  const [runSeedSalt, setRunSeedSalt] = useState(
    () => savedRun?.seedSalt ?? Math.floor(Math.random() * 1_000_000)
  );
  const [totalRunScore, setTotalRunScore] = useState(savedRun?.totalRunScore ?? 0);
  const [styleTwistLevel, setStyleTwistLevel] = useState<number>(
    () => savedRun?.styleTwistLevel ?? pickRandomTwistLevel()
  );
  const [styleTwistType, setStyleTwistType] = useState<QuickPlayTwistStyle>(
    () => savedRun?.styleTwistType ?? pickRandomTwistStyle()
  );
  const [playerUploadedArt, setPlayerUploadedArt] = useState<ArtworkItem | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [customGridSize, setCustomGridSize] = useState<GridSize>(customConfig?.gridSize ?? 4);
  const [showShare, setShowShare] = useState(false);
  const [gameOverReason, setGameOverReason] = useState<'time_expired' | 'moves_exhausted' | null>(null);
  const [lastClear, setLastClear] = useState<{
    score: number;
    elapsedMs: number;
    moves: number;
    coinsEarned: number;
  } | null>(null);

  const persistEndlessRun = (
    nextLevel: number,
    nextSalt: number,
    nextScore: number,
    twistLvl = styleTwistLevel,
    twistType = styleTwistType
  ) => {
    if (mode !== 'endless') return;
    try {
      localStorage.setItem(
        QP_RUN_STORAGE_KEY,
        JSON.stringify({
          level: nextLevel,
          seedSalt: nextSalt,
          totalRunScore: nextScore,
          styleTwistLevel: twistLvl,
          styleTwistType: twistType,
        })
      );
    } catch {
      // Ignore storage quota errors
    }
  };

  const handleQuickPlayPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || uploadingPhoto) return;
    setUploadingPhoto(true);
    try {
      const created = await uploadCustomArtwork(
        file,
        file.name.replace(/\.[^.]+$/, '').slice(0, 40) || 'My Quick Play Photo',
        'Mystery'
      );
      setPlayerUploadedArt(created);
    } catch {
      // Handled gracefully
    } finally {
      setUploadingPhoto(false);
    }
  };

  const todayKey = getDailyDateKey();

  const round = useMemo(() => {
    if (mode === 'daily') {
      return generateDailyRoyalChallenge(todayKey);
    }
    return generateQuickPlayRound(
      level,
      (runSeedSalt ^ (level * 2654435761)) >>> 0,
      artworks.map((a) => a.id)
    );
  }, [mode, todayKey, level, runSeedSalt, artworks]);

  const activeArtwork = useMemo(() => {
    if (mode === 'custom' && customConfig) return customConfig.artwork;
    if (mode === 'endless' && playerUploadedArt) return playerUploadedArt;
    return artworks.find((a) => a.id === round.artworkId) ?? artworks[0];
  }, [mode, customConfig, playerUploadedArt, artworks, round.artworkId]);

  // Single random surprise style-transformation level between Level 5 and Level 10 (NOT every level 5..10!)
  const isStyleTwistActive = mode === 'endless' && level === styleTwistLevel;
  const activeTwistMeta = isStyleTwistActive ? TWIST_STYLE_META[styleTwistType] : null;
  const activeVariant: ArtworkVariant =
    mode === 'custom' && customConfig
      ? customConfig.variant
      : isStyleTwistActive && activeTwistMeta?.variant && activeArtwork.variants[activeTwistMeta.variant]
        ? activeTwistMeta.variant
        : round.variant;
  const activeCssStyleTwist: 'none' | 'anime' | 'retro' | 'game_pixel' | 'black_and_white' =
    isStyleTwistActive
      ? styleTwistType === 'black_and_white' ||
        !(activeTwistMeta?.variant && activeArtwork.variants[activeTwistMeta.variant])
        ? styleTwistType
        : 'none'
      : 'none';
  const activeGridSize: GridSize = mode === 'custom' ? customGridSize : round.gridSize;
  const activeModifier = mode === 'custom' ? 'none' : round.modifier;
  const activeShuffleMoves =
    mode === 'custom'
      ? activeGridSize === 3
        ? 22
        : activeGridSize === 4
          ? 42
          : activeGridSize === 5
            ? 62
            : 84
      : round.shuffleMoves;

  const ghostKey =
    mode === 'daily'
      ? `daily:${todayKey}`
      : mode === 'custom'
        ? `art:${activeArtwork.id}:${activeGridSize}`
        : `qp:${level}`;
  const ghostRun = progress.ghostRuns[ghostKey] ?? null;

  const handleComplete = (stats: PuzzleCompletionStats) => {
    const breakdown = calculateScore({
      gridSize: activeGridSize,
      elapsedMs: stats.elapsedMs,
      moves: stats.moves,
      parMoves: mode === 'custom' ? activeShuffleMoves * 1.6 : round.parMoves,
      parTimeSec: mode === 'custom' ? activeGridSize * 35 : round.parTimeSec,
      modifier: activeModifier,
      hintsUsed: stats.hintsUsed,
      peeksUsed: stats.peeksUsed,
    });

    const coinsEarned = Math.round(65 + activeGridSize * 25 + (mode === 'daily' ? 120 : level * 15));
    const crownsEarned = mode === 'daily' ? 2 : level % 3 === 0 ? 2 : 1;

    recordSolvedArtwork(
      activeArtwork.id,
      activeGridSize,
      stats.elapsedMs,
      stats.moves,
      ghostKey,
      stats.moveTimestampsMs
    );

    if (mode === 'endless') {
      const nextCumulative = totalRunScore + breakdown.totalScore;
      setTotalRunScore(nextCumulative);
      mutateProgress((prev) => ({
        ...prev,
        coins: prev.coins + coinsEarned,
        crowns: prev.crowns + crownsEarned,
        quickPlay: {
          highestLevel: Math.max(prev.quickPlay.highestLevel, level),
          bestScore: Math.max(prev.quickPlay.bestScore, nextCumulative, breakdown.totalScore),
          bestTimeMs:
            prev.quickPlay.bestTimeMs === null
              ? stats.elapsedMs
              : Math.min(prev.quickPlay.bestTimeMs, stats.elapsedMs),
          totalSolved: prev.quickPlay.totalSolved + 1,
        },
      }));

      if (identity) {
        void submitQuickPlayScore(identity, {
          runId: stats.runId,
          startBoard: stats.startBoard,
          moveIndices: stats.moveIndices,
          level,
          gridSize: round.gridSize,
          elapsedMs: stats.elapsedMs,
          moves: stats.moves,
          parMoves: round.parMoves,
          parTimeSec: round.parTimeSec,
          modifier: round.modifier,
          hintsUsed: stats.hintsUsed,
          peeksUsed: stats.peeksUsed,
        })
          .then(() => refreshGlobalStats())
          .catch(() => {});
      }
      persistEndlessRun(level + 1, runSeedSalt, nextCumulative);
    } else if (mode === 'daily') {
      mutateProgress((prev) => {
        const existing = prev.dailyCompletedDates[todayKey];
        return {
          ...prev,
          coins: prev.coins + (existing ? 40 : coinsEarned),
          crowns: prev.crowns + (existing ? 0 : crownsEarned),
          dailyCompletedDates: {
            ...prev.dailyCompletedDates,
            [todayKey]:
              !existing || stats.elapsedMs < existing.timeMs
                ? { timeMs: stats.elapsedMs, moves: stats.moves, score: breakdown.totalScore }
                : existing,
          },
        };
      });
      if (identity) {
        void submitDailyScore(identity, {
          runId: stats.runId,
          startBoard: stats.startBoard,
          moveIndices: stats.moveIndices,
          dateKey: todayKey,
          elapsedMs: stats.elapsedMs,
          moves: stats.moves,
          hintsUsed: stats.hintsUsed,
          peeksUsed: stats.peeksUsed,
        })
          .then(() => refreshGlobalStats())
          .catch(() => {});
      }
    } else {
      mutateProgress((prev) => ({
        ...prev,
        coins: prev.coins + 60,
      }));
    }

    soundEngine.playVictoryFanfare();
    setLastClear({
      score: breakdown.totalScore,
      elapsedMs: stats.elapsedMs,
      moves: stats.moves,
      coinsEarned,
    });
  };

  const handleNextEndlessLevel = () => {
    soundEngine.playLevelUnlock();
    setLastClear(null);
    setGameOverReason(null);
    setLevel((l) => l + 1);
  };

  const handleNewRunFromLevel1 = () => {
    soundEngine.playMenuClick();
    const freshSalt = Math.floor(Math.random() * 1_000_000);
    const nextTwistLvl = pickRandomTwistLevel();
    const nextTwistStyle = pickRandomTwistStyle();
    setLastClear(null);
    setGameOverReason(null);
    setLevel(1);
    setTotalRunScore(0);
    setRunSeedSalt(freshSalt);
    setStyleTwistLevel(nextTwistLvl);
    setStyleTwistType(nextTwistStyle);
    persistEndlessRun(1, freshSalt, 0, nextTwistLvl, nextTwistStyle);
  };

  const handleNewRandomChallenge = () => {
    soundEngine.playMenuClick();
    const freshSalt = Math.floor(Math.random() * 1_000_000);
    setLastClear(null);
    setGameOverReason(null);
    setRunSeedSalt(freshSalt);
    persistEndlessRun(level, freshSalt, totalRunScore);
  };

  const imageUrl = activeArtwork.variants[activeVariant] ?? activeArtwork.variants.original;
  const modMeta = CHALLENGE_MODIFIERS[activeModifier];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button type="button" className="pixel-btn pixel-btn-sm" onClick={onBack}>
            ← Back
          </button>
          <div>
            <div className="pixel-label">
              {mode === 'daily'
                ? `DAILY ROYAL CHALLENGE • ${todayKey}`
                : mode === 'custom'
                  ? 'ROYAL GALLERY FREE PLAY'
                  : `QUICK PLAY ENDLESS • LEVEL ${level}`}
            </div>
            <h1 className="font-serif" style={{ fontSize: 24, color: 'var(--rp-gold-bright)' }}>
              {mode === 'daily'
                ? "Today's Shared Kingdom Seal"
                : mode === 'custom'
                  ? activeArtwork.title
                  : `${round.difficulty} Trial — ${modMeta.name}`}
            </h1>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          {mode === 'endless' && (
            <>
              <span className="pixel-badge">RUN SCORE: {totalRunScore.toLocaleString()}</span>
              <span className="pixel-badge">STYLE: {activeVariant.replace('_', ' ')}</span>
              <button type="button" className="pixel-btn pixel-btn-sm" onClick={handleNewRandomChallenge}>
                Reroll Level
              </button>
              {level > 1 && (
                <button type="button" className="pixel-btn pixel-btn-sm pixel-btn-burgundy" onClick={handleNewRunFromLevel1}>
                  New Run (LV 1)
                </button>
              )}
            </>
          )}
          {mode === 'custom' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span className="pixel-label">GRID:</span>
              {([3, 4, 5, 6] as GridSize[]).map((g) => (
                <button
                  key={g}
                  type="button"
                  className={`pixel-btn pixel-btn-sm ${customGridSize === g ? 'pixel-btn-gold' : ''}`}
                  onClick={() => {
                    soundEngine.playMenuClick();
                    setLastClear(null);
                    setCustomGridSize(g);
                  }}
                >
                  {g}×{g}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Quick Play Optional Custom Image Bar + Single-Level Style Twist Notice */}
      {mode === 'endless' && (
        <div
          className="rpg-panel"
          style={{
            padding: '10px 14px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 10,
          }}
        >
          <div style={{ fontSize: 14, color: 'var(--rp-parchment)' }}>
            {playerUploadedArt ? (
              <>
                Using your photo: <strong>{playerUploadedArt.title}</strong>
              </>
            ) : (
              'Want to solve your own photo in Quick Play? Upload an image anytime (optional).'
            )}
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <label className="pixel-btn pixel-btn-sm pixel-btn-midnight" style={{ cursor: 'pointer' }}>
              {uploadingPhoto ? 'Uploading...' : '+ Give My Own Image'}
              <input
                type="file"
                accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                onChange={handleQuickPlayPhotoUpload}
                style={{ display: 'none' }}
              />
            </label>
            {playerUploadedArt && (
              <button
                type="button"
                className="pixel-btn pixel-btn-sm"
                onClick={() => setPlayerUploadedArt(null)}
              >
                Use Random Gallery
              </button>
            )}
          </div>
        </div>
      )}

      {isStyleTwistActive && activeTwistMeta && (
        <div
          className="rpg-panel-burgundy"
          style={{ padding: '10px 14px', textAlign: 'center' }}
        >
          <div className="pixel-label" style={{ color: 'var(--rp-gold-bright)' }}>
            SPECIAL SURPRISE STYLE TWIST — {activeTwistMeta.label}!
          </div>
          <div style={{ fontSize: 15, color: 'var(--rp-parchment)', marginTop: 2 }}>
            Your puzzle image has been magically transformed into <strong>{activeTwistMeta.label}</strong> for this level — fix your transformed painting!
          </div>
        </div>
      )}

      <PuzzleBoard
        key={`${mode}-${level}-${runSeedSalt}-${activeArtwork.id}-${activeGridSize}-${activeVariant}-${activeCssStyleTwist}`}
        gridSize={activeGridSize}
        imageUrl={imageUrl}
        downloadUrl={activeArtwork.downloadUrl}
        artworkTitle={activeArtwork.title}
        shuffleMoves={activeShuffleMoves}
        seed={mode === 'daily' ? round.seed : undefined}
        modifier={activeModifier}
        imageStyleTwist={activeCssStyleTwist}
        timeLimitSec={mode === 'custom' ? undefined : round.timeLimitSec}
        moveLimit={mode === 'custom' ? undefined : round.moveLimit}
        boardSkin={settings.boardSkin}
        showTileNumbers={settings.showTileNumbers}
        ghostRun={ghostRun}
        onComplete={handleComplete}
        onFail={(reason) => {
          if (mode === 'endless') setGameOverReason(reason);
        }}
        extraSideContent={
          mode === 'endless' ? (
            <div className="rpg-panel-midnight" style={{ padding: 12 }}>
              <div className="pixel-label" style={{ marginBottom: 6 }}>
                ENDLESS RECORDS
              </div>
              <div style={{ fontSize: 14, display: 'grid', gap: 4 }}>
                <div>Personal Highest Level: LV {Math.max(progress.quickPlay.highestLevel, level)}</div>
                <div>Personal Best Score: {progress.quickPlay.bestScore.toLocaleString()}</div>
                <div>
                  Personal Best Time:{' '}
                  {progress.quickPlay.bestTimeMs ? formatTimeMs(progress.quickPlay.bestTimeMs) : '—'}
                </div>
              </div>
            </div>
          ) : null
        }
      />

      {gameOverReason && mode === 'endless' && (
        <div className="modal-backdrop">
          <div className="rpg-panel-burgundy modal-box animate-victory" style={{ maxWidth: 440, textAlign: 'center' }}>
            <div className="pixel-label" style={{ color: '#ff9c9c', marginBottom: 6 }}>
              ENDLESS RUN — GAME OVER
            </div>
            <h2 className="font-serif" style={{ fontSize: 28, color: 'var(--rp-gold-bright)', marginBottom: 8 }}>
              {gameOverReason === 'time_expired' ? 'The Royal Hourglass Emptied' : 'Move Allowance Exhausted'}
            </h2>
            <p style={{ color: 'var(--rp-parchment)', marginBottom: 14 }}>
              You reached <strong>Level {level}</strong> with a cumulative run score of{' '}
              <strong>{totalRunScore.toLocaleString()}</strong>!
            </p>
            <div style={{ display: 'flex', justifyContent: 'center', gap: 10, flexWrap: 'wrap' }}>
              <button type="button" className="pixel-btn pixel-btn-gold" onClick={handleNewRunFromLevel1}>
                New Endless Run (LV 1)
              </button>
              <button
                type="button"
                className="pixel-btn"
                onClick={() => {
                  setGameOverReason(null);
                  setRunSeedSalt((s) => s + 1);
                }}
              >
                Retry Level {level}
              </button>
            </div>
          </div>
        </div>
      )}

      {lastClear && (
        <div className="modal-backdrop">
          <div className="rpg-panel-burgundy modal-box animate-victory" style={{ maxWidth: 460, textAlign: 'center' }}>
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 6 }}>
              {mode === 'daily' ? <PixelStar size={34} filled /> : <PixelPotion size={34} />}
            </div>
            <div className="pixel-label">
              {mode === 'daily' ? 'DAILY SEAL COMPLETED!' : `LEVEL ${level} CLEARED!`}
            </div>
            <h2 className="font-serif" style={{ fontSize: 28, color: 'var(--rp-gold-bright)', margin: '6px 0 12px' }}>
              {activeArtwork.title}
            </h2>

            <div
              className="rpg-panel"
              style={{ padding: 12, display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginBottom: 14 }}
            >
              <div>
                <div className="pixel-label" style={{ fontSize: 9 }}>SCORE</div>
                <div className="font-pixel" style={{ fontSize: 15, color: 'var(--rp-gold-bright)' }}>
                  {lastClear.score.toLocaleString()}
                </div>
              </div>
              <div>
                <div className="pixel-label" style={{ fontSize: 9 }}>TIME</div>
                <div className="font-pixel" style={{ fontSize: 15 }}>{formatTimeMs(lastClear.elapsedMs)}</div>
              </div>
              <div>
                <div className="pixel-label" style={{ fontSize: 9 }}>MOVES</div>
                <div className="font-pixel" style={{ fontSize: 15 }}>{lastClear.moves}</div>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'center', gap: 12, marginBottom: 16 }}>
              <span className="pixel-badge">
                <PixelCoin size={14} /> +{lastClear.coinsEarned} GOLD
              </span>
              <span className="pixel-badge">
                <PixelCrown size={14} /> ADDED TO COLLECTION BOOK
              </span>
            </div>

            <div style={{ display: 'flex', justifyContent: 'center', gap: 10, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="pixel-btn pixel-btn-midnight"
                onClick={() => {
                  soundEngine.playMenuClick();
                  setShowShare(true);
                }}
              >
                Share Result Card
              </button>
              <a
                href={activeArtwork.downloadUrl}
                download={`${activeArtwork.id}.jpg`}
                className="pixel-btn pixel-btn-forest"
              >
                Download Art
              </a>
              {mode === 'endless' ? (
                <button type="button" className="pixel-btn pixel-btn-gold" onClick={handleNextEndlessLevel}>
                  Next Level (LV {level + 1}) →
                </button>
              ) : (
                <button
                  type="button"
                  className="pixel-btn pixel-btn-gold"
                  onClick={() => {
                    setLastClear(null);
                    setRunSeedSalt((s) => s + 1);
                  }}
                >
                  Replay (Ghost Challenge)
                </button>
              )}
              <button
                type="button"
                className="pixel-btn"
                onClick={() => {
                  setLastClear(null);
                  onBack();
                }}
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {showShare && lastClear && (
        <ShareResultModal
          artworkTitle={activeArtwork.title}
          imageUrl={imageUrl}
          gridSize={activeGridSize}
          elapsedMs={lastClear.elapsedMs}
          moves={lastClear.moves}
          score={lastClear.score}
          modeLabel={mode === 'daily' ? `Daily Seal ${todayKey}` : mode === 'endless' ? `Quick Play LV ${level}` : 'Royal Gallery'}
          sharePath={
            mode === 'daily'
              ? '/daily-challenge'
              : `/play?artwork=${encodeURIComponent(activeArtwork.id)}&grid=${activeGridSize}&variant=${activeVariant}`
          }
          onClose={() => setShowShare(false)}
        />
      )}
    </div>
  );
};
