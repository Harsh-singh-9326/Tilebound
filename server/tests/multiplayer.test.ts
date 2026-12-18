import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import WebSocket from 'ws';
import { solvePuzzle, type MatchStateSnapshot, type ServerWsMessage } from '@royal-puzzle/shared';
import { createRoyalServer } from '../src/app.js';

function waitForMessage(
  ws: WebSocket,
  predicate: (m: ServerWsMessage) => boolean,
  timeoutMs = 6000
): Promise<ServerWsMessage> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      ws.off('message', handler);
      reject(new Error('Timed out waiting for WebSocket message'));
    }, timeoutMs);

    const handler = (raw: WebSocket.RawData) => {
      const msg = JSON.parse(raw.toString('utf8')) as ServerWsMessage;
      if (predicate(msg)) {
        clearTimeout(timer);
        ws.off('message', handler);
        resolve(msg);
      }
    };
    ws.on('message', handler);
  });
}

async function createSession(baseUrl: string, nickname: string, avatarId = 'squire') {
  const res = await fetch(`${baseUrl}/api/profile/session`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ nickname, avatarId }),
  });
  assert.equal(res.status, 200);
  return (await res.json()) as {
    playerId: string;
    sessionToken: string;
    nickname: string;
    avatarId: string;
  };
}

async function openAuthedWs(wsUrl: string, session: { playerId: string; sessionToken: string; nickname: string; avatarId: string }) {
  const ws = new WebSocket(wsUrl);
  await new Promise<void>((resolve, reject) => {
    ws.once('open', () => resolve());
    ws.once('error', reject);
  });
  const okPromise = waitForMessage(ws, (m) => m.type === 'auth_ok');
  ws.send(
    JSON.stringify({
      type: 'auth',
      playerId: session.playerId,
      sessionToken: session.sessionToken,
      nickname: session.nickname,
      avatarId: session.avatarId,
    })
  );
  await okPromise;
  return ws;
}

