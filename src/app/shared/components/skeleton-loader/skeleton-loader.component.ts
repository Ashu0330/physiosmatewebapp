import { Component, OnDestroy, OnInit, PLATFORM_ID, computed, inject, input } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { Loader } from '../../../services/loader';

@Component({
  selector: 'app-skeleton-loader',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './skeleton-loader.component.html',
  styleUrl: './skeleton-loader.component.css',
})
export class SkeletonLoaderComponent implements OnInit, OnDestroy {
  private readonly loader = inject(Loader);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly isBrowser = isPlatformBrowser(this.platformId);
  private skeletonRegistered = false;

  readonly variant = input<'table' | 'cards' | 'list' | 'form'>('table');
  readonly rows = input<number>(5);
  readonly cards = input<number>(4);
  readonly message = input<string>('Loading...');
  readonly showLogo = input<boolean>(true);

  readonly rowItems = computed<number[]>(() =>
    Array.from({ length: Math.max(1, this.rows()) }, (_, i) => i)
  );

  readonly cardItems = computed<number[]>(() =>
    Array.from({ length: Math.max(1, this.cards()) }, (_, i) => i)
  );

  ngOnInit(): void {
    if (this.isBrowser && !this.skeletonRegistered) {
      this.loader.registerSkeleton();
      this.skeletonRegistered = true;
    }
  }

  ngOnDestroy(): void {
    if (this.skeletonRegistered) {
      this.loader.unregisterSkeleton();
      this.skeletonRegistered = false;
    }
  }
}
