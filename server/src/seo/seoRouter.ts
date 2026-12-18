import { Router, type Request, type Response } from 'express';
import {
  CHAPTER_1_LEVELS,
  CURATED_ARTWORK,
  generateDailyRoyalChallenge,
  getDailyDateKey,
  type ArtworkItem,
} from '@royal-puzzle/shared';
import type { RoyalDatabase } from '../db.js';
import type { ServerPerformanceMetrics } from '../metrics.js';
import { BLOG_ARTICLES, getBlogArticleBySlug } from './blogContent.js';
import { ARTWORK_COLLECTIONS, getCollectionBySlug } from './collectionsData.js';
import {
  buildVideoGameSchema,
  escapeHtml,
  getBaseUrl,
  renderSeoHtmlPage,
} from './layout.js';

export const PUBLIC_STATIC_PATHS = [
  '/',
  '/play',
  '/sliding-puzzle',
  '/picture-puzzles',
  '/3x3-sliding-puzzle',
  '/4x4-sliding-puzzle',
  '/5x5-sliding-puzzle',
  '/6x6-sliding-puzzle',
  '/multiplayer-puzzle',
  '/daily-challenge',
  '/retro-puzzle-game',
  '/how-to-play',
  '/about',
  '/faq',
  '/blog',
  '/privacy-policy',
  '/terms',
  '/contact',
];

export function getAllSitemapPaths(): string[] {
  return [
    ...PUBLIC_STATIC_PATHS,
    ...ARTWORK_COLLECTIONS.map((c) => `/collections/${c.slug}`),
    ...BLOG_ARTICLES.map((a) => `/blog/${a.slug}`),
  ];
}

function renderArtworkGrid(items: ArtworkItem[], defaultGrid = 4): string {
  return `<div class="grid">${items
    .map(
      (a) => `<article class="art-card">
        <img src="${escapeHtml(a.thumbnailUrl)}" alt="${escapeHtml(`${a.title} — ${a.category} sliding puzzle artwork`)}" width="320" height="320" loading="lazy" />
        <div class="meta">${escapeHtml(a.category)} • 7 Visual Variants</div>
        <div class="art-title">${escapeHtml(a.title)}</div>
        <p style="font-size:15px;margin-bottom:6px">${escapeHtml(a.description)}</p>
        <div class="meta">${escapeHtml(a.attribution)} (${escapeHtml(a.license)})</div>
        <div class="btn-row" style="margin-top:auto">
          <a class="btn" href="/play?artwork=${encodeURIComponent(a.id)}&amp;grid=${defaultGrid}">Play ${defaultGrid}×${defaultGrid}</a>
        </div>
      </article>`
    )
    .join('')}</div>`;
}

