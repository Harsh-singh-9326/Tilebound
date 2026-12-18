import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import express, { type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { RoyalDatabase } from './db.js';
import { ServerPerformanceMetrics } from './metrics.js';
import { createRateLimiter } from './middleware/security.js';
import { createProfileRouter } from './routes/profile.js';
import { createGalleryRouter } from './routes/gallery.js';
import { createScoresRouter } from './routes/scores.js';
import { MultiplayerWsServer } from './multiplayer/wsServer.js';
import { createSeoRouter, renderCustom404Html } from './seo/seoRouter.js';
import {
  buildOrganizationSchema,
  buildVideoGameSchema,
  buildWebSiteSchema,
  escapeHtml,
  getBaseUrl,
} from './seo/layout.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export interface ServerOptions {
  dbPath?: string;
  uploadsDir?: string;
  clientDistDir?: string;
  botFallbackTimeoutMs?: number;
  countdownMs?: number;
}

/** Non-blocking async gzip compression (runs on libuv thread pool, never blocks event loop) */
function gzipMiddleware(req: Request, res: Response, next: NextFunction): void {
  const accept = req.headers['accept-encoding'] || '';
  if (!accept.includes('gzip')) {
    next();
    return;
  }
  const origSend = res.send.bind(res);
  res.send = ((body?: unknown) => {
    const contentType = String(res.getHeader('Content-Type') || '');
    const compressible =
      typeof body === 'string' &&
      body.length > 1024 &&
      /(text|json|xml|javascript|svg)/.test(contentType || 'text/html');
    if (!compressible || res.headersSent) {
      return origSend(body);
    }
    zlib.gzip(Buffer.from(body, 'utf8'), { level: 4 }, (err, gz) => {
      if (err || res.headersSent) {
        if (!res.headersSent) origSend(body);
        return;
      }
      res.setHeader('Content-Encoding', 'gzip');
      res.setHeader('Vary', 'Accept-Encoding');
      res.setHeader('Content-Length', String(gz.length));
      origSend(gz);
    });
    return res;
  }) as Response['send'];
  next();
}

