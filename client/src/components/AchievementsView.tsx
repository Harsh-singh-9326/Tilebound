import React from 'react';
import {
  ACHIEVEMENTS,
  BOARD_SKINS,
  getRoyalTitle,
  MYSTERY_CHEST_MILESTONES,
  PIXEL_AVATARS,
  ROYAL_TITLES,
} from '@royal-puzzle/shared';
import { useGame } from '../state/GameContext';
import {
  AchievementPixelIcon,
  PixelAvatar,
  PixelChest,
  PixelCoin,
  PixelCrown,
} from './PixelSprites';
import { soundEngine } from '../audio/soundEngine';

export const AchievementsView: React.FC<{ onBack: () => void }> = ({ onBack }) => {
  const {
    identity,
    progress,
    settings,
    claimMysteryChest,
    unlockBoardSkin,
    unlockAvatar,
    updateProfile,
  } = useGame();

  const currentTitle = getRoyalTitle(progress.crowns, progress.totalPuzzlesSolved);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button type="button" className="pixel-btn pixel-btn-sm" onClick={onBack}>
            ← Home
          </button>
          <div>
            <div className="pixel-label">ROYAL TREASURY & PROGRESSION</div>
            <h1 className="font-serif" style={{ fontSize: 26, color: 'var(--rp-gold-bright)' }}>
              Rewards, Chests & Achievements
            </h1>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <span className="pixel-badge"><PixelCoin size={14} /> {progress.coins} GOLD</span>
          <span className="pixel-badge"><PixelCrown size={14} /> {progress.crowns} CROWNS</span>
        </div>
      </div>

      {/* ROYAL TITLES LADDER */}
      <section className="rpg-panel" style={{ padding: 16 }}>
        <div className="pixel-label" style={{ marginBottom: 10 }}>
          ROYAL RANK PROGRESSION • CURRENT: {currentTitle.name.toUpperCase()}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 140px), 1fr))', gap: 10 }}>
          {ROYAL_TITLES.map((t) => {
            const reached =
              progress.crowns >= t.minCrowns && progress.totalPuzzlesSolved >= t.minSolved;
            return (
              <div
                key={t.id}
                style={{
                  padding: 10,
                  background: reached ? 'rgba(94, 24, 41, 0.5)' : '#161012',
                  border: reached ? `2px solid ${t.badgeColor}` : '2px solid #3c2b1e',
                  opacity: reached ? 1 : 0.6,
                }}
              >
                <div className="font-pixel" style={{ fontSize: 11, color: t.badgeColor }}>
                  {t.name}
                </div>
                <div style={{ fontSize: 13, color: '#ccb999', marginTop: 4 }}>
                  {t.minCrowns} Crowns • {t.minSolved} Solved
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* MYSTERY CHEST MILESTONES */}
      <section className="rpg-panel-midnight" style={{ padding: 16 }}>
        <div className="pixel-label" style={{ marginBottom: 10 }}>
          MYSTERY CHESTS ({progress.totalPuzzlesSolved} PUZZLES SOLVED)
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 190px), 1fr))', gap: 12 }}>
          {MYSTERY_CHEST_MILESTONES.map((chest) => {
            const claimed = progress.claimedChestMilestones.includes(chest.puzzlesRequired);
            const ready = progress.totalPuzzlesSolved >= chest.puzzlesRequired && !claimed;
            return (
              <div
                key={chest.puzzlesRequired}
                className="rpg-panel"
                style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'center', textAlign: 'center' }}
              >
                <PixelChest size={36} open={claimed} />
                <div className="font-serif" style={{ fontSize: 18, color: 'var(--rp-gold-bright)' }}>
                  {chest.name}
                </div>
                <div className="font-pixel" style={{ fontSize: 9, color: '#cbb896' }}>
                  SOLVE {chest.puzzlesRequired} PUZZLES • +{chest.coins}G & +{chest.crowns} CROWNS
                </div>
                {claimed ? (
                  <span className="pixel-badge" style={{ background: '#1e452b' }}>CLAIMED</span>
                ) : ready ? (
                  <button
                    type="button"
                    className="pixel-btn pixel-btn-sm pixel-btn-gold"
                    onClick={() => claimMysteryChest(chest.puzzlesRequired)}
                  >
                    Open Mystery Chest!
                  </button>
                ) : (
                  <span className="pixel-badge">
                    {progress.totalPuzzlesSolved}/{chest.puzzlesRequired} SOLVED
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* BOARD SKINS & PIXEL AVATARS TREASURY */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 270px), 1fr))', gap: 16 }}>
        <section className="rpg-panel" style={{ padding: 16 }}>
          <div className="pixel-label" style={{ marginBottom: 10 }}>PUZZLE BOARD SKINS</div>
          <div style={{ display: 'grid', gap: 10 }}>
            {BOARD_SKINS.map((skin) => {
              const owned = progress.unlockedBoardSkins.includes(skin.id);
              const equipped = settings.boardSkin === skin.id;
              return (
                <div
                  key={skin.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    padding: 10,
                    background: '#17110f',
                    border: equipped ? '2px solid var(--rp-gold-bright)' : '2px solid #443120',
                  }}
                >
                  <div>
                    <div className="font-serif" style={{ fontSize: 17, color: 'var(--rp-ivory)' }}>
                      {skin.name}
                    </div>
                    <div style={{ fontSize: 13, color: '#bba788' }}>
                      {skin.description}
                    </div>
                  </div>
                  <button
                    type="button"
                    className={`pixel-btn pixel-btn-sm ${equipped ? 'pixel-btn-forest' : owned ? 'pixel-btn-gold' : ''}`}
                    disabled={!owned && progress.coins < skin.costCoins}
                    onClick={() => {
                      soundEngine.playMenuClick();
                      unlockBoardSkin(skin.id);
                    }}
                  >
                    {equipped ? 'Equipped' : owned ? 'Equip' : `${skin.costCoins}G`}
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        <section className="rpg-panel" style={{ padding: 16 }}>
          <div className="pixel-label" style={{ marginBottom: 10 }}>16-BIT PIXEL AVATARS</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 10 }}>
            {PIXEL_AVATARS.map((av) => {
              const owned = progress.unlockedAvatars.includes(av.id);
              const equipped = identity?.avatarId === av.id;
              return (
                <div
                  key={av.id}
                  style={{
                    padding: 10,
                    background: '#17110f',
                    border: equipped ? '2px solid var(--rp-gold-bright)' : '2px solid #443120',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 6,
                    textAlign: 'center',
                  }}
                >
                  <PixelAvatar avatarId={av.id} size={46} />
                  <div className="font-pixel" style={{ fontSize: 10, color: 'var(--rp-ivory)' }}>{av.name}</div>
                  <button
                    type="button"
                    className={`pixel-btn pixel-btn-sm ${equipped ? 'pixel-btn-forest' : owned ? 'pixel-btn-gold' : ''}`}
                    disabled={!owned && progress.coins < av.costCoins}
                    onClick={() => {
                      soundEngine.playMenuClick();
                      if (owned) {
                        if (identity) void updateProfile(identity.nickname, av.id);
                      } else if (unlockAvatar(av.id) && identity) {
                        void updateProfile(identity.nickname, av.id);
                      }
                    }}
                  >
                    {equipped ? 'Equipped' : owned ? 'Wear' : `${av.costCoins}G`}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* ACHIEVEMENT BADGES */}
      <section className="rpg-panel" style={{ padding: 16 }}>
        <div className="pixel-label" style={{ marginBottom: 10 }}>
          ACHIEVEMENT BADGES ({progress.unlockedAchievements.length}/{ACHIEVEMENTS.length})
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 220px), 1fr))', gap: 10 }}>
          {ACHIEVEMENTS.map((ach) => {
            const done = progress.unlockedAchievements.includes(ach.id);
            return (
              <div
                key={ach.id}
                className={done ? 'rpg-parchment' : 'rpg-panel'}
                style={{
                  padding: 12,
                  display: 'flex',
                  gap: 10,
                  alignItems: 'center',
                  opacity: done ? 1 : 0.65,
                }}
              >
                <AchievementPixelIcon icon={ach.icon} size={30} />
                <div>
                  <div className="font-pixel" style={{ fontSize: 10, color: done ? '#6b1c2e' : 'var(--rp-gold)' }}>
                    {ach.title}
                  </div>
                  <div style={{ fontSize: 14 }}>{ach.description}</div>
                  <div className="font-pixel" style={{ fontSize: 9, marginTop: 4, opacity: 0.85 }}>
                    {done ? 'UNLOCKED ✓' : `REWARD: ${ach.coinReward}G • ${ach.crownReward} CROWN`}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
