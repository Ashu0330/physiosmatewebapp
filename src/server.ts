import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import express from 'express';
import { join } from 'node:path';
import { environment } from './app/environment/environment';
import { PRIVATE_NOINDEX_PREFIXES } from './app/helper/seo-constants';

const browserDistFolder = join(import.meta.dirname, '../browser');

const app = express();
const vercelHosts = [
  process.env['VERCEL_URL'],
  process.env['VERCEL_BRANCH_URL'],
  process.env['VERCEL_PROJECT_PRODUCTION_URL'],
]
  .map((host) => (host || '').trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, ''))
  .filter(Boolean);

const configuredHosts = [
  ...(process.env['NG_ALLOWED_HOSTS'] || '').split(','),
  ...vercelHosts,
]
  .map((host) => host.trim())
  .filter(Boolean);

const angularApp = new AngularNodeAppEngine({
  allowedHosts: [
    'physiosmate.com',
    '*.physiosmate.com',
    'localhost',
    '127.0.0.1',
    ...configuredHosts,
  ],
  trustProxyHeaders: [
    'x-forwarded-for',
    'x-forwarded-host',
    'x-forwarded-port',
    'x-forwarded-proto',
  ],
});

interface SitemapEntry {
  loc: string;
  changefreq: 'daily' | 'weekly' | 'monthly';
  priority: string;
}

const STATIC_SITEMAP_ROUTES: ReadonlyArray<SitemapEntry> = [
  { loc: '/', changefreq: 'daily', priority: '1.0' },
  { loc: '/doctors', changefreq: 'daily', priority: '0.9' },
  { loc: '/clinics', changefreq: 'daily', priority: '0.9' },
  { loc: '/find-physiotherapist', changefreq: 'weekly', priority: '0.9' },
  { loc: '/conditions', changefreq: 'weekly', priority: '0.8' },
  { loc: '/articles', changefreq: 'weekly', priority: '0.8' },
  { loc: '/clinics/Orthopedic', changefreq: 'weekly', priority: '0.8' },
  { loc: '/clinics/Neurological', changefreq: 'weekly', priority: '0.8' },
  { loc: '/clinics/Sports', changefreq: 'weekly', priority: '0.8' },
  { loc: '/clinics/Pediatric', changefreq: 'weekly', priority: '0.8' },
  { loc: '/clinics/Cardiopulmonary', changefreq: 'weekly', priority: '0.8' },
  { loc: '/condition/back-pain', changefreq: 'monthly', priority: '0.7' },
  { loc: '/condition/neck-pain', changefreq: 'monthly', priority: '0.7' },
  { loc: '/condition/knee-pain', changefreq: 'monthly', priority: '0.7' },
  { loc: '/article-detail/understanding-knee-pain', changefreq: 'monthly', priority: '0.7' },
  { loc: '/article-detail/back-pain-exercises', changefreq: 'monthly', priority: '0.7' },
  { loc: '/article-detail/prevent-sports-injuries', changefreq: 'monthly', priority: '0.7' },
  { loc: '/article-detail/cervical-spondylosis', changefreq: 'monthly', priority: '0.7' },
  { loc: '/article-detail/child-development-physio', changefreq: 'monthly', priority: '0.7' },
  { loc: '/article-detail/eating-right-immunity', changefreq: 'monthly', priority: '0.7' },
  { loc: '/article-detail/knee-replacement-guide', changefreq: 'monthly', priority: '0.7' },
  { loc: '/article-detail/womens-pelvic-health', changefreq: 'monthly', priority: '0.7' },
  { loc: '/article-detail/ergonomics-desk-posture', changefreq: 'monthly', priority: '0.7' },
];

const SITEMAP_CACHE_TTL_MS = 60 * 60 * 1000;
let sitemapCache: { xml: string; expiresAt: number } | null = null;

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

