import React, { useEffect, useState } from 'react';
import { useGame } from '../state/GameContext';
import { PixelAvatar, PixelChest, PixelCoin, PixelCrown, PixelSword } from './PixelSprites';
import { soundEngine } from '../audio/soundEngine';

export const InviteModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { identity, referralSummary, refreshReferrals, claimReferralRewards, serverOnline } = useGame();
  const [copiedType, setCopiedType] = useState<'general' | 'battle' | null>(null);
  const [claiming, setClaiming] = useState(false);

  useEffect(() => {
    void refreshReferrals();
  }, [refreshReferrals]);

  const code = referralSummary?.referralCode || identity?.referralCode || '';
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const inviteUrl = code ? `${origin}/play?ref=${encodeURIComponent(code)}` : `${origin}/play`;
  const battleInviteUrl = code
    ? `${origin}/play?mode=battle&ref=${encodeURIComponent(code)}`
    : `${origin}/play?mode=battle`;

  const copyLink = async (type: 'general' | 'battle') => {
    soundEngine.playMenuClick();
    const url = type === 'battle' ? battleInviteUrl : inviteUrl;
    const text =
      type === 'battle'
        ? `Battle me in ROYAL PUZZLE (1v1 & 2v2 sliding picture puzzles)! Join using my invite link for +150 bonus Gold: ${url}`
        : `Play ROYAL PUZZLE with me — free 16-bit sliding picture puzzles! Join via my referral link for +150 Gold & +1 Crown: ${url}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(type);
      window.setTimeout(() => setCopiedType(null), 2400);
    } catch {
      // Fallback ignored
    }
  };

  const shareNative = async (type: 'general' | 'battle') => {
    soundEngine.playMenuClick();
    const url = type === 'battle' ? battleInviteUrl : inviteUrl;
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: type === 'battle' ? 'Battle Me in ROYAL PUZZLE!' : 'Play ROYAL PUZZLE With Me!',
          text:
            type === 'battle'
              ? 'Challenge me in 1v1 or 2v2 sliding image battles on ROYAL PUZZLE (+150 Gold bonus)!'
              : 'Restore paintings like Mona Lisa & King Louis XIV on ROYAL PUZZLE (+150 Gold & +1 Crown bonus)!',
          url,
        });
      } catch {
        // User cancelled
      }
    } else {
      await copyLink(type);
    }
  };

  const handleClaim = async () => {
    if (claiming) return;
    setClaiming(true);
    await claimReferralRewards();
    setClaiming(false);
  };

  const unclaimed = referralSummary?.unclaimedCount ?? 0;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="rpg-panel modal-box" style={{ maxWidth: 580 }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <PixelCrown size={26} />
            <h2 className="font-serif" style={{ fontSize: 24, color: 'var(--rp-gold-bright)' }}>
              Invite Friends &amp; Earn Rewards
            </h2>
          </div>
          <button type="button" className="pixel-btn pixel-btn-sm" onClick={onClose}>
            Close
          </button>
        </div>

        {/* Reward Summary Banner */}
        <div className="rpg-parchment" style={{ padding: 14, marginBottom: 16 }}>
          <div className="font-pixel" style={{ fontSize: 10, color: '#6b1c2e', marginBottom: 4 }}>
            ROYAL REFERRAL REWARDS
          </div>
          <p style={{ fontSize: 15, color: '#2b180e', marginBottom: 6 }}>
            Share your invite link with friends. When a new player enters the kingdom using your link:
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <span className="pixel-badge">
              <PixelCoin size={14} /> YOU EARN +200 GOLD &amp; +2 CROWNS
            </span>
            <span className="pixel-badge">
              <PixelChest size={14} /> YOUR FRIEND GETS +150 GOLD &amp; +1 CROWN
            </span>
          </div>
        </div>

        {/* Personal Code + General Invite Link */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginBottom: 16 }}>
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
              <span className="pixel-label">Your Personal Invite Link</span>
              {code && <span className="pixel-badge">CODE: {code}</span>}
            </div>
            <input
              className="rpg-input"
              readOnly
              value={inviteUrl}
              onFocus={(e) => e.currentTarget.select()}
              style={{ marginBottom: 8 }}
            />
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" className="pixel-btn pixel-btn-gold pixel-btn-sm" onClick={() => copyLink('general')}>
                {copiedType === 'general' ? 'Invite Link Copied ✓' : 'Copy Invite Link'}
              </button>
              <button type="button" className="pixel-btn pixel-btn-midnight pixel-btn-sm" onClick={() => shareNative('general')}>
                Share Link
              </button>
            </div>
          </div>

          <div>
            <div className="pixel-label" style={{ marginBottom: 6 }}>
              Direct Battle Arena Invite Link (Opens 1v1 / 2v2 Directly)
            </div>
            <input
              className="rpg-input"
              readOnly
              value={battleInviteUrl}
              onFocus={(e) => e.currentTarget.select()}
              style={{ marginBottom: 8 }}
            />
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" className="pixel-btn pixel-btn-burgundy pixel-btn-sm" onClick={() => copyLink('battle')}>
                <PixelSword size={14} />
                {copiedType === 'battle' ? 'Battle Invite Copied ✓' : 'Copy Battle Invite'}
              </button>
              <button type="button" className="pixel-btn pixel-btn-sm" onClick={() => shareNative('battle')}>
                Share Battle Invite
              </button>
            </div>
          </div>
        </div>

        {/* Live Server-Backed Referral Stats & Claim */}
        <div className="rpg-panel-midnight" style={{ padding: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 10 }}>
            <div>
              <div className="pixel-label">FRIENDS INVITED</div>
              <div className="font-pixel" style={{ fontSize: 18, color: 'var(--rp-gold-bright)' }}>
                {serverOnline ? referralSummary?.referralCount ?? 0 : 'OFFLINE'}
              </div>
            </div>
            {unclaimed > 0 ? (
              <button
                type="button"
                disabled={claiming}
                className="pixel-btn pixel-btn-gold"
                onClick={handleClaim}
              >
                <PixelChest size={16} />
                {claiming
                  ? 'Claiming...'
                  : `Claim +${unclaimed * 200}G & +${unclaimed * 2} Crowns!`}
              </button>
            ) : (
              <span className="pixel-badge">
                {serverOnline ? 'ALL REWARDS CLAIMED' : 'CONNECT ONLINE TO SYNC'}
              </span>
            )}
          </div>

          {referralSummary && referralSummary.recentReferrals.length > 0 ? (
            <div style={{ display: 'grid', gap: 6 }}>
              <div className="pixel-label" style={{ fontSize: 9 }}>RECENTLY INVITED ADVENTURERS</div>
              {referralSummary.recentReferrals.map((r, idx) => (
                <div
                  key={`${r.nickname}-${idx}`}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '6px 8px',
                    background: 'rgba(14,10,16,0.6)',
                    border: '1px solid #4a3520',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <PixelAvatar avatarId={r.avatarId} size={26} />
                    <span className="font-pixel" style={{ fontSize: 11 }}>{r.nickname}</span>
                  </div>
                  <span className="font-pixel" style={{ fontSize: 9, color: '#9de6a8' }}>
                    JOINED ✓
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p style={{ fontSize: 14, color: '#c4d5f5' }}>
              No friends have joined via your link yet. Share your link above to invite friends into Royal Puzzle!
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
