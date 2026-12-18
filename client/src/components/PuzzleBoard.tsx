import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  applyDirectionMove,
  applyMove,
  CHALLENGE_MODIFIERS,
  countCorrectTiles,
  generateScrambledBoard,
  getBestHintMove,
  getTileSliceMetrics,
  isLegalMove,
  isSolved,
  type ChallengeModifier,
  type GridSize,
} from '@royal-puzzle/shared';
import { soundEngine } from '../audio/soundEngine';
import { PixelCrown, PixelKey, PixelStar } from './PixelSprites';

export interface PuzzleCompletionStats {
  runId: string;
  startBoard: number[];
  moveIndices: number[];
  elapsedMs: number;
  moves: number;
  hintsUsed: number;
  peeksUsed: number;
  moveTimestampsMs: number[];
}

interface Props {
  gridSize: GridSize;
  imageUrl: string;
  downloadUrl?: string;
  artworkTitle: string;
  shuffleMoves?: number;
  seed?: number;
  modifier?: ChallengeModifier;
  imageStyleTwist?: 'none' | 'anime' | 'retro' | 'game_pixel' | 'black_and_white';
  timeLimitSec?: number;
  moveLimit?: number;
  boardSkin?: string;
  showTileNumbers?: boolean;
  allowPause?: boolean;
  allowHints?: boolean;
  allowRestart?: boolean;
  /** Optional ghost benchmark timestamps from player's personal best run */
  ghostRun?: {
    totalTimeMs: number;
    totalMoves: number;
    moveTimestampsMs: number[];
  } | null;
  /** Controlled multiplayer mode props */
  controlledBoard?: number[];
  controlledMoves?: number;
  controlledDisabled?: boolean;
  onControlledMove?: (tileIndex: number) => void;
  /** Single-player completion / failure callbacks */
  onComplete?: (stats: PuzzleCompletionStats) => void;
  onFail?: (reason: 'time_expired' | 'moves_exhausted') => void;
  topSideContent?: React.ReactNode;
  extraSideContent?: React.ReactNode;
}

