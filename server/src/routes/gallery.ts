import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { Router } from 'express';
import multer from 'multer';
import {
  ARTWORK_CATEGORIES,
  CURATED_ARTWORK,
  type ArtworkCategory,
  type ArtworkItem,
} from '@royal-puzzle/shared';
import type { RoyalDatabase, UploadedArtworkRecord } from '../db.js';
import {
  createRateLimiter,
  detectImageMagic,
  requireAnonymousSession,
  type AuthedRequest,
} from '../middleware/security.js';

const execFileAsync = promisify(execFile);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROCESS_SCRIPT = path.resolve(__dirname, '../../../scripts/process-upload.py');

function buildUploadedArtworkItem(u: UploadedArtworkRecord, uploadsDir: string): ArtworkItem {
  const variantDir = path.join(uploadsDir, u.id);
  const hasProcessedVariants =
    fs.existsSync(path.join(variantDir, 'thumb.webp')) &&
    fs.existsSync(path.join(variantDir, 'original.webp'));

  const category: ArtworkCategory = ARTWORK_CATEGORIES.includes(u.category as ArtworkCategory)
    ? (u.category as ArtworkCategory)
    : 'Mystery';

  if (hasProcessedVariants) {
    return {
      id: u.id,
      title: u.title,
      category,
      description: 'Custom player-uploaded royal artwork with optimized variants.',
      tags: ['custom', 'upload', category.toLowerCase()],
      attribution: 'Uploaded by Adventurer',
      license: 'Player Uploaded',
      thumbnailUrl: `/uploads/${u.id}/thumb.webp`,
      downloadUrl: `/uploads/${u.id}/original.jpg`,
      variants: {
        original: `/uploads/${u.id}/original.webp`,
        anime: `/uploads/${u.id}/anime.webp`,
        retro: `/uploads/${u.id}/retro.webp`,
        pixel: `/uploads/${u.id}/pixel.webp`,
        watercolor: `/uploads/${u.id}/watercolor.webp`,
        oil: `/uploads/${u.id}/oil.webp`,
        dark_fantasy: `/uploads/${u.id}/dark_fantasy.webp`,
      },
      isCustom: true,
      uploadedBy: u.playerId,
    };
  }

  // Fallback when raw file only exists: expose ONLY `original` (never fake missing variant assets!)
  const url = `/uploads/${u.filename}`;
  return {
    id: u.id,
    title: u.title,
    category,
    description: 'Custom player-uploaded royal artwork.',
    tags: ['custom', 'upload', category.toLowerCase()],
    attribution: 'Uploaded by Adventurer',
    license: 'Player Uploaded',
    thumbnailUrl: url,
    downloadUrl: url,
    variants: {
      original: url,
    },
    isCustom: true,
    uploadedBy: u.playerId,
  };
}

export function createGalleryRouter(db: RoyalDatabase, uploadsDir: string): Router {
  fs.mkdirSync(uploadsDir, { recursive: true });
  const router = Router();

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 6 * 1024 * 1024 },
  });

  const uploadLimiter = createRateLimiter(60_000, 12);
  let galleryCache: { expiresAt: number; items: ArtworkItem[] } | null = null;

  router.get('/', (req, res) => {
    const category = typeof req.query.category === 'string' ? req.query.category : '';
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    const limit = Math.max(1, Math.min(100, Number(req.query.limit ?? 100) || 100));
    const offset = Math.max(0, Math.min(1000, Number(req.query.offset ?? 0) || 0));

    const now = Date.now();
    if (!galleryCache || galleryCache.expiresAt <= now) {
      const uploaded = db
        .listUploadedArtworks(60)
        .map((u) => buildUploadedArtworkItem(u, uploadsDir));
      galleryCache = {
        expiresAt: now + 15_000,
        items: [...CURATED_ARTWORK, ...uploaded],
      };
    }

    let all = galleryCache.items;
    if (category && category !== 'All') {
      all = all.filter(
        (a) =>
          a.category === category ||
          a.tags.some((t) => t.toLowerCase() === category.toLowerCase())
      );
    }
    if (q) {
      all = all.filter(
        (a) =>
          a.title.toLowerCase().includes(q) ||
          a.category.toLowerCase().includes(q) ||
          a.tags.some((t) => t.toLowerCase().includes(q))
      );
    }

    res.setHeader('Cache-Control', 'public, max-age=15');
    res.json({
      categories: ARTWORK_CATEGORIES,
      total: all.length,
      items: all.slice(offset, offset + limit),
    });
  });

  router.post(
    '/upload',
    uploadLimiter,
    requireAnonymousSession(db),
    upload.single('image'),
    async (req: AuthedRequest, res) => {
      if (!req.file || !req.file.buffer) {
        res.status(400).json({ error: 'No image file provided.' });
        return;
      }

      const detected = detectImageMagic(req.file.buffer);
      if (!detected) {
        res.status(400).json({
          error: 'Invalid image format. Only authentic JPG, JPEG, PNG, and WebP files are allowed.',
        });
        return;
      }

      const rawTitle = typeof req.body?.title === 'string' ? req.body.title : 'Custom Royal Relic';
      const title =
        rawTitle
          .replace(/[\u0000-\u001F\u007F<>]/g, '')
          .trim()
          .slice(0, 48) || 'Custom Royal Relic';

      const rawCat = typeof req.body?.category === 'string' ? req.body.category : 'Mystery';
      const category: ArtworkCategory = ARTWORK_CATEGORIES.includes(rawCat as ArtworkCategory)
        ? (rawCat as ArtworkCategory)
        : 'Mystery';

      const id = `custom_${crypto.randomBytes(6).toString('hex')}`;
      const filename = `${id}${detected.ext}`;
      const rawPath = path.join(uploadsDir, filename);
      const outDir = path.join(uploadsDir, id);

      fs.writeFileSync(rawPath, req.file.buffer);

      // Optimize image, generate 320x320 WebP thumbnail, and pre-generate all 7 visual variants
      if (fs.existsSync(PROCESS_SCRIPT)) {
        try {
          await execFileAsync('python3', [PROCESS_SCRIPT, rawPath, outDir], { timeout: 15_000 });
        } catch {
          // If input was a tiny test stub or Pillow unavailable, keep original-only asset cleanly
        }
      }

      const rec: UploadedArtworkRecord = {
        id,
        playerId: req.player!.playerId,
        title,
        category,
        filename,
        mimeType: detected.mime,
        createdAt: Date.now(),
      };
      db.addUploadedArtwork(rec);
      galleryCache = null;

      const item = buildUploadedArtworkItem(rec, uploadsDir);
      item.attribution = `Uploaded by ${req.player!.nickname}`;

      res.status(201).json({ artwork: item });
    }
  );

  return router;
}
