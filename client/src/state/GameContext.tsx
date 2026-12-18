import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  BOARD_SKINS,
  CURATED_ARTWORK,
  evaluateNewAchievements,
  getRoyalTitle,
  MYSTERY_CHEST_MILESTONES,
  PIXEL_AVATARS,
  type AchievementDef,
  type ArtworkCategory,
  type ArtworkItem,
  type GameSettings,
  type GridSize,
  type LocalPlayerProgress,
  type PlayerIdentity,
  type ReferralSummary,
  createInitialLocalProgress,
} from '@royal-puzzle/shared';
import {
  loadIdentity,
  loadLocalCustomArtworks,
  loadLocalProgress,
  loadSettings,
  saveIdentity,
  saveLocalCustomArtwork,
  saveLocalProgress,
  saveSettings,
} from '../storage/db';
import {
  checkServerHealth,
  claimServerReferralRewards,
  fetchGalleryItems,
  fetchGlobalPlayerStats,
  fetchReferralSummary,
  syncAnonymousSession,
  updateServerProfile,
  uploadArtworkToServer,
  type GlobalStatsPayload,
} from '../services/api';
import { mpClient } from '../services/multiplayer';
import { soundEngine } from '../audio/soundEngine';

interface ToastNotice {
  id: number;
  title: string;
  body: string;
}

interface GameContextValue {
  ready: boolean;
  serverOnline: boolean;
  wsStatus: 'disconnected' | 'connecting' | 'connected';
  onlineCount: number;
  identity: PlayerIdentity | null;
  pendingReferralCode: string | null;
  referralSummary: ReferralSummary | null;
  progress: LocalPlayerProgress;
  globalStats: GlobalStatsPayload | null;
  settings: GameSettings;
  artworks: ArtworkItem[];
  toasts: ToastNotice[];
  dismissToast: (id: number) => void;
  pushToast: (title: string, body: string) => void;
  completeOnboarding: (nickname: string, avatarId: string) => Promise<void>;
  updateProfile: (nickname: string, avatarId: string) => Promise<void>;
  updateSettings: (patch: Partial<GameSettings>) => void;
  mutateProgress: (updater: (prev: LocalPlayerProgress) => LocalPlayerProgress) => void;
  recordSolvedArtwork: (
    artworkId: string,
    gridSize: GridSize,
    elapsedMs: number,
    moves: number,
    ghostKey: string,
    moveTimestampsMs: number[]
  ) => void;
  claimMysteryChest: (puzzlesRequired: number) => boolean;
  unlockBoardSkin: (skinId: string) => boolean;
  unlockAvatar: (avatarId: string) => boolean;
  uploadCustomArtwork: (file: File, title: string, category: ArtworkCategory) => Promise<ArtworkItem>;
  refreshGlobalStats: () => Promise<void>;
  refreshGallery: () => Promise<void>;
  refreshReferrals: () => Promise<void>;
  claimReferralRewards: () => Promise<void>;
}

const GameContext = createContext<GameContextValue | null>(null);

const DEFAULT_SETTINGS: GameSettings = {
  musicVolume: 0.35,
  sfxVolume: 0.65,
  muted: false,
  reducedMotion: false,
  animationSpeed: 'classic',
  showTileNumbers: false,
  boardSkin: 'royal_oak',
};

