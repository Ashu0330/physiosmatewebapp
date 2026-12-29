import { AngularAppEngine, createRequestHandler } from '@angular/ssr';
import { environment } from './app/environment/environment';
import { PRIVATE_NOINDEX_PREFIXES } from './app/helper/seo-constants';

// Cloudflare Workers (workerd) defines URL.createObjectURL as a throwing stub
// ("URL.createObjectURL() is not implemented"). Third-party packages bundled
// into the SSR chunk (e.g. ngx-image-cropper's testAutoOrientationImageURL)
// call it at module top-level before any route runs.
function ensureObjectUrlSafeInWorker(): void {
  if (typeof URL === 'undefined') {
    return;
  }
  try {
    if (typeof URL.createObjectURL !== 'function' || typeof URL.revokeObjectURL !== 'function') {
      throw new Error('URL.createObjectURL is unavailable');
    }
    const probe = URL.createObjectURL(new Blob([]));
    URL.revokeObjectURL(probe);
  } catch {
    const noopCreate = () => '';
    const noopRevoke = () => {};
    try {
      URL.createObjectURL = noopCreate;
    } catch {
      Object.defineProperty(URL, 'createObjectURL', { value: noopCreate, configurable: true, writable: true });
    }
    try {
      URL.revokeObjectURL = noopRevoke;
    } catch {
      Object.defineProperty(URL, 'revokeObjectURL', { value: noopRevoke, configurable: true, writable: true });
    }
  }
}

ensureObjectUrlSafeInWorker();

interface WorkerEnv {
  ASSETS?: { fetch(request: Request): Promise<Response> };
  SITE_URL?: string;
  NG_ALLOWED_HOSTS?: string;
}

interface SitemapEntry {
  loc: string;
  changefreq: 'daily' | 'weekly' | 'monthly';
  priority: string;
}

const DEFAULT_ALLOWED_HOSTS = [
  'physiosmate.com',
  '*.physiosmate.com',
  '*.workers.dev',
  'localhost',
  '127.0.0.1',
];

const TRUSTED_PROXY_HEADERS = [
  'x-forwarded-for',
  'x-forwarded-host',
  'x-forwarded-port',
  'x-forwarded-proto',
];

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
let cachedAllowedHostsKey = '';
let cachedEngine: AngularAppEngine | null = null;

function getAngularApp(extraAllowedHosts?: string): AngularAppEngine {
  const extras = (extraAllowedHosts || '')
    .split(',')
    .map((host) => host.trim())
    .filter(Boolean);
  const key = extras.join(',');
  if (!cachedEngine || cachedAllowedHostsKey !== key) {
    cachedAllowedHostsKey = key;
    cachedEngine = new AngularAppEngine({
      allowedHosts: [...DEFAULT_ALLOWED_HOSTS, ...extras],
      trustProxyHeaders: TRUSTED_PROXY_HEADERS,
    });
  }
  return cachedEngine;
}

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

function shouldNoIndex(pathname: string): boolean {
  const path = pathname.toLowerCase();
  return PRIVATE_NOINDEX_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
}

async function handleRequest(request: Request, env?: WorkerEnv): Promise<Response> {
  const url = new URL(request.url);

  if (url.pathname === '/sitemap.xml') {
    const siteUrl = (env?.SITE_URL || environment.siteUrl).replace(/\/+$/, '');
    if (sitemapCache && Date.now() < sitemapCache.expiresAt) {
      return new Response(sitemapCache.xml, {
        status: 200,
        headers: { 'Content-Type': 'application/xml; charset=utf-8' },
      });
    }

    const { xml, hasLiveData } = await buildDynamicSitemapXml(siteUrl);
    const ttlMs = hasLiveData ? SITEMAP_CACHE_TTL_MS : 5 * 60 * 1000;
    sitemapCache = { xml, expiresAt: Date.now() + ttlMs };
    return new Response(xml, {
      status: 200,
      headers: { 'Content-Type': 'application/xml; charset=utf-8' },
    });
  }

  const angularApp = getAngularApp(env?.NG_ALLOWED_HOSTS);
  const response = await angularApp.handle(request);
  if (response) {
    if (shouldNoIndex(url.pathname)) {
      const headers = new Headers(response.headers);
      headers.set('X-Robots-Tag', 'noindex, nofollow');
      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers,
      });
    }
    return response;
  }

  if (env?.ASSETS) {
    return env.ASSETS.fetch(request);
  }

  return new Response('Not found', { status: 404 });
}

/**
 * Request handler used by the Angular CLI dev-server and build pipeline.
 */
export const reqHandler = createRequestHandler(async (request: Request) => {
  return handleRequest(request);
});

/**
 * Cloudflare Workers module entry point.
 */
export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    return handleRequest(request, env);
  },
};
