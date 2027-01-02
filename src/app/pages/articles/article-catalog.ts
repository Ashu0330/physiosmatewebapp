import { afterNextRender, inject, Injectable, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import type { Article } from './articles';
import type { DetailedArticle } from './article-detail/article-detail';
import initialCatalog from '../../../../public/articles.json';

export type CatalogEntry = Article & { detail?: DetailedArticle };

@Injectable({ providedIn: 'root' })
export class ArticleCatalog {
  private readonly http = inject(HttpClient);
  private readonly entries = signal<CatalogEntry[]>(initialCatalog);
  readonly items = this.entries.asReadonly();

  constructor() {
    // Keep prerendered pages and offline navigation usable while refreshing the feed.
    afterNextRender(() => {
      this.http.get<CatalogEntry[]>('/articles.json').subscribe({
        next: entries => {
          if (Array.isArray(entries) && entries.length && entries.every(entry =>
            entry?.id && entry.title && entry.author?.name && entry.category && entry.tag &&
            entry.description && Array.isArray(entry.content)
          )) {
            this.entries.set(entries);
          }
        },
        error: () => { /* Retain the build-time catalog. */ },
      });
    });
  }
}
