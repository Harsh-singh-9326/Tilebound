import React, { useEffect, useRef } from 'react';

interface Props {
  reducedMotion?: boolean;
}

/**
 * Animated 16-bit SNES RPG Pixel-Art Kingdom Backdrop rendered on an authentic low-res canvas
 * scaled up with nearest-neighbor crisp pixels (image-rendering: pixelated).
 */
export const PixelKingdomBackdrop: React.FC<Props> = ({ reducedMotion = false }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 320;
    const H = 180;
    canvas.width = W;
    canvas.height = H;

    const stars = Array.from({ length: 42 }, (_, i) => ({
      x: (i * 73 + 17) % W,
      y: (i * 29 + 7) % 72,
      phase: i * 0.7,
      bright: i % 4 === 0,
    }));

    const clouds = [
      { x: 24, y: 34, w: 34, speed: 0.06 },
      { x: 145, y: 24, w: 42, speed: 0.045 },
      { x: 248, y: 44, w: 30, speed: 0.055 },
    ];

    const fireflies = Array.from({ length: 14 }, (_, i) => ({
      x: (i * 41 + 19) % W,
      y: 120 + ((i * 23) % 52),
      phase: i * 1.1,
    }));

    let frame = 0;
    let rafId = 0;
    let lastDrawTime = 0;

    // Adaptive performance: render static frame on low-core devices or reducedMotion,
    // and cap ambient 16-bit sky animation to ~12 FPS (~80% less CPU/GPU than 60 FPS).
    const lowPowerDevice =
      typeof navigator !== 'undefined' &&
      typeof navigator.hardwareConcurrency === 'number' &&
      navigator.hardwareConcurrency <= 2;
    const isStatic = reducedMotion || lowPowerDevice;
    const FRAME_INTERVAL_MS = 85;

    const draw = (now = 0) => {
      if (!isStatic) {
        rafId = window.requestAnimationFrame(draw);
        if (document.hidden || (lastDrawTime && now - lastDrawTime < FRAME_INTERVAL_MS)) {
          return;
        }
        lastDrawTime = now;
      }
      frame++;
      const t = frame * 0.08;

      // 16-bit banded twilight sky (midnight blue -> dark burgundy -> warm antique amber horizon)
      const bands: [number, number, string][] = [
        [0, 26, '#0f1326'],
        [26, 52, '#161e3a'],
        [52, 78, '#23244a'],
        [78, 102, '#3d1e3b'],
        [102, 122, '#5e2334'],
        [122, 138, '#7d3a36'],
      ];
      for (const [y0, y1, col] of bands) {
        ctx.fillStyle = col;
        ctx.fillRect(0, y0, W, y1 - y0);
      }

      // Pixel Crescent Moon
      ctx.fillStyle = '#f5d787';
      ctx.fillRect(256, 18, 16, 16);
      ctx.fillRect(258, 16, 12, 20);
      ctx.fillRect(254, 20, 20, 12);
      ctx.fillStyle = '#161e3a';
      ctx.fillRect(262, 16, 14, 15);

      // Twinkling pixel stars
      for (const s of stars) {
        const blink = reducedMotion ? 1 : Math.sin(t * 2.1 + s.phase);
        if (blink > -0.35) {
          ctx.fillStyle = s.bright ? '#fff2b8' : '#c9d7f2';
          ctx.fillRect(s.x, s.y, 1, 1);
          if (s.bright && blink > 0.55) {
            ctx.fillRect(s.x - 1, s.y, 3, 1);
            ctx.fillRect(s.x, s.y - 1, 1, 3);
          }
        }
      }

      // Drifting 16-bit clouds
      for (const c of clouds) {
        if (!reducedMotion) {
          c.x += c.speed;
          if (c.x > W + 10) c.x = -c.w - 10;
        }
        const cx = Math.floor(c.x);
        ctx.fillStyle = '#2d2d52';
        ctx.fillRect(cx, c.y, c.w, 6);
        ctx.fillRect(cx + 5, c.y - 3, c.w - 10, 3);
        ctx.fillStyle = '#47365e';
        ctx.fillRect(cx + 4, c.y + 4, c.w - 8, 2);
      }

      // Distant pixel mountain ridge
      ctx.fillStyle = '#1d1c33';
      const peaks = [
        [0, 134, 48, 86, 98, 134],
        [72, 134, 130, 82, 188, 134],
        [165, 134, 232, 78, 296, 134],
        [262, 134, 305, 92, 340, 134],
      ];
      for (const [x1, y1, x2, y2, x3, y3] of peaks) {
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.lineTo(x3, y3);
        ctx.closePath();
        ctx.fill();
      }

      // Iconic Royal Castle silhouette on central bluff
      const kx = 128;
      const ky = 68;
      ctx.fillStyle = '#16111c';
      // Hill under castle
      ctx.fillRect(92, 122, 136, 30);
      ctx.fillRect(108, 112, 104, 12);
      // Main keep & flanking towers
      ctx.fillRect(kx + 10, ky + 14, 44, 36);
      ctx.fillRect(kx, ky + 8, 14, 42);
      ctx.fillRect(kx + 50, ky + 8, 14, 42);
      ctx.fillRect(kx + 24, ky - 4, 16, 26);
      // Pointed roofs
      const drawRoof = (rx: number, ry: number, rw: number, rh: number, col: string) => {
        ctx.fillStyle = col;
        for (let row = 0; row < rh; row++) {
          const inset = Math.floor((row / rh) * (rw / 2));
          ctx.fillRect(rx + inset, ry - row, Math.max(1, rw - inset * 2), 1);
        }
      };
      drawRoof(kx - 2, ky + 8, 18, 14, '#5e1829');
      drawRoof(kx + 48, ky + 8, 18, 14, '#5e1829');
      drawRoof(kx + 22, ky - 4, 20, 16, '#233057');

      // Fluttering tiny golden banner flags
      const wave = reducedMotion ? 0 : Math.floor(frame / 18) % 2;
      ctx.fillStyle = '#e3b24b';
      ctx.fillRect(kx + 32, ky - 26, 1, 7);
      ctx.fillRect(kx + 33, ky - 26 + wave, 6, 3);
      ctx.fillStyle = '#a8223a';
      ctx.fillRect(kx + 6, ky - 11, 1, 5);
      ctx.fillRect(kx + 7, ky - 11 + wave, 5, 2);
      ctx.fillRect(kx + 56, ky - 11, 1, 5);
      ctx.fillRect(kx + 57, ky - 11 + wave, 5, 2);

      // Warm flickering amber castle windows
      const flicker = reducedMotion ? false : Math.floor(frame / 14) % 3 === 0;
      const winColor = flicker ? '#ffdf85' : '#e6ab45';
      ctx.fillStyle = winColor;
      const windows = [
        [kx + 5, ky + 18],
        [kx + 5, ky + 30],
        [kx + 55, ky + 18],
        [kx + 55, ky + 30],
        [kx + 20, ky + 24],
        [kx + 40, ky + 24],
        [kx + 30, ky + 4],
      ];
      for (const [wx, wy] of windows) {
        ctx.fillRect(wx, wy, 3, 5);
      }
      // Castle gate arch glow
      ctx.fillStyle = '#d99136';
      ctx.fillRect(kx + 28, ky + 39, 8, 11);

      // Foreground forest valley & winding river
      ctx.fillStyle = '#182b20';
      ctx.fillRect(0, 134, W, 46);
      ctx.fillStyle = '#122119';
      for (let tx = 4; tx < W; tx += 16) {
        const h = 10 + ((tx * 7) % 10);
        if (tx > 118 && tx < 200) continue; // Keep central road clear
        ctx.fillRect(tx, 134 - h + 6, 6, h);
        ctx.fillRect(tx + 2, 134 - h + 2, 2, 4);
      }

      // Golden winding road leading to castle
      ctx.fillStyle = '#3d2a1c';
      ctx.fillRect(150, 126, 20, 54);
      ctx.fillStyle = '#573c26';
      ctx.fillRect(154, 126, 12, 54);

      // Subtle floating golden fireflies
      for (const f of fireflies) {
        const fx = Math.floor(f.x + (isStatic ? 0 : Math.sin(t + f.phase) * 4));
        const fy = Math.floor(f.y + (isStatic ? 0 : Math.cos(t * 1.3 + f.phase) * 3));
        const on = isStatic ? true : Math.sin(t * 3 + f.phase) > 0;
        if (on) {
          ctx.fillStyle = '#f7d87c';
          ctx.fillRect(fx, fy, 2, 2);
        }
      }
    };

    const onVisibilityChange = () => {
      if (!document.hidden && !isStatic && !rafId) {
        lastDrawTime = 0;
        rafId = window.requestAnimationFrame(draw);
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    draw(0);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [reducedMotion]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      style={{
        position: 'fixed',
        inset: 0,
        width: '100%',
        height: '100%',
        objectFit: 'cover',
        imageRendering: 'pixelated',
        zIndex: 0,
        opacity: 0.42,
        pointerEvents: 'none',
      }}
    />
  );
};