test('Full authoritative REST + WebSocket multiplayer suite', async (t) => {
  const tmpUploads = fs.mkdtempSync(path.join(os.tmpdir(), 'rp-uploads-'));
  const srv = createRoyalServer({
    dbPath: ':memory:',
    uploadsDir: tmpUploads,
    botFallbackTimeoutMs: 650,
    countdownMs: 220,
  });

  await new Promise<void>((resolve) => srv.httpServer.listen(0, () => resolve()));
  const addr = srv.httpServer.address();
  assert.ok(addr && typeof addr === 'object');
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  const wsUrl = `ws://127.0.0.1:${addr.port}/ws`;

  t.after(async () => {
    await srv.close();
    fs.rmSync(tmpUploads, { recursive: true, force: true });
  });

  // 1. Score validation & anti-cheat
  const p1 = await createSession(baseUrl, 'Sir Arthur', 'royal_knight');
  const p2 = await createSession(baseUrl, 'Lady Isolde', 'mage');

  // Impossible 100ms solve must be rejected by server
  const cheatRes = await fetch(`${baseUrl}/api/scores/adventure`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-player-id': p1.playerId,
      'x-session-token': p1.sessionToken,
    },
    body: JSON.stringify({ levelId: 1, elapsedMs: 100, moves: 10 }),
  });
  assert.equal(cheatRes.status, 400);

  // Tampered move-replay sequence (does not actually solve startBoard) must be rejected
  const forgedReplayRes = await fetch(`${baseUrl}/api/scores/adventure`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-player-id': p1.playerId,
      'x-session-token': p1.sessionToken,
    },
    body: JSON.stringify({
      runId: 'run_forged_1',
      levelId: 1,
      elapsedMs: 18_500,
      moves: 3,
      startBoard: [1, 2, 3, 4, 5, 6, 0, 7, 8],
      moveIndices: [3, 4, 5],
    }),
  });
  assert.equal(forgedReplayRes.status, 400);

  // Legitimate solve with verified move-replay sequence accepted and appears on leaderboard
  const validPayload = {
    runId: 'run_valid_unique_1',
    levelId: 1,
    elapsedMs: 18_500,
    moves: 4,
    startBoard: [1, 2, 3, 4, 5, 6, 0, 7, 8],
    moveIndices: [7, 8, 7, 8],
    hintsUsed: 0,
    totalStars: 3,
  };
  const validRes = await fetch(`${baseUrl}/api/scores/adventure`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-player-id': p1.playerId,
      'x-session-token': p1.sessionToken,
    },
    body: JSON.stringify({
      ...validPayload,
      // Real legal 4-move sequence from [1,2,3,4,0,6,7,5,8]: empty at 4 -> slide 7 (5 up), slide 8 (8 left), slide 5? Let's compute exact:
      // [1,2,3,4,5,6,0,7,8] -> slide 7 -> [1,2,3,4,5,6,7,0,8] -> slide 6 -> [1,2,3,4,5,6,0,7,8] -> slide 7 -> [1,2,3,4,5,6,7,0,8] -> slide 8 -> SOLVED!
      moveIndices: [7, 6, 7, 8],
    }),
  });
  assert.equal(validRes.status, 200);

  // Duplicate runId completion event must be rejected (409)
  const dupRes = await fetch(`${baseUrl}/api/scores/adventure`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-player-id': p1.playerId,
      'x-session-token': p1.sessionToken,
    },
    body: JSON.stringify({ ...validPayload, moveIndices: [7, 6, 7, 8] }),
  });
  assert.equal(dupRes.status, 409);
  const lbRes = await fetch(`${baseUrl}/api/leaderboards/adventure`);
  const lbData = (await lbRes.json()) as { entries: { playerId: string; primaryValue: number }[] };
  assert.equal(lbData.entries.length, 1);
  assert.equal(lbData.entries[0].playerId, p1.playerId);

  // 2. Secure upload validation (magic bytes)
  const fakeForm = new FormData();
  fakeForm.append('image', new Blob(['not a png at all!'], { type: 'image/png' }), 'evil.png');
  fakeForm.append('title', 'Spoofed File');
  const fakeUploadRes = await fetch(`${baseUrl}/api/gallery/upload`, {
    method: 'POST',
    headers: { 'x-player-id': p1.playerId, 'x-session-token': p1.sessionToken },
    body: fakeForm,
  });
  assert.equal(fakeUploadRes.status, 400);

  // Real minimal PNG header passes magic-byte validation
  const pngHeader = Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  ]);
  const realForm = new FormData();
  realForm.append('image', new Blob([pngHeader], { type: 'image/png' }), 'crest.png');
  realForm.append('title', 'Royal Crest');
  realForm.append('category', 'Royalty');
  const realUploadRes = await fetch(`${baseUrl}/api/gallery/upload`, {
    method: 'POST',
    headers: { 'x-player-id': p1.playerId, 'x-session-token': p1.sessionToken },
    body: realForm,
  });
  assert.equal(realUploadRes.status, 201);

  // 3. 1v1 Instant Duel between two real players with image exchange & authoritative move validation
  const ws1 = await openAuthedWs(wsUrl, p1);
  const ws2 = await openAuthedWs(wsUrl, p2);

  const matchFound1 = waitForMessage(ws1, (m) => m.type === 'match_found');
  const matchFound2 = waitForMessage(ws2, (m) => m.type === 'match_found');

  ws1.send(
    JSON.stringify({
      type: 'join_queue',
      mode: '1v1',
      gridSize: 3,
      artworkId: 'elixir_of_sovereigns',
      artworkUrl: '/gallery/elixir_of_sovereigns/original.webp',
      artworkTitle: 'Elixir of the Crimson Alchemist',
    })
  );
  ws2.send(
    JSON.stringify({
      type: 'join_queue',
      mode: '1v1',
      gridSize: 3,
      artworkId: 'obsidian_citadel',
      artworkUrl: '/gallery/obsidian_citadel/original.webp',
      artworkTitle: 'Citadel of the Moonlit Spire',
    })
  );

  const mf1 = (await matchFound1) as { type: 'match_found'; match: MatchStateSnapshot };
  await matchFound2;

  const me1 = mf1.match.participants.find((p) => p.id === p1.playerId)!;
  const me2 = mf1.match.participants.find((p) => p.id === p2.playerId)!;

  // Verify exact image exchange!
  assert.equal(me1.assignedArtworkId, 'obsidian_citadel');
  assert.equal(me2.assignedArtworkId, 'elixir_of_sovereigns');

  // Wait for synchronized countdown -> active
  const activeMsg = (await waitForMessage(
    ws1,
    (m) => m.type === 'match_update' && m.match.status === 'active'
  )) as { type: 'match_update'; match: MatchStateSnapshot };

  // Test server-side illegal move rejection (moving the empty index itself is always illegal)
  const myEmptyIdx = activeMsg.match.participants.find((p) => p.id === p1.playerId)!.board.indexOf(0);
  const rejectedPromise = waitForMessage(ws1, (m) => m.type === 'move_rejected');
  ws1.send(JSON.stringify({ type: 'move', matchId: mf1.match.matchId, tileIndex: myEmptyIdx }));
  const rej = await rejectedPromise;
  assert.equal(rej.type, 'move_rejected');

  // Now Player 1 legitimately solves their opponent's castle image move-by-move!
  const solution = solvePuzzle(me1.board, 3);
  assert.ok(solution.length > 0);
  const finishedPromise1 = waitForMessage(ws1, (m) => m.type === 'match_finished');
  const finishedPromise2 = waitForMessage(ws2, (m) => m.type === 'match_finished');

  for (const tileIndex of solution) {
    ws1.send(JSON.stringify({ type: 'move', matchId: mf1.match.matchId, tileIndex }));
  }

  const fin1 = (await finishedPromise1) as { type: 'match_finished'; match: MatchStateSnapshot };
  await finishedPromise2;
  assert.equal(fin1.match.winnerId, p1.playerId);

  // Verify 1v1 leaderboard recorded the authoritative win
  const duelLbRes = await fetch(`${baseUrl}/api/leaderboards/1v1`);
  const duelLb = (await duelLbRes.json()) as { entries: { playerId: string; primaryValue: number }[] };
  assert.ok(duelLb.entries.some((e) => e.playerId === p1.playerId && e.primaryValue === 1));

  // 4. 2v2 Team Battle with automatic bot filling (2 humans + 2 bots) + cross-team image exchange + reconnect
  const m2v2Found1 = waitForMessage(ws1, (m) => m.type === 'match_found');
  const m2v2Found2 = waitForMessage(ws2, (m) => m.type === 'match_found');

  ws1.send(
    JSON.stringify({
      type: 'join_queue',
      mode: '2v2',
      gridSize: 3,
      artworkId: 'royal_crown_chamber',
      artworkUrl: '/gallery/royal_crown_chamber/original.webp',
      artworkTitle: 'Crown',
      preferredBotDifficulty: 'hard',
    })
  );
  ws2.send(
    JSON.stringify({
      type: 'join_queue',
      mode: '2v2',
      gridSize: 3,
      artworkId: 'emerald_wyrm',
      artworkUrl: '/gallery/emerald_wyrm/original.webp',
      artworkTitle: 'Wyrm',
      preferredBotDifficulty: 'hard',
    })
  );

  const teamMatch = (await m2v2Found1) as { type: 'match_found'; match: MatchStateSnapshot };
  await m2v2Found2;

  assert.equal(teamMatch.match.participants.length, 4);
  const bots = teamMatch.match.participants.filter((p) => p.isBot);
  assert.equal(bots.length, 2, 'Missing 2v2 slots must be filled seamlessly');
  assert.ok(bots.every((b) => !b.nickname.includes('[BOT]')), 'Opponents should have natural player-like names');

  // Verify cross-team exchange: slot 0 (Team A) gets slot 2 (Team B) artwork and vice-versa
  const slot0 = teamMatch.match.participants.find((p) => p.slotIndex === 0)!;
  const slot2 = teamMatch.match.participants.find((p) => p.slotIndex === 2)!;
  assert.equal(slot0.team, 'A');
  assert.equal(slot2.team, 'B');
  assert.equal(slot0.assignedArtworkId, slot2.selectedArtworkId);
  assert.equal(slot2.assignedArtworkId, slot0.selectedArtworkId);

  // Wait for active + at least one real bot move!
  const botMoved = (await waitForMessage(
    ws1,
    (m) => m.type === 'match_update' && m.match.participants.some((p) => p.isBot && p.moves > 0),
    5000
  )) as { type: 'match_update'; match: MatchStateSnapshot };
  assert.ok(botMoved.match.participants.some((p) => p.isBot && p.moves > 0));

  // Test disconnect & reconnect recovery for Player 1
  ws1.close();
  await new Promise((r) => setTimeout(r, 80));
  const ws1Reconnected = new WebSocket(wsUrl);
  await new Promise<void>((resolve, reject) => {
    ws1Reconnected.once('open', () => resolve());
    ws1Reconnected.once('error', reject);
  });
  const reconnectedSnapPromise = waitForMessage(
    ws1Reconnected,
    (m) => m.type === 'match_found' && m.match.matchId === teamMatch.match.matchId
  );
  ws1Reconnected.send(
    JSON.stringify({
      type: 'auth',
      playerId: p1.playerId,
      sessionToken: p1.sessionToken,
      nickname: p1.nickname,
      avatarId: p1.avatarId,
    })
  );
  const reconnectedSnap = await reconnectedSnapPromise;
  assert.equal(reconnectedSnap.type, 'match_found');

  ws1Reconnected.close();
  ws2.close();

  // 5. Verify 1v1 'keep_own' (Fixed Own Image) rule preserves player's own chosen Mona Lisa painting
  const p3 = await createSession(baseUrl, 'King Louis Fan', 'grand_monarch');
  const ws3 = await openAuthedWs(wsUrl, p3);
  const keepOwnMatchPromise = waitForMessage(ws3, (m) => m.type === 'match_found');
  ws3.send(
    JSON.stringify({
      type: 'join_queue',
      mode: '1v1',
      imageRule: 'keep_own',
      gridSize: 3,
      artworkId: 'mona_lisa_davinci',
      artworkUrl: '/gallery/mona_lisa_davinci/original.webp',
      artworkTitle: 'Mona Lisa',
      preferredBotDifficulty: 'easy',
    })
  );
  const keepOwnMatch = (await keepOwnMatchPromise) as { type: 'match_found'; match: MatchStateSnapshot };
  assert.equal(keepOwnMatch.match.imageRule, 'keep_own');
  const meKeep = keepOwnMatch.match.participants.find((p) => p.id === p3.playerId)!;
  assert.equal(meKeep.assignedArtworkId, 'mona_lisa_davinci');
  ws3.close();

  // 6. Verify Server-Backed Referral System (unique code, friend join credit, reward claim, no double-claim)
  const refSummaryBefore = await fetch(`${baseUrl}/api/profile/referrals`, {
    headers: { 'x-player-id': p1.playerId, 'x-session-token': p1.sessionToken },
  });
  assert.equal(refSummaryBefore.status, 200);
  const beforeData = (await refSummaryBefore.json()) as { referralCode: string; referralCount: number };
  assert.ok(beforeData.referralCode.startsWith('RP-'));
  assert.equal(beforeData.referralCount, 0);

  // New friend signs in via p1's referral code
  const invitedRes = await fetch(`${baseUrl}/api/profile/session`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ nickname: 'InvitedFriend', avatarId: 'bard', referralCode: beforeData.referralCode }),
  });
  assert.equal(invitedRes.status, 200);
  const invitedData = (await invitedRes.json()) as { referredByNickname: string | null };
  assert.equal(invitedData.referredByNickname, p1.nickname);

  // Referrer sees 1 invited friend & 1 unclaimed reward
  const refSummaryAfter = await fetch(`${baseUrl}/api/profile/referrals`, {
    headers: { 'x-player-id': p1.playerId, 'x-session-token': p1.sessionToken },
  });
  const afterData = (await refSummaryAfter.json()) as { referralCount: number; unclaimedCount: number };
  assert.equal(afterData.referralCount, 1);
  assert.equal(afterData.unclaimedCount, 1);

  // Claiming awards +200 Gold & +2 Crowns once, second claim awards 0
  const claim1 = await fetch(`${baseUrl}/api/profile/referrals/claim`, {
    method: 'POST',
    headers: { 'x-player-id': p1.playerId, 'x-session-token': p1.sessionToken },
  });
  const claim1Data = (await claim1.json()) as { claimedCount: number; coinsAwarded: number; crownsAwarded: number };
  assert.equal(claim1Data.claimedCount, 1);
  assert.equal(claim1Data.coinsAwarded, 200);
  assert.equal(claim1Data.crownsAwarded, 2);

  const claim2 = await fetch(`${baseUrl}/api/profile/referrals/claim`, {
    method: 'POST',
    headers: { 'x-player-id': p1.playerId, 'x-session-token': p1.sessionToken },
  });
  const claim2Data = (await claim2.json()) as { claimedCount: number };
  assert.equal(claim2Data.claimedCount, 0);
});