export function createRoyalServer(options: ServerOptions = {}) {
  const serverDir = path.resolve(__dirname, '..');
  const workspaceRoot = path.resolve(serverDir, '..');
  const dbPath = options.dbPath ?? path.join(serverDir, 'data', 'royal-puzzle.sqlite');
  const uploadsDir = options.uploadsDir ?? path.join(serverDir, 'uploads');
  const clientDistDir = options.clientDistDir ?? path.join(workspaceRoot, 'client', 'dist');

  const db = new RoyalDatabase(dbPath);
  const metrics = new ServerPerformanceMetrics();
  const app = express();
  app.set('trust proxy', 1);

  // Real HTTP latency & error rate instrumentation
  app.use((req, res, next) => {
    const t0 = performance.now();
    res.on('finish', () => {
      metrics.recordHttp(performance.now() - t0, res.statusCode);
    });
    next();
  });

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      contentSecurityPolicy: false,
    })
  );
  app.use(cors());
  app.use(gzipMiddleware);
  app.use(express.json({ limit: '1mb' }));

  // Protect API endpoints from search engine indexing & prevent public caching of private routes
  app.use('/api', (req, res, next) => {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    if (req.path.startsWith('/profile') || req.method !== 'GET') {
      res.setHeader('Cache-Control', 'private, no-store');
    }
    next();
  });
  app.use('/api', createRateLimiter(60_000, 180));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'royal-puzzle-server',
      timestamp: Date.now(),
    });
  });

  app.use('/api/profile', createProfileRouter(db));
  app.use('/api/gallery', createGalleryRouter(db, uploadsDir));
  app.use('/api', createScoresRouter(db));

  // Public SEO routes: robots.txt, sitemaps, SSR landing pages, collections, 10 blog articles, admin monitor
  app.use(createSeoRouter(db, metrics));

  // Serve uploaded custom images securely
  fs.mkdirSync(uploadsDir, { recursive: true });
  app.use(
    '/uploads',
    express.static(uploadsDir, {
      maxAge: '7d',
      setHeaders: (res) => {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('X-Robots-Tag', 'noindex, nofollow');
      },
    })
  );

  // Serve built Vite SPA assets & enriched `/` and `/play` entry routes
  const indexHtmlPath = path.join(clientDistDir, 'index.html');
  const indexTemplate = fs.existsSync(indexHtmlPath)
    ? fs.readFileSync(indexHtmlPath, 'utf8')
    : null;

  if (fs.existsSync(clientDistDir)) {
    app.use(
      express.static(clientDistDir, {
        index: false,
        maxAge: '7d',
        setHeaders: (res, filePath) => {
          if (filePath.includes('/assets/') || filePath.includes('/gallery/')) {
            res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
          }
        },
      })
    );
  }

  const serveEnrichedSpa = (req: Request, res: Response, canonicalPath: '/' | '/play') => {
    if (!indexTemplate) {
      res.status(503).type('text/plain').send('Frontend bundle not built. Run npm run build.');
      return;
    }
    const baseUrl = getBaseUrl(req.get('host'), req.protocol);
    const canonical = `${baseUrl}${canonicalPath}`;
    const isPlay = canonicalPath === '/play';
    const title = isPlay
      ? 'Play Online Sliding Picture Puzzles Free | ROYAL PUZZLE'
      : 'ROYAL PUZZLE — Free Online 16-Bit Fantasy Sliding Image Puzzle Game';
    const desc = isPlay
      ? 'Play free 3×3, 4×4, 5×5, and 6×6 sliding image puzzles immediately in your browser—Adventure World Map, Endless Quick Play, Daily Seal, and 1v1/2v2 Battles.'
      : 'Play free online sliding picture puzzles (3×3 to 6×6) in a nostalgic 16-bit fantasy kingdom. Adventure Mode, Endless Quick Play, Daily Challenge, and real-time 1v1 & 2v2 multiplayer—no registration.';

    const schemas = [
      buildOrganizationSchema(baseUrl),
      buildWebSiteSchema(baseUrl),
      buildVideoGameSchema(baseUrl),
      {
        '@context': 'https://schema.org',
        '@type': 'WebPage',
        name: title,
        url: canonical,
        description: desc,
        inLanguage: 'en',
      },
    ];

    const injectedHead = [
      `<link rel="canonical" href="${escapeHtml(canonical)}" />`,
      `<meta name="robots" content="index, follow, max-image-preview:large" />`,
      `<meta property="og:url" content="${escapeHtml(canonical)}" />`,
      ...schemas.map((s) => `<script type="application/ld+json">${JSON.stringify(s)}</script>`),
    ].join('\n    ');

    const html = indexTemplate
      .replace(/<title>.*?<\/title>/, `<title>${escapeHtml(title)}</title>`)
      .replace(
        /<meta\s+name="description"\s+content="[^"]*"\s*\/>/s,
        `<meta name="description" content="${escapeHtml(desc)}" />`
      )
      .replace('<!--SEO_HEAD_INJECT-->', injectedHead);

    res.setHeader('Cache-Control', 'public, max-age=300');
    res.type('text/html; charset=utf-8').send(html);
  };

  app.get('/', (req, res) => serveEnrichedSpa(req, res, '/'));
  app.get('/play', (req, res) => serveEnrichedSpa(req, res, '/play'));

  // Custom HTTP 404 page for unknown paths (noindex, follow)
  app.use((req, res) => {
    if (req.path.startsWith('/api/')) {
      res.status(404).json({ error: 'API endpoint not found.' });
      return;
    }
    res.setHeader('X-Robots-Tag', 'noindex, follow');
    res.status(404).type('text/html; charset=utf-8').send(renderCustom404Html(req));
  });

  const httpServer = http.createServer(app);
  const mpServer = new MultiplayerWsServer(httpServer, db, {
    botFallbackTimeoutMs: options.botFallbackTimeoutMs,
    countdownMs: options.countdownMs,
  });

  return {
    app,
    httpServer,
    db,
    mpServer,
    close: async () => {
      mpServer.close();
      httpServer.closeAllConnections?.();
      await new Promise<void>((resolve) => httpServer.close(() => resolve()));
      db.close();
    },
  };
}
