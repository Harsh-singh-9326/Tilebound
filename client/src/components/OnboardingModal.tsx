import React, { useState } from 'react';
import { PIXEL_AVATARS } from '@royal-puzzle/shared';
import { PixelAvatar, PixelCrown, PixelSword } from './PixelSprites';
import { soundEngine } from '../audio/soundEngine';

interface Props {
  pendingReferralCode?: string | null;
  onComplete: (nickname: string, avatarId: string) => Promise<void>;
}

export const OnboardingModal: React.FC<Props> = ({ pendingReferralCode, onComplete }) => {
  const starters = PIXEL_AVATARS.filter((a) => a.costCoins === 0);
  const [nickname, setNickname] = useState('');
  const [avatarId, setAvatarId] = useState(starters[0].id);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    soundEngine.playMenuClick();
    await onComplete(nickname.trim() || 'Royal Adventurer', avatarId);
    setSubmitting(false);
  };

  return (
    <div className="modal-backdrop">
      <form className="rpg-panel modal-box" style={{ maxWidth: 520 }} onSubmit={handleSubmit}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, marginBottom: 8 }}>
          <PixelCrown size={30} />
          <h1 className="font-serif" style={{ fontSize: 28, color: 'var(--rp-gold-bright)', letterSpacing: '0.06em' }}>
            ROYAL PUZZLE
          </h1>
          <PixelCrown size={30} />
        </div>
        <p style={{ textAlign: 'center', color: 'var(--rp-parchment)', marginBottom: 16 }}>
          No account or registration required. Choose your adventurer name and 16-bit crest to enter the kingdom!
        </p>

        {pendingReferralCode && (
          <div
            className="rpg-parchment"
            style={{ padding: '10px 12px', marginBottom: 14, textAlign: 'center' }}
          >
            <div className="font-pixel" style={{ fontSize: 10, color: '#6b1c2e' }}>
              INVITE CODE APPLIED: {pendingReferralCode}
            </div>
            <div style={{ fontSize: 14, color: '#2b180e', marginTop: 2 }}>
              Enter your nickname to claim your <strong>+150 Gold &amp; +1 Crown</strong> friend invite bonus!
            </div>
          </div>
        )}

        <div style={{ marginBottom: 16 }}>
          <label className="pixel-label" htmlFor="onboarding-nick" style={{ display: 'block', marginBottom: 6 }}>
            Adventurer Nickname
          </label>
          <input
            id="onboarding-nick"
            className="rpg-input"
            maxLength={20}
            placeholder="e.g. Sir Cedric"
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
            autoFocus
          />
        </div>

        <div style={{ marginBottom: 20 }}>
          <div className="pixel-label" style={{ marginBottom: 8 }}>
            Choose Starter Pixel Avatar
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(105px, 1fr))', gap: 8 }}>
            {starters.map((av) => {
              const selected = av.id === avatarId;
              return (
                <button
                  type="button"
                  key={av.id}
                  onClick={() => {
                    soundEngine.playMenuClick();
                    setAvatarId(av.id);
                  }}
                  style={{
                    background: selected ? 'var(--rp-burgundy)' : '#1a1210',
                    border: selected ? '3px solid var(--rp-gold-bright)' : '2px solid #594127',
                    padding: '10px 6px',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 6,
                    color: 'var(--rp-ivory)',
                  }}
                >
                  <PixelAvatar avatarId={av.id} size={48} />
                  <span className="font-pixel" style={{ fontSize: 9, textAlign: 'center' }}>
                    {av.name}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <button type="submit" disabled={submitting} className="pixel-btn pixel-btn-gold pixel-btn-lg" style={{ width: '100%' }}>
          <PixelSword size={18} />
          {submitting ? 'Entering Kingdom...' : 'Enter the Kingdom'}
        </button>

        <p style={{ marginTop: 12, fontSize: 13, textAlign: 'center', color: '#baa888' }}>
          Progress saves locally on this device. An anonymous ID enables global battles & leaderboards.
        </p>
      </form>
    </div>
  );
};
