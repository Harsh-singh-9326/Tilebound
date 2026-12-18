# ROYAL PUZZLE — SEO Strategy, Keyword Mapping, Analytics & Growth Guide

## 1. Keyword Research & Non-Cannibalizing URL Mapping
> **Honesty Policy**: No synthetic search volumes or fabricated keyword difficulty scores are invented in this document. Search intent, relevance, and priority are derived from actual player behavior and Royal Puzzle's verified product capabilities. Connect Google Search Console (Section 3) to inspect live impressions, clicks, CTR, and average position once deployed.

| Keyword Cluster | Search Intent | Relevance | Target Page | Priority |
|---|---|---|---|---|
| online puzzle games, free online puzzle games, play puzzles online | Transactional / Play | High | `/` & `/play` | P0 |
| sliding puzzle game, sliding tile puzzle, free sliding puzzles | Transactional / Informational | Core | `/sliding-puzzle` | P0 |
| picture puzzle game, image puzzle online, photo puzzle online, picture sliding puzzle | Transactional / Play | Core | `/picture-puzzles` | P0 |
| 3×3 sliding puzzle | Transactional | High | `/3x3-sliding-puzzle` | P1 |
| 4×4 sliding puzzle, free online 4×4 sliding tile puzzle | Transactional | High | `/4x4-sliding-puzzle` | P1 |
| 5×5 sliding puzzle | Transactional | High | `/5x5-sliding-puzzle` | P1 |
| 6×6 sliding puzzle | Transactional | Medium-High | `/6x6-sliding-puzzle` | P1 |
| multiplayer puzzle games, two-player puzzle games, multiplayer sliding puzzle game online | Transactional | Differentiator | `/multiplayer-puzzle` | P0 |
| daily puzzle challenge, daily picture puzzle challenge | Transactional / Habit | High | `/daily-challenge` | P0 |
| retro puzzle games, fantasy puzzle games, retro fantasy puzzle adventure game | Commercial / Brand | Differentiator | `/retro-puzzle-game` | P1 |
| how to solve a sliding puzzle, brain training puzzle games | Informational | High | `/how-to-play` & `/blog/*` | P1 |
| castle / dragon / fantasy / nature / animal / pixel art / potion puzzles | Transactional / Visual | High | `/collections/*` | P1 |

---

## 2. Indexing Policy & Private Route Protection
- **Publicly Indexed**: `/`, `/play`, `/sliding-puzzle`, `/picture-puzzles`, `/3x3-sliding-puzzle`, `/4x4-sliding-puzzle`, `/5x5-sliding-puzzle`, `/6x6-sliding-puzzle`, `/multiplayer-puzzle`, `/daily-challenge`, `/retro-puzzle-game`, `/how-to-play`, `/about`, `/faq`, `/blog`, `/blog/:slug`, `/collections/:slug`, `/privacy-policy`, `/terms`, `/contact`.
- **Explicitly Blocked (`noindex, nofollow` & `robots.txt` Disallow)**:
  - `/api/*` (JSON endpoints and player session credentials)
  - `/ws` (real-time WebSocket transport)
  - `/admin/*` (internal SEO monitoring dashboard)
  - Unknown 404 routes (genuine HTTP 404 + `noindex, follow`)
  - Arbitrary query-string gallery filters or private session URLs (canonicalized cleanly to base URL).

---

## 3. Google Search Console, Bing Webmaster Tools & GA4 Setup

### 3.1 Domain Verification & Sitemap Submission
> **Status**: Not yet submitted — complete these steps once ROYAL PUZZLE is deployed on your production HTTPS domain (set `PUBLIC_BASE_URL=https://your-domain.com` in server environment variables).

1. **Google Search Console**:
   - Visit [Google Search Console](https://search.google.com/search-console) and add a **Domain property** (`your-domain.com`).
   - Add the provided DNS `TXT` record to your domain registrar and click **Verify**.
   - Open **Indexing → Sitemaps** and submit:
     - `https://your-domain.com/sitemap.xml`
     - `https://your-domain.com/image-sitemap.xml`
   - Use **URL Inspection** on `/`, `/sliding-puzzle`, `/4x4-sliding-puzzle`, `/multiplayer-puzzle`, and `/daily-challenge` to confirm live rendered HTML and structured data.
   - Monitor **Experience → Core Web Vitals** (targets: LCP ≤ 2.5s, INP ≤ 200ms, CLS ≤ 0.1) and **Performance → Search results**.

2. **Bing Webmaster Tools**:
   - Visit [Bing Webmaster Tools](https://www.bing.com/webmasters), import directly from your verified Google Search Console property (or add DNS TXT verification), and submit `sitemap.xml`.

3. **Privacy-Conscious Google Analytics 4 (Optional)**:
   - Set `GA4_MEASUREMENT_ID=G-XXXXXXXXXX` only after configuring user consent / cookie banner compliance for your target regions.
   - Royal Puzzle collects **zero email addresses, passwords, or PII**; keep IP anonymization enabled and never send anonymous session tokens into analytics events.

4. **Internal Admin SEO Monitoring Dashboard (`/admin/seo`)**:
   - Configure `ADMIN_SEO_TOKEN=<strong-random-secret>` in production.
   - Access `/admin/seo` with header `X-Admin-Token: <secret>` (or `?token=<secret>` over HTTPS).
   - Displays live sitemap counts, route inventory, health metrics, and clear connection status for Search Console / GA4 (never fabricates metrics when disconnected).

---

## 4. Ethical Social Media & Authority Building Kit

### Content Formats (YouTube Shorts, Instagram Reels, TikTok, X, Pinterest, Reddit, Discord)
- **Daily Seal Speedruns**: 15–30s time-lapse solving today's shared `/daily-challenge` painting.
- **Before-and-After Painting Reveals**: Transition from scrambled 5×5 tiles to the completed high-resolution artwork.
- **1v1 Image-Exchange Duels**: Highlight the twist where players swap paintings before racing live.
- **Shareable Result Cards**: Players can download their built-in 1200×630 retro result card PNG directly after finishing any puzzle.

### Legitimate Directory & Community Submissions (Manual, Non-Spam)
- Indie & browser game directories: itch.io (web embed/listing), CrazyGames / Poki developer portals (if desired), Product Hunt launch, Hacker News "Show HN", r/WebGames & r/puzzles (following each community's self-promotion rules).
- Official Press/Listing Blur: *"ROYAL PUZZLE is a free, zero-registration 16-bit fantasy sliding image puzzle game in the browser featuring 3×3–6×6 high-resolution paintings, a 10-stronghold Adventure World Map, Endless Quick Play modifiers, Daily Royal Challenges, and real-time 1v1 & 2v2 image-exchange multiplayer with genuine A*/IDA* AI bots."*

---

## 5. International SEO Blueprint
- Current production language: `en` (`<html lang="en">`, `og:locale="en_US"`).
- When adding localized versions (e.g., `/es/`, `/de/`, `/ja/`):
  - Serve each locale at its own clean path prefix with natural human-reviewed translations (never empty stubs or raw machine dumps).
  - Emit reciprocal `<link rel="alternate" hreflang="en" ...>`, `<link rel="alternate" hreflang="es" ...>`, and `hreflang="x-default"` tags across every mirrored public route alongside self-referencing canonicals.
