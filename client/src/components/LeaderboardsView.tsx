import React, { useEffect, useState } from 'react';
import {
  getDailyDateKey,
  type LeaderboardCategory,
  type LeaderboardEntry,
} from '@royal-puzzle/shared';
import { useGame } from '../state/GameContext';
import { fetchLeaderboard } from '../services/api';
import { formatTimeMs } from './PuzzleBoard';
import { PixelAvatar, PixelCrown } from './PixelSprites';
import { soundEngine } from '../audio/soundEngine';

const TABS: { id: LeaderboardCategory; label: string; cols: [string, string, string] }[] = [
  { id: 'adventure', label: 'Adventure', cols: ['Stars', 'Max Level', 'Best Time'] },
  { id: 'quickplay', label: 'Quick Play', cols: ['High Score', 'Max Level', 'Best Time'] },
  { id: '1v1', label: '1v1 Duel', cols: ['Wins', 'Losses / Streak', 'Best Time'] },
  { id: '2v2', label: '2v2 Team', cols: ['Team Wins', 'Matches', 'Best Combined'] },
  { id: 'daily', label: 'Daily Seal', cols: ['Score', 'Moves', 'Time'] },
];

export const LeaderboardsView: React.FC<{ onBack: () => void }> = ({ onBack }) => {
  const { identity, progress, globalStats, serverOnline } = useGame();
  const [category, setCategory] = useState<LeaderboardCategory>('adventure');
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const todayKey = getDailyDateKey();
  const activeTab = TABS.find((t) => t.id === category)!;

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    setError(null);
    fetchLeaderboard(category, category === 'daily' ? todayKey : undefined)
      .then((list) => {
        if (mounted) setEntries(list);
      })
      .catch(() => {
        if (mounted) setError('Global leaderboard server is currently offline.');
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [category, todayKey]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button type="button" className="pixel-btn pixel-btn-sm" onClick={onBack}>
            ← Home
          </button>
          <div>
            <div className="pixel-label">SERVER-VALIDATED GLOBAL RANKINGS</div>
            <h1 className="font-serif" style={{ fontSize: 26, color: 'var(--rp-gold-bright)' }}>
              Royal Hall of Champions
            </h1>
          </div>
        </div>
        <span className="pixel-badge">
          {serverOnline ? 'SYNCHRONIZED GLOBALLY' : 'OFFLINE MODE'}
        </span>
      </div>

      {/* Clear Distinction: Local Device Progress vs Globally Synchronized Records */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 250px), 1fr))', gap: 12 }}>
        <div className="rpg-panel" style={{ padding: 14 }}>
          <div className="pixel-label" style={{ marginBottom: 6 }}>LOCAL DEVICE PROGRESS (INDEXEDDB)</div>
          <div style={{ fontSize: 15, color: 'var(--rp-parchment)', display: 'grid', gap: 4 }}>
            <div>Total Puzzles Solved: {progress.totalPuzzlesSolved}</div>
            <div>Adventure Cleared: {Object.keys(progress.adventureCompletions).length} / 10</div>
            <div>Quick Play Best Score: {progress.quickPlay.bestScore.toLocaleString()}</div>
            <div>Local Battle Record: {progress.battleLocal.duelWins}W - {progress.battleLocal.duelLosses}L (1v1) • {progress.battleLocal.teamWins}W (2v2)</div>
          </div>
        </div>

        <div className="rpg-panel-midnight" style={{ padding: 14 }}>
          <div className="pixel-label" style={{ marginBottom: 6 }}>GLOBALLY SYNCED STATS ({identity?.playerId.slice(0, 12)})</div>
          {globalStats ? (
            <div style={{ fontSize: 15, color: '#dce8ff', display: 'grid', gap: 4 }}>
              <div>Adventure Stars Synced: {globalStats.adventure?.totalStars ?? 0}</div>
              <div>Quick Play High Score: {(globalStats.quickPlay?.highestScore ?? 0).toLocaleString()}</div>
              <div>Validated 1v1 Wins: {globalStats.battle?.duelWins ?? 0} (Streak: {globalStats.battle?.bestDuelStreak ?? 0})</div>
              <div>Validated 2v2 Wins: {globalStats.battle?.teamWins ?? 0} / {globalStats.battle?.teamMatches ?? 0}</div>
            </div>
          ) : (
            <div style={{ fontSize: 15, color: '#b4c6e8' }}>
              Complete any puzzle or battle while online to post validated global statistics.
            </div>
          )}
        </div>
      </div>

      {/* Category Tabs */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            className={`pixel-btn pixel-btn-sm ${category === t.id ? 'pixel-btn-gold' : ''}`}
            onClick={() => {
              soundEngine.playMenuClick();
              setCategory(t.id);
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Leaderboard Table */}
      <div className="rpg-panel" data-scroll-x="true" style={{ padding: 14, overflowX: 'auto' }}>
        {loading ? (
          <div className="font-pixel" style={{ padding: 24, textAlign: 'center', fontSize: 12, color: 'var(--rp-gold)' }}>
            CONSULTING THE ROYAL ARCHIVES...
          </div>
        ) : error ? (
          <div style={{ padding: 24, textAlign: 'center', color: '#f0b8a8' }}>{error}</div>
        ) : entries.length === 0 ? (
          <div style={{ padding: 28, textAlign: 'center', color: 'var(--rp-parchment)' }}>
            <PixelCrown size={32} />
            <div className="font-pixel" style={{ fontSize: 12, color: 'var(--rp-gold)', marginTop: 8 }}>
              NO VALIDATED RECORDS YET IN THIS CATEGORY
            </div>
            <p style={{ marginTop: 6 }}>Be the first sovereign to claim #1 on the board!</p>
          </div>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 520 }}>
            <thead>
              <tr style={{ borderBottom: '2px solid var(--rp-gold-dark)', textAlign: 'left' }}>
                <th className="pixel-label" style={{ padding: '8px 6px' }}>RANK</th>
                <th className="pixel-label" style={{ padding: '8px 6px' }}>ADVENTURER</th>
                <th className="pixel-label" style={{ padding: '8px 6px' }}>{activeTab.cols[0]}</th>
                <th className="pixel-label" style={{ padding: '8px 6px' }}>{activeTab.cols[1]}</th>
                <th className="pixel-label" style={{ padding: '8px 6px' }}>{activeTab.cols[2]}</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((e) => {
                const isMe = e.playerId === identity?.playerId;
                return (
                  <tr
                    key={e.playerId}
                    style={{
                      borderBottom: '1px solid #3c2517',
                      background: isMe ? 'rgba(132, 35, 59, 0.35)' : 'transparent',
                    }}
                  >
                    <td className="font-pixel" style={{ padding: '10px 6px', fontSize: 13, color: e.rank <= 3 ? 'var(--rp-gold-bright)' : 'var(--rp-ivory)' }}>
                      #{e.rank}
                    </td>
                    <td style={{ padding: '10px 6px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <PixelAvatar avatarId={e.avatarId} size={30} />
                        <div>
                          <div className="font-pixel" style={{ fontSize: 12, color: isMe ? 'var(--rp-gold-bright)' : 'var(--rp-ivory)' }}>
                            {e.nickname} {isMe ? '(YOU)' : ''}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="font-pixel" style={{ padding: '10px 6px', fontSize: 12, color: 'var(--rp-gold-bright)' }}>
                      {e.primaryValue.toLocaleString()}
                    </td>
                    <td className="font-pixel" style={{ padding: '10px 6px', fontSize: 11 }}>
                      {category === '1v1'
                        ? `${e.secondaryValue}L • ${e.tertiaryValue ?? 0}★`
                        : category === '2v2'
                          ? `${e.tertiaryValue ?? 0} games`
                          : category === 'daily'
                            ? `${e.secondaryValue} moves`
                            : `LV ${e.secondaryValue}`}
                    </td>
                    <td className="font-pixel" style={{ padding: '10px 6px', fontSize: 11, color: '#9de6a8' }}>
                      {e.bestTimeMs ? formatTimeMs(e.bestTimeMs) : '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};
