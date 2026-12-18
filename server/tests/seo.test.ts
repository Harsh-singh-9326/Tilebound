import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRoyalServer } from '../src/app.js';
import { getAllSitemapPaths } from '../src/seo/seoRouter.js';

test('Complete Technical SEO, Sitemaps, Metadata, Schema, Redirects, 404 & Indexing Audit', async (t) => {
  const tmpUploads = fs.mkdtempSync(path.join(os.tmpdir(), 'rp-seo-uploads-'));
  const srv = createRoyalServer({
    dbPath: ':memory:',
    uploadsDir: tmpUploads,
  });

  await new Promise<void>((resolve) => srv.httpServer.listen(0, () => resolve()));
  const addr = srv.httpServer.address();
  assert.ok(addr && typeof addr === 'object');
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  t.after(async () => {
    await srv.close();
    fs.rmSync(tmpUploads, { recursive: true, force: true });
  });

  // 1. robots.txt
  const robotsRes = await fetch(`${baseUrl}/robots.txt`);
  assert.equal(robotsRes.status, 200);
  const robotsTxt = await robotsRes.text();
  assert.ok(robotsTxt.includes('Disallow: /api/'));
  assert.ok(robotsTxt.includes('Disallow: /admin/'));
  assert.ok(robotsTxt.includes('Disallow: /ws'));
  assert.ok(robotsTxt.includes('/sitemap.xml'));
  assert.ok(robotsTxt.includes('/image-sitemap.xml'));

  // 2. sitemap.xml & image-sitemap.xml
  const sitemapRes = await fetch(`${baseUrl}/sitemap.xml`);
  assert.equal(sitemapRes.status, 200);
  const sitemapXml = await sitemapRes.text();
  const expectedPaths = getAllSitemapPaths();
  assert.ok(expectedPaths.length >= 34, `Expected >= 34 public sitemap URLs, got ${expectedPaths.length}`);
  for (const p of expectedPaths) {
    assert.ok(sitemapXml.includes(`<loc>${baseUrl}${p}</loc>`), `Missing ${p} in sitemap.xml`);
  }
  assert.equal(sitemapXml.includes('/admin/seo'), false, 'Admin dashboard must never appear in sitemap');

  const imgSitemapRes = await fetch(`${baseUrl}/image-sitemap.xml`);
  assert.equal(imgSitemapRes.status, 200);
  const imgXml = await imgSitemapRes.text();
  assert.ok(imgXml.includes('xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"'));
  assert.ok(imgXml.includes('<image:loc>'));
  assert.ok(imgXml.includes('<image:title>'));

  // 3. Crawl every single public URL in sitemap: HTTP 200, unique title, unique meta description, canonical, valid JSON-LD, H1, alt text
  const seenTitles = new Map<string, string>();
  const seenDescs = new Map<string, string>();

  for (const p of expectedPaths) {
    const res = await fetch(`${baseUrl}${p}`);
    assert.equal(res.status, 200, `Public SEO page ${p} must return 200`);
    const html = await res.text();

    const titleMatch = html.match(/<title>([^<]+)<\/title>/);
    assert.ok(titleMatch, `Page ${p} missing <title>`);
    const title = titleMatch[1].trim();
    assert.ok(!seenTitles.has(title), `Duplicate title "${title}" on ${p} and ${seenTitles.get(title)}`);
    seenTitles.set(title, p);

    const descMatch = html.match(/<meta\s+name="description"\s+content="([^"]+)"/);
    assert.ok(descMatch, `Page ${p} missing meta description`);
    const desc = descMatch[1].trim();
    assert.ok(desc.length >= 40, `Page ${p} meta description too short`);
    assert.ok(!seenDescs.has(desc), `Duplicate meta description on ${p} and ${seenDescs.get(desc)}`);
    seenDescs.set(desc, p);

    assert.ok(
      html.includes(`<link rel="canonical" href="${baseUrl}${p}" />`),
      `Page ${p} missing exact self-referencing canonical`
    );

    // Validate every JSON-LD block parses cleanly and contains zero fake AggregateRating/Review
    const ldMatches = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
    assert.ok(ldMatches.length >= 2, `Page ${p} should include structured data`);
    for (const m of ldMatches) {
      const parsed = JSON.parse(m[1]) as Record<string, unknown>;
      assert.equal(parsed['@context'], 'https://schema.org');
      assert.equal(m[1].includes('AggregateRating'), false, 'No fake ratings allowed in schema');
    }

    // For SSR public pages (non-SPA root), verify exactly 1 H1 and every <img> has non-empty alt
    if (p !== '/' && p !== '/play') {
      const h1s = html.match(/<h1\b[^>]*>/g) ?? [];
      assert.equal(h1s.length, 1, `SSR page ${p} must have exactly one <h1>`);
      const imgs = [...html.matchAll(/<img\b([^>]*)>/g)];
      for (const im of imgs) {
        assert.ok(/alt="[^"]+"/.test(im[1]), `Image on ${p} missing descriptive alt attribute`);
      }
    }
  }

  // 4. Redirects (301), Custom 404, and Private Route Noindex Protection
  const slashRedirect = await fetch(`${baseUrl}/how-to-play/`, { redirect: 'manual' });
  assert.equal(slashRedirect.status, 301);
  assert.equal(slashRedirect.headers.get('location'), '/how-to-play');

  const aliasRedirect = await fetch(`${baseUrl}/daily`, { redirect: 'manual' });
  assert.equal(aliasRedirect.status, 301);
  assert.equal(aliasRedirect.headers.get('location'), '/daily-challenge');

  const notFoundRes = await fetch(`${baseUrl}/nonexistent-royal-chamber`);
  assert.equal(notFoundRes.status, 404);
  assert.ok(notFoundRes.headers.get('x-robots-tag')?.includes('noindex'));
  const notFoundHtml = await notFoundRes.text();
  assert.ok(notFoundHtml.includes('404'));

  const apiHealthRes = await fetch(`${baseUrl}/api/health`);
  assert.equal(apiHealthRes.headers.get('x-robots-tag'), 'noindex, nofollow');

  const adminRes = await fetch(`${baseUrl}/admin/seo`);
  assert.equal(adminRes.status, 200);
  assert.equal(adminRes.headers.get('x-robots-tag'), 'noindex, nofollow');
  const adminHtml = await adminRes.text();
  assert.ok(adminHtml.includes('Not Connected'));

  // 5. Static SEO assets (favicon, manifest, OG image, icons)
  for (const asset of ['/favicon.svg', '/manifest.webmanifest', '/og-royal-puzzle.jpg', '/apple-touch-icon.png']) {
    const aRes = await fetch(`${baseUrl}${asset}`);
    assert.equal(aRes.status, 200, `SEO asset ${asset} must return HTTP 200`);
  }
});
