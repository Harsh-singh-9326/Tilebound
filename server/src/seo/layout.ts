export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function getBaseUrl(reqHost?: string, proto?: string): string {
  if (process.env.PUBLIC_BASE_URL) {
    return process.env.PUBLIC_BASE_URL.replace(/\/+$/, '');
  }
  const scheme = proto === 'https' ? 'https' : 'http';
  return `${scheme}://${reqHost || 'localhost:3001'}`;
}

export interface SeoPageMeta {
  title: string;
  description: string;
  canonicalPath: string;
  baseUrl: string;
  ogType?: 'website' | 'article';
  ogImage?: string;
  robots?: string;
  jsonLd?: Record<string, unknown>[];
  breadcrumbs?: { name: string; path: string }[];
}

export function buildOrganizationSchema(baseUrl: string) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: 'Royal Puzzle',
    url: baseUrl,
    logo: `${baseUrl}/icon-512.png`,
  };
}

export function buildWebSiteSchema(baseUrl: string) {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: 'ROYAL PUZZLE',
    url: baseUrl,
    inLanguage: 'en',
    description:
      'Free browser-based 16-bit fantasy sliding image puzzle game with 3x3 to 6x6 grids, Adventure Mode, Endless Quick Play, Daily Challenges, and real-time 1v1 and 2v2 multiplayer.',
  };
}

export function buildVideoGameSchema(baseUrl: string) {
  return {
    '@context': 'https://schema.org',
    '@type': 'VideoGame',
    name: 'ROYAL PUZZLE',
    url: `${baseUrl}/play`,
    image: `${baseUrl}/og-royal-puzzle.jpg`,
    description:
      'A free browser-based retro 16-bit fantasy sliding image puzzle adventure featuring 3x3, 4x4, 5x5, and 6x6 high-resolution picture puzzles, Adventure World Map, Endless Quick Play, Daily Challenges, and real-time 1v1 and 2v2 image-exchange multiplayer.',
    genre: ['Puzzle', 'Sliding Puzzle', 'Retro Fantasy'],
    gamePlatform: ['Web Browser', 'Desktop', 'Mobile Web'],
    applicationCategory: 'Game',
    operatingSystem: 'Any (Web Browser)',
    playMode: ['SinglePlayer', 'MultiPlayer'],
    inLanguage: 'en',
    isAccessibleForFree: true,
  };
}

export function buildBreadcrumbSchema(baseUrl: string, crumbs: { name: string; path: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: crumbs.map((c, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: c.name,
      item: `${baseUrl}${c.path}`,
    })),
  };
}