export function createSeoRouter(db: RoyalDatabase, metrics?: ServerPerformanceMetrics): Router {
  const router = Router();
  const lastModDate = new Date().toISOString().slice(0, 10);

  // 1. Canonical 301 redirects (strip trailing slash & resolve clean aliases)
  const ALIAS_REDIRECTS: Record<string, string> = {
    '/puzzles': '/picture-puzzles',
    '/daily': '/daily-challenge',
    '/multiplayer': '/multiplayer-puzzle',
    '/guides': '/blog',
    '/3x3': '/3x3-sliding-puzzle',
    '/4x4': '/4x4-sliding-puzzle',
    '/5x5': '/5x5-sliding-puzzle',
    '/6x6': '/6x6-sliding-puzzle',
  };

  router.use((req, res, next) => {
    if (req.method === 'GET' && req.path.length > 1 && req.path.endsWith('/')) {
      const target = req.path.replace(/\/+$/, '') + (req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '');
      res.redirect(301, target);
      return;
    }
    const alias = ALIAS_REDIRECTS[req.path];
    if (req.method === 'GET' && alias) {
      res.redirect(301, alias);
      return;
    }
    next();
  });

  // 2. robots.txt
  router.get('/robots.txt', (req, res) => {
    const base = getBaseUrl(req.get('host'), req.protocol);
    res.type('text/plain; charset=utf-8').send(
      [
        'User-agent: *',
        'Allow: /',
        'Disallow: /api/',
        'Disallow: /ws',
        'Disallow: /admin/',
        'Disallow: /uploads/',
        '',
        `Sitemap: ${base}/sitemap.xml`,
        `Sitemap: ${base}/image-sitemap.xml`,
      ].join('\n')
    );
  });

  // 3. XML Sitemap
  router.get('/sitemap.xml', (req, res) => {
    const base = getBaseUrl(req.get('host'), req.protocol);
    const urls = getAllSitemapPaths()
      .map((p) => {
        const priority =
          p === '/' || p === '/play'
            ? '1.0'
            : p === '/daily-challenge' || p === '/sliding-puzzle' || p === '/picture-puzzles' || p === '/multiplayer-puzzle'
              ? '0.9'
              : p.startsWith('/collections/') || p.includes('sliding-puzzle')
                ? '0.8'
                : p.startsWith('/blog/')
                  ? '0.7'
                  : '0.6';
        const changefreq = p === '/daily-challenge' ? 'daily' : p === '/' || p === '/blog' ? 'weekly' : 'monthly';
        return `  <url>
    <loc>${escapeHtml(`${base}${p}`)}</loc>
    <lastmod>${lastModDate}</lastmod>
    <changefreq>${changefreq}</changefreq>
    <priority>${priority}</priority>
  </url>`;
      })
      .join('\n');

    res.type('application/xml; charset=utf-8').send(
      `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>`
    );
  });

  // 4. Image Sitemap
  router.get('/image-sitemap.xml', (req, res) => {
    const base = getBaseUrl(req.get('host'), req.protocol);
    const entries = ARTWORK_COLLECTIONS.map((col) => {
      const arts = col.artworkIds
        .map((id) => CURATED_ARTWORK.find((a) => a.id === id))
        .filter((a): a is ArtworkItem => Boolean(a));
      const imgs = arts
        .map(
          (a) => `    <image:image>
      <image:loc>${escapeHtml(`${base}${a.downloadUrl}`)}</image:loc>
      <image:title>${escapeHtml(a.title)}</image:title>
      <image:caption>${escapeHtml(`${a.description} (${a.attribution} - ${a.license})`)}</image:caption>
    </image:image>`
        )
        .join('\n');
      return `  <url>\n    <loc>${escapeHtml(`${base}/collections/${col.slug}`)}</loc>\n${imgs}\n  </url>`;
    }).join('\n');

    res.type('application/xml; charset=utf-8').send(
      `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${entries}\n</urlset>`
    );
  });

  // Helper to send SSR HTML
  const sendPage = (
    req: Request,
    res: Response,
    opts: {
      title: string;
      description: string;
      path: string;
      ogType?: 'website' | 'article';
      ogImage?: string;
      robots?: string;
      breadcrumbs?: { name: string; path: string }[];
      jsonLd?: Record<string, unknown>[];
      status?: number;
    },
    html: string
  ) => {
    const baseUrl = getBaseUrl(req.get('host'), req.protocol);
    if (opts.robots?.includes('noindex')) {
      res.setHeader('X-Robots-Tag', opts.robots);
    }
    res.status(opts.status ?? 200).type('text/html; charset=utf-8').send(
      renderSeoHtmlPage(
        {
          title: opts.title,
          description: opts.description,
          canonicalPath: opts.path,
          baseUrl,
          ogType: opts.ogType,
          ogImage: opts.ogImage,
          robots: opts.robots,
          breadcrumbs: opts.breadcrumbs,
          jsonLd: opts.jsonLd,
        },
        html
      )
    );
  };

  // 5. Core SEO Landing Pages
  router.get('/sliding-puzzle', (req, res) => {
    const base = getBaseUrl(req.get('host'), req.protocol);
    sendPage(
      req,
      res,
      {
        title: 'Free Online Sliding Puzzle Game (3×3, 4×4, 5×5 & 6×6) | ROYAL PUZZLE',
        description:
          'Play guaranteed-solvable sliding tile puzzles online for free with high-resolution fantasy paintings, Adventure World Map, Daily Challenges, and live multiplayer.',
        path: '/sliding-puzzle',
        breadcrumbs: [
          { name: 'Home', path: '/' },
          { name: 'Sliding Puzzle', path: '/sliding-puzzle' },
        ],
        jsonLd: [buildVideoGameSchema(base)],
      },
      `<section class="hero">
        <div class="kicker">FREE BROWSER SLIDING TILE GAME • NO DOWNLOADS</div>
        <h1>Free Online Sliding Puzzle Game</h1>
        <p>ROYAL PUZZLE brings the classic sliding tile puzzle into a 16-bit retro fantasy kingdom. Slide adjacent tiles into the empty space to restore rich, high-resolution paintings—with every board mathematically guaranteed solvable.</p>
        <div class="btn-row">
          <a class="btn" href="/play">Play Sliding Puzzles Now</a>
          <a class="btn btn-alt" href="/how-to-play">How to Play</a>
          <a class="btn btn-forest" href="/daily-challenge">Today's Daily Seal</a>
        </div>
      </section>
      <section class="panel">
        <h2>Choose Your Sliding Puzzle Grid Size</h2>
        <div class="grid">
          <div class="parch"><h3>3×3 Sliding Puzzle</h3><p>8 picture tiles + 1 empty slot. Fast 30-second rounds ideal for beginners and speedrunning.</p><a class="btn" href="/3x3-sliding-puzzle">Play 3×3</a></div>
          <div class="parch"><h3>4×4 Sliding Puzzle</h3><p>The iconic 15-tile challenge used in our Daily Royal Challenge and balanced 1v1 duels.</p><a class="btn" href="/4x4-sliding-puzzle">Play 4×4</a></div>
          <div class="parch"><h3>5×5 Sliding Puzzle</h3><p>24 detailed artwork tiles paired with Fog of Mystery, Limited Moves, and Memory modifiers.</p><a class="btn" href="/5x5-sliding-puzzle">Play 5×5</a></div>
          <div class="parch"><h3>6×6 Sliding Puzzle</h3><p>35-tile Grandmaster boards for seasoned puzzle strategists chasing high leaderboard scores.</p><a class="btn" href="/6x6-sliding-puzzle">Play 6×6</a></div>
        </div>
      </section>
      <section class="panel">
        <h2>Featured Playable Sliding Picture Puzzles</h2>
        ${renderArtworkGrid(CURATED_ARTWORK.slice(0, 4), 4)}
      </section>`
    );
  });

  router.get('/picture-puzzles', (req, res) => {
    sendPage(
      req,
      res,
      {
        title: 'Free Online Picture Puzzles & Image Sliding Games | ROYAL PUZZLE',
        description:
          'Explore curated fantasy, castle, dragon, nature, animal, potion, and pixel-art picture puzzles online. Upload your own photos or play 7 pre-generated art styles.',
        path: '/picture-puzzles',
        breadcrumbs: [
          { name: 'Home', path: '/' },
          { name: 'Picture Puzzles', path: '/picture-puzzles' },
        ],
      },
      `<section class="hero">
        <div class="kicker">HIGH-RESOLUTION IMAGE PUZZLES • 7 ART VARIANTS</div>
        <h1>Picture &amp; Image Puzzles Online</h1>
        <p>Browse curated castle, dragon, enchanted forest, magical potion, anime, and pixel-art paintings—or upload your own JPG, PNG, or WebP photo to turn it into a playable sliding image puzzle with automatic thumbnails and variants.</p>
        <div class="btn-row">
          <a class="btn" href="/play?mode=gallery">Open Interactive Gallery</a>
          <a class="btn btn-forest" href="/play?mode=quickplay">Random Endless Picture Mode</a>
        </div>
      </section>
      <section class="panel">
        <h2>Browse Curated Picture Puzzle Collections</h2>
        <div class="grid">
          ${ARTWORK_COLLECTIONS.map(
            (c) => `<div class="parch"><h3>${escapeHtml(c.title)}</h3><p>${escapeHtml(c.description)}</p><a class="btn" href="/collections/${escapeHtml(c.slug)}">Explore Collection</a></div>`
          ).join('')}
        </div>
      </section>
      <section class="panel">
        <h2>Play Directly From the Royal Library</h2>
        ${renderArtworkGrid(CURATED_ARTWORK.slice(0, 8), 4)}
      </section>`
    );
  });

  // Grid Size Dedicated Landing Pages (3x3, 4x4, 5x5, 6x6)
  const GRID_PAGES: {
    size: 3 | 4 | 5 | 6;
    path: string;
    tiles: number;
    headline: string;
    kicker: string;
    desc: string;
    strategy: string;
    artSlice: [number, number];
  }[] = [
    {
      size: 3,
      path: '/3x3-sliding-puzzle',
      tiles: 8,
      headline: 'Free Online 3×3 Sliding Puzzle (8-Tile Picture Game)',
      kicker: 'BEGINNER & SPEEDRUN FRIENDLY • 8 PICTURE TILES',
      desc: 'Play free online 3×3 sliding picture puzzles with guaranteed solvable scrambles, optimal A* hints, Ghost replays, and instant browser controls.',
      strategy:
        'Solve the top row first (Tiles 1–3), then finish the left column (Tiles 4 and 7). The final three tiles rotate directly into place in just a few slides.',
      artSlice: [0, 4],
    },
    {
      size: 4,
      path: '/4x4-sliding-puzzle',
      tiles: 15,
      headline: 'Free Online 4×4 Sliding Puzzle (Classic 15-Tile Picture Game)',
      kicker: 'THE CLASSIC 15-PUZZLE • DAILY SEAL STANDARD',
      desc: 'Play free online 4×4 sliding tile puzzles with high-resolution fantasy paintings, keyboard & touch controls, timer, move counter, and 1v1 multiplayer.',
      strategy:
        'Complete Row 1 and Column 1 to reduce the 4×4 board into a fast 3×3 corner puzzle. Always use the two-tile corner maneuver so final edge tiles never lock up.',
      artSlice: [2, 6],
    },
    {
      size: 5,
      path: '/5x5-sliding-puzzle',
      tiles: 24,
      headline: 'Free Online 5×5 Sliding Puzzle (24-Tile Strategy Challenge)',
      kicker: 'EXPERT 24-TILE GRID • MODIFIERS & ADVENTURE TRIALS',
      desc: 'Test your spatial strategy on free 5×5 sliding picture puzzles online with guaranteed solvable shuffles, optimal hints, and challenge modifiers.',
      strategy:
        'Reduce the 5×5 board step-by-step into a 4×4 and then a 3×3 subgrid. Look for strong color boundaries—such as glowing windows, dragon scales, or gilded frames—to identify tiles quickly.',
      artSlice: [4, 8],
    },
    {
      size: 6,
      path: '/6x6-sliding-puzzle',
      tiles: 35,
      headline: 'Free Online 6×6 Sliding Puzzle (35-Tile Grandmaster Board)',
      kicker: 'GRANDMASTER 35-TILE ENDURANCE • HIGHEST SCORE TIER',
      desc: 'Conquer free 6×6 sliding image puzzles online—our largest 35-tile board featured in Adventure Level 10 and Endless Quick Play Grandmaster rounds.',
      strategy:
        'Treat a 6×6 board as three clean L-shaped ring reductions (top row + left column) down to a 3×3 endgame. Enable optional Tile Number Badges in Settings while learning 6×6 pacing.',
      artSlice: [8, 12],
    },
  ];

  for (const gp of GRID_PAGES) {
    router.get(gp.path, (req, res) => {
      const otherLinks = GRID_PAGES.filter((o) => o.size !== gp.size)
        .map((o) => `<a class="btn btn-alt" href="${o.path}">Try ${o.size}×${o.size} Puzzle</a>`)
        .join('');
      sendPage(
        req,
        res,
        {
          title: `${gp.size}×${gp.size} Sliding Puzzle Online Free | ROYAL PUZZLE`,
          description: gp.desc,
          path: gp.path,
          breadcrumbs: [
            { name: 'Home', path: '/' },
            { name: 'Sliding Puzzle', path: '/sliding-puzzle' },
            { name: `${gp.size}×${gp.size} Sliding Puzzle`, path: gp.path },
          ],
        },
        `<section class="hero">
          <div class="kicker">${gp.kicker}</div>
          <h1>${gp.headline}</h1>
          <p>${gp.desc}</p>
          <div class="btn-row">
            <a class="btn" href="/play?artwork=${CURATED_ARTWORK[gp.artSlice[0]].id}&amp;grid=${gp.size}">Play ${gp.size}×${gp.size} Puzzle Now</a>
            <a class="btn btn-forest" href="/blog/3x3-vs-4x4-vs-5x5-which-puzzle-should-you-try">Compare All Grid Sizes</a>
          </div>
        </section>
        <section class="parch">
          <h2>How to Master a ${gp.size}×${gp.size} (${gp.tiles}-Tile) Board</h2>
          <p>${gp.strategy}</p>
          <p>Every ${gp.size}×${gp.size} puzzle in Royal Puzzle supports mouse click, touch swipe, and Arrow/WASD keyboard controls, with instant restart, temporary artwork preview, and real solver-powered hints.</p>
        </section>
        <section class="panel">
          <h2>Playable ${gp.size}×${gp.size} Artwork Picks</h2>
          ${renderArtworkGrid(CURATED_ARTWORK.slice(gp.artSlice[0], gp.artSlice[1]), gp.size)}
          <div class="btn-row">${otherLinks}</div>
        </section>`
      );
    });
  }

  router.get('/multiplayer-puzzle', (req, res) => {
    sendPage(
      req,
      res,
      {
        title: 'Multiplayer Sliding Puzzle Game Online (1v1 & 2v2 Battles) | ROYAL PUZZLE',
        description:
          'Play real-time 1v1 Instant Duels and 2v2 Team Sliding Puzzle Battles online for free. Exchange chosen artworks, watch live opponent boards, and compete with zero signup.',
        path: '/multiplayer-puzzle',
        breadcrumbs: [
          { name: 'Home', path: '/' },
          { name: 'Multiplayer Puzzle Battles', path: '/multiplayer-puzzle' },
        ],
      },
      `<section class="hero">
        <div class="kicker">REAL-TIME WEBSOCKET ARENA • IMAGE-EXCHANGE MECHANIC</div>
        <h1>Online Multiplayer Sliding Puzzle Battles</h1>
        <p>Challenge real players in 1v1 Instant Duels or 2v2 Team Battles—no room codes or registration required. Choose a painting, press Play, and exchange artworks with your rival before a synchronized 3-2-1 countdown.</p>
        <div class="btn-row">
          <a class="btn" href="/play?mode=battle">Enter Battle Arena Now</a>
          <a class="btn btn-alt" href="/blog/how-multiplayer-puzzle-battles-work">Read Battle Rules</a>
        </div>
      </section>
      <div class="grid">
        <section class="parch">
          <h2>1v1 Instant Duel</h2>
          <p>Player A picks a magical potion; Player B picks a gothic castle. Once matched, Player A solves the castle and Player B solves the potion on identical scramble complexity. First to restore the painting wins.</p>
        </section>
        <section class="parch">
          <h2>2v2 Team Battle</h2>
          <p>Team A and Team B exchange artworks across opposing teams. Both teammates must complete their paintings—the team with the lowest combined completion time claims victory.</p>
        </section>
        <section class="parch">
          <h2>Genuine AI Bot Fallback</h2>
          <p>If fewer human opponents are queued after 10 seconds, clearly labeled Easy, Medium, or Hard AI bots powered by real A*/IDA* puzzle solvers fill open slots legally—never faking progress.</p>
        </section>
      </div>`
    );
  });

  router.get('/daily-challenge', (req, res) => {
    const todayKey = getDailyDateKey();
    const daily = generateDailyRoyalChallenge(todayKey);
    const art = CURATED_ARTWORK.find((a) => a.id === daily.artworkId) ?? CURATED_ARTWORK[0];

    sendPage(
      req,
      res,
      {
        title: `Daily Picture Puzzle Challenge (${todayKey}) | ROYAL PUZZLE`,
        description: `Play today's shared 4×4 Daily Royal Puzzle Challenge (${art.title}). Every player worldwide gets the identical scramble seed—compete for the fastest validated time.`,
        path: '/daily-challenge',
        ogImage: art.downloadUrl,
        breadcrumbs: [
          { name: 'Home', path: '/' },
          { name: 'Daily Royal Challenge', path: '/daily-challenge' },
        ],
      },
      `<section class="hero">
        <div class="kicker">SHARED DAILY SEED • ${escapeHtml(todayKey)} UTC</div>
        <h1>Daily Royal Picture Puzzle Challenge</h1>
        <p>Every adventurer worldwide receives the exact same 4×4 painting and scramble layout today. Restore <strong>${escapeHtml(art.title)}</strong> to extend your Daily Streak and post a server-validated time on the global Daily Seal leaderboard.</p>
        <div class="btn-row">
          <a class="btn" href="/play?mode=daily">Play Today's Daily Challenge</a>
          <a class="btn btn-alt" href="/blog/daily-puzzle-challenges-winning-strategy">Daily Strategy Guide</a>
        </div>
      </section>
      <section class="panel" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr));gap:20px;align-items:center">
        <img src="${escapeHtml(art.thumbnailUrl)}" alt="${escapeHtml(`${art.title} daily sliding puzzle painting`)}" width="320" height="320" style="width:100%;max-width:320px;height:auto;border:3px solid #d6a447" />
        <div>
          <div class="kicker">TODAY'S FEATURED RELIC</div>
          <h2>${escapeHtml(art.title)}</h2>
          <p>${escapeHtml(art.description)}</p>
          <ul>
            <li>Grid Size: ${daily.gridSize}×${daily.gridSize} (15 tiles)</li>
            <li>Challenge Modifier: ${escapeHtml(daily.modifier.replace(/_/g, ' '))}</li>
            <li>Par Target: ${daily.parMoves} moves • ${daily.parTimeSec}s</li>
          </ul>
          <a class="btn" href="/play?mode=daily">Launch Daily Seal Now</a>
        </div>
      </section>`
    );
  });

  router.get('/retro-puzzle-game', (req, res) => {
    sendPage(
      req,
      res,
      {
        title: 'Retro 16-Bit Fantasy Puzzle Adventure Game | ROYAL PUZZLE',
        description:
          'Play a nostalgic 16-bit SNES-inspired fantasy puzzle adventure in your browser with pixel-art world maps, avatars, chiptune audio, and high-res paintings.',
        path: '/retro-puzzle-game',
        breadcrumbs: [
          { name: 'Home', path: '/' },
          { name: 'Retro Fantasy Puzzle Game', path: '/retro-puzzle-game' },
        ],
      },
      `<section class="hero">
        <div class="kicker">GOLDEN-AGE 16-BIT RPG PRESENTATION</div>
        <h1>A Retro Fantasy Puzzle Adventure in Your Browser</h1>
        <p>ROYAL PUZZLE pairs classic 16-bit RPG menus, an interactive pixel-art world map, treasure chests, pixel avatars, and 8-bit chiptune sound effects with crisp, detailed paintings so solving every puzzle feels rewarding.</p>
        <div class="btn-row">
          <a class="btn" href="/play?mode=adventure">Explore the Adventure World Map</a>
          <a class="btn btn-alt" href="/collections/retro-pixel-art-puzzles">Retro Pixel-Art Collection</a>
        </div>
      </section>
      <section class="parch">
        <h2>10 Strongholds in Chapter I</h2>
        <p>Progress from Oakhaven Village (3×3) through Whispering Woods, Watchtower Keep, Archive Caverns, and Dragon's Lair all the way to the 6×6 Throne of the Grand Monarch.</p>
        <ul>${CHAPTER_1_LEVELS.map(
          (l) => `<li><strong>Level ${l.id} — ${escapeHtml(l.name)}</strong> (${l.gridSize}×${l.gridSize}, ${escapeHtml(l.difficulty)}): ${escapeHtml(l.lore)}</li>`
        ).join('')}</ul>
      </section>`
    );
  });

  router.get('/how-to-play', (req, res) => {
    sendPage(
      req,
      res,
      {
        title: 'How to Play Sliding Image Puzzles — Controls & Rules | ROYAL PUZZLE',
        description:
          'Learn how to play Royal Puzzle: legal tile moves, keyboard/touch/mouse controls, Adventure Mode progression, 8 Quick Play modifiers, and 1v1/2v2 image-exchange battles.',
        path: '/how-to-play',
        breadcrumbs: [
          { name: 'Home', path: '/' },
          { name: 'How to Play', path: '/how-to-play' },
        ],
      },
      `<section class="hero">
        <div class="kicker">RULES, CONTROLS &amp; GAME MODES</div>
        <h1>How to Play ROYAL PUZZLE</h1>
        <p>Master sliding picture puzzles in under a minute—zero registration needed.</p>
        <div class="btn-row"><a class="btn" href="/play">Start Playing Free</a></div>
      </section>
      <section class="parch">
        <h2>1. Core Sliding Rules &amp; Controls</h2>
        <ul>
          <li>Every painting is divided into an N×N grid (3×3, 4×4, 5×5, or 6×6) with one empty square.</li>
          <li>Only tiles directly adjacent (up, down, left, right) to the empty square can slide.</li>
          <li><strong>Mouse / Touch:</strong> Click, tap, or swipe any adjacent tile toward the empty slot.</li>
          <li><strong>Keyboard:</strong> Press Arrow Keys or W / A / S / D to slide tiles rapidly.</li>
        </ul>
        <h2>2. Three Distinct Game Modes</h2>
        <ul>
          <li><strong>Adventure Mode:</strong> Unlock 10 progressive strongholds on a 16-bit world map to earn stars, gold coins, crowns, board skins, and pixel avatars.</li>
          <li><strong>Quick Play Endless:</strong> Infinite randomly generated puzzles scaling from 3×3 to 6×6 with 8 fair modifiers (Fog of Mystery, Memory Challenge, Limited Moves, Time Attack, Hidden Reference, Mystery Reveal, Image Distortion, and Blind Challenge).</li>
          <li><strong>Battle Mode (1v1 &amp; 2v2):</strong> Pick an artwork, swap images with your opponents, and race live on authoritative WebSocket boards.</li>
        </ul>
      </section>`
    );
  });

  router.get('/about', (req, res) => {
    sendPage(
      req,
      res,
      {
        title: 'About ROYAL PUZZLE — Free Browser Sliding Image Puzzle Game',
        description:
          'Learn about Royal Puzzle: our commitment to guaranteed-solvable sliding puzzles, fair server-authoritative multiplayer, genuine AI bots, and privacy-respecting zero-registration gameplay.',
        path: '/about',
        breadcrumbs: [
          { name: 'Home', path: '/' },
          { name: 'About', path: '/about' },
        ],
      },
      `<section class="hero">
        <div class="kicker">CRAFTED FOR PUZZLE ENTHUSIASTS</div>
        <h1>About ROYAL PUZZLE</h1>
        <p>ROYAL PUZZLE was built to bring classic sliding picture puzzles up to modern competitive standards while honoring the warmth and charm of 16-bit fantasy adventure games.</p>
      </section>
      <section class="panel">
        <h2>Our Design Principles</h2>
        <ul>
          <li><strong>Play Immediately:</strong> No email walls, passwords, or mandatory accounts. Progress persists locally via IndexedDB and syncs anonymously for global rankings.</li>
          <li><strong>100% Solvable &amp; Fair:</strong> Every puzzle is generated strictly by legal moves from the solved state, and multiplayer matches validate every move on the server.</li>
          <li><strong>Honest AI Opponents:</strong> Bots are always clearly labeled <code>[BOT]</code> and solve boards step-by-step using real A*/IDA* search algorithms.</li>
          <li><strong>Works Offline:</strong> Adventure Mode, Quick Play, and local gallery puzzles remain playable even if the multiplayer server is offline.</li>
        </ul>
        <div class="btn-row"><a class="btn" href="/play">Play Royal Puzzle</a></div>
      </section>`
    );
  });

  router.get('/faq', (req, res) => {
    const faqs = [
      {
        q: 'Is Royal Puzzle free to play without registration?',
        a: 'Yes. Royal Puzzle is 100% free in your browser and requires no email, password, or account signup. Simply enter a nickname and pick a starter pixel avatar on your first visit.',
      },
      {
        q: 'Are all sliding puzzles guaranteed to be solvable?',
        a: 'Yes. Every puzzle is scrambled by performing verified legal moves from the solved state while checking mathematical inversion parity so an impossible board can never be generated.',
      },
      {
        q: 'How does 1v1 and 2v2 multiplayer image exchange work?',
        a: 'Each player selects an artwork before matchmaking. Once matched, the server exchanges selected paintings between opponents (or across opposing teams in 2v2) and starts both sides on identical scramble difficulty.',
      },
      {
        q: 'Can I upload my own photos to turn into sliding puzzles?',
        a: 'Yes. Open the Image Gallery Upload tab to upload JPG, JPEG, PNG, or WebP images up to 6 MB. The server validates authentic image headers, generates an optimized thumbnail, and pre-generates visual variants.',
      },
      {
        q: 'Does Royal Puzzle work on phones and tablets?',
        a: 'Yes. The responsive interface adapts from 320px phones to tablets and ultrawide monitors, supporting tap, touch swipe, mouse click, and keyboard controls.',
      },
    ];

    sendPage(
      req,
      res,
      {
        title: 'Frequently Asked Questions (FAQ) | ROYAL PUZZLE',
        description:
          'Answers to common questions about Royal Puzzle: free zero-registration play, puzzle solvability, 1v1 and 2v2 image-exchange multiplayer, custom photo uploads, and mobile support.',
        path: '/faq',
        breadcrumbs: [
          { name: 'Home', path: '/' },
          { name: 'FAQ', path: '/faq' },
        ],
        jsonLd: [
          {
            '@context': 'https://schema.org',
            '@type': 'FAQPage',
            mainEntity: faqs.map((f) => ({
              '@type': 'Question',
              name: f.q,
              acceptedAnswer: { '@type': 'Answer', text: f.a },
            })),
          },
        ],
      },
      `<section class="hero">
        <div class="kicker">HELP &amp; ANSWERS</div>
        <h1>Frequently Asked Questions</h1>
        <p>Everything you need to know about playing sliding image puzzles on ROYAL PUZZLE.</p>
      </section>
      <section class="panel">
        ${faqs
          .map((f) => `<div class="parch"><h2>${escapeHtml(f.q)}</h2><p>${escapeHtml(f.a)}</p></div>`)
          .join('')}
        <div class="btn-row"><a class="btn" href="/play">Start Playing</a><a class="btn btn-alt" href="/how-to-play">Read How to Play</a></div>
      </section>`
    );
  });

  router.get('/privacy-policy', (req, res) => {
    sendPage(
      req,
      res,
      {
        title: 'Privacy Policy | ROYAL PUZZLE',
        description: 'Royal Puzzle privacy policy explaining anonymous player IDs, local IndexedDB storage, custom image uploads, and zero-PII design.',
        path: '/privacy-policy',
        breadcrumbs: [
          { name: 'Home', path: '/' },
          { name: 'Privacy Policy', path: '/privacy-policy' },
        ],
      },
      `<section class="panel">
        <h1>Privacy Policy</h1>
        <p>ROYAL PUZZLE is designed for privacy-respecting browser gameplay without mandatory personal accounts.</p>
        <h2>Data Stored Locally on Your Device</h2>
        <p>Your nickname, chosen avatar, Adventure progress, Quick Play records, Collection Book, Ghost replays, and audio settings are stored locally in your browser via IndexedDB and localStorage.</p>
        <h2>Anonymous Server Session Data</h2>
        <p>To support real-time multiplayer matchmaking and server-validated leaderboards, Royal Puzzle generates a random anonymous player ID and session token. We do not collect email addresses, passwords, phone numbers, or real names.</p>
        <h2>Custom Image Uploads</h2>
        <p>Images you choose to upload to the online gallery are validated by file signature and stored so they can be played and exchanged in Battle Mode. Avoid uploading sensitive or copyrighted material.</p>
      </section>`
    );
  });

  router.get('/terms', (req, res) => {
    sendPage(
      req,
      res,
      {
        title: 'Terms of Service | ROYAL PUZZLE',
        description: 'Fair play guidelines, acceptable custom image upload rules, and terms of service for Royal Puzzle.',
        path: '/terms',
        breadcrumbs: [
          { name: 'Home', path: '/' },
          { name: 'Terms of Service', path: '/terms' },
        ],
      },
      `<section class="panel">
        <h1>Terms of Service</h1>
        <h2>Fair Play &amp; Competitive Integrity</h2>
        <p>All competitive matches and leaderboard submissions are subject to server-side move validation and rate limiting. Attempting to tamper with scores, automate illegal moves, or disrupt WebSocket sessions may result in rejected scores or temporary throttling.</p>
        <h2>Uploaded Content</h2>
        <p>By uploading custom artwork to Royal Puzzle, you confirm you hold the right to share that image and that it contains no unlawful, abusive, or harmful content.</p>
      </section>`
    );
  });

  router.get('/contact', (req, res) => {
    sendPage(
      req,
      res,
      {
        title: 'Contact & Player Feedback | ROYAL PUZZLE',
        description: 'Get in touch with the Royal Puzzle team for bug reports, artwork licensing questions, community partnerships, or feature feedback.',
        path: '/contact',
        breadcrumbs: [
          { name: 'Home', path: '/' },
          { name: 'Contact', path: '/contact' },
        ],
      },
      `<section class="panel">
        <h1>Contact ROYAL PUZZLE</h1>
        <p>Have feedback on Adventure Mode, a bug report, an artwork licensing inquiry, or a directory listing request? Reach the team through our official support channels:</p>
        <ul>
          <li><strong>General &amp; Player Support:</strong> Configure your production contact address via <code>CONTACT_EMAIL</code> (default placeholder: <code>hello@royalpuzzle.game</code>).</li>
          <li><strong>Bug Reports &amp; Multiplayer Issues:</strong> Include your browser, screen resolution, and game mode (Adventure, Quick Play, 1v1, or 2v2).</li>
        </ul>
        <div class="btn-row"><a class="btn" href="/play">Return to Game</a><a class="btn btn-alt" href="/faq">View FAQ</a></div>
      </section>`
    );
  });

  // 6. Programmatic Curated Collection Pages (/collections/:slug)
  router.get('/collections/:slug', (req, res, next) => {
    const col = getCollectionBySlug(req.params.slug);
    if (!col) {
      next();
      return;
    }
    const base = getBaseUrl(req.get('host'), req.protocol);
    sendPage(
      req,
      res,
      {
        title: col.metaTitle,
        description: col.description,
        path: `/collections/${col.slug}`,
        ogImage: col.artworks[0]?.downloadUrl,
        breadcrumbs: [
          { name: 'Home', path: '/' },
          { name: 'Picture Puzzles', path: '/picture-puzzles' },
          { name: col.title, path: `/collections/${col.slug}` },
        ],
        jsonLd: col.artworks.map((a) => ({
          '@context': 'https://schema.org',
          '@type': 'ImageObject',
          name: a.title,
          description: a.description,
          contentUrl: `${base}${a.downloadUrl}`,
          thumbnailUrl: `${base}${a.thumbnailUrl}`,
          creditText: a.attribution,
        })),
      },
      `<section class="hero">
        <div class="kicker">CURATED PLAYABLE ARTWORK COLLECTION • ${col.artworks.length} PAINTINGS</div>
        <h1>${escapeHtml(col.title)}</h1>
        <p>${escapeHtml(col.intro)}</p>
        <div class="btn-row">
          <a class="btn" href="/play?artwork=${encodeURIComponent(col.artworks[0].id)}&amp;grid=4">Play Featured Painting</a>
          <a class="btn btn-alt" href="/picture-puzzles">All Collections</a>
        </div>
      </section>
      <section class="panel">
        <h2>Playable Paintings in ${escapeHtml(col.title)}</h2>
        ${renderArtworkGrid(col.artworks, 4)}
      </section>`
    );
  });

  // 7. Blog Index & Individual Original Guides (/blog, /blog/:slug)
  router.get('/blog', (req, res) => {
    sendPage(
      req,
      res,
      {
        title: 'Sliding Puzzle Guides, Strategy & History Blog | ROYAL PUZZLE',
        description:
          'Read original sliding puzzle tutorials, 3x3–6x6 strategy guides, solvability math explanations, multiplayer rules, and daily challenge tips.',
        path: '/blog',
        breadcrumbs: [
          { name: 'Home', path: '/' },
          { name: 'Blog & Guides', path: '/blog' },
        ],
      },
      `<section class="hero">
        <div class="kicker">ORIGINAL PUZZLE GUIDES &amp; STRATEGY</div>
        <h1>ROYAL PUZZLE Guides &amp; Blog</h1>
        <p>Practical tutorials, solvability mathematics, speedsolving techniques, and history written to help you master every sliding picture puzzle.</p>
      </section>
      <div class="grid">
        ${BLOG_ARTICLES.map((art) => {
          const img = CURATED_ARTWORK.find((a) => a.id === art.heroArtworkId) ?? CURATED_ARTWORK[0];
          return `<article class="art-card">
            <img src="${escapeHtml(img.thumbnailUrl)}" alt="${escapeHtml(art.heroAlt)}" width="320" height="320" loading="lazy" />
            <div class="meta">${escapeHtml(art.category)} • ${art.readingTimeMin} MIN READ • ${escapeHtml(art.publishedAt)}</div>
            <h2 style="font-size:19px;margin:4px 0"><a href="/blog/${escapeHtml(art.slug)}">${escapeHtml(art.title)}</a></h2>
            <p style="font-size:15px">${escapeHtml(art.description)}</p>
            <div class="btn-row" style="margin-top:auto"><a class="btn" href="/blog/${escapeHtml(art.slug)}">Read Guide</a></div>
          </article>`;
        }).join('')}
      </div>`
    );
  });

  router.get('/blog/:slug', (req, res, next) => {
    const article = getBlogArticleBySlug(req.params.slug);
    if (!article) {
      next();
      return;
    }
    const base = getBaseUrl(req.get('host'), req.protocol);
    const heroArt = CURATED_ARTWORK.find((a) => a.id === article.heroArtworkId) ?? CURATED_ARTWORK[0];
    const related = BLOG_ARTICLES.filter((a) => a.slug !== article.slug).slice(0, 3);

    sendPage(
      req,
      res,
      {
        title: article.metaTitle,
        description: article.description,
        path: `/blog/${article.slug}`,
        ogType: 'article',
        ogImage: heroArt.downloadUrl,
        breadcrumbs: [
          { name: 'Home', path: '/' },
          { name: 'Blog', path: '/blog' },
          { name: article.title, path: `/blog/${article.slug}` },
        ],
        jsonLd: [
          {
            '@context': 'https://schema.org',
            '@type': 'BlogPosting',
            headline: article.title,
            description: article.description,
            image: `${base}${heroArt.downloadUrl}`,
            datePublished: article.publishedAt,
            dateModified: article.updatedAt,
            author: { '@type': 'Organization', name: article.author },
            publisher: { '@type': 'Organization', name: 'ROYAL PUZZLE', logo: { '@type': 'ImageObject', url: `${base}/icon-512.png` } },
            mainEntityOfPage: `${base}/blog/${article.slug}`,
          },
        ],
      },
      `<article class="panel">
        <div class="kicker">${escapeHtml(article.category)} • ${article.readingTimeMin} MIN READ</div>
        <h1>${escapeHtml(article.title)}</h1>
        <div class="meta" style="margin-bottom:16px">By ${escapeHtml(article.author)} • Published ${escapeHtml(article.publishedAt)} • Updated ${escapeHtml(article.updatedAt)}</div>
        <img src="${escapeHtml(heroArt.downloadUrl)}" alt="${escapeHtml(article.heroAlt)}" width="800" height="800" style="width:100%;max-width:440px;height:auto;border:3px solid #d6a447;margin:0 auto 20px;display:block" />
        ${article.sections
          .map(
            (s) => `<section>
              <h2>${escapeHtml(s.heading)}</h2>
              ${s.paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join('')}
              ${s.bullets ? `<ul>${s.bullets.map((b) => `<li>${escapeHtml(b)}</li>`).join('')}</ul>` : ''}
            </section>`
          )
          .join('')}
        <div class="parch" style="margin-top:22px">
          <h3>Put This Strategy Into Practice</h3>
          <p>Jump straight into a guaranteed-solvable sliding puzzle in your browser—no account needed.</p>
          <div class="btn-row">
            <a class="btn" href="${escapeHtml(article.relatedPlayHref)}">${escapeHtml(article.relatedPlayLabel)}</a>
            <a class="btn btn-alt" href="/blog">Browse All Guides</a>
          </div>
        </div>
      </article>
      <section class="panel">
        <h2>More Puzzle Guides</h2>
        <div class="grid">
          ${related
            .map(
              (r) => `<div class="parch"><h3><a style="color:#5e1829" href="/blog/${escapeHtml(r.slug)}">${escapeHtml(r.title)}</a></h3><p>${escapeHtml(r.description)}</p></div>`
            )
            .join('')}
        </div>
      </section>`
    );
  });

  // 8. Internal Admin SEO Monitoring Dashboard (noindex, token-protected when ADMIN_SEO_TOKEN is set)
  router.get('/admin/seo', (req, res) => {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    const requiredToken = process.env.ADMIN_SEO_TOKEN;
    if (requiredToken) {
      const provided = req.header('x-admin-token') || String(req.query.token || '');
      if (provided !== requiredToken) {
        res.status(403).type('text/plain').send('Forbidden: Valid ADMIN_SEO_TOKEN required.');
        return;
      }
    }

    const sitemapUrls = getAllSitemapPaths();
    const gscConnected = Boolean(process.env.GSC_PROPERTY_URL);
    const ga4Connected = Boolean(process.env.GA4_MEASUREMENT_ID);
    const playersCount = Number(
      (db.db.prepare('SELECT COUNT(*) AS c FROM players').get() as { c: number }).c
    );
    const matchesCount = Number(
      (db.db.prepare('SELECT COUNT(*) AS c FROM matches').get() as { c: number }).c
    );
    const uploadsCount = Number(
      (db.db.prepare('SELECT COUNT(*) AS c FROM uploaded_artworks').get() as { c: number }).c
    );

    const perf = metrics?.snapshot();
    sendPage(
      req,
      res,
      {
        title: 'Internal SEO & Performance Monitoring Dashboard | ROYAL PUZZLE',
        description: 'Internal non-indexed SEO health, live server latency, and integration status dashboard.',
        path: '/admin/seo',
        robots: 'noindex, nofollow',
      },
      `<section class="hero">
        <div class="kicker">INTERNAL ADMIN DASHBOARD • NOINDEX PROTECTED</div>
        <h1>ROYAL PUZZLE — SEO &amp; Performance Monitor</h1>
        <p>Real server-side SEO inventory, live measured server latency, and external search integration status. External metrics are never fabricated when disconnected.</p>
      </section>
      <div class="grid">
        <div class="panel"><div class="kicker">PUBLIC SITEMAP URLS</div><h2>${sitemapUrls.length}</h2><p>Active in <a href="/sitemap.xml">/sitemap.xml</a></p></div>
        <div class="panel"><div class="kicker">CURATED ARTWORK INDEXED</div><h2>${CURATED_ARTWORK.length}</h2><p>Listed in <a href="/image-sitemap.xml">/image-sitemap.xml</a></p></div>
        <div class="panel"><div class="kicker">ANONYMOUS PLAYERS (SQLITE)</div><h2>${playersCount}</h2><p>Real local DB records • ${matchesCount} matches • ${uploadsCount} uploads</p></div>
        ${
          perf
            ? `<div class="panel"><div class="kicker">LIVE SERVER PERFORMANCE</div><h2>${perf.httpP95Ms}ms p95</h2><p>${perf.totalHttpRequests} reqs • ${perf.errorRatePct}% err • ${perf.rssMb}MB RSS • ${perf.heapUsedMb}MB Heap</p></div>`
            : ''
        }
      </div>
      <section class="parch">
        <h2>Connected Search &amp; Analytics Data Sources</h2>
        <ul>
          <li><strong>Google Search Console (Impressions, Clicks, CTR, Avg Position, Top Queries):</strong> ${
            gscConnected
              ? `Configured (${escapeHtml(process.env.GSC_PROPERTY_URL!)})`
              : 'Not Connected — Set <code>GSC_PROPERTY_URL</code> and complete domain verification in docs/SEO_STRATEGY_AND_SETUP.md.'
          }</li>
          <li><strong>Google Analytics 4 (Organic &amp; Referral Traffic):</strong> ${
            ga4Connected
              ? `Configured (${escapeHtml(process.env.GA4_MEASUREMENT_ID!)})`
              : 'Not Connected — Set <code>GA4_MEASUREMENT_ID</code> after configuring consent requirements.'
          }</li>
          <li><strong>Admin Protection:</strong> ${
            requiredToken
              ? 'Protected by ADMIN_SEO_TOKEN'
              : 'Development mode — set <code>ADMIN_SEO_TOKEN</code> before production deployment.'
          }</li>
        </ul>
      </section>
      <section class="panel">
        <h2>Public Indexable URL Inventory (${sitemapUrls.length})</h2>
        <ul>${sitemapUrls.map((u) => `<li><a href="${escapeHtml(u)}">${escapeHtml(u)}</a></li>`).join('')}</ul>
      </section>`
    );
  });

  return router;
}

export function renderCustom404Html(req: Request): string {
  const baseUrl = getBaseUrl(req.get('host'), req.protocol);
  return renderSeoHtmlPage(
    {
      title: 'Page Not Found (404) | ROYAL PUZZLE',
      description: 'The requested Royal Puzzle page could not be found.',
      canonicalPath: req.path,
      baseUrl,
      robots: 'noindex, follow',
    },
    `<section class="hero" style="text-align:center">
      <div class="kicker">HTTP 404 • LOST IN THE LABYRINTH</div>
      <h1>404 — Chamber Not Found</h1>
      <p>The scroll or chamber you searched for does not exist in the Royal Archive.</p>
      <div class="btn-row" style="justify-content:center">
        <a class="btn" href="/">Return to Royal Puzzle</a>
        <a class="btn btn-alt" href="/play">Play Sliding Puzzles</a>
        <a class="btn btn-forest" href="/blog">Read Puzzle Guides</a>
      </div>
    </section>`
  );
}
