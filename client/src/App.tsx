import React, { Suspense, lazy, useEffect, useState } from 'react';
import {
  isValidGridSize,
  type ArtworkItem,
  type ArtworkVariant,
  type GridSize,
} from '@royal-puzzle/shared';
import { GameProvider, useGame } from './state/GameContext';
import { PixelKingdomBackdrop } from './components/PixelKingdomBackdrop';
import { OnboardingModal } from './components/OnboardingModal';
import { HomeScreen, type AppScreen } from './components/HomeScreen';
import { PixelAvatar, PixelCoin, PixelCrown } from './components/PixelSprites';
import { ErrorBoundary } from './components/ErrorBoundary';
import { soundEngine } from './audio/soundEngine';

// Route-based lazy code-splitting: keep initial Home Screen bundle minimal!
const AdventureMode = lazy(() =>
  import('./components/AdventureMode').then((m) => ({ default: m.AdventureMode }))
);
const QuickPlayMode = lazy(() =>
  import('./components/QuickPlayMode').then((m) => ({ default: m.QuickPlayMode }))
);
const ImageGallery = lazy(() =>
  import('./components/ImageGallery').then((m) => ({ default: m.ImageGallery }))
);
const BattleMode = lazy(() =>
  import('./components/BattleMode').then((m) => ({ default: m.BattleMode }))
);
const LeaderboardsView = lazy(() =>
  import('./components/LeaderboardsView').then((m) => ({ default: m.LeaderboardsView }))
);
const AchievementsView = lazy(() =>
  import('./components/AchievementsView').then((m) => ({ default: m.AchievementsView }))
);
const ProfileModal = lazy(() =>
  import('./components/Modals').then((m) => ({ default: m.ProfileModal }))
);
const SettingsModal = lazy(() =>
  import('./components/Modals').then((m) => ({ default: m.SettingsModal }))
);
const HowToPlayModal = lazy(() =>
  import('./components/Modals').then((m) => ({ default: m.HowToPlayModal }))
);
const InviteModal = lazy(() =>
  import('./components/InviteModal').then((m) => ({ default: m.InviteModal }))
);

const RouteFallback: React.FC = () => (
  <div className="rpg-panel" style={{ padding: 28, textAlign: 'center' }}>
    <div className="font-pixel" style={{ fontSize: 12, color: 'var(--rp-gold-bright)' }}>
      ENTERING CHAMBER...
    </div>
  </div>
);

