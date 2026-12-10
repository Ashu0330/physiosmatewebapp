import { Component, computed, input } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-skeleton-loader',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './skeleton-loader.component.html',
  styleUrl: './skeleton-loader.component.css',
})
export class SkeletonLoaderComponent {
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
}
