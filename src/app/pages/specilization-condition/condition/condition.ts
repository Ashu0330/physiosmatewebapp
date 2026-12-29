import { Component, computed, inject, OnInit, PLATFORM_ID, signal } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule, Router } from '@angular/router';
import { SeoService } from '../../../services/seo.service';
import { ALL_CONDITIONS, ConditionCardData } from '../conditions.data';
import { PaginationComponent } from '../../../shared/components/pagination/pagination.component';

export type ConditionItem = ConditionCardData;

@Component({
  selector: 'app-condition',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, PaginationComponent],
  templateUrl: './condition.html',
  styleUrl: './condition.css',
})
export class Condition implements OnInit {
  private readonly seoService = inject(SeoService);
  private readonly platformId = inject(PLATFORM_ID);

  // Search & Sort state
  searchQuery = signal<string>('');
  sortBy = signal<'popular' | 'therapists' | 'name'>('popular');

  // Pagination state
  currentPage = signal<number>(1);
  readonly pageSize = 16;

  // 16 Standard Clinical Physiotherapy Conditions
  readonly allConditions: ConditionItem[] = ALL_CONDITIONS;

  constructor(private router: Router) { }

  ngOnInit(): void {
    const siteUrl = this.seoService.siteUrl;
    this.seoService.updateSeo({
      title: 'Physiotherapy Conditions Treated — Back, Neck, Knee & Rehab | PhysiosMate',
      description: 'Explore orthopedic, neurological, sports, pediatric, geriatric, and post-surgical conditions treated by expert physiotherapists on PhysiosMate.',
      canonicalPath: '/conditions',
      keywords: 'back pain physiotherapy, neck pain treatment, knee pain rehab, sports injury physiotherapy, posture correction, PhysiosMate',
      image: 'assets/images/physio_explore_conditions.jpg',
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: 'All Physiotherapy Conditions',
        url: `${siteUrl}/conditions`,
        mainEntity: {
          '@type': 'ItemList',
          itemListElement: this.allConditions.map((cond, idx) => ({
            '@type': 'ListItem',
            position: idx + 1,
            name: cond.title,
            url: `${siteUrl}/condition/${cond.id}`,
          })),
        },
      },
    });
  }

  // Filtered and sorted conditions
  filteredConditions = computed(() => {
    const q = this.searchQuery().toLowerCase().trim();
    let list = this.allConditions.filter((item) => {
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.subCategory.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });

    const sort = this.sortBy();
    return [...list].sort((a, b) => {
      if (sort === 'name') {
        return a.title.localeCompare(b.title);
      }
      return a.popularRank - b.popularRank;
    });
  });

  // Total pages
  totalPages = computed(() => {
    return Math.max(1, Math.ceil(this.filteredConditions().length / this.pageSize));
  });

  // Paged conditions
  paginatedConditions = computed(() => {
    const start = (this.currentPage() - 1) * this.pageSize;
    return this.filteredConditions().slice(start, start + this.pageSize);
  });


  // Search actions
  onSearchChange(val: string): void {
    this.searchQuery.set(val);
    this.currentPage.set(1);
  }

  clearSearch(): void {
    this.searchQuery.set('');
    this.currentPage.set(1);
  }

  onSortChange(event: Event): void {
    const select = event.target as HTMLSelectElement;
    this.sortBy.set(select.value as 'popular' | 'therapists' | 'name');
    this.currentPage.set(1);
  }

  // Pagination navigation
  setPage(page: number): void {
    if (page >= 1 && page <= this.totalPages()) {
      this.currentPage.set(page);
      if (isPlatformBrowser(this.platformId)) {
        // Smooth scroll back to top of conditions grid
        const gridElem = document.getElementById('conditions-grid-section');
        if (gridElem) {
          gridElem.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }
    }
  }

  // Navigate to condition detail page
  navigateToCondition(cond: ConditionItem): void {
    this.router.navigate(['/condition', cond.id]);
  }
}
