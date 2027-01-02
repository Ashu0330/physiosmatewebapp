import { ArticleCatalog } from './article-catalog';
import { Component, signal, computed, inject, effect, PLATFORM_ID } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule, Router } from '@angular/router';
import { SeoService } from '../../services/seo.service';

export interface ArticleAuthor {
  name: string;
  role?: string;
  avatar: string;
}

export interface Article {
  id: string;
  tag: string;
  category: string;
  title: string;
  description: string;
  author: ArticleAuthor;
  date: string;
  readTime: string;
  image: string;
  content?: string[];
}

@Component({
  selector: 'app-articles',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './articles.html',
  styleUrl: './articles.css',
})
export class Articles {
  private readonly seoService = inject(SeoService);

  constructor() {
    effect(() => this.updateSeo());
  }

  private updateSeo(): void {
    const siteUrl = this.seoService.siteUrl;
    const allArticles = [this.featuredArticle, ...this.articlesList];
    this.seoService.updateSeo({
      title: 'Physiotherapy & Health Articles by Experts | PhysiosMate',
      description: 'Read evidence-based physiotherapy articles on knee pain, back pain exercises, sports injury prevention, cervical care, and post-surgery recovery.',
      canonicalPath: '/articles',
      keywords: 'physiotherapy articles, knee pain exercises, back pain relief, sports injury prevention, post surgery rehab, PhysiosMate',
      image: this.featuredArticle.image,
      jsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'CollectionPage',
          name: 'Health Articles',
          url: `${siteUrl}/articles`,
          mainEntity: {
            '@type': 'ItemList',
            itemListElement: allArticles.map((art, idx) => ({
              '@type': 'ListItem',
              position: idx + 1,
              name: art.title,
              url: `${siteUrl}/article-detail/${art.id}`,
            })),
          },
        },
        {
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Home', item: `${siteUrl}/` },
            { '@type': 'ListItem', position: 2, name: 'Health Articles', item: `${siteUrl}/articles` },
          ],
        },
      ],
    });
  }
  // Reactive signals for filtering and state
  readonly searchQuery = signal<string>('');
  readonly activeCategory = signal<string>('All');
  readonly sortBy = signal<string>('Latest');
  readonly selectedArticle = signal<Article | null>(null);
  readonly isModalOpen = signal<boolean>(false);

  // Available categories matching the UI design
  readonly categories: string[] = [
    'All',
    'Physiotherapy',
    'Orthopedic',
    'Neurological',
    'Sports',
    'Pediatric',
    "Women's Health",
    'Wellness',
    'Post-Surgery',
  ];

  private readonly catalog = inject(ArticleCatalog);
  get featuredArticle() { return this.catalog.items()[0]; }
  get articlesList() { return this.catalog.items().slice(1); }

  // Filtered and Sorted Articles computed signal
  readonly filteredArticles = computed(() => {
    const query = this.searchQuery().trim().toLowerCase();
    const category = this.activeCategory();
    const sort = this.sortBy();

    let list = this.articlesList.filter((article) => {
      // Category filter
      const matchesCategory =
        category === 'All' ||
        article.category.toLowerCase() === category.toLowerCase() ||
        article.tag.toLowerCase() === category.toLowerCase();

      if (!matchesCategory) return false;

      // Search query filter
      if (!query) return true;

      const titleMatch = article.title.toLowerCase().includes(query);
      const descMatch = article.description.toLowerCase().includes(query);
      const tagMatch = article.tag.toLowerCase().includes(query);
      const authorMatch = article.author.name.toLowerCase().includes(query);

      return titleMatch || descMatch || tagMatch || authorMatch;
    });

    // Sorting
    if (sort === 'Latest') {
      // Keep defined order or date-based
      return list;
    } else if (sort === 'Read Time') {
      return [...list].sort((a, b) => {
        const timeA = parseInt(a.readTime, 10) || 0;
        const timeB = parseInt(b.readTime, 10) || 0;
        return timeA - timeB;
      });
    } else if (sort === 'Oldest') {
      return [...list].reverse();
    }

    return list;
  });

  // Check if featured article matches search/category
  readonly isFeaturedVisible = computed(() => {
    const query = this.searchQuery().trim().toLowerCase();
    const category = this.activeCategory();

    const matchesCategory =
      category === 'All' ||
      this.featuredArticle.category.toLowerCase() === category.toLowerCase() ||
      this.featuredArticle.tag.toLowerCase() === category.toLowerCase();

    if (!matchesCategory) return false;

    if (!query) return true;

    return (
      this.featuredArticle.title.toLowerCase().includes(query) ||
      this.featuredArticle.description.toLowerCase().includes(query) ||
      this.featuredArticle.tag.toLowerCase().includes(query) ||
      this.featuredArticle.author.name.toLowerCase().includes(query)
    );
  });

  // Interaction handlers
  setCategory(category: string): void {
    this.activeCategory.set(category);
  }

  onSearchSubmit(): void {
    // Already reactive through searchQuery signal binding
  }

  clearSearch(): void {
    this.searchQuery.set('');
  }

  onSortChange(event: Event): void {
    const select = event.target as HTMLSelectElement;
    if (select) {
      this.sortBy.set(select.value);
    }
  }

  private router = inject(Router);
  private platformId = inject(PLATFORM_ID);

  openArticle(article: Article): void {
    this.router.navigate(['/article-detail', article.id]);
  }

  closeModal(): void {
    this.isModalOpen.set(false);
    this.selectedArticle.set(null);
    if (isPlatformBrowser(this.platformId)) {
      document.body.style.overflow = 'auto';
    }
  }

  // Fallback for image loading error
  onImgError(event: Event): void {
    const img = event.target as HTMLImageElement;
    if (img) {
      img.src = 'assets/images/physio_book_consultation.jpg';
    }
  }

  onAvatarError(event: Event): void {
    const img = event.target as HTMLImageElement;
    if (img) {
      img.src = 'assets/images/physio_find_doctor.jpg';
    }
  }
}
