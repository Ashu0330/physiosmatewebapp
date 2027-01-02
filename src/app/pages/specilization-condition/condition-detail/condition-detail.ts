import { Component, OnInit, signal, computed, inject, PLATFORM_ID } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { RouterModule, Router, ActivatedRoute } from '@angular/router';
import { SeoService } from '../../../services/seo.service';
import {
  AudienceItem,
  CauseItem,
  ClinicalInfoItem,
  CONDITIONS_DETAIL_DATA,
  ConditionDetailData,
  FactItem,
  resolveConditionKey,
} from '../conditions.data';

export type { AudienceItem, CauseItem, ClinicalInfoItem, ConditionDetailData, FactItem };

@Component({
  selector: 'app-condition-detail',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './condition-detail.html',
  styleUrl: './condition-detail.css',
})
export class ConditionDetail implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private platformId = inject(PLATFORM_ID);
  private seoService = inject(SeoService);

  // Active condition id
  readonly conditionId = signal<string>('back-pain');

  // Active navigation tab
  readonly activeTab = signal<'overview' | 'causes' | 'symptoms' | 'treatment' | 'prevention'>('overview');

  // Clinical condition database (all 16 conditions from Explore Conditions)
  private readonly conditionsData: Record<string, ConditionDetailData> = CONDITIONS_DETAIL_DATA;

  // Current active condition data
  readonly currentCondition = computed<ConditionDetailData>(() => {
    const id = this.conditionId();
    return this.conditionsData[id] || this.conditionsData['back-pain'];
  });

  ngOnInit(): void {
    this.route.paramMap.subscribe((params) => {
      const id = params.get('id');
      this.conditionId.set(resolveConditionKey(id));
      this.updateConditionSeo();
      if (isPlatformBrowser(this.platformId)) {
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
    });

    this.route.queryParamMap.subscribe((q) => {
      const cond = q.get('condition');
      if (cond) {
        this.conditionId.set(resolveConditionKey(cond));
        this.updateConditionSeo();
      }
    });
  }

  private updateConditionSeo(): void {
    const c = this.currentCondition();
    const siteUrl = this.seoService.siteUrl;
    const rawDesc = c.overviewDescription?.trim() || `${c.title} physiotherapy causes, symptoms, exercises, and treatments on PhysiosMate.`;
    const description = rawDesc.length > 160 ? `${rawDesc.slice(0, 157)}...` : rawDesc;
    const canonicalPath = `/condition/${c.id}`;

    this.seoService.updateSeo({
      title: `${c.title} Physiotherapy — Causes, Symptoms & Treatment | PhysiosMate`,
      description,
      canonicalPath,
      keywords: `${c.title}, ${c.title} physiotherapy, ${c.title} treatment, physiotherapy exercises, PhysiosMate`,
      image: c.image || 'assets/images/physio_explore_conditions.jpg',
      jsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'MedicalCondition',
          name: c.title,
          description: c.overviewDescription,
          url: `${siteUrl}${canonicalPath}`,
          signOrSymptom: c.symptoms.map((s) => ({
            '@type': 'MedicalSymptom',
            name: s.title,
            description: s.desc,
          })),
          possibleTreatment: c.treatments.map((t) => ({
            '@type': 'MedicalTherapy',
            name: t.title,
            description: t.desc,
          })),
        },
        {
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Home', item: `${siteUrl}/` },
            { '@type': 'ListItem', position: 2, name: 'Conditions', item: `${siteUrl}/conditions` },
            { '@type': 'ListItem', position: 3, name: c.title, item: `${siteUrl}${canonicalPath}` },
          ],
        },
      ],
    });
  }

  // Navigation Tabs Action
  setActiveTab(tab: 'overview' | 'causes' | 'symptoms' | 'treatment' | 'prevention'): void {
    this.activeTab.set(tab);
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }
    const elementId = `sec-${tab}`;
    const el = document.getElementById(elementId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  onImgError(event: Event): void {
    const img = event.target as HTMLImageElement;
    if (img) {
      img.src = 'assets/images/physio_easy_consult.jpg';
    }
  }

  consultNow(): void {
    this.router.navigate(['/find-doctors'], {
      queryParams: {
        condition: this.currentCondition().title,
      },
    });
  }
}
