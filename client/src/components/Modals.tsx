import React, { useState } from 'react';
import { BOARD_SKINS, PIXEL_AVATARS } from '@royal-puzzle/shared';
import { useGame } from '../state/GameContext';
import { PixelAvatar, PixelCrown, PixelKey, PixelSword } from './PixelSprites';
import { soundEngine } from '../audio/soundEngine';

export const ProfileModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { identity, progress, updateProfile } = useGame();
  const [nickname, setNickname] = useState(identity?.nickname ?? '');
  const [avatarId, setAvatarId] = useState(identity?.avatarId ?? 'squire');
  const [saving, setSaving] = useState(false);

  const unlockedAvatars = PIXEL_AVATARS.filter((a) => progress.unlockedAvatars.includes(a.id));

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    soundEngine.playMenuClick();
    await updateProfile(nickname, avatarId);
    setSaving(false);
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <form className="rpg-panel modal-box" style={{ maxWidth: 480 }} onSubmit={handleSave} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <h2 className="font-serif" style={{ fontSize: 24, color: 'var(--rp-gold-bright)' }}>
            Adventurer Identity
          </h2>
          <button type="button" className="pixel-btn pixel-btn-sm" onClick={onClose}>Close</button>
        </div>

        <div style={{ marginBottom: 14 }}>
          <label className="pixel-label" style={{ display: 'block', marginBottom: 6 }}>Nickname</label>
          <input
            className="rpg-input"
            maxLength={20}
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
            required
          />
        </div>

        <div style={{ marginBottom: 16 }}>
          <div className="pixel-label" style={{ marginBottom: 8 }}>Unlocked Pixel Avatars</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(96px, 1fr))', gap: 8 }}>
            {unlockedAvatars.map((av) => (
              <button
                key={av.id}
                type="button"
                onClick={() => {
                  soundEngine.playMenuClick();
                  setAvatarId(av.id);
                }}
                style={{
                  background: av.id === avatarId ? 'var(--rp-burgundy)' : '#17110f',
                  border: av.id === avatarId ? '3px solid var(--rp-gold-bright)' : '2px solid #4c3621',
                  padding: 8,
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 4,
                  color: 'var(--rp-ivory)',
                }}
              >
                <PixelAvatar avatarId={av.id} size={42} />
                <span className="font-pixel" style={{ fontSize: 8 }}>{av.name}</span>
              </button>
            ))}
          </div>
        </div>

        <div style={{ fontSize: 13, color: '#b5a184', marginBottom: 14 }}>
          Anonymous ID: <code>{identity?.playerId}</code> (No email or password required)
        </div>

        <button type="submit" disabled={saving} className="pixel-btn pixel-btn-gold" style={{ width: '100%' }}>
          {saving ? 'Saving...' : 'Save Royal Identity'}
        </button>
      </form>
    </div>
  );
};

