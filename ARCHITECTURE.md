# ROYAL PUZZLE — Technical Architecture & Development Roadmap

## 1. Repository Inspection Summary
Workspace `/home/ubuntu/ENIGMA ROYALE` initialized as a clean TypeScript monorepo running on Node.js `v22.22.1` (with native `node:sqlite`), npm `9.2.0`, and Python `3.14.4` with Pillow (`PIL`) for offline artwork variant and thumbnail generation.

## 2. Retro 16-Bit Fantasy Aesthetic Direction
- **Interface & Chrome**: Authentic SNES-era 16-bit RPG visual language — stepped pixel-beveled borders, crisp dark-burgundy/deep-brown/antique-gold/parchment/forest-green/midnight-blue palette, pixel-art sprites (16×16 avatars, crowns, swords, chests, keys, stars), animated pixel-art kingdom backdrop on the Home Screen, and an interactive pixel-art Fantasy World Map for Adventure Mode.
- **Typography**: Pixel typography (`Press Start 2P`, `Silkscreen`) for buttons, scores, timers, and RPG status panels paired with readable fantasy serif (`Cinzel`, `Crimson Pro`) for titles and lore headings.
- **High-Resolution Puzzle Artwork Rule**: While chrome, icons, sprites, and backgrounds embrace 16-bit pixel-art styling, puzzle artwork remains high-resolution and visually detailed so players enjoy solving rich paintings (with optional pre-generated `pixel` and `retro` variants available on demand).

## 3. Monorepo Architecture
```
├── shared/   (@royal-puzzle/shared) — Pure puzzle engine, scoring, campaign, quick play, progression, A*/IDA* bots, protocol
├── server/   (@royal-puzzle/server) — Authoritative HTTP + WebSocket multiplayer, matchmaking, SQLite persistence, secure uploads
└── client/   (@royal-puzzle/client) — React 19 + TypeScript + Vite retro 16-bit fantasy web application
```

## 4. Phased Implementation Plan
1. **Phase 1**: Core puzzle engine, scoring, retro 16-bit visual identity, pixel-art sprites & interactive puzzle board.
2. **Phase 2**: Adventure Mode — 10-level Chapter I on a retro pixel-art Fantasy World Map + extensible chapters.
3. **Phase 3**: Quick Play endless progression, 8 fair challenge modifiers, Daily Royal Challenge & Ghost Challenge.
4. **Phase 4**: Curated 15-category Image Gallery, 7 pre-generated variants, search/filter, secure uploads, Collection Book & downloads.
5. **Phase 5**: Zero-registration anonymous identity, IndexedDB persistence, pixel-art avatar customization, local vs global stat separation.
6. **Phase 6**: Skill scoring, Royal Titles, Achievements, Mystery Chests, Board Skins, and multi-mode Leaderboards.
7. **Phase 7**: Genuine puzzle-solving AI bots (A* Manhattan+Linear Conflict for 3×3, layered fringe + IDA* for 4×4–6×6; Easy/Medium/Hard).
8. **Phase 8**: Server-authoritative 1v1 Instant Duel matchmaking, image exchange, live opponent board preview, 10s bot fallback.
9. **Phase 9**: 2v2 Team Battle cross-team image exchange, 4-player live boards, combined team time scoring, automatic bot filling, disconnect/reconnect handling.
10. **Phase 10**: Automated unit/integration/E2E tests, responsive verification, security hardening, and performance optimization.
