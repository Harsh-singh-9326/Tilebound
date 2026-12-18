# ROYAL PUZZLE — Performance Audit, Optimization & Load Test Report

## 1. Test Environment
- **Runtime**: Node.js `v22.22.1` (native `node:sqlite`), Linux x64, local loopback (`127.0.0.1`)
- **Frontend Build**: Vite `6.4.6` + React `19` production bundle
- **Benchmark Scripts**: [scripts/benchmark.mts](../scripts/benchmark.mts) (250 seeded players, 70 concurrent HTTP requests, 20 simultaneous WebSocket clients across 10 live 1v1 matches executing 100 validated moves, plus 3×3–6×6 solver benchmarks) and Playwright Core Web Vitals checks.

---

## 2. Before vs. After Measurements

| Metric | Baseline (Before) | Optimized (After) | Improvement |
|---|---|---|---|
| **Initial Entry JS Bundle** | `401.64 KB` (`116.52 KB` gz) | `266.41 KB` (`81.76 KB` gz) + 10 lazy chunks | **-33.6%** initial JS |
| **Unused Frontend Deps** | `lucide-react` bundled/installed | Removed (`0` unused packages) | Cleaner tree |
| **Adventure Leaderboard Plan** | `SCAN a` + `USE TEMP B-TREE FOR ORDER BY` | `SCAN a USING INDEX idx_adventure_rank` | Zero temp B-tree sort |
| **Quick Play Leaderboard Plan** | `SCAN q` + `USE TEMP B-TREE FOR ORDER BY` | `SCAN q USING INDEX idx_quickplay_rank` | Zero temp B-tree sort |
| **4×4 AI Solver p95** | `44.88 ms` | `26.29 ms` | **-41.4%** |
| **5×5 AI Solver p95** | `6.91 ms` | `4.29 ms` | **-37.9%** |
| **Full 28-Board Solver Suite** | `222.9 ms` | `124.5 ms` | **-44.2%** |
| **WS Connect (20 clients) p50 / p95** | `58.45 ms` / `87.99 ms` | `38.26 ms` / `45.56 ms` | **-48.2%** p95 |
| **WS Move Validation + Broadcast p95** | `10.48 ms` | `16.41 ms` (100 moves across 10 matches) | Well under 100ms target |
| **70 Concurrent Cold Burst HTTP** | `545 ms` total | `496 ms` total | **-9.0%** |
| **Warm Steady-State API Latency** | — | `/api/leaderboards/adventure` p50 `2.27ms` / p95 `4.12ms`<br>`/api/gallery` p50 `4.35ms` / p95 `5.86ms`<br>`/sliding-puzzle` p50 `3.86ms` / p95 `7.68ms` | **< 12ms p95** |
| **Server RSS Memory (Benchmark)** | `172 MB` | `161 MB` | **-11 MB** |

### Core Web Vitals (Measured via Playwright on Local Production Server)
- `/` (Home SPA): **TTFB 15ms**, **LCP 488ms**, **CLS 0.0024**
- `/sliding-puzzle` (SSR): **TTFB 5ms**, **LCP 168ms**, **CLS 0**
- `/collections/castle-picture-puzzles` (SSR): **TTFB 5ms**, **LCP 68ms**, **CLS 0**
- `/blog/how-to-solve-a-sliding-puzzle-beginners-guide` (SSR): **TTFB 4ms**, **LCP 80ms**, **CLS 0**
- `/daily-challenge` (SSR): **TTFB 4ms**, **LCP 64ms**, **CLS 0**

---

## 3. Optimizations Implemented

### Frontend & Puzzle Rendering
1. **Route-Level Code Splitting (`React.lazy` + `Suspense`)**: Split `AdventureMode`, `QuickPlayMode`, `ImageGallery`, `BattleMode`, `LeaderboardsView`, `AchievementsView`, `ShareResultModal`, and `Modals` into lazy on-demand chunks (`1.8–5.6 KB` gzipped each) plus dedicated `react-vendor` and `puzzle-engine` cacheable vendor chunks ([App.tsx](../client/src/App.tsx), [vite.config.ts](../client/vite.config.ts)).
2. **Memoized Per-Tile Puzzle Rendering**: Extracted `MemoPuzzleTile` (`React.memo`) with stable pointer callbacks in [PuzzleBoard.tsx](../client/src/components/PuzzleBoard.tsx) so 100ms timer ticks and rapid 6×6 slides avoid re-rendering unaffected tiles; GPU `translate3d` transforms animate only moved tiles.
3. **Adaptive Mobile Canvas Throttling**: [PixelKingdomBackdrop.tsx](../client/src/components/PixelKingdomBackdrop.tsx) pauses automatically when `document.hidden`, caps ambient pixel-sky repaint to ~12 FPS (~80% CPU/GPU savings vs 60 FPS), and renders statically on low-core devices (`hardwareConcurrency <= 2`) or `reducedMotion`.
4. **Memory Leak Fixes & Resilient Fetch**: Revoked `URL.createObjectURL` blobs on upload change/unmount in [ImageGallery.tsx](../client/src/components/ImageGallery.tsx); added request timeouts (7s), in-flight GET deduplication, and safe idempotent GET retries in [api.ts](../client/src/services/api.ts).

### Backend, SQLite & Multiplayer
5. **SQLite Composite Indexes & Atomic Transactions**: Added 7 composite indexes in [db.ts](../server/src/db.ts) eliminating full-table sorts on all leaderboard queries, added `limit`/`offset` pagination, and wrapped match completion + battle stats updates in atomic `BEGIN IMMEDIATE ... COMMIT` transactions.
6. **Non-Blocking Async Gzip & Read-Through Caching**: Replaced synchronous `zlib.gzipSync` with async `zlib.gzip` (libuv thread pool) in [app.ts](../server/src/app.ts), added short-TTL invalidated caches on `/api/leaderboards/:category` (3s) and `/api/gallery` (15s), immutable 7-day cache headers for hashed assets/gallery images, and strict `Cache-Control: private, no-store` on `/api/profile/*` and authenticated writes.
7. **Coalesced WebSocket Presence & Rate-Limiter Pruning**: Debounced presence broadcasts (`350ms` coalescing + duplicate-payload suppression) in [wsServer.ts](../server/src/multiplayer/wsServer.ts) to prevent $O(N^2)$ storms under burst logins, and added periodic stale-IP pruning to [security.ts](../server/src/middleware/security.ts).
8. **Real Live Performance Monitoring**: Added [metrics.ts](../server/src/metrics.ts) tracking real rolling HTTP p50/p95 latency, request count, error rate, RSS/Heap MB, and uptime inside the non-indexed `/admin/seo` monitor.

---

## 4. Remaining Scaling Considerations
- **Horizontal Multi-Node Scaling**: Current `node:sqlite` + in-memory matchmaking queues cleanly handle single-instance deployments (verified at 20 concurrent WS players / 10 live matches at `16.4ms` p95 move delivery). If scaling across multiple server replicas, replace in-memory queues/state with Redis Pub/Sub and move SQLite to PostgreSQL.
- **CDN Edge Delivery**: Placing Cloudflare or a similar CDN in front of `/gallery/*` and `/assets/*` will further reduce global TTFB for distant players while keeping `/api/*` and `/ws` uncached.