export function formatTimeMs(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  const tenths = Math.floor((Math.max(0, ms) % 1000) / 100);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

interface MemoTileProps {
  tileVal: number;
  idx: number;
  curRow: number;
  curCol: number;
  gridSize: GridSize;
  tilePct: number;
  imageUrl: string;
  movable: boolean;
  isHinted: boolean;
  boardIsSolved: boolean;
  showTileNumbers: boolean;
  onPointerDown: (e: React.PointerEvent, idx: number) => void;
  onPointerUp: (e: React.PointerEvent, idx: number) => void;
}

/**
 * Memoized tile avoids re-rendering unaffected tiles during 100ms timer ticks
 * or rapid slides on 5x5 / 6x6 boards; only affected tiles update GPU transform.
 */
const MemoPuzzleTile = React.memo<MemoTileProps>(
  ({
    tileVal,
    idx,
    curRow,
    curCol,
    gridSize,
    tilePct,
    imageUrl,
    movable,
    isHinted,
    boardIsSolved,
    showTileNumbers,
    onPointerDown,
    onPointerUp,
  }) => {
    const slice = useMemo(() => getTileSliceMetrics(tileVal, gridSize), [tileVal, gridSize]);
    return (
      <div
        className={`puzzle-tile ${movable ? 'movable' : ''} ${isHinted ? 'hinted' : ''} ${
          boardIsSolved ? 'solved-reveal' : ''
        }`}
        style={{
          width: `${tilePct}%`,
          height: `${tilePct}%`,
          transform: `translate3d(${curCol * 100}%, ${curRow * 100}%, 0)`,
        }}
        onPointerDown={(e) => onPointerDown(e, idx)}
        onPointerUp={(e) => onPointerUp(e, idx)}
      >
        <div
          className="puzzle-tile-inner"
          style={{
            backgroundImage: `url(${imageUrl})`,
            backgroundSize: `${slice.bgSizePct}% ${slice.bgSizePct}%`,
            backgroundPosition: `${slice.bgPosXPct}% ${slice.bgPosYPct}%`,
          }}
        >
          {showTileNumbers && !boardIsSolved && <span className="tile-number-badge">{tileVal}</span>}
        </div>
      </div>
    );
  }
);

export const PuzzleBoard: React.FC<Props> = ({
  gridSize,
  imageUrl,
  downloadUrl,
  artworkTitle,
  shuffleMoves = 28,
  seed,
  modifier = 'none',
  imageStyleTwist = 'none',
  timeLimitSec,
  moveLimit,
  boardSkin = 'royal_oak',
  showTileNumbers = false,
  allowPause = true,
  allowHints = true,
  allowRestart = true,
  ghostRun = null,
  controlledBoard,
  controlledMoves,
  controlledDisabled = false,
  onControlledMove,
  onComplete,
  onFail,
  topSideContent,
  extraSideContent,
}) => {
  const isControlled = Array.isArray(controlledBoard);

  const [localBoard, setLocalBoard] = useState<number[]>(() =>
    isControlled ? controlledBoard : generateScrambledBoard(gridSize, shuffleMoves, seed).board
  );
  const [moves, setMoves] = useState(0);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [started, setStarted] = useState(false);
  const [paused, setPaused] = useState(false);
  const [solved, setSolved] = useState(false);
  const [failed, setFailed] = useState<'time_expired' | 'moves_exhausted' | null>(null);
  const [hintsUsed, setHintsUsed] = useState(0);
  const [peeksUsed, setPeeksUsed] = useState(0);
  const [hintTileIndex, setHintTileIndex] = useState<number | null>(null);
  const [previewActive, setPreviewActive] = useState(false);
  const [memoryCountdown, setMemoryCountdown] = useState(modifier === 'memory_challenge' ? 6 : 0);

  const startEpochRef = useRef<number | null>(null);
  const accumulatedMsRef = useRef<number>(0);
  const startBoardRef = useRef<number[]>(localBoard.slice());
  const moveIndicesRef = useRef<number[]>([]);
  const runIdRef = useRef<string>(`run_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`);
  const moveTimestampsRef = useRef<number[]>([]);
  const touchStartRef = useRef<{ x: number; y: number; tileIdx: number } | null>(null);
  const previewTimerRef = useRef<number | null>(null);
  const completedFiredRef = useRef(false);

  // Reset local puzzle when key parameters change
  useEffect(() => {
    if (isControlled) return;
    const { board: fresh } = generateScrambledBoard(gridSize, shuffleMoves, seed);
    setLocalBoard(fresh);
    startBoardRef.current = fresh.slice();
    moveIndicesRef.current = [];
    runIdRef.current = `run_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    setMoves(0);
    setElapsedMs(0);
    setStarted(false);
    setPaused(false);
    setSolved(false);
    setFailed(null);
    setHintsUsed(0);
    setPeeksUsed(0);
    setHintTileIndex(null);
    setPreviewActive(false);
    setMemoryCountdown(modifier === 'memory_challenge' ? 6 : 0);
    startEpochRef.current = null;
    accumulatedMsRef.current = 0;
    moveTimestampsRef.current = [];
    completedFiredRef.current = false;
  }, [isControlled, gridSize, shuffleMoves, seed, imageUrl, modifier]);

  const activeBoard = isControlled ? controlledBoard! : localBoard;
  const displayMoves = isControlled ? (controlledMoves ?? 0) : moves;
  const totalTiles = gridSize * gridSize - 1;
  const correctCount = useMemo(() => countCorrectTiles(activeBoard), [activeBoard]);
  const boardIsSolved = isControlled ? isSolved(activeBoard) : solved;

  // Memory challenge initial countdown
  useEffect(() => {
    if (modifier !== 'memory_challenge' || memoryCountdown <= 0 || paused || boardIsSolved) return;
    const t = window.setTimeout(() => setMemoryCountdown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [modifier, memoryCountdown, paused, boardIsSolved]);

  // High-precision game timer
  useEffect(() => {
    if (isControlled || !started || paused || solved || failed) return;
    if (startEpochRef.current === null) {
      startEpochRef.current = performance.now();
    }
    const interval = window.setInterval(() => {
      if (startEpochRef.current === null) return;
      const nowElapsed = accumulatedMsRef.current + (performance.now() - startEpochRef.current);
      setElapsedMs(nowElapsed);
      if (timeLimitSec && nowElapsed >= timeLimitSec * 1000) {
        setFailed('time_expired');
        soundEngine.playError();
        onFail?.('time_expired');
      }
    }, 100);
    return () => window.clearInterval(interval);
  }, [isControlled, started, paused, solved, failed, timeLimitSec, onFail]);

  const togglePause = useCallback(() => {
    if (!allowPause || isControlled || solved || failed) return;
    soundEngine.playMenuClick();
    setPaused((prev) => {
      if (!prev) {
        if (startEpochRef.current !== null) {
          accumulatedMsRef.current += performance.now() - startEpochRef.current;
          startEpochRef.current = null;
        }
      } else if (started) {
        startEpochRef.current = performance.now();
      }
      return !prev;
    });
  }, [allowPause, isControlled, solved, failed, started]);

  const handleRestart = useCallback(() => {
    if (!allowRestart || isControlled) return;
    soundEngine.playMenuClick();
    const { board: fresh } = generateScrambledBoard(gridSize, shuffleMoves, seed);
    setLocalBoard(fresh);
    startBoardRef.current = fresh.slice();
    moveIndicesRef.current = [];
    runIdRef.current = `run_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    setMoves(0);
    setElapsedMs(0);
    setStarted(false);
    setPaused(false);
    setSolved(false);
    setFailed(null);
    setHintsUsed(0);
    setPeeksUsed(0);
    setHintTileIndex(null);
    setMemoryCountdown(modifier === 'memory_challenge' ? 6 : 0);
    startEpochRef.current = null;
    accumulatedMsRef.current = 0;
    moveTimestampsRef.current = [];
    completedFiredRef.current = false;
  }, [allowRestart, isControlled, gridSize, shuffleMoves, seed, modifier]);

  const attemptMove = useCallback(
    (tileIndex: number) => {
      if (paused || boardIsSolved || failed || controlledDisabled) return;

      if (isControlled) {
        if (!isLegalMove(activeBoard, gridSize, tileIndex)) return;
        soundEngine.playTileSlide();
        onControlledMove?.(tileIndex);
        return;
      }

      const applied = applyMove(localBoard, gridSize, tileIndex);
      if (!applied) return;

      const now = performance.now();
      let currentElapsed = accumulatedMsRef.current;
      if (!started) {
        setStarted(true);
        startEpochRef.current = now;
        currentElapsed = 0;
      } else if (startEpochRef.current !== null) {
        currentElapsed = accumulatedMsRef.current + (now - startEpochRef.current);
      }

      const nextMoves = moves + 1;
      const prevCorrect = countCorrectTiles(localBoard);
      const nextCorrect = countCorrectTiles(applied.board);
      moveIndicesRef.current.push(tileIndex);
      moveTimestampsRef.current.push(Math.round(currentElapsed));
      setLocalBoard(applied.board);
      setMoves(nextMoves);
      setHintTileIndex(null);
      soundEngine.playTileSlide();
      if (nextCorrect > prevCorrect && !isSolved(applied.board)) {
        soundEngine.playTileSnap();
      }

      if (isSolved(applied.board)) {
        const finalMs = Math.max(500, Math.round(currentElapsed));
        setElapsedMs(finalMs);
        setSolved(true);
        soundEngine.playPuzzleComplete();
        if (!completedFiredRef.current) {
          completedFiredRef.current = true;
          onComplete?.({
            runId: runIdRef.current,
            startBoard: startBoardRef.current.slice(),
            moveIndices: moveIndicesRef.current.slice(),
            elapsedMs: finalMs,
            moves: nextMoves,
            hintsUsed,
            peeksUsed,
            moveTimestampsMs: moveTimestampsRef.current.slice(),
          });
        }
        return;
      }

      if (moveLimit && nextMoves >= moveLimit) {
        setFailed('moves_exhausted');
        soundEngine.playError();
        onFail?.('moves_exhausted');
      }
    },
    [
      paused,
      boardIsSolved,
      failed,
      controlledDisabled,
      isControlled,
      activeBoard,
      gridSize,
      onControlledMove,
      localBoard,
      started,
      moves,
      hintsUsed,
      peeksUsed,
      moveLimit,
      onComplete,
      onFail,
    ]
  );

  // Keyboard support (Arrow keys + WASD)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (paused || boardIsSolved || failed || controlledDisabled) return;

      let dir: 'up' | 'down' | 'left' | 'right' | null = null;
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') dir = 'up';
      else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') dir = 'down';
      else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') dir = 'left';
      else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') dir = 'right';
      if (!dir) return;

      e.preventDefault();
      const res = applyDirectionMove(activeBoard, gridSize, dir);
      if (res) {
        attemptMove(res.tileIndex);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeBoard, gridSize, paused, boardIsSolved, failed, controlledDisabled, attemptMove]);

  const handleHint = () => {
    if (!allowHints || isControlled || paused || solved || failed) return;
    const best = getBestHintMove(localBoard, gridSize);
    if (best !== null) {
      setHintTileIndex(best);
      setHintsUsed((h) => h + 1);
      soundEngine.playHint();
    }
  };

  const handlePreview = () => {
    if (paused || boardIsSolved || failed) return;
    soundEngine.playMenuClick();
    if (!isControlled) setPeeksUsed((p) => p + 1);
    setPreviewActive(true);
    if (previewTimerRef.current) window.clearTimeout(previewTimerRef.current);
    previewTimerRef.current = window.setTimeout(() => setPreviewActive(false), 2400);
  };

  useEffect(() => {
    return () => {
      if (previewTimerRef.current) window.clearTimeout(previewTimerRef.current);
    };
  }, []);

  // Touch swipe + tap handling on tiles (stable callbacks so MemoPuzzleTile avoids churn)
  const handleTilePointerDown = useCallback((e: React.PointerEvent, tileIdx: number) => {
    touchStartRef.current = { x: e.clientX, y: e.clientY, tileIdx };
  }, []);

  const handleTilePointerUp = useCallback(
    (e: React.PointerEvent, tileIdx: number) => {
      const start = touchStartRef.current;
      touchStartRef.current = null;
      if (!start) {
        attemptMove(tileIdx);
        return;
      }
      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;
      const dist = Math.hypot(dx, dy);

      if (dist < 18) {
        attemptMove(tileIdx);
        return;
      }

      const emptyIdx = activeBoard.indexOf(0);
      const rT = Math.floor(tileIdx / gridSize);
      const cT = tileIdx % gridSize;
      const rE = Math.floor(emptyIdx / gridSize);
      const cE = emptyIdx % gridSize;

      if (Math.abs(dx) > Math.abs(dy)) {
        if (dx > 0 && rT === rE && cE === cT + 1) attemptMove(tileIdx);
        else if (dx < 0 && rT === rE && cE === cT - 1) attemptMove(tileIdx);
      } else {
        if (dy > 0 && cT === cE && rE === rT + 1) attemptMove(tileIdx);
        else if (dy < 0 && cT === cE && rE === rT - 1) attemptMove(tileIdx);
      }
    },
    [activeBoard, gridSize, attemptMove]
  );

  const tilePct = 100 / gridSize;
  const modMeta = CHALLENGE_MODIFIERS[modifier] ?? CHALLENGE_MODIFIERS.none;
  const remainingTimeMs = timeLimitSec ? Math.max(0, timeLimitSec * 1000 - elapsedMs) : null;
  const remainingMoves = moveLimit ? Math.max(0, moveLimit - displayMoves) : null;

  // Ghost Challenge delta computation
  const ghostDeltaSec = useMemo(() => {
    if (!ghostRun || !started || displayMoves === 0) return null;
    const refIdx = Math.min(displayMoves - 1, ghostRun.moveTimestampsMs.length - 1);
    if (refIdx < 0) return null;
    const ghostAtStep = ghostRun.moveTimestampsMs[refIdx];
    return (elapsedMs - ghostAtStep) / 1000;
  }, [ghostRun, started, displayMoves, elapsedMs]);

  const showReferencePanel = modifier !== 'blind_challenge';

  return (
    <div className={`puzzle-play-layout ${imageStyleTwist !== 'none' ? `style-twist-${imageStyleTwist}` : ''}`}>
      {/* LEFT: High-Priority Puzzle Board */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {/* Retro RPG HUD Bar */}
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
          <div>
            <div className="pixel-label" style={{ fontSize: 10 }}>
              {gridSize}×{gridSize} RELIC • {modMeta.name}
            </div>
            <div className="font-serif" style={{ fontSize: 19, fontWeight: 700, color: 'var(--rp-ivory)' }}>
              {artworkTitle}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
            {!isControlled && (
              <div style={{ textAlign: 'right' }}>
                <div className="pixel-label" style={{ fontSize: 9 }}>
                  {remainingTimeMs !== null ? 'TIME LEFT' : 'TIME'}
                </div>
                <div
                  className="font-pixel"
                  style={{
                    fontSize: 16,
                    color:
                      remainingTimeMs !== null && remainingTimeMs < 20_000
                        ? '#ff7070'
                        : 'var(--rp-gold-bright)',
                  }}
                >
                  {formatTimeMs(remainingTimeMs !== null ? remainingTimeMs : elapsedMs)}
                </div>
              </div>
            )}
            <div style={{ textAlign: 'right' }}>
              <div className="pixel-label" style={{ fontSize: 9 }}>
                {remainingMoves !== null ? 'MOVES LEFT' : 'MOVES'}
              </div>
              <div
                className="font-pixel"
                style={{
                  fontSize: 16,
                  color:
                    remainingMoves !== null && remainingMoves <= 10 ? '#ff7070' : 'var(--rp-ivory)',
                }}
              >
                {remainingMoves !== null ? remainingMoves : displayMoves}
              </div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div className="pixel-label" style={{ fontSize: 9 }}>
                ALIGNED
              </div>
              <div className="font-pixel" style={{ fontSize: 16, color: '#8de09b' }}>
                {correctCount}/{totalTiles}
              </div>
            </div>
          </div>
        </div>

        {/* Ghost Pace Bar if active */}
        {ghostRun && !isControlled && (
          <div
            className="rpg-panel-midnight"
            style={{
              padding: '8px 14px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
            }}
          >
            <span className="font-pixel" style={{ fontSize: 11, color: '#9ec4ff' }}>
              GHOST CHALLENGE • BEST {formatTimeMs(ghostRun.totalTimeMs)} ({ghostRun.totalMoves} MOVES)
            </span>
            {ghostDeltaSec !== null && (
              <span
                className="font-pixel"
                style={{
                  fontSize: 12,
                  color: ghostDeltaSec <= 0 ? '#7cf08f' : '#ff8c7a',
                }}
              >
                {ghostDeltaSec <= 0
                  ? `AHEAD ${Math.abs(ghostDeltaSec).toFixed(1)}s`
                  : `BEHIND +${ghostDeltaSec.toFixed(1)}s`}
              </span>
            )}
          </div>
        )}

        {/* Main Framed Puzzle Board */}
        <div className={`board-skin-${boardSkin} puzzle-board-frame`}>
          <div className="puzzle-grid-surface" role="grid" aria-label={`${artworkTitle} sliding puzzle`}>
            {/* High-Resolution Sliding Tiles (Memoized per tile) */}
            {activeBoard.map((tileVal, idx) => {
              if (tileVal === 0) return null;
              const curRow = Math.floor(idx / gridSize);
              const curCol = idx % gridSize;
              const movable = !paused && !boardIsSolved && !failed && !controlledDisabled && isLegalMove(activeBoard, gridSize, idx);
              const isHinted = hintTileIndex === idx;

              return (
                <MemoPuzzleTile
                  key={tileVal}
                  tileVal={tileVal}
                  idx={idx}
                  curRow={curRow}
                  curCol={curCol}
                  gridSize={gridSize}
                  tilePct={tilePct}
                  imageUrl={imageUrl}
                  movable={movable}
                  isHinted={isHinted}
                  boardIsSolved={boardIsSolved}
                  showTileNumbers={showTileNumbers}
                  onPointerDown={handleTilePointerDown}
                  onPointerUp={handleTilePointerUp}
                />
              );
            })}

            {/* Final corner piece reveal upon solving */}
            {boardIsSolved && (
              <img
                src={imageUrl}
                alt={artworkTitle}
                className="animate-victory"
                style={{
                  position: 'absolute',
                  inset: 0,
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover',
                  zIndex: 8,
                }}
              />
            )}

            {/* Temporary Completed Image Preview Overlay */}
            {previewActive && !boardIsSolved && (
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  zIndex: 10,
                  border: '4px solid var(--rp-gold-bright)',
                }}
              >
                <img
                  src={imageUrl}
                  alt="Preview"
                  style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                />
                <div
                  className="font-pixel"
                  style={{
                    position: 'absolute',
                    bottom: 8,
                    left: '50%',
                    transform: 'translateX(-50%)',
                    background: 'rgba(18,14,18,0.88)',
                    border: '2px solid var(--rp-gold)',
                    padding: '4px 10px',
                    fontSize: 10,
                    color: 'var(--rp-gold-bright)',
                  }}
                >
                  ROYAL PREVIEW
                </div>
              </div>
            )}

            {/* Pause Curtain */}
            {paused && !boardIsSolved && (
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  zIndex: 12,
                  background: 'rgba(14, 10, 16, 0.94)',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 14,
                }}
              >
                <PixelCrown size={40} />
                <div className="font-pixel" style={{ fontSize: 16, color: 'var(--rp-gold-bright)' }}>
                  QUEST PAUSED
                </div>
                <button type="button" className="pixel-btn pixel-btn-gold" onClick={togglePause}>
                  Resume Puzzle
                </button>
              </div>
            )}

            {/* Failure Overlay (Time Attack / Limited Moves) */}
            {failed && (
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  zIndex: 14,
                  background: 'rgba(34, 8, 14, 0.92)',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 12,
                  padding: 20,
                  textAlign: 'center',
                }}
              >
                <div className="font-pixel" style={{ fontSize: 16, color: '#ff8a8a' }}>
                  {failed === 'time_expired' ? 'HOURGLASS EXPIRED!' : 'OUT OF MOVES!'}
                </div>
                <p style={{ color: 'var(--rp-parchment)', maxWidth: 320 }}>
                  The royal seal remains unbroken. Gather your focus and attempt the chamber again!
                </p>
                <button type="button" className="pixel-btn pixel-btn-gold" onClick={handleRestart}>
                  Retry Puzzle
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Action Toolbar */}
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 10 }}>
          {allowHints && !isControlled && (
            <button
              type="button"
              className="pixel-btn pixel-btn-midnight"
              onClick={handleHint}
              disabled={paused || boardIsSolved || Boolean(failed)}
            >
              <PixelKey size={16} />
              Hint (-140)
            </button>
          )}
          <button
            type="button"
            className="pixel-btn"
            onClick={handlePreview}
            disabled={paused || boardIsSolved || Boolean(failed)}
          >
            Preview Image
          </button>
          {allowPause && !isControlled && (
            <button
              type="button"
              className="pixel-btn"
              onClick={togglePause}
              disabled={boardIsSolved || Boolean(failed)}
            >
              {paused ? 'Resume' : 'Pause'}
            </button>
          )}
          {allowRestart && !isControlled && (
            <button type="button" className="pixel-btn pixel-btn-burgundy" onClick={handleRestart}>
              Restart
            </button>
          )}
          {boardIsSolved && (downloadUrl || imageUrl) && (
            <a
              href={downloadUrl || imageUrl}
              download={`${artworkTitle.toLowerCase().replace(/[^a-z0-9]+/g, '_')}.jpg`}
              className="pixel-btn pixel-btn-forest"
            >
              <PixelStar size={16} />
              Download Art
            </a>
          )}
        </div>
      </div>

      {/* RIGHT: Reference Painting & Controls / Multiplayer Extra Panel */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {topSideContent}
        {showReferencePanel ? (
          <div className="rpg-panel" style={{ padding: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
              <span className="pixel-label">Reference Relic</span>
              <span className="pixel-badge">{modMeta.shortLabel}</span>
            </div>

            <div
              className={modifier === 'image_distortion' ? 'ref-distorted' : undefined}
              style={{
                position: 'relative',
                width: '100%',
                aspectRatio: '1 / 1',
                border: '3px solid var(--rp-gold-dark)',
                overflow: 'hidden',
                background: '#110d12',
              }}
            >
              {/* Memory challenge veiled state */}
              {modifier === 'memory_challenge' && memoryCountdown === 0 && !boardIsSolved && !previewActive ? (
                <div
                  style={{
                    position: 'absolute',
                    inset: 0,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: 16,
                    textAlign: 'center',
                    background: 'radial-gradient(circle, #2a1824 0%, #110b12 100%)',
                  }}
                >
                  <PixelCrown size={30} />
                  <div className="font-pixel" style={{ fontSize: 11, color: 'var(--rp-gold)', marginTop: 8 }}>
                    VEILED BY MEMORY
                  </div>
                  <div style={{ fontSize: 14, color: '#bba98c', marginTop: 6 }}>
                    Rely on your memory, or press Preview for a brief peek.
                  </div>
                </div>
              ) : modifier === 'hidden_reference' && !boardIsSolved && !previewActive ? (
                <div
                  style={{
                    position: 'absolute',
                    inset: 0,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: 16,
                    textAlign: 'center',
                  }}
                >
                  <div className="font-pixel" style={{ fontSize: 11, color: 'var(--rp-gold)' }}>
                    HIDDEN REFERENCE
                  </div>
                  <p style={{ fontSize: 14, color: '#bba98c', margin: '8px 0 12px' }}>
                    Summon a temporary glimpse whenever needed.
                  </p>
                  <button type="button" className="pixel-btn pixel-btn-sm pixel-btn-gold" onClick={handlePreview}>
                    Brief Peek
                  </button>
                </div>
              ) : (
                <>
                  <img
                    src={imageUrl}
                    alt={artworkTitle}
                    className="ref-twist-img"
                    style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                  />
                  {modifier === 'fog_of_mystery' && !boardIsSolved && <div className="ref-fog-overlay" />}
                  {modifier === 'mystery_reveal' && !boardIsSolved && (
                    <div
                      style={{
                        position: 'absolute',
                        inset: 0,
                        display: 'grid',
                        gridTemplateColumns: `repeat(${gridSize}, 1fr)`,
                        gridTemplateRows: `repeat(${gridSize}, 1fr)`,
                      }}
                    >
                      {Array.from({ length: gridSize * gridSize }, (_, i) => {
                        const revealed = i === gridSize * gridSize - 1 ? false : activeBoard[i] === i + 1;
                        return (
                          <div
                            key={i}
                            style={{
                              background: revealed ? 'transparent' : 'rgba(16, 13, 20, 0.92)',
                              border: revealed ? 'none' : '1px solid rgba(214,164,71,0.18)',
                              transition: 'background 240ms ease',
                            }}
                          />
                        );
                      })}
                    </div>
                  )}
                  {modifier === 'memory_challenge' && memoryCountdown > 0 && !boardIsSolved && (
                    <div
                      className="font-pixel"
                      style={{
                        position: 'absolute',
                        bottom: 8,
                        left: 8,
                        right: 8,
                        textAlign: 'center',
                        background: 'rgba(16,12,18,0.9)',
                        border: '2px solid var(--rp-gold)',
                        padding: '4px 6px',
                        fontSize: 10,
                        color: 'var(--rp-gold-bright)',
                      }}
                    >
                      MEMORIZE: {memoryCountdown}s
                    </div>
                  )}
                </>
              )}
            </div>

            <p style={{ marginTop: 10, fontSize: 14, color: 'var(--rp-parchment-mid)' }}>
              {modMeta.description}
            </p>
          </div>
        ) : (
          <div className="rpg-panel-burgundy" style={{ padding: 14 }}>
            <div className="pixel-label" style={{ marginBottom: 6 }}>
              Blind Challenge Active
            </div>
            <p style={{ fontSize: 15, color: 'var(--rp-parchment)' }}>
              The permanent reference painting is banished! Align the artwork by following brush strokes, horizons, and golden borders.
            </p>
          </div>
        )}

        {extraSideContent}

        {/* Controls Legend */}
        <div className="rpg-panel" style={{ padding: 12 }}>
          <div className="pixel-label" style={{ marginBottom: 6 }}>
            Controls
          </div>
          <div style={{ fontSize: 14, color: '#cfc0a5', display: 'grid', gap: 4 }}>
            <div>• Click or Tap any adjacent tile to slide</div>
            <div>• Swipe tiles on touchscreens</div>
            <div>• Keyboard: Arrow Keys or W / A / S / D</div>
          </div>
        </div>
      </div>
    </div>
  );
};