async function fetchJsonWithTimeout(url: string, body: Record<string, unknown>, timeoutMs = 4000): Promise<any> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!res.ok) {
      return null;
    }
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function buildDynamicSitemapXml(siteUrl: string): Promise<{ xml: string; hasLiveData: boolean }> {
  const entries: SitemapEntry[] = STATIC_SITEMAP_ROUTES.map((item) => ({
    ...item,
    loc: item.loc === '/' ? `${siteUrl}/` : `${siteUrl}${item.loc}`,
  }));

  const [practitionersRes, clinicsRes] = await Promise.all([
    fetchJsonWithTimeout(`${environment.baseUrl}Explore/GetPractitioners`, {
      city: null,
      search: null,
      gender: null,
      minExperience: null,
      sortBy: 'Relevance',
      page: 1,
      pageSize: 200,
    }),
    fetchJsonWithTimeout(`${environment.baseUrl}Explore/GetClinics`, {
      city: null,
      search: null,
      specialty: null,
      sortBy: 'relevance',
      page: 1,
      pageSize: 200,
    }),
  ]);

  if (practitionersRes?.isSuccess && Array.isArray(practitionersRes.data)) {
    const seenDoctorIds = new Set<number>();
    for (const doc of practitionersRes.data) {
      const id = Number(doc?.practitionerId ?? doc?.id ?? 0);
      if (id > 0 && !seenDoctorIds.has(id)) {
        seenDoctorIds.add(id);
        entries.push({
          loc: `${siteUrl}/doctor-detail/${id}`,
          changefreq: 'weekly',
          priority: '0.8',
        });
      }
    }
  }

  if (clinicsRes?.isSuccess && Array.isArray(clinicsRes.data)) {
    const seenClinicIds = new Set<number>();
    for (const clinic of clinicsRes.data) {
      const id = Number(clinic?.clinicId ?? clinic?.id ?? 0);
      if (id > 0 && !seenClinicIds.has(id)) {
        seenClinicIds.add(id);
        entries.push({
          loc: `${siteUrl}/clinic-detail/${id}`,
          changefreq: 'weekly',
          priority: '0.8',
        });
      }
    }
  }

  const urlNodes = entries
    .map(
      (entry) =>
        `  <url>\n    <loc>${escapeXml(entry.loc)}</loc>\n    <changefreq>${entry.changefreq}</changefreq>\n    <priority>${entry.priority}</priority>\n  </url>`,
    )
    .join('\n');

  const hasLiveData = Boolean(practitionersRes?.isSuccess || clinicsRes?.isSuccess);
  return {
    xml: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urlNodes}\n</urlset>\n`,
    hasLiveData,
  };
}

/**
 * Dynamic XML sitemap combining static routes with active doctors and clinics.
 */
app.get('/sitemap.xml', async (_req, res) => {
  const siteUrl = (process.env['SITE_URL'] || environment.siteUrl).replace(/\/+$/, '');
  if (sitemapCache && Date.now() < sitemapCache.expiresAt) {
    res.type('application/xml').send(sitemapCache.xml);
    return;
  }

  const { xml, hasLiveData } = await buildDynamicSitemapXml(siteUrl);
  const ttlMs = hasLiveData ? SITEMAP_CACHE_TTL_MS : 5 * 60 * 1000;
  sitemapCache = { xml, expiresAt: Date.now() + ttlMs };
  res.type('application/xml').send(xml);
});

/**
 * Example Express Rest API endpoints can be defined here.
 * Uncomment and define endpoints as necessary.
 *
 * Example:
 * ```ts
 * app.get('/api/{*splat}', (req, res) => {
 *   // Handle API request
 * });
 * ```
 */

/**
 * Serve static files from /browser
 */
app.use(
  express.static(browserDistFolder, {
    maxAge: '1y',
    index: false,
    redirect: false,
  }),
);

/**
 * Handle all other requests by rendering the Angular application.
 */
app.use((req, res, next) => {
  const path = req.path.toLowerCase();
  if (PRIVATE_NOINDEX_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`))) {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  }

  angularApp
    .handle(req)
    .then((response) =>
      response ? writeResponseToNodeResponse(response, res) : next(),
    )
    .catch(next);
});

/**
 * Start the server if this module is the main entry point.
 * The server listens on the port defined by the `PORT` environment variable, or defaults to 4000.
 */
if (isMainModule(import.meta.url)) {
  const port = process.env['PORT'] || 4000;
  app.listen(port, (error) => {
    if (error) {
      throw error;
    }

    console.log(`Node Express server listening on http://localhost:${port}`);
  });
}

/**
 * Request handler used by the Angular CLI (for dev-server and during build) or Firebase Cloud Functions.
 */
export const reqHandler = createNodeRequestHandler(app);
