import React, { useMemo, useState } from 'react';
import {
  ADVENTURE_CHAPTERS,
  calculateAdventureStars,
  calculateScore,
  CHALLENGE_MODIFIERS,
  isAdventureLevelUnlocked,
  type AdventureLevel,
} from '@royal-puzzle/shared';
import { useGame } from '../state/GameContext';
import { submitAdventureScore } from '../services/api';
import { PuzzleBoard, formatTimeMs, type PuzzleCompletionStats } from './PuzzleBoard';
import { ShareResultModal } from './ShareResultModal';
import { PixelCoin, PixelCrown, PixelKey, PixelStar, PixelSword } from './PixelSprites';
import { soundEngine } from '../audio/soundEngine';

export const AdventureMode: React.FC<{ onBack: () => void }> = ({ onBack }) => {
  const {
    identity,
    progress,
    settings,
    artworks,
    mutateProgress,
    recordSolvedArtwork,
    pushToast,
    refreshGlobalStats,
  } = useGame();

  const [chapterIndex, setChapterIndex] = useState(0);
  const chapter = ADVENTURE_CHAPTERS[chapterIndex] ?? ADVENTURE_CHAPTERS[0];
  const [selectedLevelId, setSelectedLevelId] = useState<number>(() => {
    // Focus next uncompleted unlocked level
    const next = chapter.levels.find(
      (l) => isAdventureLevelUnlocked(l.id, progress.adventureCompletions) && !progress.adventureCompletions[l.id]
    );
    return next ? next.id : 1;
  });
  const [playingLevel, setPlayingLevel] = useState<AdventureLevel | null>(null);
  const [showShare, setShowShare] = useState(false);
  const [resultModal, setResultModal] = useState<{
    level: AdventureLevel;
    stars: 1 | 2 | 3;
    score: number;
    elapsedMs: number;
    moves: number;
    firstTimeClear: boolean;
  } | null>(null);

  const selectedLevel = useMemo(
    () => chapter.levels.find((l) => l.id === selectedLevelId) ?? chapter.levels[0],
    [chapter, selectedLevelId]
  );

  const getArt = (artId: string) => artworks.find((a) => a.id === artId) ?? artworks[0];

  const handleComplete = (level: AdventureLevel, stats: PuzzleCompletionStats) => {
    const stars = calculateAdventureStars(level, stats.elapsedMs, stats.moves, stats.hintsUsed);
    const breakdown = calculateScore({
      gridSize: level.gridSize,
      elapsedMs: stats.elapsedMs,
      moves: stats.moves,
      parMoves: level.moveTarget,
      parTimeSec: level.timeTargetSec,
      modifier: level.modifier,
      hintsUsed: stats.hintsUsed,
      peeksUsed: stats.peeksUsed,
    });

    const prevComp = progress.adventureCompletions[level.id];
    const firstTimeClear = !prevComp;
    const coinGain = firstTimeClear ? level.rewards.coins : Math.round(level.rewards.coins * 0.35);
    const crownGain = firstTimeClear ? level.rewards.crowns : Math.max(0, stars - (prevComp?.stars ?? 0));

    recordSolvedArtwork(
      level.artworkId,
      level.gridSize,
      stats.elapsedMs,
      stats.moves,
      `adventure:${level.id}`,
      stats.moveTimestampsMs
    );

    let totalStarsAfter = 0;
    mutateProgress((prev) => {
      const existing = prev.adventureCompletions[level.id];
      const updatedMap = {
        ...prev.adventureCompletions,
        [level.id]: existing
          ? {
              stars: Math.max(existing.stars, stars),
              bestTimeMs: Math.min(existing.bestTimeMs, stats.elapsedMs),
              bestMoves: Math.min(existing.bestMoves, stats.moves),
              bestScore: Math.max(existing.bestScore, breakdown.totalScore),
              completedAt: Date.now(),
            }
          : {
              stars,
              bestTimeMs: stats.elapsedMs,
              bestMoves: stats.moves,
              bestScore: breakdown.totalScore,
              completedAt: Date.now(),
            },
      };
      totalStarsAfter = Object.values(updatedMap).reduce((s, v) => s + v.stars, 0);

      const nextSkins =
        firstTimeClear && level.rewards.unlockBoardSkin && !prev.unlockedBoardSkins.includes(level.rewards.unlockBoardSkin)
          ? [...prev.unlockedBoardSkins, level.rewards.unlockBoardSkin]
          : prev.unlockedBoardSkins;

      const nextAvatars =
        firstTimeClear && level.rewards.unlockAvatar && !prev.unlockedAvatars.includes(level.rewards.unlockAvatar)
          ? [...prev.unlockedAvatars, level.rewards.unlockAvatar]
          : prev.unlockedAvatars;

      return {
        ...prev,
        coins: prev.coins + coinGain,
        crowns: prev.crowns + crownGain,
        unlockedBoardSkins: nextSkins,
        unlockedAvatars: nextAvatars,
        adventureCompletions: updatedMap,
      };
    });

    if (firstTimeClear && level.id < 10) {
      soundEngine.playLevelUnlock();
    } else {
      soundEngine.playVictoryFanfare();
    }

    if (firstTimeClear && level.rewards.unlockBoardSkin) {
      pushToast('Board Skin Unlocked!', `Reward earned for clearing Level ${level.id}!`);
    }
    if (firstTimeClear && level.rewards.unlockAvatar) {
      pushToast('Pixel Avatar Unlocked!', `New royal avatar earned at Level ${level.id}!`);
    }

    if (identity) {
      void submitAdventureScore(identity, {
        runId: stats.runId,
        startBoard: stats.startBoard,
        moveIndices: stats.moveIndices,
        levelId: level.id,
        elapsedMs: stats.elapsedMs,
        moves: stats.moves,
        hintsUsed: stats.hintsUsed,
        peeksUsed: stats.peeksUsed,
        totalStars: Math.max(stars, totalStarsAfter),
      })
        .then(() => refreshGlobalStats())
        .catch(() => {
          // Offline safe
        });
    }

    setResultModal({
      level,
      stars,
      score: breakdown.totalScore,
      elapsedMs: stats.elapsedMs,
      moves: stats.moves,
      firstTimeClear,
    });
  };

  if (playingLevel) {
    const art = getArt(playingLevel.artworkId);
    const ghost = progress.ghostRuns[`adventure:${playingLevel.id}`] ?? null;

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
          <button
            type="button"
            className="pixel-btn pixel-btn-sm"
            onClick={() => {
              soundEngine.playMenuClick();
              setPlayingLevel(null);
              setResultModal(null);
            }}
          >
            ← Back to World Map
          </button>
          <div className="pixel-badge">
            LEVEL {playingLevel.id} • {playingLevel.locationName} • {playingLevel.difficulty}
          </div>
        </div>

        <PuzzleBoard
          key={`adv-${playingLevel.id}`}
          gridSize={playingLevel.gridSize}
          imageUrl={art.variants[playingLevel.variant] ?? art.variants.original}
          downloadUrl={art.downloadUrl}
          artworkTitle={art.title}
          shuffleMoves={playingLevel.shuffleMoves}
          modifier={playingLevel.modifier}
          timeLimitSec={playingLevel.timeLimitSec}
          moveLimit={playingLevel.moveLimit}
          boardSkin={settings.boardSkin}
          showTileNumbers={settings.showTileNumbers}
          ghostRun={ghost}
          onComplete={(stats) => handleComplete(playingLevel, stats)}
          extraSideContent={
            <div className="rpg-parchment" style={{ padding: 12 }}>
              <div className="font-pixel" style={{ fontSize: 10, color: '#6b1d30', marginBottom: 4 }}>
                QUEST TARGETS
              </div>
              <div style={{ fontSize: 14 }}>
                3★ Goal: ≤ {playingLevel.starThresholds.threeStarTimeSec}s & ≤{' '}
                {playingLevel.starThresholds.threeStarMoves} moves (0 hints)
              </div>
              <p style={{ fontSize: 14, fontStyle: 'italic', marginTop: 6, color: '#4d3624' }}>
                “{playingLevel.lore}”
              </p>
            </div>
          }
        />

        {resultModal && (
          <div className="modal-backdrop">
            <div className="rpg-panel-burgundy modal-box animate-victory" style={{ maxWidth: 460, textAlign: 'center' }}>
              <div className="pixel-label" style={{ marginBottom: 6 }}>
                STRONGHOLD RESTORED!
              </div>
              <h2 className="font-serif" style={{ fontSize: 28, color: 'var(--rp-gold-bright)', marginBottom: 10 }}>
                Level {resultModal.level.id}: {resultModal.level.name}
              </h2>

              <div style={{ display: 'flex', justifyContent: 'center', gap: 10, marginBottom: 14 }}>
                {[1, 2, 3].map((n) => (
                  <PixelStar key={n} size={34} filled={n <= resultModal.stars} />
                ))}
              </div>

              <div
                className="rpg-panel"
                style={{
                  padding: 12,
                  display: 'grid',
                  gridTemplateColumns: 'repeat(3, 1fr)',
                  gap: 8,
                  marginBottom: 16,
                }}
              >
                <div>
                  <div className="pixel-label" style={{ fontSize: 9 }}>SCORE</div>
                  <div className="font-pixel" style={{ fontSize: 14, color: 'var(--rp-gold-bright)' }}>
                    {resultModal.score.toLocaleString()}
                  </div>
                </div>
                <div>
                  <div className="pixel-label" style={{ fontSize: 9 }}>TIME</div>
                  <div className="font-pixel" style={{ fontSize: 14 }}>
                    {formatTimeMs(resultModal.elapsedMs)}
                  </div>
                </div>
                <div>
                  <div className="pixel-label" style={{ fontSize: 9 }}>MOVES</div>
                  <div className="font-pixel" style={{ fontSize: 14 }}>{resultModal.moves}</div>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'center', gap: 14, marginBottom: 18 }}>
                <span className="pixel-badge">
                  <PixelCoin size={14} /> +
                  {resultModal.firstTimeClear
                    ? resultModal.level.rewards.coins
                    : Math.round(resultModal.level.rewards.coins * 0.35)}{' '}
                  GOLD
                </span>
                <span className="pixel-badge">
                  <PixelCrown size={14} /> +
                  {resultModal.firstTimeClear ? resultModal.level.rewards.crowns : 0} CROWNS
                </span>
              </div>

              <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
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
                <button
                  type="button"
                  className="pixel-btn"
                  onClick={() => {
                    soundEngine.playMenuClick();
                    setResultModal(null);
                    setPlayingLevel(null);
                  }}
                >
                  World Map
                </button>
                {resultModal.level.id < 10 && (
                  <button
                    type="button"
                    className="pixel-btn pixel-btn-gold"
                    onClick={() => {
                      soundEngine.playMenuClick();
                      const nextLvl = chapter.levels.find((l) => l.id === resultModal.level.id + 1) ?? null;
                      setResultModal(null);
                      setPlayingLevel(nextLvl);
                      if (nextLvl) setSelectedLevelId(nextLvl.id);
                    }}
                  >
                    Next Stronghold →
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {showShare && resultModal && (
          <ShareResultModal
            artworkTitle={getArt(resultModal.level.artworkId).title}
            imageUrl={
              getArt(resultModal.level.artworkId).variants[resultModal.level.variant] ??
              getArt(resultModal.level.artworkId).variants.original
            }
            gridSize={resultModal.level.gridSize}
            elapsedMs={resultModal.elapsedMs}
            moves={resultModal.moves}
            score={resultModal.score}
            modeLabel={`Adventure Level ${resultModal.level.id}`}
            sharePath={`/play?artwork=${encodeURIComponent(resultModal.level.artworkId)}&grid=${resultModal.level.gridSize}`}
            onClose={() => setShowShare(false)}
          />
        )}
      </div>
    );
  }

  const totalStars = Object.values(progress.adventureCompletions).reduce((s, v) => s + v.stars, 0);
  const selectedUnlocked = isAdventureLevelUnlocked(selectedLevel.id, progress.adventureCompletions);
  const selectedComp = progress.adventureCompletions[selectedLevel.id];
  const selectedArt = getArt(selectedLevel.artworkId);
  const selectedMod = CHALLENGE_MODIFIERS[selectedLevel.modifier];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button type="button" className="pixel-btn pixel-btn-sm" onClick={onBack}>
            ← Home
          </button>
          <div>
            <div className="pixel-label">ADVENTURE MODE • CHAPTER I</div>
            <h1 className="font-serif" style={{ fontSize: 26, color: 'var(--rp-gold-bright)' }}>
              {chapter.title}
            </h1>
          </div>
        </div>
        <div className="pixel-badge" style={{ fontSize: 12, padding: '6px 12px' }}>
          <PixelStar size={16} filled />
          {totalStars} / {chapter.levels.length * 3} STARS
        </div>
      </div>

      {/* CHAPTER SELECTION BAR */}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {ADVENTURE_CHAPTERS.map((ch, idx) => (
          <button
            key={ch.id}
            type="button"
            className={`pixel-btn pixel-btn-sm ${idx === chapterIndex ? 'pixel-btn-gold' : ''}`}
            onClick={() => {
              soundEngine.playMenuClick();
              setChapterIndex(idx);
            }}
          >
            Chapter {ch.id}: {ch.levels.length} Strongholds
          </button>
        ))}
      </div>

      {/* RETRO 16-BIT FANTASY WORLD MAP */}
      <div className="rpg-panel" style={{ padding: 14 }}>
        <div
          style={{
            position: 'relative',
            width: '100%',
            aspectRatio: '16 / 9',
            minHeight: 320,
            background: '#22362a',
            border: '3px solid var(--rp-gold-dark)',
            overflow: 'hidden',
          }}
        >
          {/* Pixel-Art Illustrated Kingdom World Map SVG */}
          <svg
            viewBox="0 0 1000 562"
            preserveAspectRatio="xMidYMid slice"
            shapeRendering="crispEdges"
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}
          >
            {/* Parchment Sea & Landmass */}
            <rect width="1000" height="562" fill="#182542" />
            {/* Sea pixel waves */}
            {[80, 210, 390, 510, 760, 890].map((wx, i) => (
              <rect key={i} x={wx} y={40 + (i % 3) * 180} width="32" height="5" fill="#243a63" />
            ))}
            {/* Kingdom Continent */}
            <polygon
              points="40,470 70,290 190,180 390,120 620,90 880,65 965,160 950,390 810,490 520,510 220,520"
              fill="#32593b"
            />
            <polygon
              points="70,450 110,300 220,210 420,155 640,125 860,95 935,175 915,375 785,465 510,480 230,490"
              fill="#3e6b46"
            />
            {/* Northern Mountain Range & Obsidian Peaks */}
            <polygon points="360,180 430,95 505,180" fill="#4f485e" />
            <polygon points="412,118 430,95 448,118" fill="#d9d4e3" />
            <polygon points="560,150 630,72 700,150" fill="#463f54" />
            <polygon points="614,94 630,72 646,94" fill="#d9d4e3" />
            <polygon points="750,150 830,58 910,150" fill="#3a2f47" />
            <polygon points="810,82 830,58 850,82" fill="#e6b65c" />
            {/* Winding Blue River */}
            <path
              d="M 410,160 Q 370,280 340,390 T 300,520"
              fill="none"
              stroke="#2a5a94"
              strokeWidth="22"
            />
            {/* Stone Bridge over River at Lv 3 */}
            <rect x="318" y="395" width="44" height="16" fill="#9c7a50" />
            {/* Enchanted Forest Clusters */}
            {[
              [180, 320], [210, 290], [250, 330], [160, 355],
              [500, 390], [560, 410], [670, 340], [720, 370],
            ].map(([fx, fy], idx) => (
              <g key={idx}>
                <rect x={fx - 3} y={fy + 10} width="6" height="10" fill="#52321d" />
                <polygon points={`${fx},${fy - 14} ${fx - 14},${fy + 12} ${fx + 14},${fy + 12}`} fill="#21422c" />
              </g>
            ))}
            {/* Volcanic Dragon Ridge around Lv 9 */}
            <polygon points="800,390 865,285 935,390" fill="#4a232b" />
            <polygon points="852,306 865,285 878,306" fill="#d95838" />
            {/* Royal Palace Citadel Silhouette at Lv 10 */}
            <rect x="896" y="88" width="44" height="36" fill="#2a1b2e" />
            <rect x="908" y="68" width="20" height="24" fill="#6e1d30" />
            <rect x="915" y="54" width="6" height="14" fill="#f0c456" />

            {/* Dotted Golden Quest Trail Connecting Level 1 -> Level 10 */}
            <polyline
              fill="none"
              stroke="#f2cd72"
              strokeWidth="5"
              strokeDasharray="10 10"
              points={chapter.levels.map((l) => `${l.mapX * 10},${l.mapY * 5.62}`).join(' ')}
            />
          </svg>

          {/* Interactive Stronghold Nodes */}
          {chapter.levels.map((lvl) => {
            const unlocked = isAdventureLevelUnlocked(lvl.id, progress.adventureCompletions);
            const comp = progress.adventureCompletions[lvl.id];
            const isSelected = lvl.id === selectedLevel.id;
            return (
              <button
                key={lvl.id}
                type="button"
                onClick={() => {
                  soundEngine.playMenuClick();
                  setSelectedLevelId(lvl.id);
                }}
                style={{
                  position: 'absolute',
                  left: `${lvl.mapX}%`,
                  top: `${lvl.mapY}%`,
                  transform: 'translate(-50%, -50%)',
                  width: isSelected ? 46 : 38,
                  height: isSelected ? 46 : 38,
                  background: comp
                    ? '#2b6642'
                    : unlocked
                      ? '#7d1e34'
                      : '#252028',
                  border: isSelected
                    ? '4px solid #fff0a8'
                    : unlocked
                      ? '3px solid var(--rp-gold)'
                      : '2px solid #59505e',
                  color: unlocked ? '#fff6dc' : '#8d8294',
                  fontFamily: 'var(--font-pixel)',
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  boxShadow: '0 4px 0 rgba(0,0,0,0.75)',
                  zIndex: isSelected ? 10 : 4,
                }}
                title={`Level ${lvl.id}: ${lvl.name} (${lvl.gridSize}×${lvl.gridSize})`}
              >
                <span>{lvl.id}</span>
                {comp && (
                  <span style={{ fontSize: 8, color: '#f7d872', lineHeight: 1 }}>
                    {'★'.repeat(comp.stars)}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* SELECTED STRONGHOLD PARCHMENT BRIEFING + LEVEL STRIP */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))',
          gap: 16,
          alignItems: 'stretch',
        }}
      >
        <div className="rpg-parchment" style={{ padding: 16, display: 'flex', gap: 14, flexWrap: 'wrap' }}>
          <img
            src={selectedArt.thumbnailUrl}
            alt={selectedArt.title}
            style={{
              width: 128,
              height: 128,
              objectFit: 'cover',
              border: '3px solid #3c2517',
              flexShrink: 0,
              filter: selectedUnlocked ? 'none' : 'grayscale(0.85) brightness(0.6)',
            }}
          />
          <div style={{ flex: 1, minWidth: 160, display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div className="font-pixel" style={{ fontSize: 10, color: '#7a1f34' }}>
              LEVEL {selectedLevel.id} • {selectedLevel.locationName.toUpperCase()}
            </div>
            <h2 className="font-serif" style={{ fontSize: 24, color: '#24140a' }}>
              {selectedLevel.name}
            </h2>
            <p style={{ fontSize: 15, color: '#3b2618' }}>{selectedLevel.lore}</p>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
              <span className="pixel-badge">{selectedLevel.gridSize}×{selectedLevel.gridSize} GRID</span>
              <span className="pixel-badge">{selectedLevel.difficulty}</span>
              <span className="pixel-badge">{selectedMod.name}</span>
              {selectedLevel.timeLimitSec && <span className="pixel-badge">LIMIT {selectedLevel.timeLimitSec}s</span>}
              {selectedLevel.moveLimit && <span className="pixel-badge">MAX {selectedLevel.moveLimit} MOVES</span>}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 8, flexWrap: 'wrap' }}>
              <span className="font-pixel" style={{ fontSize: 11, color: '#5c3a24' }}>
                REWARD: {selectedLevel.rewards.coins}G • {selectedLevel.rewards.crowns} CROWN
              </span>
              {selectedComp && (
                <span className="font-pixel" style={{ fontSize: 11, color: '#264d36' }}>
                  BEST: {formatTimeMs(selectedComp.bestTimeMs)} ({selectedComp.bestMoves} MOVES)
                </span>
              )}
            </div>

            <div style={{ marginTop: 10 }}>
              {selectedUnlocked ? (
                <button
                  type="button"
                  className="pixel-btn pixel-btn-gold"
                  onClick={() => {
                    soundEngine.playMenuClick();
                    setPlayingLevel(selectedLevel);
                  }}
                >
                  <PixelSword size={16} />
                  {selectedComp ? 'Replay Stronghold (Ghost Active)' : `Challenge Level ${selectedLevel.id}`}
                </button>
              ) : (
                <div className="font-pixel" style={{ fontSize: 11, color: '#7a1f34', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <PixelKey size={16} />
                  COMPLETE LEVEL {selectedLevel.id - 1} TO UNLOCK
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Quick Level Selector List + Chapter Extensibility */}
        <div className="rpg-panel" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div className="pixel-label">All Chapter I Strongholds</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 6 }}>
            {chapter.levels.map((lvl) => {
              const unlocked = isAdventureLevelUnlocked(lvl.id, progress.adventureCompletions);
              const comp = progress.adventureCompletions[lvl.id];
              const active = lvl.id === selectedLevel.id;
              return (
                <button
                  key={lvl.id}
                  type="button"
                  onClick={() => {
                    soundEngine.playMenuClick();
                    setSelectedLevelId(lvl.id);
                  }}
                  style={{
                    textAlign: 'left',
                    padding: '7px 9px',
                    background: active ? 'var(--rp-burgundy)' : '#17110e',
                    border: active ? '2px solid var(--rp-gold-bright)' : '2px solid #4a3520',
                    color: unlocked ? 'var(--rp-ivory)' : '#7a6f7f',
                    cursor: 'pointer',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 6,
                  }}
                >
                  <span className="font-pixel" style={{ fontSize: 10 }}>
                    {lvl.id}. {lvl.gridSize}×{lvl.gridSize}
                  </span>
                  <span className="font-pixel" style={{ fontSize: 9, color: comp ? '#f5d37e' : '#8e7c64' }}>
                    {comp ? '★'.repeat(comp.stars) : unlocked ? 'OPEN' : 'LOCK'}
                  </span>
                </button>
              );
            })}
          </div>
          <div style={{ marginTop: 'auto', paddingTop: 8, borderTop: '2px solid #3c2517', fontSize: 13, color: '#baa688' }}>
            Chapter II: Frostspire Empire — Architecture ready for future chapter expansions.
          </div>
        </div>
      </div>
    </div>
  );
};
