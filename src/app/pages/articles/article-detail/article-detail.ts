import { ArticleCatalog } from '../article-catalog';
import { Component, computed, effect, signal, OnInit, inject, HostListener, PLATFORM_ID } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { RouterModule, ActivatedRoute, Router } from '@angular/router';
import { SeoService } from '../../../services/seo.service';

export interface TableOfContentItem {
  id: string;
  label: string;
}

export interface DetailedArticle {
  id: string;
  expertTip: {
    heading: string;
    quote: string;
    author: string;
  };
  introduction: string;
  causesIntro: string;
  causesList: string[];
  symptomsIntro: string;
  symptomsList: string[];
  treatmentOptionsIntro: string;
  treatmentOptionsList: string[];
  exercisesIntro: string;
  exercisesList: string[];
  whenToSeeDoctorIntro: string;
  whenToSeeDoctorList: string[];
  expertTipsIntro: string;
  expertTipsList: string[];
  conclusion: string;
}

@Component({
  selector: 'app-article-detail',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './article-detail.html',
  styleUrl: './article-detail.css',
})
export class ArticleDetail implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private platformId = inject(PLATFORM_ID);
  private seoService = inject(SeoService);

  readonly isSaved = signal<boolean>(false);
  readonly shareNotification = signal<string | null>(null);
  readonly activeSection = signal<string>('introduction');

  // Table of contents matching the design
  readonly tableOfContents: TableOfContentItem[] = [
    { id: 'introduction', label: 'Introduction' },
    { id: 'common-causes', label: 'Common Causes of Knee Pain' },
    { id: 'symptoms', label: 'Symptoms to Watch For' },
    { id: 'treatment-options', label: 'Treatment Options' },
    { id: 'exercises', label: 'Exercises for Recovery' },
    { id: 'when-to-see', label: 'When to See a Physiotherapist' },
    { id: 'expert-tips', label: 'Expert Tips' },
    { id: 'conclusion', label: 'Conclusion' },
  ];

  private readonly catalog = inject(ArticleCatalog);
  private readonly routeId = signal<string | null>(null);
  readonly article = computed(() => {
    const items = this.catalog.items();
    const id = this.routeId();
    const entry = id ? items.find(item => item.id === id || item.detail?.id === id) : items[0];
    if (!entry) return undefined;
    return {
      ...entry,
      categoryBreadcrumb: entry.category,
      subtitle: entry.description,
      heroImage: entry.image,
      relatedArticles: items.filter(item => item !== entry).slice(0, 3),
    };
  });

  constructor() {
    effect(() => this.updateArticleSeo(this.routeId()));
  }

  ngOnInit(): void {
    this.route.paramMap.subscribe((params) => {
      const id = params.get('id');
      this.routeId.set(id);
      // Scroll to top on navigation in browser
      if (isPlatformBrowser(this.platformId)) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    });
  }

  private updateArticleSeo(routeId?: string | null): void {
    const a = this.article();
    if (!a) {
      this.seoService.updateSeo({
        title: 'Article not found | PhysiosMate',
        description: 'Browse the available health articles.',
        canonicalPath: '/articles',
      });
      return;
    }
    const siteUrl = this.seoService.siteUrl;
    const rawDesc = a.subtitle || a.title;
    const description = rawDesc.length > 160 ? `${rawDesc.slice(0, 157)}...` : rawDesc;
    const canonicalPath = `/article-detail/${routeId || a.id}`;

    this.seoService.updateSeo({
      title: `${a.title} | PhysiosMate Health Articles`,
      description,
      canonicalPath,
      type: 'article',
      keywords: `${a.categoryBreadcrumb}, ${a.title}, physiotherapy guide, PhysiosMate`,
      image: a.heroImage,
      jsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'Article',
          headline: a.title,
          description,
          image: this.seoService.resolveImageUrl(a.heroImage),
          author: {
            '@type': 'Person',
            name: a.author.name,
            jobTitle: a.author.role,
          },
          publisher: {
            '@type': 'Organization',
            name: 'PhysiosMate',
            logo: {
              '@type': 'ImageObject',
              url: `${siteUrl}/assets/logo.png`,
            },
          },
          mainEntityOfPage: `${siteUrl}${canonicalPath}`,
        },
        {
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Home', item: `${siteUrl}/` },
            { '@type': 'ListItem', position: 2, name: 'Health Articles', item: `${siteUrl}/articles` },
            { '@type': 'ListItem', position: 3, name: a.title, item: `${siteUrl}${canonicalPath}` },
          ],
        },
      ],
    });
  }

  scrollToSection(sectionId: string): void {
    this.activeSection.set(sectionId);
    if (isPlatformBrowser(this.platformId)) {
      const element = document.getElementById(sectionId);
      if (element) {
        const yOffset = -90; // Adjust for sticky header
        const y = element.getBoundingClientRect().top + window.pageYOffset + yOffset;
        window.scrollTo({ top: y, behavior: 'smooth' });
      }
    }
  }

  toggleSave(): void {
    this.isSaved.update((val) => !val);
    const msg = this.isSaved() ? 'Article saved to your bookmarks' : 'Article removed from bookmarks';
    this.showToast(msg);
  }

  shareArticle(): void {
    if (!isPlatformBrowser(this.platformId)) return;

    if (navigator.share) {
      navigator
        .share({
          title: this.article()!.title,
          text: this.article()!.subtitle,
          url: window.location.href,
        })
        .catch(() => {});
    } else if (navigator.clipboard) {
      navigator.clipboard.writeText(window.location.href);
      this.showToast('Article link copied to clipboard!');
    }
  }

  private showToast(message: string): void {
    this.shareNotification.set(message);
    setTimeout(() => {
      this.shareNotification.set(null);
    }, 3000);
  }

  // Scroll listener to update active Table of Contents item
  @HostListener('window:scroll', [])
  onWindowScroll(): void {
    if (!isPlatformBrowser(this.platformId)) return;

    const scrollPosition = window.pageYOffset + 140;
    for (const item of this.tableOfContents) {
      const el = document.getElementById(item.id);
      if (el) {
        const top = el.offsetTop;
        const height = el.offsetHeight;
        if (scrollPosition >= top && scrollPosition < top + height) {
          this.activeSection.set(item.id);
          break;
        }
      }
    }
  }

  onImgError(event: Event): void {
    const img = event.target as HTMLImageElement;
    if (img) {
      img.src = 'assets/images/physio_explore_conditions.jpg';
    }
  }

  onAvatarError(event: Event): void {
    const img = event.target as HTMLImageElement;
    if (img) {
      img.src = 'assets/images/physio_book_consultation.jpg';
    }
  }
}
