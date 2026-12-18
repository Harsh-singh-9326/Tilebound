import React, { useEffect, useMemo, useState } from 'react';
import {
  ARTWORK_CATEGORIES,
  type ArtworkCategory,
  type ArtworkItem,
  type ArtworkVariant,
  type GridSize,
} from '@royal-puzzle/shared';
import { useGame } from '../state/GameContext';
import { formatTimeMs } from './PuzzleBoard';
import { PixelScroll, PixelStar, PixelSword } from './PixelSprites';
import { soundEngine } from '../audio/soundEngine';

const VARIANT_LABELS: { id: ArtworkVariant; label: string }[] = [
  { id: 'original', label: 'Original' },
  { id: 'anime', label: 'Anime' },
  { id: 'retro', label: 'Retro' },
  { id: 'pixel', label: 'Pixel Art' },
  { id: 'watercolor', label: 'Watercolor' },
  { id: 'oil', label: 'Oil Painting' },
  { id: 'dark_fantasy', label: 'Dark Fantasy' },
];

interface Props {
  onBack: () => void;
  onPlayArtwork: (artwork: ArtworkItem, variant: ArtworkVariant, gridSize: GridSize) => void;
}

export const ImageGallery: React.FC<Props> = ({ onBack, onPlayArtwork }) => {
  const { artworks, progress, uploadCustomArtwork } = useGame();
  const [tab, setTab] = useState<'library' | 'collection' | 'upload'>('library');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 8;
  const [previewArt, setPreviewArt] = useState<ArtworkItem | null>(null);
  const [previewVariant, setPreviewVariant] = useState<ArtworkVariant>('original');
  const [previewGrid, setPreviewGrid] = useState<GridSize>(4);

  // Upload state
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadPreviewUrl, setUploadPreviewUrl] = useState<string | null>(null);
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadCategory, setUploadCategory] = useState<ArtworkCategory>('Castles');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return artworks.filter((a) => {
      if (
        selectedCategory !== 'All' &&
        a.category !== selectedCategory &&
        !a.tags.some((t) => t.toLowerCase() === selectedCategory.toLowerCase())
      ) {
        return false;
      }
      if (!q) return true;
      return (
        a.title.toLowerCase().includes(q) ||
        a.category.toLowerCase().includes(q) ||
        a.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [artworks, selectedCategory, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedItems = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const solvedList = useMemo(() => {
    return Object.values(progress.solvedArtworks)
      .map((rec) => {
        const art = artworks.find((a) => a.id === rec.artworkId);
        return art ? { art, rec } : null;
      })
      .filter((x): x is { art: ArtworkItem; rec: (typeof progress.solvedArtworks)[string] } => x !== null)
      .sort((a, b) => b.rec.firstSolvedAt - a.rec.firstSolvedAt);
  }, [progress.solvedArtworks, artworks]);

  // Prevent object URL memory leaks during long sessions
  useEffect(() => {
    return () => {
      if (uploadPreviewUrl) URL.revokeObjectURL(uploadPreviewUrl);
    };
  }, [uploadPreviewUrl]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setUploadError(null);
    const f = e.target.files?.[0];
    if (!f) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(f.type)) {
      setUploadError('Please select a JPG, JPEG, PNG, or WebP image.');
      return;
    }
    if (f.size > 6 * 1024 * 1024) {
      setUploadError('Image exceeds 6 MB maximum size.');
      return;
    }
    setUploadFile(f);
    if (!uploadTitle) {
      setUploadTitle(f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').slice(0, 42));
    }
    const url = URL.createObjectURL(f);
    setUploadPreviewUrl(url);
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadFile || uploading) return;
    setUploading(true);
    setUploadError(null);
    try {
      const created = await uploadCustomArtwork(uploadFile, uploadTitle || 'Custom Royal Art', uploadCategory);
      setUploadFile(null);
      setUploadPreviewUrl(null);
      setUploadTitle('');
      setTab('library');
      setPreviewArt(created);
      setPreviewVariant('original');
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button type="button" className="pixel-btn pixel-btn-sm" onClick={onBack}>
            ← Home
          </button>
          <div>
            <div className="pixel-label">ROYAL ARTWORK ARCHIVE</div>
            <h1 className="font-serif" style={{ fontSize: 26, color: 'var(--rp-gold-bright)' }}>
              Image Gallery & Collection Book
            </h1>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`pixel-btn pixel-btn-sm ${tab === 'library' ? 'pixel-btn-gold' : ''}`}
            onClick={() => {
              soundEngine.playMenuClick();
              setTab('library');
            }}
          >
            <PixelScroll size={14} /> Royal Library ({artworks.length})
          </button>
          <button
            type="button"
            className={`pixel-btn pixel-btn-sm ${tab === 'collection' ? 'pixel-btn-gold' : ''}`}
            onClick={() => {
              soundEngine.playMenuClick();
              setTab('collection');
            }}
          >
            <PixelStar size={14} filled /> Collection Book ({solvedList.length})
          </button>
          <button
            type="button"
            className={`pixel-btn pixel-btn-sm ${tab === 'upload' ? 'pixel-btn-gold' : ''}`}
            onClick={() => {
              soundEngine.playMenuClick();
              setTab('upload');
            }}
          >
            + Upload Image
          </button>
        </div>
      </div>

      {tab === 'library' && (
        <>
          <div className="rpg-panel" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <input
              className="rpg-input"
              placeholder="Search castles, dragons, potions, anime, nature..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {['All', ...ARTWORK_CATEGORIES].map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    soundEngine.playMenuClick();
                    setSelectedCategory(cat);
                    setPage(1);
                  }}
                  className={`pixel-btn pixel-btn-sm ${selectedCategory === cat ? 'pixel-btn-gold' : ''}`}
                  style={{ fontSize: 10, padding: '5px 9px' }}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 190px), 1fr))',
              gap: 14,
            }}
          >
            {pagedItems.map((art) => {
              const solved = Boolean(progress.solvedArtworks[art.id]);
              return (
                <div
                  key={art.id}
                  className="rpg-panel"
                  style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 8 }}
                >
                  <div
                    style={{ position: 'relative', aspectRatio: '1 / 1', overflow: 'hidden', cursor: 'pointer', border: '2px solid var(--rp-gold-dark)' }}
                    onClick={() => {
                      soundEngine.playMenuClick();
                      setPreviewArt(art);
                      setPreviewVariant('original');
                    }}
                  >
                    <img
                      src={art.thumbnailUrl}
                      alt={art.title}
                      loading="lazy"
                      style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                    />
                    {solved && (
                      <span
                        className="pixel-badge"
                        style={{ position: 'absolute', top: 6, right: 6, background: '#1c422a' }}
                      >
                        ★ SOLVED
                      </span>
                    )}
                    {art.isCustom && (
                      <span className="pixel-badge" style={{ position: 'absolute', top: 6, left: 6 }}>
                        CUSTOM
                      </span>
                    )}
                  </div>
                  <div>
                    <div className="pixel-label" style={{ fontSize: 9 }}>{art.category}</div>
                    <div className="font-serif" style={{ fontSize: 17, fontWeight: 700, color: 'var(--rp-ivory)' }}>
                      {art.title}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="pixel-btn pixel-btn-sm pixel-btn-gold"
                    onClick={() => {
                      soundEngine.playMenuClick();
                      setPreviewArt(art);
                      setPreviewVariant('original');
                    }}
                  >
                    Inspect & Play
                  </button>
                </div>
              );
            })}
          </div>

          {totalPages > 1 && (
            <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 12, marginTop: 6 }}>
              <button
                type="button"
                className="pixel-btn pixel-btn-sm"
                disabled={safePage <= 1}
                onClick={() => {
                  soundEngine.playMenuClick();
                  setPage((p) => Math.max(1, p - 1));
                }}
              >
                ← Prev
              </button>
              <span className="pixel-badge">
                PAGE {safePage} / {totalPages} ({filtered.length} ARTWORKS)
              </span>
              <button
                type="button"
                className="pixel-btn pixel-btn-sm"
                disabled={safePage >= totalPages}
                onClick={() => {
                  soundEngine.playMenuClick();
                  setPage((p) => Math.min(totalPages, p + 1));
                }}
              >
                Next →
              </button>
            </div>
          )}
        </>
      )}

      {tab === 'collection' && (
        <div className="rpg-panel" style={{ padding: 18 }}>
          {solvedList.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '28px 12px' }}>
              <div className="font-pixel" style={{ fontSize: 13, color: 'var(--rp-gold)', marginBottom: 8 }}>
                YOUR COLLECTION BOOK IS EMPTY
              </div>
              <p style={{ color: 'var(--rp-parchment)' }}>
                Complete puzzles in Adventure Mode, Quick Play, or Gallery Free Play to unlock paintings for replay and high-resolution download!
              </p>
            </div>
          ) : (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 210px), 1fr))',
                gap: 14,
              }}
            >
              {solvedList.map(({ art, rec }) => (
                <div key={art.id} className="rpg-parchment" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <img
                    src={art.thumbnailUrl}
                    alt={art.title}
                    loading="lazy"
                    style={{ width: '100%', aspectRatio: '1 / 1', objectFit: 'cover', border: '3px solid #3c2517' }}
                  />
                  <div className="font-serif" style={{ fontSize: 18, fontWeight: 700 }}>{art.title}</div>
                  <div className="font-pixel" style={{ fontSize: 10, color: '#5c3a24' }}>
                    SOLVED {rec.solveCount}× • BEST {formatTimeMs(rec.bestTimeMs)} ({rec.bestMoves} MOVES)
                  </div>
                  <div style={{ display: 'flex', gap: 6, marginTop: 'auto' }}>
                    <button
                      type="button"
                      className="pixel-btn pixel-btn-sm pixel-btn-gold"
                      style={{ flex: 1 }}
                      onClick={() => onPlayArtwork(art, 'original', rec.gridSize)}
                    >
                      Ghost Replay
                    </button>
                    <a
                      href={art.downloadUrl}
                      download={`${art.id}.jpg`}
                      className="pixel-btn pixel-btn-sm pixel-btn-forest"
                    >
                      Save JPG
                    </a>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'upload' && (
        <form className="rpg-panel" style={{ padding: 20, maxWidth: 580 }} onSubmit={handleUploadSubmit}>
          <h2 className="font-serif" style={{ fontSize: 23, color: 'var(--rp-gold-bright)', marginBottom: 6 }}>
            Upload Personal Artwork
          </h2>
          <p style={{ color: 'var(--rp-parchment)', marginBottom: 14 }}>
            Supports JPG, JPEG, PNG, and WebP (up to 6 MB). Server validates authentic image headers automatically.
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div>
              <label className="pixel-label" style={{ display: 'block', marginBottom: 6 }}>
                Select Image File
              </label>
              <input
                type="file"
                accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                onChange={handleFileChange}
                className="rpg-input"
              />
            </div>

            {uploadPreviewUrl && (
              <img
                src={uploadPreviewUrl}
                alt="Upload preview"
                style={{ width: 200, height: 200, objectFit: 'cover', border: '3px solid var(--rp-gold)' }}
              />
            )}

            <div>
              <label className="pixel-label" style={{ display: 'block', marginBottom: 6 }}>
                Artwork Title
              </label>
              <input
                className="rpg-input"
                maxLength={48}
                placeholder="e.g. Emerald Keep at Sunset"
                value={uploadTitle}
                onChange={(e) => setUploadTitle(e.target.value)}
                required
              />
            </div>

            <div>
              <label className="pixel-label" style={{ display: 'block', marginBottom: 6 }}>
                Category
              </label>
              <select
                className="rpg-select"
                value={uploadCategory}
                onChange={(e) => setUploadCategory(e.target.value as ArtworkCategory)}
                style={{ width: '100%' }}
              >
                {ARTWORK_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            {uploadError && (
              <div className="font-pixel" style={{ fontSize: 11, color: '#ff8a8a' }}>
                {uploadError}
              </div>
            )}

            <button
              type="submit"
              disabled={!uploadFile || uploading}
              className="pixel-btn pixel-btn-gold"
            >
              {uploading ? 'Validating & Uploading...' : 'Add to Royal Gallery'}
            </button>
          </div>
        </form>
      )}

      {/* ARTWORK PREVIEW & 7-VARIANT SELECTOR MODAL */}
      {previewArt && (
        <div className="modal-backdrop" onClick={() => setPreviewArt(null)}>
          <div className="rpg-panel modal-box" style={{ maxWidth: 680 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <div>
                <div className="pixel-label">{previewArt.category}</div>
                <h2 className="font-serif" style={{ fontSize: 25, color: 'var(--rp-gold-bright)' }}>
                  {previewArt.title}
                </h2>
              </div>
              <button type="button" className="pixel-btn pixel-btn-sm" onClick={() => setPreviewArt(null)}>
                Close
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))', gap: 16 }}>
              <div>
                <img
                  src={previewArt.variants[previewVariant] ?? previewArt.variants.original}
                  alt={previewArt.title}
                  style={{ width: '100%', aspectRatio: '1 / 1', objectFit: 'cover', border: '3px solid var(--rp-gold)' }}
                />
                <div style={{ fontSize: 13, color: '#baa688', marginTop: 8 }}>
                  {previewArt.attribution} • {previewArt.license}
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <p style={{ color: 'var(--rp-parchment)' }}>{previewArt.description}</p>

                <div>
                  <div className="pixel-label" style={{ marginBottom: 6 }}>
                    Available Visual Variants
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {VARIANT_LABELS.filter((v) => Boolean(previewArt.variants[v.id])).map((v) => (
                      <button
                        key={v.id}
                        type="button"
                        className={`pixel-btn pixel-btn-sm ${previewVariant === v.id ? 'pixel-btn-gold' : ''}`}
                        onClick={() => {
                          soundEngine.playMenuClick();
                          setPreviewVariant(v.id);
                        }}
                      >
                        {v.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="pixel-label" style={{ marginBottom: 6 }}>
                    Grid Difficulty
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    {([3, 4, 5, 6] as GridSize[]).map((g) => (
                      <button
                        key={g}
                        type="button"
                        className={`pixel-btn pixel-btn-sm ${previewGrid === g ? 'pixel-btn-burgundy' : ''}`}
                        onClick={() => {
                          soundEngine.playMenuClick();
                          setPreviewGrid(g);
                        }}
                      >
                        {g}×{g}
                      </button>
                    ))}
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 8, marginTop: 'auto', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="pixel-btn pixel-btn-gold"
                    style={{ flex: 1 }}
                    onClick={() => {
                      soundEngine.playMenuClick();
                      const art = previewArt;
                      setPreviewArt(null);
                      onPlayArtwork(art, previewVariant, previewGrid);
                    }}
                  >
                    <PixelSword size={16} /> Play Puzzle
                  </button>
                  {progress.solvedArtworks[previewArt.id] && (
                    <a
                      href={previewArt.downloadUrl}
                      download={`${previewArt.id}.jpg`}
                      className="pixel-btn pixel-btn-forest"
                    >
                      Download Original
                    </a>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
