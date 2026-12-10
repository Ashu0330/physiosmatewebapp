import { Component, PLATFORM_ID, computed, inject, input } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { Loader } from '../../../services/loader';

@Component({
  selector: 'app-loader',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './loader.component.html',
  styleUrl: './loader.component.css',
})
export class LoaderComponent {
  private readonly loaderService = inject(Loader);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly isBrowser = isPlatformBrowser(this.platformId);

  readonly mode = input<'overlay' | 'inline'>('overlay');
  readonly show = input<boolean | null>(null);
  readonly message = input<string>('Processing');

  readonly isVisible = computed<boolean>(() => {
    if (this.mode() === 'overlay' && !this.isBrowser) {
      return false;
    }
    const explicit = this.show();
    if (explicit !== null) {
      return explicit;
    }
    if (this.mode() === 'overlay') {
      return this.loaderService.shouldShowOverlay();
    }
    return this.loaderService.isLoading();
  });
}
