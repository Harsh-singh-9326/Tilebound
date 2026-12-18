import React from 'react';
import {
  getDailyDateKey,
  getRoyalTitle,
  MYSTERY_CHEST_MILESTONES,
} from '@royal-puzzle/shared';
import { useGame } from '../state/GameContext';
import {
  PixelAvatar,
  PixelChest,
  PixelCoin,
  PixelCrown,
  PixelDragon,
  PixelPotion,
  PixelScroll,
  PixelShield,
  PixelStar,
  PixelSword,
} from './PixelSprites';
import { soundEngine } from '../audio/soundEngine';

export type AppScreen =
  | 'home'
  | 'adventure'
  | 'quickplay'
  | 'daily'
  | 'battle'
  | 'gallery'
  | 'leaderboards'
  | 'achievements';

interface Props {
  onNavigate: (screen: AppScreen) => void;
  onOpenModal: (modal: 'profile' | 'settings' | 'howtoplay' | 'invite') => void;
}

export const HomeScreen: React.FC<Props> = ({ onNavigate, onOpenModal }) => {
  const { identity, progress, referralSummary, serverOnline, onlineCount } = useGame();

  const title = getRoyalTitle(progress.crowns, progress.totalPuzzlesSolved);
  const highestAdventure = Object.keys(progress.adventureCompletions)
    .map(Number)
    .reduce((m, n) => Math.max(m, n), 0);
  const highestOverallLevel = Math.max(highestAdventure, progress.quickPlay.highestLevel);
  const totalVictories =
    progress.battleLocal.duelWins + progress.battleLocal.teamWins;
  const bestScore = Math.max(
    progress.quickPlay.bestScore,
    ...Object.values(progress.adventureCompletions).map((c) => c.bestScore),
    0
  );

  const todayKey = getDailyDateKey();
  const dailyDone = Boolean(progress.dailyCompletedDates[todayKey]);

  // Compute consecutive UTC Daily Royal Challenge streak
  const dailyStreak = (() => {
    let streak = 0;
    const d = new Date();
    if (!progress.dailyCompletedDates[getDailyDateKey(d)]) {
      d.setUTCDate(d.getUTCDate() - 1);
    }
    while (progress.dailyCompletedDates[getDailyDateKey(d)]) {
      streak++;
      d.setUTCDate(d.getUTCDate() - 1);
    }
    return streak;
  })();

  const claimableChests = MYSTERY_CHEST_MILESTONES.filter(
    (m) =>
      progress.totalPuzzlesSolved >= m.puzzlesRequired &&
      !progress.claimedChestMilestones.includes(m.puzzlesRequired)
  );

  const navClick = (s: AppScreen) => {
    soundEngine.playMenuClick();
    onNavigate(s);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* HERO TITLE BANNER */}
      <section
        className="rpg-panel-burgundy"
        style={{
          padding: '28px 22px',
          textAlign: 'center',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 14,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <PixelCrown size={38} className="animate-bob" />
          <div>
            <div className="pixel-label" style={{ fontSize: 11, color: '#f2c975', marginBottom: 4 }}>
              16-BIT FANTASY SLIDING PUZZLE ADVENTURE
            </div>
            <h1
              className="font-serif"
              style={{
                fontSize: 'clamp(30px, 5vw, 52px)',
                fontWeight: 800,
                letterSpacing: '0.09em',
                color: 'var(--rp-gold-bright)',
                textShadow: '0 4px 0 #26080f',
                lineHeight: 1.05,
              }}
            >
              ROYAL PUZZLE
            </h1>
          </div>
          <PixelCrown size={38} className="animate-bob" />
        </div>

        <p style={{ maxWidth: 640, color: 'var(--rp-parchment)', fontSize: 18 }}>
          Restore enchanted paintings across forgotten strongholds, conquer endless modifiers, or
          exchange artworks in real-time 1v1 duels and 2v2 team battles.
        </p>

        {/* Primary Prominent PLAY Action */}
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 12, marginTop: 4 }}>
          <button
            type="button"
            className="pixel-btn pixel-btn-gold pixel-btn-lg"
            onClick={() => navClick('adventure')}
          >
            <PixelSword size={20} />
            PLAY ADVENTURE
          </button>
          <button
            type="button"
            className="pixel-btn pixel-btn-forest pixel-btn-lg"
            onClick={() => navClick('quickplay')}
          >
            <PixelPotion size={20} />
            QUICK PLAY
          </button>
          <button
            type="button"
            className="pixel-btn pixel-btn-midnight pixel-btn-lg"
            onClick={() => navClick('battle')}
          >
            <PixelDragon size={20} />
            BATTLE ARENA
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', justifyContent: 'center' }}>
          <span className="pixel-badge">
            <span
              style={{
                width: 8,
                height: 8,
                display: 'inline-block',
                background: serverOnline ? '#5ce079' : '#e0a94f',
              }}
            />
            {serverOnline ? `REALM ONLINE • ${onlineCount} ACTIVE` : 'OFFLINE SINGLE-PLAYER READY'}
          </span>
          {claimableChests.length > 0 && (
            <button
              type="button"
              className="pixel-btn pixel-btn-sm pixel-btn-gold"
              onClick={() => navClick('achievements')}
            >
              <PixelChest size={16} />
              {claimableChests.length} MYSTERY CHEST READY!
            </button>
          )}
        </div>
      </section>

      {/* RETRO RPG ADVENTURER STATUS PANEL */}
      <section
        className="rpg-panel"
        style={{
          padding: 14,
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 135px), 1fr))',
          gap: 10,
          alignItems: 'center',
        }}
      >
        <button
          type="button"
          onClick={() => {
            soundEngine.playMenuClick();
            onOpenModal('profile');
          }}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            background: 'rgba(12, 8, 6, 0.45)',
            border: '2px solid var(--rp-gold-dark)',
            padding: 10,
            cursor: 'pointer',
            textAlign: 'left',
            color: 'var(--rp-ivory)',
            gridColumn: 'span 1',
          }}
        >
          <PixelAvatar avatarId={identity?.avatarId ?? 'squire'} size={48} />
          <div style={{ minWidth: 0 }}>
            <div className="font-pixel" style={{ fontSize: 12, color: 'var(--rp-gold-bright)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {identity?.nickname ?? 'Adventurer'}
            </div>
            <div className="font-pixel" style={{ fontSize: 9, color: title.badgeColor, marginTop: 3 }}>
              {title.name}
            </div>
            <div style={{ fontSize: 12, color: '#bfa988', marginTop: 2 }}>Click to edit</div>
          </div>
        </button>

        <StatBox label="Puzzles Solved" value={String(progress.totalPuzzlesSolved)} />
        <StatBox label="Highest Level" value={highestOverallLevel > 0 ? `LV ${highestOverallLevel}` : 'LV 1'} />
        <StatBox label="Best Score" value={bestScore.toLocaleString()} />
        <StatBox label="Battle Wins" value={String(totalVictories)} />

        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
            padding: '8px 10px',
            background: 'rgba(12, 8, 6, 0.45)',
            border: '2px solid #594127',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <PixelCoin size={18} />
            <span className="font-pixel" style={{ fontSize: 12, color: 'var(--rp-gold-bright)' }}>
              {progress.coins} GOLD
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <PixelCrown size={18} />
            <span className="font-pixel" style={{ fontSize: 12, color: '#f7d77a' }}>
              {progress.crowns} CROWNS
            </span>
          </div>
        </div>
      </section>

      {/* THREE GAME MODE CARDS */}
      <section
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))',
          gap: 16,
        }}
      >
        <div className="rpg-parchment" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span className="font-pixel" style={{ fontSize: 11, color: '#7a1f34' }}>CAMPAIGN</span>
            <PixelShield size={24} />
          </div>
          <h2 className="font-serif" style={{ fontSize: 22, color: '#2b160c' }}>Adventure Mode</h2>
          <p style={{ fontSize: 16, flex: 1 }}>
            Journey across a 16-bit fantasy world map through 10 unique strongholds from 3×3 village gates to the 6×6 Royal Throne.
          </p>
          <div className="font-pixel" style={{ fontSize: 10, color: '#5c3a24' }}>
            PROGRESS: {Object.keys(progress.adventureCompletions).length} / 10 STRONGHOLDS
          </div>
          <button type="button" className="pixel-btn pixel-btn-burgundy" onClick={() => navClick('adventure')}>
            Open World Map
          </button>
        </div>

        <div className="rpg-parchment" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span className="font-pixel" style={{ fontSize: 11, color: '#264d36' }}>ENDLESS</span>
            <PixelPotion size={24} />
          </div>
          <h2 className="font-serif" style={{ fontSize: 22, color: '#2b160c' }}>Quick Play</h2>
          <p style={{ fontSize: 16, flex: 1 }}>
            Conquer infinite dynamically generated challenges featuring random artworks, 7 visual styles, and 8 royal modifiers.
          </p>
          <div className="font-pixel" style={{ fontSize: 10, color: '#264d36' }}>
            BEST STREAK: LEVEL {Math.max(1, progress.quickPlay.highestLevel)} • {progress.quickPlay.totalSolved} SOLVED
          </div>
          <button type="button" className="pixel-btn pixel-btn-forest" onClick={() => navClick('quickplay')}>
            Start Endless Run
          </button>
        </div>

        <div className="rpg-parchment" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span className="font-pixel" style={{ fontSize: 11, color: '#1b2b59' }}>MULTIPLAYER</span>
            <PixelDragon size={24} />
          </div>
          <h2 className="font-serif" style={{ fontSize: 22, color: '#2b160c' }}>Battle Mode</h2>
          <p style={{ fontSize: 16, flex: 1 }}>
            Pick a classic painting or upload your own photo in real-time 1v1 Duels and 2v2 Team Battles—exchange images or solve your own on a surprise grid!
          </p>
          <div className="font-pixel" style={{ fontSize: 10, color: '#1b2b59' }}>
            1v1 & 2v2 • AUTOMATIC MATCHMAKING
          </div>
          <button type="button" className="pixel-btn pixel-btn-midnight" onClick={() => navClick('battle')}>
            Enter Arena
          </button>
        </div>
      </section>

      {/* DAILY ROYAL CHALLENGE + MENU GRID */}
      <section
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 270px), 1fr))',
          gap: 16,
        }}
      >
        <div className="rpg-panel-midnight" style={{ padding: 18, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 12 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 6 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <PixelStar size={20} filled />
                <span className="pixel-label">DAILY ROYAL CHALLENGE • {todayKey}</span>
              </div>
              <span className="pixel-badge">
                STREAK: {dailyStreak} {dailyStreak === 1 ? 'DAY' : 'DAYS'}
              </span>
            </div>
            <h3 className="font-serif" style={{ fontSize: 21, color: 'var(--rp-gold-bright)', marginBottom: 6 }}>
              Today's Shared Kingdom Seal
            </h3>
            <p style={{ color: 'var(--rp-parchment)', fontSize: 16 }}>
              Every adventurer worldwide faces the exact same 4×4 painting & scramble today. Post your fastest time!
            </p>
          </div>
          <button
            type="button"
            className="pixel-btn pixel-btn-gold"
            onClick={() => navClick('daily')}
          >
            {dailyDone ? 'Replay Daily (Beat Your Time)' : 'Play Daily Challenge'}
          </button>
        </div>

        <div className="rpg-panel" style={{ padding: 18 }}>
          <div className="pixel-label" style={{ marginBottom: 12 }}>
            Royal Chamber Menu
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 10 }}>
            <button type="button" className="pixel-btn" onClick={() => navClick('gallery')}>
              <PixelScroll size={16} /> Gallery
            </button>
            <button type="button" className="pixel-btn" onClick={() => navClick('leaderboards')}>
              <PixelCrown size={16} /> Rankings
            </button>
            <button type="button" className="pixel-btn" onClick={() => navClick('achievements')}>
              <PixelChest size={16} /> Rewards
            </button>
            <button
              type="button"
              className="pixel-btn"
              onClick={() => {
                soundEngine.playMenuClick();
                onOpenModal('settings');
              }}
            >
              Settings
            </button>
            <button
              type="button"
              className="pixel-btn pixel-btn-gold"
              style={{ gridColumn: 'span 2' }}
              onClick={() => {
                soundEngine.playMenuClick();
                onOpenModal('invite');
              }}
            >
              <PixelCrown size={16} />
              Invite Friends &amp; Earn Gold
              {(referralSummary?.unclaimedCount ?? 0) > 0
                ? ` (${referralSummary!.unclaimedCount} READY!)`
                : ''}
            </button>
            <button
              type="button"
              className="pixel-btn"
              style={{ gridColumn: 'span 2' }}
              onClick={() => {
                soundEngine.playMenuClick();
                onOpenModal('howtoplay');
              }}
            >
              How to Play & Controls
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};

const StatBox: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div
    style={{
      padding: '10px 12px',
      background: 'rgba(12, 8, 6, 0.45)',
      border: '2px solid #594127',
    }}
  >
    <div className="pixel-label" style={{ fontSize: 9, marginBottom: 4 }}>
      {label}
    </div>
    <div className="font-pixel" style={{ fontSize: 16, color: 'var(--rp-ivory)' }}>
      {value}
    </div>
  </div>
);
