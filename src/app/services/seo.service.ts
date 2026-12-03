import { DOCUMENT, inject, Injectable } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';
import { environment } from '../environment/environment';
import { PRIVATE_NOINDEX_PREFIXES } from '../helper/seo-constants';

export type SeoSchema = Record<string, unknown>;

export interface SeoConfig {
  title: string;
  description: string;
  canonicalPath?: string;
  keywords?: string;
  image?: string | null;
  type?: 'website' | 'article' | 'profile';
  noIndex?: boolean;
  jsonLd?: SeoSchema | SeoSchema[];
}

const SCHEMA_SCRIPT_ID = 'physiosmate-seo-schema';

@Injectable({
  providedIn: 'root',
})
export class SeoService {
  private readonly titleService = inject(Title);
  private readonly metaService = inject(Meta);
  private readonly doc = inject(DOCUMENT);
  private readonly router = inject(Router);

  readonly siteUrl = environment.siteUrl.replace(/\/+$/, '');
  readonly siteName = 'PhysiosMate';
  readonly defaultImage = `${this.siteUrl}/assets/images/physio_find_doctor.jpg`;
  private routeListenerInitialized = false;

  /** Tracks route changes so private auth/dashboard/booking routes are always marked noindex. */
  initRouteListener(): void {
    if (this.routeListenerInitialized) {
      return;
    }
    this.routeListenerInitialized = true;

    this.applyPrivateRouteFallbackIfNeeded(this.router.url);

    this.router.events
      .pipe(filter((event): event is NavigationEnd => event instanceof NavigationEnd))
      .subscribe((event) => {
        this.applyPrivateRouteFallbackIfNeeded(event.urlAfterRedirects);
      });
  }

  /** Updates document title, standard SEO meta tags, Open Graph, Twitter cards, canonical link, and JSON-LD. */
  updateSeo(config: SeoConfig): void {
    const cleanTitle = config.title.trim();
    const cleanDescription = config.description.trim();
    const canonicalUrl = this.buildCanonicalUrl(config.canonicalPath);
    const imageUrl = this.resolveImageUrl(config.image);
    const robots = config.noIndex ? 'noindex, nofollow' : 'index, follow';
    const ogType = config.type ?? 'website';

    this.titleService.setTitle(cleanTitle);

    this.metaService.updateTag({ name: 'description', content: cleanDescription });
    this.metaService.updateTag({ name: 'robots', content: robots });

    if (config.keywords?.trim()) {
      this.metaService.updateTag({ name: 'keywords', content: config.keywords.trim() });
    } else {
      this.metaService.removeTag('name="keywords"');
    }

    // Open Graph
    this.metaService.updateTag({ property: 'og:site_name', content: this.siteName });
    this.metaService.updateTag({ property: 'og:locale', content: 'en_IN' });
    this.metaService.updateTag({ property: 'og:type', content: ogType });
    this.metaService.updateTag({ property: 'og:title', content: cleanTitle });
    this.metaService.updateTag({ property: 'og:description', content: cleanDescription });
    this.metaService.updateTag({ property: 'og:url', content: canonicalUrl });
    this.metaService.updateTag({ property: 'og:image', content: imageUrl });

    // Twitter
    this.metaService.updateTag({ name: 'twitter:card', content: 'summary_large_image' });
    this.metaService.updateTag({ name: 'twitter:title', content: cleanTitle });
    this.metaService.updateTag({ name: 'twitter:description', content: cleanDescription });
    this.metaService.updateTag({ name: 'twitter:image', content: imageUrl });

    this.setCanonicalLink(canonicalUrl);
    this.setJsonLd(config.jsonLd);
  }

  buildCanonicalUrl(path?: string): string {
    const raw = (path ?? this.router.url ?? '/').split('#')[0].split('?')[0].trim();
    if (/^https?:\/\//i.test(raw)) {
      return raw;
    }
    const normalized = raw.startsWith('/') ? raw : `/${raw}`;
    const trimmed = normalized.length > 1 ? normalized.replace(/\/+$/, '') : '/';
    return trimmed === '/' ? `${this.siteUrl}/` : `${this.siteUrl}${trimmed}`;
  }

  resolveImageUrl(image?: string | null): string {
    const trimmed = (image ?? '').trim();
    if (!trimmed) {
      return this.defaultImage;
    }
    if (/^https?:\/\//i.test(trimmed)) {
      return trimmed;
    }
    const normalized = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
    return `${this.siteUrl}${normalized}`;
  }

  private applyPrivateRouteFallbackIfNeeded(rawUrl: string): void {
    const path = (rawUrl || '/').split('?')[0].split('#')[0].toLowerCase();
    const isPrivate = PRIVATE_NOINDEX_PREFIXES.some(
      (prefix) => path === prefix || path.startsWith(`${prefix}/`),
    );

    if (isPrivate) {
      this.updateSeo({
        title: 'Account & Portal | PhysiosMate',
        description: 'Manage your PhysiosMate appointments, consultations, and clinic workspace.',
        canonicalPath: path,
        noIndex: true,
      });
    }
  }

  private setCanonicalLink(url: string): void {
    const head = this.doc.head;
    if (!head) {
      return;
    }

    let link = head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!link) {
      link = this.doc.createElement('link');
      link.setAttribute('rel', 'canonical');
      head.appendChild(link);
    }
    link.setAttribute('href', url);
  }

  private setJsonLd(schema?: SeoSchema | SeoSchema[]): void {
    const head = this.doc.head;
    if (!head) {
      return;
    }

    const existing = head.querySelector<HTMLScriptElement>(`script#${SCHEMA_SCRIPT_ID}`);
    if (!schema || (Array.isArray(schema) && schema.length === 0)) {
      existing?.remove();
      return;
    }

    const script = existing ?? this.doc.createElement('script');
    script.id = SCHEMA_SCRIPT_ID;
    script.type = 'application/ld+json';
    script.text = JSON.stringify(schema);
    if (!existing) {
      head.appendChild(script);
    }
  }
}
