import React, { useEffect, useRef, useState } from 'react';
import type { GridSize } from '@royal-puzzle/shared';
import { formatTimeMs } from './PuzzleBoard';
import { PixelCrown, PixelStar } from './PixelSprites';
import { soundEngine } from '../audio/soundEngine';

interface Props {
  artworkTitle: string;
  imageUrl: string;
  gridSize: GridSize;
  elapsedMs: number;
  moves: number;
  score: number;
  modeLabel: string;
  sharePath: string; // Public challenge URL path without PII (e.g. /play?artwork=...&grid=4)
  onClose: () => void;
}

/**
 * Generates a visually rich 1200x630 retro Royal Puzzle result card PNG on <canvas>
 * and creates a public challenge share link without exposing any private player data.
 */
export const ShareResultModal: React.FC<Props> = ({
  artworkTitle,
  imageUrl,
  gridSize,
  elapsedMs,
  moves,
  score,
  modeLabel,
  sharePath,
  onClose,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [cardDataUrl, setCardDataUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const shareUrl = `${window.location.origin}${sharePath}`;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 1200;
    const H = 630;
    canvas.width = W;
    canvas.height = H;

    const drawCard = (img?: HTMLImageElement) => {
      // Rich royal burgundy background
      const grad = ctx.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, '#5e1829');
      grad.addColorStop(1, '#1b1116');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);

      // Stepped antique gold pixel borders
      ctx.strokeStyle = '#d6a447';
      ctx.lineWidth = 8;
      ctx.strokeRect(18, 18, W - 36, H - 36);
      ctx.strokeStyle = '#8e6421';
      ctx.lineWidth = 3;
      ctx.strokeRect(32, 32, W - 64, H - 64);

      // Artwork on right
      const artX = 685;
      const artY = 95;
      const artSize = 440;
      ctx.fillStyle = '#2b190e';
      ctx.fillRect(artX - 10, artY - 10, artSize + 20, artSize + 20);
      ctx.strokeStyle = '#f5d37e';
      ctx.lineWidth = 5;
      ctx.strokeRect(artX - 10, artY - 10, artSize + 20, artSize + 20);
      if (img) {
        ctx.drawImage(img, artX, artY, artSize, artSize);
      }

      // Branding & stats on left
      ctx.fillStyle = '#f5d37e';
      ctx.font = 'bold 20px monospace';
      ctx.fillText(`ROYAL PUZZLE • ${modeLabel.toUpperCase()}`, 68, 108);

      ctx.fillStyle = '#fff0b8';
      ctx.font = 'bold 48px Georgia, serif';
      ctx.fillText('SEAL RESTORED!', 68, 174);

      ctx.fillStyle = '#efe2c4';
      ctx.font = '600 28px Georgia, serif';
      ctx.fillText(artworkTitle.slice(0, 32), 68, 224);

      // Stat boxes
      const stats: [string, string][] = [
        ['GRID', `${gridSize}×${gridSize}`],
        ['TIME', formatTimeMs(elapsedMs)],
        ['MOVES', String(moves)],
        ['SCORE', score.toLocaleString()],
      ];
      stats.forEach(([label, val], idx) => {
        const col = idx % 2;
        const row = Math.floor(idx / 2);
        const bx = 68 + col * 280;
        const by = 272 + row * 116;
        ctx.fillStyle = 'rgba(18, 12, 14, 0.78)';
        ctx.fillRect(bx, by, 256, 94);
        ctx.strokeStyle = '#a87d32';
        ctx.lineWidth = 3;
        ctx.strokeRect(bx, by, 256, 94);

        ctx.fillStyle = '#d6a447';
        ctx.font = 'bold 16px monospace';
        ctx.fillText(label, bx + 18, by + 32);

        ctx.fillStyle = '#f8f0dc';
        ctx.font = 'bold 30px monospace';
        ctx.fillText(val, bx + 18, by + 74);
      });

      ctx.fillStyle = '#cbb896';
      ctx.font = '18px monospace';
      ctx.fillText('Can you beat this run? Play free at Royal Puzzle!', 68, 548);

      try {
        setCardDataUrl(canvas.toDataURL('image/png'));
      } catch {
        // Ignore tainted canvas if external data url
      }
    };

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => drawCard(img);
    img.onerror = () => drawCard(undefined);
    img.src = imageUrl;
  }, [artworkTitle, imageUrl, gridSize, elapsedMs, moves, score, modeLabel]);

  const handleCopyLink = async () => {
    soundEngine.playMenuClick();
    try {
      await navigator.clipboard.writeText(
        `I restored "${artworkTitle}" (${gridSize}×${gridSize}) in ${formatTimeMs(elapsedMs)} (${moves} moves, ${score.toLocaleString()} pts) on ROYAL PUZZLE! Challenge it here: ${shareUrl}`
      );
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2400);
    } catch {
      setCopied(false);
    }
  };

  const handleNativeShare = async () => {
    soundEngine.playMenuClick();
    if (navigator.share) {
      try {
        await navigator.share({
          title: `ROYAL PUZZLE — ${artworkTitle}`,
          text: `I solved ${artworkTitle} (${gridSize}×${gridSize}) in ${formatTimeMs(elapsedMs)} with ${moves} moves!`,
          url: shareUrl,
        });
      } catch {
        // Cancelled by user
      }
    } else {
      await handleCopyLink();
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="rpg-panel modal-box" style={{ maxWidth: 640 }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <PixelCrown size={24} />
            <h2 className="font-serif" style={{ fontSize: 22, color: 'var(--rp-gold-bright)' }}>
              Shareable Royal Result Card
            </h2>
          </div>
          <button type="button" className="pixel-btn pixel-btn-sm" onClick={onClose}>
            Close
          </button>
        </div>

        <canvas
          ref={canvasRef}
          style={{
            width: '100%',
            height: 'auto',
            aspectRatio: '1200 / 630',
            border: '3px solid var(--rp-gold)',
            display: 'block',
            marginBottom: 14,
          }}
        />

        <div style={{ marginBottom: 12 }}>
          <div className="pixel-label" style={{ marginBottom: 4 }}>
            Public Challenge URL (No Private Player Info)
          </div>
          <input className="rpg-input" readOnly value={shareUrl} onFocus={(e) => e.currentTarget.select()} />
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="pixel-btn pixel-btn-gold" onClick={handleCopyLink}>
            {copied ? 'Challenge Copied ✓' : 'Copy Challenge Link'}
          </button>
          {typeof navigator !== 'undefined' && 'share' in navigator && (
            <button type="button" className="pixel-btn pixel-btn-midnight" onClick={handleNativeShare}>
              Share
            </button>
          )}
          {cardDataUrl && (
            <a
              href={cardDataUrl}
              download={`royal-puzzle-${gridSize}x${gridSize}-${moves}m.png`}
              className="pixel-btn pixel-btn-forest"
            >
              <PixelStar size={14} filled /> Download Result Card PNG
            </a>
          )}
        </div>
      </div>
    </div>
  );
};
