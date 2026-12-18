# ROYAL PUZZLE — A Retro 16-Bit Fantasy Sliding Puzzle Adventure

**ROYAL PUZZLE** is a complete, playable, browser-based sliding image puzzle adventure combining nostalgic 16-bit SNES-era fantasy RPG presentation with high-resolution artwork, an authoritative real-time WebSocket multiplayer server, and genuine A*/IDA* puzzle-solving AI bots.

## Features
- **Zero Registration**: Pick a nickname and 16-bit pixel-art avatar on first visit. Progress saves locally in `IndexedDB`; an anonymous player ID + server session token powers global battles and validated leaderboards.
- **Core Sliding Puzzle Engine (`@royal-puzzle/shared`)**: Dynamic 3×3, 4×4, 5×5, and 6×6 grids generated strictly by legal moves from the solved configuration (guaranteed solvable), with mouse click, touch tap/swipe, keyboard Arrow/WASD controls, smooth GPU tile sliding, optimal hints, temporary preview, pause, restart, Ghost Challenge replays, and original artwork downloads.
- **Adventure Mode (Chapter I — 10 Levels)**: Interactive 16-bit Fantasy World Map spanning 10 strongholds with unique paintings, progressive grid sizes (3×3 → 6×6), varied modifiers, 3-star thresholds, coin/crown/cosmetic rewards, and extensible chapter support.
- **Quick Play (Endless Mode) & Daily Royal Challenge**: Infinite scaling rounds combining random artwork, 7 pre-generated visual styles, and 8 fair modifiers (`Fog of Mystery`, `Memory Challenge`, `Limited Moves`, `Time Attack`, `Hidden Reference`, `Mystery Reveal`, `Image Distortion`, `Blind Challenge`), plus a shared global Daily Royal Challenge.
- **Image Gallery & Collection Book**: 16 curated paintings covering all 15 categories (`Castles`, `Royalty`, `Dragons`, `Magical Potions`, `Fantasy Creatures`, `Enchanted Forests`, `Medieval Worlds`, `Anime`, `Historical Art`, `Nature`, `Animals`, `Architecture`, `Retro Pixel Art`, `Mystery`, `Abstract Art`), 7 pre-generated visual variants per artwork, search/category filters, secure custom image uploads (JPG/JPEG/PNG/WebP with magic-byte verification), and downloadable completed originals.
- **Battle Mode (1v1 Instant Duel & 2v2 Team Battle)**: Automatic WebSocket matchmaking with no room codes. Players choose their artwork and exchange images before a synchronized countdown. Server validates every move, broadcasts actual live opponent/teammate boards, handles disconnects/reconnections, and fills missing slots after 10 seconds with clearly labeled AI bots (`Easy`, `Medium`, `Hard`) that genuinely solve puzzles legally using A* / IDA* / Fringe Reduction.
- **Retro Progression, Audio & Settings**: Gold coins, crowns, 5 Royal Titles (`Apprentice` → `Grand Monarch`), 9 Achievement badges, Mystery Chests, 6 Board Skins, 8 Pixel-Art Avatars, synthesized 8-bit/16-bit chiptune audio, reduced motion, and full offline single-player support if the server is unavailable.

## Quick Start

```bash
# 1. Install workspace dependencies
npm install

# 2. Build shared engine, authoritative server, and Vite frontend
npm run build

# 3. Run unit & multiplayer integration tests
npm test

# 4. Launch production server (serves frontend + API + WebSockets on port 3001)
npm start
```

Open **http://localhost:3001** in your browser (or open two browser windows to test live human-vs-human 1v1 image-exchange battles!).

### Development Mode (Hot Reload)
Run in two terminals:
```bash
npm run dev:server   # Authoritative API & WebSocket server on :3001
npm run dev:client   # Vite dev server on :5173 (proxies /api, /uploads, /ws to :3001)
```

### Configuration
- `PORT`: HTTP/WebSocket server port (default `3001`).
- `MATCHMAKING_TIMEOUT_MS`: Automatic AI bot fallback timeout in milliseconds (default `10000`).