const SEO_INLINE_CSS = `
:root{--bg:#121015;--panel:#221610;--burg:#5e1829;--gold:#d6a447;--gold2:#f5d37e;--parch:#efe2c4;--ink:#24170f;--ivory:#f8f0dc;--forest:#264d36;--mid:#161f3a;}
*{box-sizing:border-box;margin:0;padding:0}
body{background:var(--bg);color:var(--ivory);font-family:'Crimson Pro',Georgia,serif;font-size:18px;line-height:1.6;min-height:100vh;display:flex;flex-direction:column}
a{color:var(--gold2);text-decoration:none}
a:hover{text-decoration:underline}
.seo-header{background:linear-gradient(180deg,#271710,#180f0a);border-bottom:3px solid var(--gold);padding:10px 16px;position:sticky;top:0;z-index:20}
.seo-header-in{max-width:1160px;margin:0 auto;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
.brand{font-family:'Cinzel',Georgia,serif;font-size:21px;font-weight:800;letter-spacing:.08em;color:var(--gold2);display:inline-flex;align-items:center;gap:8px;text-decoration:none}
.seo-nav{display:flex;gap:10px;flex-wrap:wrap;align-items:center}
.seo-nav a{font-family:'Silkscreen',monospace;font-size:11px;text-transform:uppercase;color:var(--ivory);padding:6px 10px;border:2px solid #594127;background:#2a1b12;text-decoration:none}
.seo-nav a.cta{background:linear-gradient(180deg,#e5b757,#b8822a);color:#211206;border-color:#2a1808;font-weight:700}
main{max-width:1160px;width:100%;margin:0 auto;padding:24px 16px 48px;flex:1}
.crumbs{font-family:'Silkscreen',monospace;font-size:11px;color:#c2ae8c;margin-bottom:14px;display:flex;gap:6px;flex-wrap:wrap}
.hero{background:linear-gradient(180deg,#681c2f,#3f0f1c);border:3px solid var(--gold);box-shadow:inset 0 0 0 3px #290911,0 6px 0 rgba(0,0,0,.6);padding:26px 22px;margin-bottom:24px}
.kicker{font-family:'Silkscreen',monospace;font-size:11px;letter-spacing:.07em;text-transform:uppercase;color:var(--gold2);margin-bottom:8px}
h1{font-family:'Cinzel',Georgia,serif;font-size:clamp(26px,4vw,40px);line-height:1.15;color:var(--gold2);margin-bottom:12px}
h2{font-family:'Cinzel',Georgia,serif;font-size:clamp(20px,3vw,26px);color:var(--gold2);margin:24px 0 10px}
h3{font-family:'Cinzel',Georgia,serif;font-size:19px;color:var(--parch);margin:14px 0 6px}
p{margin-bottom:12px;color:var(--parch)}
ul{margin:0 0 14px 22px;color:var(--parch)}
li{margin-bottom:6px}
.btn{display:inline-flex;align-items:center;gap:8px;font-family:'Silkscreen',monospace;font-size:12px;text-transform:uppercase;padding:11px 18px;border:3px solid #160e08;background:linear-gradient(180deg,#e5b757,#b8822a);color:#211206;font-weight:700;text-decoration:none;box-shadow:0 4px 0 #0d0805}
.btn-alt{background:#2d4278;color:#edf4ff}
.btn-forest{background:#326345;color:#f3f7e8}
.btn-row{display:flex;gap:10px;flex-wrap:wrap;margin-top:14px}
.panel{background:linear-gradient(180deg,#2b1a12,#1c120d);border:3px solid var(--gold);box-shadow:inset 0 0 0 3px #140c08;padding:20px;margin-bottom:20px}
.parch{background:linear-gradient(180deg,#efe2c4,#ddcba4);color:var(--ink);border:3px solid #5c3a24;padding:18px;margin-bottom:20px}
.parch h2,.parch h3{color:#3d1621}
.parch p,.parch li{color:#2b1a10}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr));gap:16px;margin:16px 0}
.art-card{background:#1b120e;border:3px solid #8e6421;padding:10px;display:flex;flex-direction:column;gap:8px}
.art-card img{width:100%;height:auto;aspect-ratio:1/1;object-fit:cover;border:2px solid #594127;display:block}
.art-title{font-family:'Cinzel',Georgia,serif;font-size:17px;color:var(--ivory);font-weight:700}
.meta{font-family:'Silkscreen',monospace;font-size:10px;color:#bba686}
.seo-footer{background:#180f0a;border-top:3px solid var(--gold);padding:26px 16px;margin-top:auto}
.footer-grid{max-width:1160px;margin:0 auto;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,190px),1fr));gap:18px}
.footer-col h4{font-family:'Silkscreen',monospace;font-size:11px;color:var(--gold);margin-bottom:8px;text-transform:uppercase}
.footer-col ul{list-style:none;margin:0}
.footer-col li{margin-bottom:5px;font-size:15px}
.copy{max-width:1160px;margin:18px auto 0;padding-top:12px;border-top:1px solid #3c2517;font-size:14px;color:#aa9779}
`;

