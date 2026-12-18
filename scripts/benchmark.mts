import http from 'node:http';
import { performance } from 'node:perf_hooks';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import WebSocket from 'ws';
import { generateScrambledBoard, solvePuzzle, type ServerWsMessage } from '@royal-puzzle/shared';
import { createRoyalServer } from '../server/dist/app.js';

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return Number(sorted[idx].toFixed(2));
}

async function runBenchmark() {
  const tmpUploads = fs.mkdtempSync(path.join(os.tmpdir(), 'rp-bench-'));
  const srv = createRoyalServer({
    dbPath: ':memory:',
    uploadsDir: tmpUploads,
    botFallbackTimeoutMs: 2500,
    countdownMs: 120,
  });

  await new Promise<void>((resolve) => srv.httpServer.listen(0, () => resolve()));
  const addr = srv.httpServer.address();
  if (!addr || typeof addr !== 'object') throw new Error('Failed to bind');
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  const wsUrl = `ws://127.0.0.1:${addr.port}/ws`;

  try {
    // 1. Seed 250 synthetic benchmark players + scores in SQLite to measure realistic leaderboard query speed
    const seedStart = performance.now();
    for (let i = 0; i < 250; i++) {
      const p = srv.db.createOrVerifyPlayer(undefined, undefined, `BenchPlayer${i}`, 'squire');
      srv.db.upsertAdventureRecord(p.playerId, 1, (i % 10) + 1, (i % 30) + 1, 15000 + i * 110);
      srv.db.upsertQuickPlayRecord(p.playerId, (i % 25) + 1, 1200 + i * 47, 18000 + i * 90);
      srv.db.recordDuelResult(p.playerId, i % 2 === 0, 12000 + i * 70);
      srv.db.recordTeamResult(p.playerId, i % 3 === 0, 26000 + i * 80);
    }
    const seedMs = Math.round(performance.now() - seedStart);

    // Inspect SQLite EXPLAIN QUERY PLAN for leaderboards
    const advPlan = srv.db.db
      .prepare(
        `EXPLAIN QUERY PLAN SELECT a.player_id, p.nickname, a.total_stars FROM adventure_records a JOIN players p ON p.player_id = a.player_id ORDER BY a.total_stars DESC, a.highest_level DESC LIMIT 50`
      )
      .all();
    const qpPlan = srv.db.db
      .prepare(
        `EXPLAIN QUERY PLAN SELECT q.player_id, p.nickname, q.highest_score FROM quickplay_records q JOIN players p ON p.player_id = q.player_id ORDER BY q.highest_score DESC, q.highest_level DESC LIMIT 50`
      )
      .all();

    // 2. Concurrent HTTP API latency under 60 parallel requests across endpoints
    const endpoints = [
      '/api/health',
      '/api/gallery',
      '/api/leaderboards/adventure',
      '/api/leaderboards/quickplay',
      '/api/leaderboards/1v1',
      '/sliding-puzzle',
      '/sitemap.xml',
    ];
    const httpLatencies: Record<string, number[]> = {};
    for (const ep of endpoints) httpLatencies[ep] = [];

    const httpStart = performance.now();
    await Promise.all(
      Array.from({ length: 70 }, async (_, idx) => {
        const ep = endpoints[idx % endpoints.length];
        const t0 = performance.now();
        const res = await fetch(`${baseUrl}${ep}`);
        await res.text();
        httpLatencies[ep].push(performance.now() - t0);
      })
    );
    const totalHttpMs = Math.round(performance.now() - httpStart);

    // 3. Puzzle Engine & Solver Benchmark (3x3, 4x4, 5x5, 6x6)
    const solverStats: Record<string, number> = {};
    for (const size of [3, 4, 5, 6] as const) {
      const times: number[] = [];
      for (let i = 0; i < 10; i++) {
        const { board } = generateScrambledBoard(size, size * 14, 500 + size * 50 + i);
        const t0 = performance.now();
        solvePuzzle(board, size);
        times.push(performance.now() - t0);
      }
      times.sort((a, b) => a - b);
      solverStats[`${size}x${size}_p95_ms`] = percentile(times, 95);
    }

    // 4. WebSocket Concurrency & Move Delivery Latency (10 simultaneous 1v1 matches = 20 WS clients!)
    const wsConnectTimes: number[] = [];
    const wsMoveLatencies: number[] = [];
    const matchCount = 10;

    const sessions = await Promise.all(
      Array.from({ length: matchCount * 2 }, async (_, i) => {
        const r = await fetch(`${baseUrl}/api/profile/session`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ nickname: `LoadHero${i}`, avatarId: 'squire' }),
        });
        return (await r.json()) as { playerId: string; sessionToken: string; nickname: string; avatarId: string };
      })
    );

    const clients = await Promise.all(
      sessions.map(
        (s) =>
          new Promise<{ ws: WebSocket; session: typeof s }>((resolve, reject) => {
            const t0 = performance.now();
            const ws = new WebSocket(wsUrl);
            ws.once('open', () => {
              ws.send(JSON.stringify({ type: 'auth', ...s }));
            });
            const onMsg = (raw: WebSocket.RawData) => {
              const msg = JSON.parse(raw.toString('utf8')) as ServerWsMessage;
              if (msg.type === 'auth_ok') {
                wsConnectTimes.push(performance.now() - t0);
                ws.off('message', onMsg);
                resolve({ ws, session: s });
              }
            };
            ws.on('message', onMsg);
            ws.once('error', reject);
          })
      )
    );

    // Pair all 20 clients into 10 simultaneous 1v1 matches and execute rapid moves
    const matchPromises = clients.map(({ ws, session }, i) => {
      return new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(`Client ${i} timed out`)), 10000);
        let matchId = '';
        let moveSentAt = 0;
        let movesDone = 0;

        ws.on('message', (raw) => {
          const msg = JSON.parse(raw.toString('utf8')) as ServerWsMessage;
          if (msg.type === 'match_found') {
            matchId = msg.match.matchId;
          } else if (msg.type === 'match_update' && msg.match.status === 'active') {
            if (moveSentAt > 0) {
              wsMoveLatencies.push(performance.now() - moveSentAt);
              moveSentAt = 0;
            }
            const me = msg.match.participants.find((p) => p.id === session.playerId);
            if (!me) return;
            if (movesDone < 5 && !me.completed) {
              // Pick first legal move
              const empty = me.board.indexOf(0);
              const r = Math.floor(empty / 3);
              const c = empty % 3;
              const legal = r > 0 ? empty - 3 : empty + 3;
              void c;
              movesDone++;
              moveSentAt = performance.now();
              ws.send(JSON.stringify({ type: 'move', matchId, tileIndex: legal }));
            } else {
              clearTimeout(timer);
              resolve();
            }
          } else if (msg.type === 'match_finished') {
            clearTimeout(timer);
            resolve();
          }
        });

        ws.send(
          JSON.stringify({
            type: 'join_queue',
            mode: '1v1',
            gridSize: 3,
            artworkId: i % 2 === 0 ? 'royal_crown_chamber' : 'obsidian_citadel',
            artworkUrl: i % 2 === 0 ? '/gallery/royal_crown_chamber/original.webp' : '/gallery/obsidian_citadel/original.webp',
            artworkTitle: 'Bench Relic',
          })
        );
      });
    });

    await Promise.all(matchPromises);
    for (const c of clients) c.ws.close();

    wsConnectTimes.sort((a, b) => a - b);
    wsMoveLatencies.sort((a, b) => a - b);

    // 5. Measure client bundle sizes on disk
    const distAssetsDir = path.resolve('client/dist/assets');
    const assetFiles = fs.existsSync(distAssetsDir)
      ? fs.readdirSync(distAssetsDir).map((f) => ({
          file: f,
          bytes: fs.statSync(path.join(distAssetsDir, f)).size,
        }))
      : [];

    const mem = process.memoryUsage();

    const report = {
      seed250PlayersMs: seedMs,
      queryPlans: {
        adventure: advPlan.map((r) => (r as { detail?: string }).detail),
        quickplay: qpPlan.map((r) => (r as { detail?: string }).detail),
      },
      httpConcurrent70TotalMs: totalHttpMs,
      httpP95Ms: Object.fromEntries(
        Object.entries(httpLatencies).map(([k, arr]) => {
          arr.sort((a, b) => a - b);
          return [k, percentile(arr, 95)];
        })
      ),
      solverStats,
      ws20Clients: {
        connectP50Ms: percentile(wsConnectTimes, 50),
        connectP95Ms: percentile(wsConnectTimes, 95),
        moveDeliveryP50Ms: percentile(wsMoveLatencies, 50),
        moveDeliveryP95Ms: percentile(wsMoveLatencies, 95),
        totalMovesMeasured: wsMoveLatencies.length,
      },
      clientBundleFiles: assetFiles,
      memoryMb: {
        rss: Math.round(mem.rss / 1024 / 1024),
        heapUsed: Math.round(mem.heapUsed / 1024 / 1024),
      },
    };

    console.log(JSON.stringify(report, null, 2));
  } finally {
    await srv.close();
    fs.rmSync(tmpUploads, { recursive: true, force: true });
  }
}

runBenchmark().catch((e) => {
  console.error(e);
  process.exit(1);
});
