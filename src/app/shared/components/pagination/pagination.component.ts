import { Component, computed, input, output } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-pagination',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './pagination.component.html',
  styleUrl: './pagination.component.css',
})
export class PaginationComponent {
  readonly currentPage = input<number>(1);
  readonly pageSize = input<number>(10);
  readonly totalItems = input<number | null>(null);
  readonly itemCount = input<number>(0);
  readonly hasMore = input<boolean>(false);
  readonly itemLabel = input<string>('records');
  readonly disabled = input<boolean>(false);

  readonly hasKnownTotal = computed(() => {
    const total = this.totalItems();
    return total !== null && total !== undefined && Number.isFinite(Number(total));
  });

  readonly resolvedTotal = computed(() => {
    if (!this.hasKnownTotal()) return 0;
    return Math.max(0, Number(this.totalItems()));
  });

  readonly totalPages = computed(() => {
    if (!this.hasKnownTotal()) return 1;
    const size = Math.max(1, Number(this.pageSize()) || 10);
    return Math.max(1, Math.ceil(this.resolvedTotal() / size));
  });

  readonly visibleCount = computed(() => {
    return this.hasKnownTotal() ? this.resolvedTotal() : Math.max(0, this.itemCount());
  });

  readonly rangeStart = computed(() => {
    if (this.visibleCount() === 0) return 0;
    const size = Math.max(1, Number(this.pageSize()) || 10);
    return (Math.max(1, this.currentPage()) - 1) * size + 1;
  });

  readonly rangeEnd = computed(() => {
    if (this.visibleCount() === 0) return 0;
    const size = Math.max(1, Number(this.pageSize()) || 10);
    if (this.hasKnownTotal()) {
      return Math.min(Math.max(1, this.currentPage()) * size, this.resolvedTotal());
    }
    return this.rangeStart() + Math.max(0, this.itemCount()) - 1;
  });

  readonly isPrevDisabled = computed(() => this.disabled() || this.currentPage() <= 1);

  readonly isNextDisabled = computed(() => {
    if (this.disabled()) return true;
    if (this.hasKnownTotal()) {
      return this.currentPage() >= this.totalPages();
    }
    return !this.hasMore();
  });

  readonly pageChange = output<number>();

  onPrev(): void {
    if (this.isPrevDisabled()) return;
    this.pageChange.emit(this.currentPage() - 1);
  }

  onNext(): void {
    if (this.isNextDisabled()) return;
    this.pageChange.emit(this.currentPage() + 1);
  }
}