export const GameProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [ready, setReady] = useState(false);
  const [serverOnline, setServerOnline] = useState(false);
  const [wsStatus, setWsStatus] = useState<'disconnected' | 'connecting' | 'connected'>('disconnected');
  const [onlineCount, setOnlineCount] = useState(1);
  const [identity, setIdentity] = useState<PlayerIdentity | null>(null);
  const [pendingReferralCode, setPendingReferralCode] = useState<string | null>(() => {
    try {
      const fromUrl = new URLSearchParams(window.location.search).get('ref');
      if (fromUrl && fromUrl.trim().length >= 5) {
        const cleaned = fromUrl.trim().toUpperCase().slice(0, 16);
        localStorage.setItem('rp_pending_ref', cleaned);
        return cleaned;
      }
      return localStorage.getItem('rp_pending_ref');
    } catch {
      return null;
    }
  });
  const [referralSummary, setReferralSummary] = useState<ReferralSummary | null>(null);
  const [progress, setProgress] = useState<LocalPlayerProgress>(() => createInitialLocalProgress());
  const [globalStats, setGlobalStats] = useState<GlobalStatsPayload | null>(null);
  const [settings, setSettings] = useState<GameSettings>(DEFAULT_SETTINGS);
  const [artworks, setArtworks] = useState<ArtworkItem[]>(CURATED_ARTWORK);
  const [toasts, setToasts] = useState<ToastNotice[]>([]);

  const pushToast = useCallback((title: string, body: string) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev.slice(-3), { id, title, body }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4800);
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const refreshGallery = useCallback(async () => {
    const [remote, localCustom] = await Promise.all([
      fetchGalleryItems(),
      loadLocalCustomArtworks(),
    ]);
    const map = new Map<string, ArtworkItem>();
    for (const item of remote) map.set(item.id, item);
    for (const item of localCustom) {
      if (!map.has(item.id)) map.set(item.id, item);
    }
    setArtworks(Array.from(map.values()));
  }, []);

  const refreshGlobalStats = useCallback(async () => {
    if (!identity) return;
    const stats = await fetchGlobalPlayerStats(identity);
    if (stats) setGlobalStats(stats);
  }, [identity]);

  const refreshReferrals = useCallback(async () => {
    if (!identity) return;
    const summary = await fetchReferralSummary(identity);
    if (summary) setReferralSummary(summary);
  }, [identity]);

  // Apply body classes & sound settings
  useEffect(() => {
    soundEngine.applySettings(settings);
    document.body.classList.toggle('reduced-motion', settings.reducedMotion);
    document.body.classList.remove('anim-snappy', 'anim-classic', 'anim-smooth');
    document.body.classList.add(`anim-${settings.animationSpeed}`);
  }, [settings]);

  // Initial load from IndexedDB + server health probe
  useEffect(() => {
    let mounted = true;
    (async () => {
      const [savedId, savedProg, savedSet, online] = await Promise.all([
        loadIdentity(),
        loadLocalProgress(),
        loadSettings(),
        checkServerHealth(),
      ]);
      if (!mounted) return;

      setProgress(savedProg);
      setSettings(savedSet);
      setServerOnline(online);

      if (savedId) {
        if (online) {
          try {
            const synced = await syncAnonymousSession(savedId.nickname, savedId.avatarId, savedId);
            await saveIdentity(synced);
            if (mounted) setIdentity(synced);
          } catch {
            if (mounted) setIdentity(savedId);
          }
        } else {
          setIdentity(savedId);
        }
      }

      await refreshGallery();
      if (mounted) setReady(true);
    })();

    return () => {
      mounted = false;
    };
  }, [refreshGallery]);

  // Connect WebSocket once we have identity & server is online
  useEffect(() => {
    const unsubStatus = mpClient.onStatus((st) => {
      setWsStatus(st);
      if (st === 'connected') setServerOnline(true);
    });
    const unsubMsg = mpClient.onMessage((msg) => {
      if (msg.type === 'auth_ok' || msg.type === 'presence') {
        setOnlineCount(msg.onlineCount);
      }
    });

    if (identity) {
      mpClient.connect(identity);
      void fetchGlobalPlayerStats(identity).then((s) => {
        if (s) setGlobalStats(s);
      });
      void fetchReferralSummary(identity).then((r) => {
        if (r) setReferralSummary(r);
      });
    }

    return () => {
      unsubStatus();
      unsubMsg();
    };
  }, [identity]);

  // Unlock Web Audio on first user interaction
  useEffect(() => {
    const unlock = () => {
      soundEngine.unlockAndStartMusic();
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  const mutateProgress = useCallback(
    (updater: (prev: LocalPlayerProgress) => LocalPlayerProgress) => {
      setProgress((prev) => {
        const prevTitle = getRoyalTitle(prev.crowns, prev.totalPuzzlesSolved);
        let next = updater(prev);

        // Evaluate newly unlocked achievements automatically
        const newlyUnlocked: AchievementDef[] = evaluateNewAchievements(next);
        if (newlyUnlocked.length > 0) {
          let bonusCoins = 0;
          let bonusCrowns = 0;
          const unlockedIds = [...next.unlockedAchievements];
          for (const ach of newlyUnlocked) {
            unlockedIds.push(ach.id);
            bonusCoins += ach.coinReward;
            bonusCrowns += ach.crownReward;
            pushToast(`Achievement: ${ach.title}`, `+${ach.coinReward} Gold, +${ach.crownReward} Crown`);
          }
          next = {
            ...next,
            coins: next.coins + bonusCoins,
            crowns: next.crowns + bonusCrowns,
            unlockedAchievements: unlockedIds,
          };
        }

        const nextTitle = getRoyalTitle(next.crowns, next.totalPuzzlesSolved);
        if (nextTitle.id !== prevTitle.id) {
          pushToast('Royal Rank Ascended!', `You are now titled ${nextTitle.name}!`);
        }

        void saveLocalProgress(next);
        return next;
      });
    },
    [pushToast]
  );

  const completeOnboarding = useCallback(async (nickname: string, avatarId: string) => {
    const cleaned = nickname.trim().slice(0, 20) || 'Royal Adventurer';
    let created: PlayerIdentity;
    try {
      created = await syncAnonymousSession(cleaned, avatarId, null, pendingReferralCode);
      setServerOnline(true);
    } catch {
      const rand = Math.random().toString(36).slice(2) + Date.now().toString(36);
      created = {
        playerId: `local_${rand.slice(0, 16)}`,
        sessionToken: `offline_${rand}`,
        nickname: cleaned,
        avatarId,
        createdAt: Date.now(),
      };
      setServerOnline(false);
    }
    await saveIdentity(created);
    setIdentity(created);
    try {
      localStorage.removeItem('rp_pending_ref');
    } catch {
      // Ignore
    }
    setPendingReferralCode(null);

    if (created.referredByNickname) {
      mutateProgress((prev) => ({
        ...prev,
        coins: prev.coins + 150,
        crowns: prev.crowns + 1,
      }));
      soundEngine.playChestOpen();
      pushToast(
        'Referral Bonus Claimed!',
        `Invited by ${created.referredByNickname}: +150 Gold & +1 Crown!`
      );
    } else {
      soundEngine.playLevelUnlock();
      pushToast('Welcome to the Realm!', `Hail, ${created.nickname}! Your royal quest begins.`);
    }
  }, [pendingReferralCode, mutateProgress, pushToast]);

  const claimReferralRewards = useCallback(async () => {
    if (!identity) return;
    try {
      const res = await claimServerReferralRewards(identity);
      if (res.claimedCount > 0) {
        soundEngine.playChestOpen();
        mutateProgress((prev) => ({
          ...prev,
          coins: prev.coins + res.coinsAwarded,
          crowns: prev.crowns + res.crownsAwarded,
        }));
        pushToast(
          'Referral Rewards Claimed!',
          `+${res.coinsAwarded} Gold & +${res.crownsAwarded} Crowns for inviting ${res.claimedCount} friend${res.claimedCount === 1 ? '' : 's'}!`
        );
      }
      await refreshReferrals();
    } catch {
      pushToast('Unable to Claim', 'Connect online to claim referral rewards.');
    }
  }, [identity, mutateProgress, pushToast, refreshReferrals]);

  const updateProfile = useCallback(
    async (nickname: string, avatarId: string) => {
      if (!identity) return;
      const cleaned = nickname.trim().slice(0, 20) || identity.nickname;
      const updated: PlayerIdentity = { ...identity, nickname: cleaned, avatarId };
      await saveIdentity(updated);
      setIdentity(updated);
      try {
        await updateServerProfile(updated, cleaned, avatarId);
        // Re-auth websocket with updated display name & avatar
        mpClient.send({
          type: 'auth',
          playerId: updated.playerId,
          sessionToken: updated.sessionToken,
          nickname: updated.nickname,
          avatarId: updated.avatarId,
        });
      } catch {
        // Offline safe
      }
      pushToast('Identity Updated', `Now known as ${cleaned}.`);
    },
    [identity, pushToast]
  );

  const updateSettings = useCallback((patch: Partial<GameSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      void saveSettings(next);
      return next;
    });
  }, []);

  const recordSolvedArtwork = useCallback(
    (
      artworkId: string,
      gridSize: GridSize,
      elapsedMs: number,
      moves: number,
      ghostKey: string,
      moveTimestampsMs: number[]
    ) => {
      mutateProgress((prev) => {
        const existingArt = prev.solvedArtworks[artworkId];
        const nextSolvedArt = {
          ...prev.solvedArtworks,
          [artworkId]: existingArt
            ? {
                ...existingArt,
                solveCount: existingArt.solveCount + 1,
                bestTimeMs: Math.min(existingArt.bestTimeMs, elapsedMs),
                bestMoves: Math.min(existingArt.bestMoves, moves),
                gridSize,
              }
            : {
                artworkId,
                firstSolvedAt: Date.now(),
                solveCount: 1,
                bestTimeMs: elapsedMs,
                bestMoves: moves,
                gridSize,
              },
        };

        const existingGhost = prev.ghostRuns[ghostKey];
        const nextGhosts =
          !existingGhost || elapsedMs < existingGhost.totalTimeMs
            ? {
                ...prev.ghostRuns,
                [ghostKey]: {
                  key: ghostKey,
                  gridSize,
                  totalTimeMs: elapsedMs,
                  totalMoves: moves,
                  moveTimestampsMs: moveTimestampsMs.slice(0, 600),
                  recordedAt: Date.now(),
                },
              }
            : prev.ghostRuns;

        return {
          ...prev,
          solvedArtworks: nextSolvedArt,
          ghostRuns: nextGhosts,
          totalPuzzlesSolved: prev.totalPuzzlesSolved + 1,
        };
      });
    },
    [mutateProgress]
  );

  const claimMysteryChest = useCallback(
    (puzzlesRequired: number): boolean => {
      const chest = MYSTERY_CHEST_MILESTONES.find((m) => m.puzzlesRequired === puzzlesRequired);
      if (!chest) return false;
      if (
        progress.totalPuzzlesSolved < chest.puzzlesRequired ||
        progress.claimedChestMilestones.includes(puzzlesRequired)
      ) {
        return false;
      }
      soundEngine.playChestOpen();
      mutateProgress((prev) => ({
        ...prev,
        coins: prev.coins + chest.coins,
        crowns: prev.crowns + chest.crowns,
        claimedChestMilestones: [...prev.claimedChestMilestones, puzzlesRequired],
        unlockedBoardSkins:
          chest.bonusSkinId && !prev.unlockedBoardSkins.includes(chest.bonusSkinId)
            ? [...prev.unlockedBoardSkins, chest.bonusSkinId]
            : prev.unlockedBoardSkins,
        unlockedAvatars:
          chest.bonusAvatarId && !prev.unlockedAvatars.includes(chest.bonusAvatarId)
            ? [...prev.unlockedAvatars, chest.bonusAvatarId]
            : prev.unlockedAvatars,
      }));
      pushToast(
        `${chest.name} Opened!`,
        `+${chest.coins} Gold, +${chest.crowns} Crowns${chest.bonusSkinId ? ' & New Board Skin!' : chest.bonusAvatarId ? ' & New Pixel Avatar!' : ''}`
      );
      return true;
    },
    [progress, mutateProgress, pushToast]
  );

  const unlockBoardSkin = useCallback(
    (skinId: string): boolean => {
      const def = BOARD_SKINS.find((s) => s.id === skinId);
      if (!def) return false;
      if (progress.unlockedBoardSkins.includes(skinId)) {
        updateSettings({ boardSkin: skinId });
        mutateProgress((p) => ({ ...p, selectedBoardSkin: skinId }));
        return true;
      }
      if (progress.coins < def.costCoins) return false;
      soundEngine.playChestOpen();
      mutateProgress((p) => ({
        ...p,
        coins: p.coins - def.costCoins,
        unlockedBoardSkins: [...p.unlockedBoardSkins, skinId],
        selectedBoardSkin: skinId,
      }));
      updateSettings({ boardSkin: skinId });
      pushToast('Board Skin Unlocked!', `${def.name} equipped.`);
      return true;
    },
    [progress, mutateProgress, updateSettings, pushToast]
  );

  const unlockAvatar = useCallback(
    (avatarId: string): boolean => {
      const def = PIXEL_AVATARS.find((a) => a.id === avatarId);
      if (!def) return false;
      if (progress.unlockedAvatars.includes(avatarId)) return true;
      if (progress.coins < def.costCoins) return false;
      soundEngine.playChestOpen();
      mutateProgress((p) => ({
        ...p,
        coins: p.coins - def.costCoins,
        unlockedAvatars: [...p.unlockedAvatars, avatarId],
      }));
      pushToast('Pixel Avatar Unlocked!', `${def.name} added to your wardrobe.`);
      return true;
    },
    [progress, mutateProgress, pushToast]
  );

  const uploadCustomArtwork = useCallback(
    async (file: File, title: string, category: ArtworkCategory): Promise<ArtworkItem> => {
      if (identity && serverOnline) {
        try {
          const created = await uploadArtworkToServer(identity, file, title, category);
          setArtworks((prev) => [created, ...prev]);
          pushToast('Artwork Archived', `"${created.title}" added to the Royal Gallery!`);
          return created;
        } catch (err) {
          // If server rejected format, propagate validation error directly
          const msg = err instanceof Error ? err.message : '';
          if (msg.includes('Invalid image') || msg.includes('Too many')) throw err;
        }
      }

      // Offline local upload fallback using Data URL stored in IndexedDB
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Could not read file'));
        reader.readAsDataURL(file);
      });
      const id = `local_art_${Date.now().toString(36)}`;
      const art: ArtworkItem = {
        id,
        title: title.trim().slice(0, 48) || 'Custom Relic',
        category,
        description: 'Saved locally in your Royal Archive.',
        tags: ['custom', 'local', category.toLowerCase()],
        attribution: `Uploaded locally by ${identity?.nickname ?? 'Adventurer'}`,
        license: 'Local Player Upload',
        thumbnailUrl: dataUrl,
        downloadUrl: dataUrl,
        variants: {
          original: dataUrl,
        },
        isCustom: true,
      };
      await saveLocalCustomArtwork(art);
      setArtworks((prev) => [art, ...prev]);
      pushToast('Saved Locally', `"${art.title}" stored in your offline gallery.`);
      return art;
    },
    [identity, serverOnline, pushToast]
  );

  const value = useMemo<GameContextValue>(
    () => ({
      ready,
      serverOnline,
      wsStatus,
      onlineCount,
      identity,
      pendingReferralCode,
      referralSummary,
      progress,
      globalStats,
      settings,
      artworks,
      toasts,
      dismissToast,
      pushToast,
      completeOnboarding,
      updateProfile,
      updateSettings,
      mutateProgress,
      recordSolvedArtwork,
      claimMysteryChest,
      unlockBoardSkin,
      unlockAvatar,
      uploadCustomArtwork,
      refreshGlobalStats,
      refreshGallery,
      refreshReferrals,
      claimReferralRewards,
    }),
    [
      ready,
      serverOnline,
      wsStatus,
      onlineCount,
      identity,
      pendingReferralCode,
      referralSummary,
      progress,
      globalStats,
      settings,
      artworks,
      toasts,
      dismissToast,
      pushToast,
      completeOnboarding,
      updateProfile,
      updateSettings,
      mutateProgress,
      recordSolvedArtwork,
      claimMysteryChest,
      unlockBoardSkin,
      unlockAvatar,
      uploadCustomArtwork,
      refreshGlobalStats,
      refreshGallery,
      refreshReferrals,
      claimReferralRewards,
    ]
  );

  return <GameContext.Provider value={value}>{children}</GameContext.Provider>;
};

export function useGame(): GameContextValue {
  const ctx = useContext(GameContext);
  if (!ctx) throw new Error('useGame must be used inside GameProvider');
  return ctx;
}