export const SettingsModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { settings, progress, updateSettings } = useGame();
  const ownedSkins = BOARD_SKINS.filter((s) => progress.unlockedBoardSkins.includes(s.id));

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="rpg-panel modal-box" style={{ maxWidth: 500 }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <h2 className="font-serif" style={{ fontSize: 24, color: 'var(--rp-gold-bright)' }}>
            Game Settings
          </h2>
          <button type="button" className="pixel-btn pixel-btn-sm" onClick={onClose}>Close</button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="pixel-label">Mute All Audio</span>
            <input
              type="checkbox"
              checked={settings.muted}
              onChange={(e) => updateSettings({ muted: e.target.checked })}
            />
          </label>

          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
              <span className="pixel-label">16-Bit Music Volume</span>
              <span className="font-pixel" style={{ fontSize: 11 }}>{Math.round(settings.musicVolume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.musicVolume}
              onChange={(e) => updateSettings({ musicVolume: Number(e.target.value) })}
              style={{ width: '100%' }}
            />
          </div>

          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
              <span className="pixel-label">8-Bit Sound Effects</span>
              <span className="font-pixel" style={{ fontSize: 11 }}>{Math.round(settings.sfxVolume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.sfxVolume}
              onChange={(e) => {
                updateSettings({ sfxVolume: Number(e.target.value) });
                soundEngine.playTileSlide();
              }}
              style={{ width: '100%' }}
            />
          </div>

          <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="pixel-label">Reduced Motion</span>
            <input
              type="checkbox"
              checked={settings.reducedMotion}
              onChange={(e) => updateSettings({ reducedMotion: e.target.checked })}
            />
          </label>

          <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="pixel-label">Show Tile Number Badges</span>
            <input
              type="checkbox"
              checked={settings.showTileNumbers}
              onChange={(e) => updateSettings({ showTileNumbers: e.target.checked })}
            />
          </label>

          <div>
            <div className="pixel-label" style={{ marginBottom: 6 }}>Tile Slide Speed</div>
            <div style={{ display: 'flex', gap: 8 }}>
              {(['snappy', 'classic', 'smooth'] as const).map((spd) => (
                <button
                  key={spd}
                  type="button"
                  className={`pixel-btn pixel-btn-sm ${settings.animationSpeed === spd ? 'pixel-btn-gold' : ''}`}
                  onClick={() => updateSettings({ animationSpeed: spd })}
                >
                  {spd}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="pixel-label" style={{ marginBottom: 6 }}>Equipped Board Skin</div>
            <select
              className="rpg-select"
              value={settings.boardSkin}
              onChange={(e) => updateSettings({ boardSkin: e.target.value })}
              style={{ width: '100%' }}
            >
              {ownedSkins.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>
    </div>
  );
};

export const HowToPlayModal: React.FC<{ onClose: () => void }> = ({ onClose }) => (
  <div className="modal-backdrop" onClick={onClose}>
    <div className="rpg-parchment modal-box" style={{ maxWidth: 620 }} onClick={(e) => e.stopPropagation()}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <PixelCrown size={24} />
          <h2 className="font-serif" style={{ fontSize: 25, color: '#2b150c' }}>
            Royal Adventurer's Guide
          </h2>
        </div>
        <button type="button" className="pixel-btn pixel-btn-sm" onClick={onClose}>Close</button>
      </div>

      <div style={{ display: 'grid', gap: 12, fontSize: 16 }}>
        <div>
          <strong className="font-pixel" style={{ fontSize: 11, color: '#6b1c2e' }}>1. SLIDING IMAGE PUZZLES</strong>
          <p>
            Every painting is divided into an N×N grid (3×3 up to 6×6) with one empty space. Click, tap, swipe, or use Arrow Keys / WASD to slide adjacent tiles into the empty slot until the original artwork is restored. Every generated puzzle is mathematically guaranteed solvable!
          </p>
        </div>

        <div>
          <strong className="font-pixel" style={{ fontSize: 11, color: '#264d36' }}>2. ADVENTURE & QUICK PLAY</strong>
          <p>
            Conquer 10 strongholds on the Fantasy World Map to earn stars, gold coins, crowns, and cosmetic skins. In Quick Play, climb infinite levels featuring 8 royal modifiers including Fog of Mystery, Memory Challenge, Mystery Reveal, Limited Moves, and Time Attack.
          </p>
        </div>

        <div>
          <strong className="font-pixel" style={{ fontSize: 11, color: '#1b2b59' }}>3. BATTLE MODE IMAGE EXCHANGE</strong>
          <p>
            <PixelSword size={14} /> Pick your favorite painting and press PLAY. In <strong>1v1 Instant Duel</strong>, you and your opponent swap paintings and race to solve each other's image! In <strong>2v2 Team Battle</strong>, opposing teams exchange artworks and the team with the lowest combined completion time wins. Clearly labeled AI bots using genuine A*/IDA* solvers fill empty slots if needed after 10 seconds.
          </p>
        </div>

        <div>
          <strong className="font-pixel" style={{ fontSize: 11, color: '#5c3a24' }}>4. HINTS, GHOSTS & DOWNLOADS</strong>
          <p>
            <PixelKey size={14} /> Use Hint to highlight the next optimal tile (small score penalty), race your personal best in Ghost Challenge replays, and download full-resolution completed artworks from your Collection Book.
          </p>
        </div>
      </div>
    </div>
  </div>
);
