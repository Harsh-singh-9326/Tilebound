import React, { useEffect, useMemo, useRef, useState } from 'react';
import type {
  BattleModeType,
  BotDifficulty,
  GridSize,
  MatchParticipantState,
  MatchStateSnapshot,
} from '@royal-puzzle/shared';
import { useGame } from '../state/GameContext';
import { mpClient } from '../services/multiplayer';
import { PuzzleBoard, formatTimeMs } from './PuzzleBoard';
import { MiniBoard } from './MiniBoard';
import { PixelAvatar, PixelCrown, PixelDragon, PixelShield, PixelSword } from './PixelSprites';
import { soundEngine } from '../audio/soundEngine';

export const BattleMode: React.FC<{ onBack: () => void }> = ({ onBack }) => {
  const {
    identity,
    artworks,
    settings,
    wsStatus,
    serverOnline,
    mutateProgress,
    pushToast,
    refreshGlobalStats,
  } = useGame();

  // Only artworks hosted on the server (/gallery/ or /uploads/) can be exchanged with remote opponents
  const shareableArtworks = useMemo(
    () =>
      artworks.filter(
        (a) =>
          a.variants.original.startsWith('/gallery/') ||
          a.variants.original.startsWith('/uploads/')
      ),
    [artworks]
  );

  const [battleType, setBattleType] = useState<BattleModeType>('1v1');
  const [gridSize, setGridSize] = useState<GridSize>(3);
  const [botDifficulty, setBotDifficulty] = useState<BotDifficulty>('medium');
  const [selectedArtworkId, setSelectedArtworkId] = useState<string>(
    () => shareableArtworks[0]?.id ?? 'royal_crown_chamber'
  );

  const [inQueue, setInQueue] = useState(false);
  const [queueInfo, setQueueInfo] = useState<{
    queued: number;
    required: number;
    botFallbackMs: number;
  }>({ queued: 1, required: 2, botFallbackMs: 10_000 });

  const [match, setMatch] = useState<MatchStateSnapshot | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const recordedMatchIdRef = useRef<string | null>(null);
  const forfeitedMatchIdRef = useRef<string | null>(null);
  const lastCountdownSecRef = useRef<number>(-1);

  const selectedArtwork =
    shareableArtworks.find((a) => a.id === selectedArtworkId) ?? shareableArtworks[0];

  // Subscribe to WebSocket multiplayer lifecycle messages
  useEffect(() => {
    const unsub = mpClient.onMessage((msg) => {
      switch (msg.type) {
        case 'queue_status':
          setInQueue(msg.inQueue);
          if (msg.inQueue) {
            setQueueInfo({
              queued: msg.queuedPlayers ?? 1,
              required: msg.requiredPlayers ?? 2,
              botFallbackMs: msg.botFallbackInMs ?? 10_000,
            });
          }
          break;
        case 'match_found':
          if (forfeitedMatchIdRef.current === msg.match.matchId) break;
          setInQueue(false);
          setMatch(msg.match);
          lastCountdownSecRef.current = -1;
          soundEngine.playLevelUnlock();
          break;
        case 'match_update':
          if (forfeitedMatchIdRef.current === msg.match.matchId) break;
          setMatch(msg.match);
          break;
        case 'move_rejected':
          soundEngine.playError();
          break;
        case 'match_finished':
          if (forfeitedMatchIdRef.current === msg.match.matchId) break;
          setMatch(msg.match);
          if (recordedMatchIdRef.current !== msg.match.matchId && identity) {
            recordedMatchIdRef.current = msg.match.matchId;
            const me = msg.match.participants.find((p) => p.id === identity.playerId);
            if (me) {
              const won =
                msg.match.mode === '1v1'
                  ? msg.match.winnerId === identity.playerId
                  : msg.match.winnerTeam === me.team;

              if (won) soundEngine.playVictoryFanfare();
              else soundEngine.playError();

              mutateProgress((prev) => {
                const b = prev.battleLocal;
                if (msg.match.mode === '1v1') {
                  return {
                    ...prev,
                    coins: prev.coins + (won ? 180 : 45),
                    crowns: prev.crowns + (won ? 2 : 0),
                    totalPuzzlesSolved: prev.totalPuzzlesSolved + (me.completed ? 1 : 0),
                    battleLocal: {
                      ...b,
                      duelWins: b.duelWins + (won ? 1 : 0),
                      duelLosses: b.duelLosses + (won ? 0 : 1),
                      duelStreak: won ? b.duelStreak + 1 : 0,
                      bestDuelTimeMs:
                        won && me.completionTimeMs
                          ? b.bestDuelTimeMs === null
                            ? me.completionTimeMs
                            : Math.min(b.bestDuelTimeMs, me.completionTimeMs)
                          : b.bestDuelTimeMs,
                    },
                  };
                } else {
                  const teamTime = msg.match.teamTimesMs?.[me.team] ?? null;
                  return {
                    ...prev,
                    coins: prev.coins + (won ? 240 : 60),
                    crowns: prev.crowns + (won ? 3 : 0),
                    totalPuzzlesSolved: prev.totalPuzzlesSolved + (me.completed ? 1 : 0),
                    battleLocal: {
                      ...b,
                      teamWins: b.teamWins + (won ? 1 : 0),
                      teamLosses: b.teamLosses + (won ? 0 : 1),
                      bestTeamCombinedMs:
                        won && teamTime
                          ? b.bestTeamCombinedMs === null
                            ? teamTime
                            : Math.min(b.bestTeamCombinedMs, teamTime)
                          : b.bestTeamCombinedMs,
                    },
                  };
                }
              });
              void refreshGlobalStats();
            }
          }
          break;
        case 'error':
          pushToast('Battle Notice', msg.message);
          break;
      }
    });
    return unsub;
  }, [identity, mutateProgress, pushToast, refreshGlobalStats]);

  // Smooth clock for synchronized countdown & elapsed match timer
  useEffect(() => {
    if (!match && !inQueue) return;
    const t = window.setInterval(() => setNowMs(Date.now()), 100);
    return () => window.clearInterval(t);
  }, [match, inQueue]);

  // Countdown tick sound cues
  useEffect(() => {
    if (!match || match.status !== 'countdown') return;
    const secLeft = Math.ceil((match.countdownEndAt - nowMs) / 1000);
    if (secLeft >= 1 && secLeft <= 3 && secLeft !== lastCountdownSecRef.current) {
      lastCountdownSecRef.current = secLeft;
      soundEngine.playCountdownTick(false);
    }
  }, [match, nowMs]);

  useEffect(() => {
    if (match?.status === 'active' && lastCountdownSecRef.current !== 0) {
      lastCountdownSecRef.current = 0;
      soundEngine.playCountdownTick(true);
    }
  }, [match?.status]);

  // Leave queue cleanly on unmount
  useEffect(() => {
    return () => {
      mpClient.send({ type: 'leave_queue' });
    };
  }, []);

  const handleJoinQueue = () => {
    if (!selectedArtwork) return;
    soundEngine.playMenuClick();
    const sent = mpClient.send({
      type: 'join_queue',
      mode: battleType,
      gridSize,
      artworkId: selectedArtwork.id,
      artworkUrl: selectedArtwork.variants.original,
      artworkTitle: selectedArtwork.title,
      preferredBotDifficulty: botDifficulty,
    });
    if (!sent) {
      pushToast('Connecting to Arena...', 'Attempting to reach the Royal Battle Server.');
      if (identity) mpClient.connect(identity);
    } else {
      setInQueue(true);
    }
  };

  const handleCancelQueue = () => {
    soundEngine.playMenuClick();
    mpClient.send({ type: 'leave_queue' });
    setInQueue(false);
  };

  const handleMove = (tileIndex: number) => {
    if (!match || match.status !== 'active') return;
    mpClient.send({ type: 'move', matchId: match.matchId, tileIndex });
  };

  const handleForfeit = () => {
    if (!match) return;
    soundEngine.playMenuClick();
    forfeitedMatchIdRef.current = match.matchId;
    if (match.status !== 'finished') {
      mpClient.send({ type: 'forfeit_match', matchId: match.matchId });
    }
    setMatch(null);
  };

  // ========================================================
  // ACTIVE OR FINISHED MATCH ARENA VIEW
  // ========================================================
  if (match && identity) {
    const me = match.participants.find((p) => p.id === identity.playerId);
    const others = match.participants.filter((p) => p.id !== identity.playerId);
    const countdownSec = Math.max(1, Math.ceil((match.countdownEndAt - nowMs) / 1000));
    const matchElapsed =
      match.status === 'active' && match.startedAt
        ? Math.max(0, nowMs - match.startedAt)
        : match.finishedAt && match.startedAt
          ? Math.max(0, match.finishedAt - match.startedAt)
          : 0;

    const myTeam = me?.team ?? 'A';
    const didWin =
      match.status === 'finished'
        ? match.mode === '1v1'
          ? match.winnerId === identity.playerId
          : match.winnerTeam === myTeam
        : false;

    const teamA = match.participants.filter((p) => p.team === 'A');
    const teamB = match.participants.filter((p) => p.team === 'B');
    const teamAPct = Math.round(
      (teamA.reduce((s, p) => s + p.correctTiles, 0) /
        Math.max(1, teamA.reduce((s, p) => s + p.totalTiles, 0))) *
        100
    );
    const teamBPct = Math.round(
      (teamB.reduce((s, p) => s + p.correctTiles, 0) /
        Math.max(1, teamB.reduce((s, p) => s + p.totalTiles, 0))) *
        100
    );

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {/* Match Header & Image Exchange Banner */}
        <div
          className="rpg-panel-burgundy"
          style={{
            padding: '12px 16px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 12,
          }}
        >
          <div>
            <div className="pixel-label" style={{ fontSize: 10 }}>
              {match.mode === '1v1' ? '1v1 INSTANT DUEL' : '2v2 TEAM BATTLE'} • {match.gridSize}×{match.gridSize} • IMAGE EXCHANGE ACTIVE
            </div>
            {me && (
              <div className="font-serif" style={{ fontSize: 19, color: 'var(--rp-gold-bright)' }}>
                Solving <strong>{me.assignedArtworkTitle}</strong> (Sent by {me.assignedFromNickname})
              </div>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span className="pixel-badge">
              TIME: {formatTimeMs(matchElapsed)}
            </span>
            <span className="pixel-badge">
              <span
                style={{
                  width: 8,
                  height: 8,
                  display: 'inline-block',
                  background: wsStatus === 'connected' ? '#5ce079' : '#ff6b6b',
                }}
              />
              {wsStatus.toUpperCase()}
            </span>
            <button type="button" className="pixel-btn pixel-btn-sm" onClick={handleForfeit}>
              {match.status === 'finished' ? 'Leave Arena' : 'Forfeit'}
            </button>
          </div>
        </div>

        {/* 2v2 Team Progress Summary */}
        {match.mode === '2v2' && (
          <div
            className="rpg-panel"
            style={{
              padding: 12,
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              gap: 14,
            }}
          >
            <TeamBar label="TEAM A" pct={teamAPct} isMine={myTeam === 'A'} members={teamA} />
            <TeamBar label="TEAM B" pct={teamBPct} isMine={myTeam === 'B'} members={teamB} />
          </div>
        )}

        {/* Main Battle Arena: Player's Large Dominant Board + Compact Live Opponent/Teammate Sidebar */}
        <div style={{ position: 'relative' }}>
          {me && (
            <PuzzleBoard
              gridSize={match.gridSize}
              imageUrl={me.assignedArtworkUrl}
              artworkTitle={me.assignedArtworkTitle}
              boardSkin={settings.boardSkin}
              showTileNumbers={settings.showTileNumbers}
              allowPause={false}
              allowHints={false}
              allowRestart={false}
              controlledBoard={me.board}
              controlledMoves={me.moves}
              controlledDisabled={match.status !== 'active' || me.completed}
              onControlledMove={handleMove}
              topSideContent={
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div className="pixel-label">
                    {match.mode === '1v1' ? 'LIVE OPPONENT BOARD' : 'ALLIES & OPPONENTS (LIVE)'}
                  </div>
                  {others.map((p) => {
                    const pct = Math.round((p.correctTiles / Math.max(1, p.totalTiles)) * 100);
                    const isAlly = match.mode === '2v2' && p.team === myTeam;
                    return (
                      <div
                        key={p.id}
                        className={isAlly ? 'rpg-panel-midnight' : 'rpg-panel'}
                        style={{ padding: 10, display: 'flex', gap: 10, alignItems: 'center' }}
                      >
                        <MiniBoard
                          board={p.board}
                          size={match.gridSize}
                          imageUrl={p.assignedArtworkUrl}
                          completed={p.completed}
                          maxWidth={94}
                        />
                        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <PixelAvatar avatarId={p.avatarId} size={26} />
                            <div style={{ minWidth: 0 }}>
                              <div
                                className="font-pixel"
                                style={{
                                  fontSize: 10,
                                  color: p.isBot ? '#9ec8ff' : 'var(--rp-gold-bright)',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                {p.nickname}
                              </div>
                              <div className="font-pixel" style={{ fontSize: 8, color: '#bba788' }}>
                                {match.mode === '2v2' ? `TEAM ${p.team}${isAlly ? ' (ALLY)' : ' (FOE)'} • ` : ''}
                                {p.isBot ? `AI (${p.botDifficulty?.toUpperCase()})` : p.connected ? 'ONLINE' : 'RECONNECTING'}
                              </div>
                            </div>
                          </div>

                          <div className="font-pixel" style={{ fontSize: 9 }}>
                            MOVES: {p.moves} • {p.correctTiles}/{p.totalTiles} ({pct}%)
                          </div>

                          <div style={{ height: 7, background: '#140f12', border: '1px solid var(--rp-gold-dark)' }}>
                            <div
                              style={{
                                width: `${p.completed ? 100 : pct}%`,
                                height: '100%',
                                background: p.completed ? '#5ce079' : isAlly ? '#5b90e6' : '#c9495c',
                                transition: 'width 160ms ease',
                              }}
                            />
                          </div>

                          {p.completed && p.completionTimeMs !== null && (
                            <div className="font-pixel" style={{ fontSize: 9, color: '#7cf08f' }}>
                              SOLVED {formatTimeMs(p.completionTimeMs)}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              }
            />
          )}

          {/* Reconnection Overlay if connection drops mid-match */}
          {wsStatus !== 'connected' && match.status !== 'finished' && (
            <div
              style={{
                position: 'absolute',
                inset: 0,
                background: 'rgba(14, 10, 18, 0.9)',
                zIndex: 35,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                textAlign: 'center',
                padding: 20,
                gap: 12,
                border: '4px solid #e69b45',
              }}
            >
              <div className="pixel-label" style={{ color: '#ffb86b' }}>
                CONNECTION INTERRUPTED
              </div>
              <div className="font-serif" style={{ fontSize: 24, color: 'var(--rp-gold-bright)' }}>
                Reconnecting to Royal Battle Arena...
              </div>
              <p style={{ color: 'var(--rp-parchment)', maxWidth: 380 }}>
                Your authoritative match state is preserved on the server. You will automatically resume upon reconnection.
              </p>
              <button
                type="button"
                className="pixel-btn pixel-btn-gold"
                onClick={() => {
                  if (identity) mpClient.connect(identity);
                }}
              >
                Reconnect Now
              </button>
            </div>
          )}

          {/* Synchronized 3-2-1 Countdown Overlay */}
          {match.status === 'countdown' && (
            <div
              style={{
                position: 'absolute',
                inset: 0,
                background: 'rgba(12, 8, 16, 0.88)',
                zIndex: 30,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                textAlign: 'center',
                padding: 20,
                border: '4px solid var(--rp-gold)',
              }}
            >
              <div className="pixel-label" style={{ marginBottom: 8 }}>
                ARTWORKS EXCHANGED! PREPARE TO SOLVE
              </div>
              {me && (
                <p style={{ color: 'var(--rp-parchment)', marginBottom: 14 }}>
                  You sent <strong>{me.selectedArtworkTitle}</strong> and received{' '}
                  <strong>{me.assignedArtworkTitle}</strong> from {me.assignedFromNickname}!
                </p>
              )}
              <div
                className="font-pixel-title"
                style={{ fontSize: 64, color: 'var(--rp-gold-bright)', textShadow: '0 6px 0 #38101c' }}
              >
                {countdownSec}
              </div>
            </div>
          )}
        </div>

        {/* MATCH RESULT MODAL */}
        {match.status === 'finished' && (
          <div className="modal-backdrop">
            <div className="rpg-panel-burgundy modal-box animate-victory" style={{ maxWidth: 520, textAlign: 'center' }}>
              <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 8 }}>
                {didWin ? <PixelCrown size={44} /> : <PixelShield size={40} />}
              </div>
              <div className="pixel-label">
                {match.mode === '1v1' ? '1v1 DUEL CONCLUDED' : '2v2 TEAM BATTLE CONCLUDED'}
              </div>
              <h2
                className="font-serif"
                style={{
                  fontSize: 32,
                  color: didWin ? 'var(--rp-gold-bright)' : '#f2a2a2',
                  margin: '6px 0 12px',
                }}
              >
                {match.winnerTeam === 'draw'
                  ? 'Honourable Draw!'
                  : didWin
                    ? 'ROYAL VICTORY!'
                    : 'DEFEATED IN BATTLE'}
              </h2>

              {match.mode === '2v2' && match.teamTimesMs && (
                <div style={{ display: 'flex', justifyContent: 'center', gap: 14, marginBottom: 12 }}>
                  <span className="pixel-badge">
                    TEAM A: {match.teamTimesMs.A ? formatTimeMs(match.teamTimesMs.A) : 'DNF'}
                  </span>
                  <span className="pixel-badge">
                    TEAM B: {match.teamTimesMs.B ? formatTimeMs(match.teamTimesMs.B) : 'DNF'}
                  </span>
                </div>
              )}

              <div className="rpg-panel" style={{ padding: 12, marginBottom: 16, textAlign: 'left', display: 'grid', gap: 6 }}>
                {match.participants.map((p) => (
                  <div
                    key={p.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      fontSize: 14,
                      borderBottom: '1px solid #3c2517',
                      paddingBottom: 4,
                    }}
                  >
                    <span>
                      <strong>{p.nickname}</strong> {match.mode === '2v2' ? `(Team ${p.team})` : ''}
                    </span>
                    <span className="font-pixel" style={{ fontSize: 11, color: p.completed ? '#7cf08f' : '#c9b497' }}>
                      {p.completed && p.completionTimeMs !== null
                        ? `${formatTimeMs(p.completionTimeMs)} • ${p.moves}m`
                        : `${p.correctTiles}/${p.totalTiles} • ${p.moves}m`}
                    </span>
                  </div>
                ))}
              </div>

              <div style={{ display: 'flex', justifyContent: 'center', gap: 12 }}>
                <button
                  type="button"
                  className="pixel-btn pixel-btn-gold"
                  onClick={() => {
                    soundEngine.playMenuClick();
                    setMatch(null);
                  }}
                >
                  Play Another Battle
                </button>
                <button
                  type="button"
                  className="pixel-btn"
                  onClick={() => {
                    soundEngine.playMenuClick();
                    setMatch(null);
                    onBack();
                  }}
                >
                  Home
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ========================================================
  // MATCHMAKING LOBBY (SELECT ARTWORK -> PLAY)
  // ========================================================
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button type="button" className="pixel-btn pixel-btn-sm" onClick={onBack}>
            ← Home
          </button>
          <div>
            <div className="pixel-label">COMPETITIVE IMAGE-EXCHANGE ARENA</div>
            <h1 className="font-serif" style={{ fontSize: 26, color: 'var(--rp-gold-bright)' }}>
              Royal Battle Mode
            </h1>
          </div>
        </div>
        <span className="pixel-badge">
          <span
            style={{
              width: 8,
              height: 8,
              display: 'inline-block',
              background: wsStatus === 'connected' ? '#5ce079' : '#e69b45',
            }}
          />
          {wsStatus === 'connected' ? 'ARENA SERVER CONNECTED' : serverOnline ? 'CONNECTING...' : 'SERVER OFFLINE'}
        </span>
      </div>

      {/* Mode Selection Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))', gap: 14 }}>
        <button
          type="button"
          onClick={() => {
            soundEngine.playMenuClick();
            setBattleType('1v1');
          }}
          className={battleType === '1v1' ? 'rpg-panel-burgundy' : 'rpg-panel'}
          style={{ padding: 16, textAlign: 'left', cursor: 'pointer', color: 'var(--rp-ivory)' }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <span className="pixel-label">1v1 INSTANT DUEL</span>
            <PixelSword size={22} />
          </div>
          <div className="font-serif" style={{ fontSize: 21, color: 'var(--rp-gold-bright)', marginBottom: 4 }}>
            Head-to-Head Image Swap
          </div>
          <p style={{ fontSize: 15, color: 'var(--rp-parchment)' }}>
            Select your artwork and press PLAY. Once matched, you and your opponent exchange images and race to finish first!
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            soundEngine.playMenuClick();
            setBattleType('2v2');
          }}
          className={battleType === '2v2' ? 'rpg-panel-midnight' : 'rpg-panel'}
          style={{ padding: 16, textAlign: 'left', cursor: 'pointer', color: 'var(--rp-ivory)' }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <span className="pixel-label">2v2 TEAM BATTLE</span>
            <PixelDragon size={22} />
          </div>
          <div className="font-serif" style={{ fontSize: 21, color: 'var(--rp-gold-bright)', marginBottom: 4 }}>
            Four-Player Cross-Team Swap
          </div>
          <p style={{ fontSize: 15, color: 'var(--rp-parchment)' }}>
            Team A vs Team B! Opposing teams exchange images. Both teammates must complete their puzzles—lowest combined time wins!
          </p>
        </button>
      </div>

      {/* Battle Config + Artwork Selector */}
      <div className="rpg-panel" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 20, alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <div className="pixel-label" style={{ marginBottom: 6 }}>Match Grid Size</div>
            <div style={{ display: 'flex', gap: 8 }}>
              {([3, 4, 5] as GridSize[]).map((g) => (
                <button
                  key={g}
                  type="button"
                  disabled={inQueue}
                  className={`pixel-btn pixel-btn-sm ${gridSize === g ? 'pixel-btn-gold' : ''}`}
                  onClick={() => {
                    soundEngine.playMenuClick();
                    setGridSize(g);
                  }}
                >
                  {g}×{g}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="pixel-label" style={{ marginBottom: 6 }}>AI Bot Fallback Tier (after 10s)</div>
            <div style={{ display: 'flex', gap: 8 }}>
              {(['easy', 'medium', 'hard'] as BotDifficulty[]).map((d) => (
                <button
                  key={d}
                  type="button"
                  disabled={inQueue}
                  className={`pixel-btn pixel-btn-sm ${botDifficulty === d ? 'pixel-btn-burgundy' : ''}`}
                  onClick={() => {
                    soundEngine.playMenuClick();
                    setBotDifficulty(d);
                  }}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div>
          <div className="pixel-label" style={{ marginBottom: 8 }}>
            Step 1: Choose the Artwork to Send Your Opponent ({selectedArtwork?.title})
          </div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(112px, 1fr))',
              gap: 10,
              maxHeight: 280,
              overflowY: 'auto',
              padding: 4,
            }}
          >
            {shareableArtworks.map((art) => {
              const selected = art.id === selectedArtwork?.id;
              return (
                <button
                  key={art.id}
                  type="button"
                  disabled={inQueue}
                  onClick={() => {
                    soundEngine.playMenuClick();
                    setSelectedArtworkId(art.id);
                  }}
                  style={{
                    padding: 4,
                    background: selected ? 'var(--rp-gold)' : '#171110',
                    border: selected ? '3px solid #fff0a8' : '2px solid #4a3520',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 4,
                  }}
                >
                  <img
                    src={art.thumbnailUrl}
                    alt={art.title}
                    loading="lazy"
                    style={{ width: '100%', aspectRatio: '1 / 1', objectFit: 'cover', display: 'block' }}
                  />
                  <span
                    className="font-pixel"
                    style={{
                      fontSize: 8,
                      color: selected ? '#1d1006' : 'var(--rp-parchment)',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                      width: '100%',
                    }}
                  >
                    {art.title}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* PLAY / QUEUE ACTION */}
        {!inQueue ? (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
            <div style={{ fontSize: 15, color: 'var(--rp-parchment)' }}>
              No room codes needed. Automatic matchmaking connects real players first and assigns clearly labeled AI bots after 10 seconds if needed.
            </div>
            <button
              type="button"
              className="pixel-btn pixel-btn-gold pixel-btn-lg"
              disabled={wsStatus !== 'connected'}
              onClick={handleJoinQueue}
            >
              <PixelSword size={20} />
              {wsStatus === 'connected'
                ? `PLAY ${battleType.toUpperCase()} BATTLE`
                : 'SERVER UNAVAILABLE'}
            </button>
          </div>
        ) : (
          <div
            className="rpg-panel-midnight"
            style={{
              padding: 16,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 12,
            }}
          >
            <div>
              <div className="font-pixel" style={{ fontSize: 13, color: 'var(--rp-gold-bright)' }}>
                SEARCHING FOR {battleType.toUpperCase()} OPPONENTS... ({queueInfo.queued}/{queueInfo.required})
              </div>
              <div style={{ fontSize: 14, color: '#c4d5f5', marginTop: 4 }}>
                Sending "{selectedArtwork?.title}" • Auto-filling with {botDifficulty.toUpperCase()} AI Bots if no players join within ~10s...
              </div>
            </div>
            <button type="button" className="pixel-btn pixel-btn-burgundy" onClick={handleCancelQueue}>
              Cancel Search
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

const TeamBar: React.FC<{
  label: string;
  pct: number;
  isMine: boolean;
  members: MatchParticipantState[];
}> = ({ label, pct, isMine, members }) => (
  <div>
    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
      <span className="font-pixel" style={{ fontSize: 11, color: isMine ? '#86c5ff' : '#f29494' }}>
        {label} {isMine ? '(YOUR TEAM)' : '(OPPONENTS)'}
      </span>
      <span className="font-pixel" style={{ fontSize: 11 }}>{pct}%</span>
    </div>
    <div style={{ height: 10, background: '#120d10', border: '2px solid var(--rp-gold-dark)' }}>
      <div
        style={{
          width: `${pct}%`,
          height: '100%',
          background: isMine ? '#4b8be8' : '#b8324b',
          transition: 'width 180ms ease',
        }}
      />
    </div>
    <div style={{ fontSize: 13, color: '#cbb99b', marginTop: 4 }}>
      {members.map((m) => `${m.nickname}${m.completed ? ' ✓' : ''}`).join(' & ')}
    </div>
  </div>
);