const RoyalPuzzleShell: React.FC = () => {
  const {
    ready,
    identity,
    pendingReferralCode,
    progress,
    settings,
    artworks,
    toasts,
    dismissToast,
    completeOnboarding,
    updateSettings,
  } = useGame();

  const [screen, setScreen] = useState<AppScreen>('home');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [modal, setModal] = useState<'profile' | 'settings' | 'howtoplay' | 'invite' | null>(null);
  const [customPlay, setCustomPlay] = useState<{
    artwork: ArtworkItem;
    variant: ArtworkVariant;
    gridSize: GridSize;
  } | null>(null);

  // Support SEO landing-page & shared-challenge deep-links (/play?mode=... or /play?artwork=...&grid=...)
  useEffect(() => {
    if (!ready) return;
    const params = new URLSearchParams(window.location.search);
    const mode = params.get('mode');
    const artworkId = params.get('artwork');
    const gridRaw = Number(params.get('grid'));
    const variantRaw = (params.get('variant') || 'original') as ArtworkVariant;

    if (artworkId) {
      const found = artworks.find((a) => a.id === artworkId) ?? artworks[0];
      const gridSize: GridSize = isValidGridSize(gridRaw) ? gridRaw : 4;
      const variant: ArtworkVariant = found.variants[variantRaw] ? variantRaw : 'original';
      setCustomPlay({ artwork: found, variant, gridSize });
      return;
    }

    if (mode === 'adventure' || mode === 'quickplay' || mode === 'daily' || mode === 'battle' || mode === 'gallery') {
      setScreen(mode);
    } else if (isValidGridSize(gridRaw)) {
      setCustomPlay({ artwork: artworks[0], variant: 'original', gridSize: gridRaw });
    }
  }, [ready, artworks]);

  const navigate = (next: AppScreen) => {
    setCustomPlay(null);
    setMobileMenuOpen(false);
    setScreen(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navItems: [AppScreen, string][] = [
    ['adventure', 'Adventure'],
    ['quickplay', 'Quick Play'],
    ['battle', 'Battle'],
    ['gallery', 'Gallery'],
    ['leaderboards', 'Rankings'],
    ['achievements', 'Rewards'],
  ];

  if (!ready) {
    return (
      <div
        style={{
          minHeight: '100vh',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 12,
        }}
      >
        <PixelCrown size={44} />
        <div className="font-pixel" style={{ fontSize: 14, color: 'var(--rp-gold-bright)' }}>
          LOADING ROYAL PUZZLE...
        </div>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <PixelKingdomBackdrop reducedMotion={settings.reducedMotion} />

      {/* Top Retro RPG Navigation Bar */}
      <header className="top-nav">
        <div className="top-nav-inner">
          <button
            type="button"
            onClick={() => {
              soundEngine.playMenuClick();
              navigate('home');
            }}
            style={{
              background: 'transparent',
              border: 'none',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              color: 'var(--rp-gold-bright)',
              flexShrink: 0,
            }}
          >
            <PixelCrown size={24} />
            <span
              className="font-serif brand-title-text"
              style={{ fontSize: 21, fontWeight: 800, letterSpacing: '0.08em', whiteSpace: 'nowrap' }}
            >
              ROYAL PUZZLE
            </span>
          </button>

          <nav className="desktop-nav" aria-label="Main navigation">
            {navItems.map(([id, label]) => (
              <button
                key={id}
                type="button"
                className={`pixel-btn pixel-btn-sm ${screen === id && !customPlay ? 'pixel-btn-gold' : ''}`}
                onClick={() => {
                  soundEngine.playMenuClick();
                  navigate(id);
                }}
              >
                {label}
              </button>
            ))}
          </nav>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
            <button
              type="button"
              aria-label={settings.muted ? 'Unmute game audio' : 'Mute game audio'}
              title={settings.muted ? 'Unmute Music & SFX' : 'Mute Music & SFX'}
              className={`pixel-btn pixel-btn-sm ${settings.muted ? '' : 'pixel-btn-forest'}`}
              style={{ padding: '5px 8px', minWidth: 36 }}
              onClick={() => {
                const nextMuted = !settings.muted;
                updateSettings({ muted: nextMuted });
                if (!nextMuted) {
                  soundEngine.unlockAndStartMusic();
                  soundEngine.playMenuClick();
                }
              }}
            >
              {settings.muted ? 'MUTE' : 'SFX'}
            </button>
            {identity && (
              <>
                <span className="pixel-badge nav-coin-badge">
                  <PixelCoin size={14} /> {progress.coins}
                </span>
                <button
                  type="button"
                  aria-label={`Edit profile for ${identity.nickname}`}
                  onClick={() => {
                    soundEngine.playMenuClick();
                    setMobileMenuOpen(false);
                    setModal('profile');
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    background: '#160f0d',
                    border: '2px solid var(--rp-gold-dark)',
                    padding: '3px 7px 3px 3px',
                    cursor: 'pointer',
                    color: 'var(--rp-ivory)',
                  }}
                >
                  <PixelAvatar avatarId={identity.avatarId} size={26} />
                  <span className="font-pixel nav-player-nick" style={{ fontSize: 10 }}>
                    {identity.nickname}
                  </span>
                </button>
              </>
            )}
            <button
              type="button"
              aria-label="Toggle Navigation Menu"
              aria-expanded={mobileMenuOpen}
              className={`pixel-btn pixel-btn-sm mobile-menu-toggle ${mobileMenuOpen ? 'pixel-btn-gold' : ''}`}
              onClick={() => {
                soundEngine.playMenuClick();
                setMobileMenuOpen((o) => !o);
              }}
            >
              {mobileMenuOpen ? '✕' : '☰ MENU'}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <nav className="mobile-nav-drawer" aria-label="Mobile navigation">
            {navItems.map(([id, label]) => (
              <button
                key={id}
                type="button"
                className={`pixel-btn pixel-btn-sm ${screen === id && !customPlay ? 'pixel-btn-gold' : ''}`}
                onClick={() => {
                  soundEngine.playMenuClick();
                  navigate(id);
                }}
              >
                {label}
              </button>
            ))}
          </nav>
        )}
      </header>

      {/* Main Content Area */}
      <main className="main-container">
        <Suspense fallback={<RouteFallback />}>
          {customPlay ? (
            <QuickPlayMode
              mode="custom"
              customConfig={customPlay}
              onBack={() => {
                setCustomPlay(null);
                setScreen('gallery');
              }}
            />
          ) : screen === 'home' ? (
            <HomeScreen onNavigate={navigate} onOpenModal={setModal} />
          ) : screen === 'adventure' ? (
            <AdventureMode onBack={() => navigate('home')} />
          ) : screen === 'quickplay' ? (
            <QuickPlayMode mode="endless" onBack={() => navigate('home')} />
          ) : screen === 'daily' ? (
            <QuickPlayMode mode="daily" onBack={() => navigate('home')} />
          ) : screen === 'battle' ? (
            <BattleMode onBack={() => navigate('home')} />
          ) : screen === 'gallery' ? (
            <ImageGallery
              onBack={() => navigate('home')}
              onPlayArtwork={(artwork, variant, gridSize) => {
                setCustomPlay({ artwork, variant, gridSize });
              }}
            />
          ) : screen === 'leaderboards' ? (
            <LeaderboardsView onBack={() => navigate('home')} />
          ) : (
            <AchievementsView onBack={() => navigate('home')} />
          )}
        </Suspense>
      </main>

      {/* Semantic Internal-Linking Royal Footer (crawlable links to all public SEO guides & collections) */}
      <footer
        style={{
          background: '#160e0a',
          borderTop: '3px solid var(--rp-gold-dark)',
          padding: '20px 16px',
          position: 'relative',
          zIndex: 2,
          marginTop: 'auto',
        }}
      >
        <div
          style={{
            maxWidth: 1380,
            margin: '0 auto',
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 170px), 1fr))',
            gap: 14,
            fontSize: 14,
          }}
        >
          <div>
            <div className="pixel-label" style={{ marginBottom: 6 }}>SLIDING PUZZLES</div>
            <div style={{ display: 'grid', gap: 4 }}>
              <a href="/sliding-puzzle" style={{ color: 'var(--rp-parchment)' }}>Sliding Puzzle Overview</a>
              <a href="/3x3-sliding-puzzle" style={{ color: 'var(--rp-parchment)' }}>3×3 Sliding Puzzle</a>
              <a href="/4x4-sliding-puzzle" style={{ color: 'var(--rp-parchment)' }}>4×4 Sliding Puzzle</a>
              <a href="/5x5-sliding-puzzle" style={{ color: 'var(--rp-parchment)' }}>5×5 Sliding Puzzle</a>
              <a href="/6x6-sliding-puzzle" style={{ color: 'var(--rp-parchment)' }}>6×6 Sliding Puzzle</a>
            </div>
          </div>
          <div>
            <div className="pixel-label" style={{ marginBottom: 6 }}>COLLECTIONS</div>
            <div style={{ display: 'grid', gap: 4 }}>
              <a href="/picture-puzzles" style={{ color: 'var(--rp-parchment)' }}>All Picture Puzzles</a>
              <a href="/collections/fantasy-picture-puzzles" style={{ color: 'var(--rp-parchment)' }}>Fantasy Puzzles</a>
              <a href="/collections/castle-picture-puzzles" style={{ color: 'var(--rp-parchment)' }}>Castle Puzzles</a>
              <a href="/collections/dragon-image-puzzles" style={{ color: 'var(--rp-parchment)' }}>Dragon Puzzles</a>
              <a href="/collections/magical-potion-puzzles" style={{ color: 'var(--rp-parchment)' }}>Magical Potion Puzzles</a>
            </div>
          </div>
          <div>
            <div className="pixel-label" style={{ marginBottom: 6 }}>MODES &amp; GUIDES</div>
            <div style={{ display: 'grid', gap: 4 }}>
              <a href="/multiplayer-puzzle" style={{ color: 'var(--rp-parchment)' }}>1v1 &amp; 2v2 Multiplayer</a>
              <a href="/daily-challenge" style={{ color: 'var(--rp-parchment)' }}>Daily Royal Challenge</a>
              <a href="/retro-puzzle-game" style={{ color: 'var(--rp-parchment)' }}>Retro 16-Bit Adventure</a>
              <a href="/blog" style={{ color: 'var(--rp-parchment)' }}>Puzzle Strategy Blog</a>
              <a href="/how-to-play" style={{ color: 'var(--rp-parchment)' }}>How to Play</a>
            </div>
          </div>
          <div>
            <div className="pixel-label" style={{ marginBottom: 6 }}>INFO</div>
            <div style={{ display: 'grid', gap: 4 }}>
              <a href="/about" style={{ color: 'var(--rp-parchment)' }}>About Royal Puzzle</a>
              <a href="/faq" style={{ color: 'var(--rp-parchment)' }}>FAQ</a>
              <a href="/privacy-policy" style={{ color: 'var(--rp-parchment)' }}>Privacy Policy</a>
              <a href="/terms" style={{ color: 'var(--rp-parchment)' }}>Terms of Service</a>
              <a href="/contact" style={{ color: 'var(--rp-parchment)' }}>Contact</a>
            </div>
          </div>
        </div>
      </footer>

      {/* First-Visit Zero-Registration Onboarding */}
      {!identity && (
        <OnboardingModal
          pendingReferralCode={pendingReferralCode}
          onComplete={completeOnboarding}
        />
      )}

      {/* Modals (lazy loaded on demand) */}
      <Suspense fallback={null}>
        {modal === 'profile' && <ProfileModal onClose={() => setModal(null)} />}
        {modal === 'settings' && <SettingsModal onClose={() => setModal(null)} />}
        {modal === 'howtoplay' && <HowToPlayModal onClose={() => setModal(null)} />}
        {modal === 'invite' && <InviteModal onClose={() => setModal(null)} />}
      </Suspense>

      {/* Retro Toast Notifications (top-right below sticky nav so bottom CTAs & boards are never obscured) */}
      {toasts.length > 0 && (
        <div
          style={{
            position: 'fixed',
            top: 62,
            right: 12,
            zIndex: 120,
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
            maxWidth: 'min(300px, calc(100vw - 24px))',
          }}
        >
          {toasts.map((t) => (
            <div
              key={t.id}
              className="rpg-panel-burgundy"
              style={{ padding: '10px 14px', cursor: 'pointer' }}
              onClick={() => dismissToast(t.id)}
            >
              <div className="font-pixel" style={{ fontSize: 11, color: 'var(--rp-gold-bright)' }}>
                {t.title}
              </div>
              <div style={{ fontSize: 14, color: 'var(--rp-parchment)', marginTop: 2 }}>{t.body}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const App: React.FC = () => (
  <ErrorBoundary>
    <GameProvider>
      <RoyalPuzzleShell />
    </GameProvider>
  </ErrorBoundary>
);

export default App;