export function renderSeoHtmlPage(meta: SeoPageMeta, bodyHtml: string): string {
  const canonicalUrl = `${meta.baseUrl}${meta.canonicalPath}`;
  const ogImage = meta.ogImage ? `${meta.baseUrl}${meta.ogImage}` : `${meta.baseUrl}/og-royal-puzzle.jpg`;
  const robots = meta.robots ?? 'index, follow, max-image-preview:large';

  const schemas: Record<string, unknown>[] = [
    buildOrganizationSchema(meta.baseUrl),
    buildWebSiteSchema(meta.baseUrl),
    ...(meta.breadcrumbs ? [buildBreadcrumbSchema(meta.baseUrl, meta.breadcrumbs)] : []),
    ...(meta.jsonLd ?? []),
  ];

  const jsonLdScripts = schemas
    .map((s) => `<script type="application/ld+json">${JSON.stringify(s)}</script>`)
    .join('\n    ');

  const breadcrumbsHtml = meta.breadcrumbs
    ? `<nav class="crumbs" aria-label="Breadcrumb">${meta.breadcrumbs
        .map((c, i) =>
          i < meta.breadcrumbs!.length - 1
            ? `<a href="${escapeHtml(c.path)}">${escapeHtml(c.name)}</a><span>/</span>`
            : `<span aria-current="page">${escapeHtml(c.name)}</span>`
        )
        .join('')}</nav>`
    : '';

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(meta.title)}</title>
    <meta name="description" content="${escapeHtml(meta.description)}" />
    <meta name="robots" content="${escapeHtml(robots)}" />
    <link rel="canonical" href="${escapeHtml(canonicalUrl)}" />
    <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
    <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
    <link rel="manifest" href="/manifest.webmanifest" />
    <meta name="theme-color" content="#5e1829" />
    <meta property="og:site_name" content="ROYAL PUZZLE" />
    <meta property="og:locale" content="en_US" />
    <meta property="og:type" content="${meta.ogType ?? 'website'}" />
    <meta property="og:title" content="${escapeHtml(meta.title)}" />
    <meta property="og:description" content="${escapeHtml(meta.description)}" />
    <meta property="og:url" content="${escapeHtml(canonicalUrl)}" />
    <meta property="og:image" content="${escapeHtml(ogImage)}" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escapeHtml(meta.title)}" />
    <meta name="twitter:description" content="${escapeHtml(meta.description)}" />
    <meta name="twitter:image" content="${escapeHtml(ogImage)}" />
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link href="https://fonts.googleapis.com/css2?family=Cinzel:wght@600;700;800&family=Crimson+Pro:wght@400;600;700&family=Silkscreen:wght@400;700&display=swap" rel="stylesheet" />
    <style>${SEO_INLINE_CSS}</style>
    ${jsonLdScripts}
  </head>
  <body>
    <header class="seo-header">
      <div class="seo-header-in">
        <a class="brand" href="/">
          <img src="/favicon.svg" alt="Royal Puzzle Crown" width="24" height="24" />
          ROYAL PUZZLE
        </a>
        <nav class="seo-nav" aria-label="Primary navigation">
          <a href="/play" class="cta">Play Free Now</a>
          <a href="/sliding-puzzle">Sliding Puzzles</a>
          <a href="/picture-puzzles">Collections</a>
          <a href="/multiplayer-puzzle">Multiplayer</a>
          <a href="/daily-challenge">Daily Seal</a>
          <a href="/blog">Guides &amp; Blog</a>
        </nav>
      </div>
    </header>
    <main>
      ${breadcrumbsHtml}
      ${bodyHtml}
    </main>
    <footer class="seo-footer">
      <div class="footer-grid">
        <div class="footer-col">
          <h4>Play Modes</h4>
          <ul>
            <li><a href="/play">Play Royal Puzzle Online</a></li>
            <li><a href="/3x3-sliding-puzzle">3×3 Sliding Puzzle</a></li>
            <li><a href="/4x4-sliding-puzzle">4×4 Sliding Puzzle</a></li>
            <li><a href="/5x5-sliding-puzzle">5×5 Sliding Puzzle</a></li>
            <li><a href="/6x6-sliding-puzzle">6×6 Sliding Puzzle</a></li>
            <li><a href="/daily-challenge">Daily Royal Challenge</a></li>
            <li><a href="/multiplayer-puzzle">1v1 &amp; 2v2 Multiplayer</a></li>
          </ul>
        </div>
        <div class="footer-col">
          <h4>Artwork Collections</h4>
          <ul>
            <li><a href="/collections/fantasy-picture-puzzles">Fantasy Picture Puzzles</a></li>
            <li><a href="/collections/castle-picture-puzzles">Castle Picture Puzzles</a></li>
            <li><a href="/collections/dragon-image-puzzles">Dragon Image Puzzles</a></li>
            <li><a href="/collections/nature-picture-puzzles">Nature Picture Puzzles</a></li>
            <li><a href="/collections/animal-picture-puzzles">Animal Picture Puzzles</a></li>
            <li><a href="/collections/retro-pixel-art-puzzles">Retro Pixel-Art Puzzles</a></li>
            <li><a href="/collections/magical-potion-puzzles">Magical Potion Puzzles</a></li>
          </ul>
        </div>
        <div class="footer-col">
          <h4>Guides &amp; Learn</h4>
          <ul>
            <li><a href="/how-to-play">How to Play</a></li>
            <li><a href="/retro-puzzle-game">Retro 16-Bit Fantasy Theme</a></li>
            <li><a href="/blog">Puzzle Strategy Blog</a></li>
            <li><a href="/blog/how-to-solve-a-sliding-puzzle-beginners-guide">Beginner's Solving Guide</a></li>
            <li><a href="/faq">Frequently Asked Questions</a></li>
          </ul>
        </div>
        <div class="footer-col">
          <h4>Royal Puzzle</h4>
          <ul>
            <li><a href="/about">About Royal Puzzle</a></li>
            <li><a href="/privacy-policy">Privacy Policy</a></li>
            <li><a href="/terms">Terms of Service</a></li>
            <li><a href="/contact">Contact</a></li>
            <li><a href="/sitemap.xml">XML Sitemap</a></li>
          </ul>
        </div>
      </div>
      <div class="copy">
        ROYAL PUZZLE — Free browser-based retro 16-bit fantasy sliding image puzzle adventure. Play immediately with no registration required.
      </div>
    </footer>
  </body>
</html>`;
}
