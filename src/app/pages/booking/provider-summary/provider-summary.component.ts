import { Component, OnDestroy, PLATFORM_ID, computed, effect, inject, input } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { Loader } from '../../../services/loader';

@Component({
  selector: 'app-provider-summary',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './provider-summary.component.html',
  styleUrl: './provider-summary.component.css'
})
export class ProviderSummaryComponent implements OnDestroy {
  private readonly loader = inject(Loader);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private skeletonRegistered = false;

  readonly provider = input<any>(null);
  readonly loading = input<boolean>(false);

  constructor() {
    effect(() => {
      this.syncSkeletonState(this.loading());
    });
  }

  private syncSkeletonState(active: boolean): void {
    if (!this.isBrowser) return;
    if (active && !this.skeletonRegistered) {
      this.loader.registerSkeleton();
      this.skeletonRegistered = true;
    } else if (!active && this.skeletonRegistered) {
      this.loader.unregisterSkeleton();
      this.skeletonRegistered = false;
    }
  }

  ngOnDestroy(): void {
    this.syncSkeletonState(false);
  }

  readonly displayName = computed(() =>
    String(this.provider()?.fullName || this.provider()?.name || '').trim()
  );

  readonly displaySpecialization = computed(() =>
    String(this.provider()?.specialization || this.provider()?.specialtyTitle || '').trim()
  );

  readonly displayImage = computed(() =>
    this.provider()?.profileImage || this.provider()?.photoUrl || ''
  );

  readonly isVerified = computed(() =>
    Boolean(this.provider()?.isVerified || this.provider()?.isApproved)
  );

  readonly avgRating = computed(() =>
    Number(this.provider()?.avgRating ?? 0)
  );

  readonly totalReviews = computed(() =>
    Number(this.provider()?.totalReviews ?? 0)
  );

  readonly hasRating = computed(() =>
    this.totalReviews() > 0 || this.avgRating() > 0
  );

  readonly experienceYears = computed(() =>
    Number(this.provider()?.experienceYears ?? 0)
  );

  readonly isClinic = computed(() =>
    Boolean(this.provider()?.isClinic || (this.provider()?.clinicId && !this.provider()?.practitionerId))
  );

  readonly clinicTitle = computed(() => {
    const p = this.provider();
    const explicitClinic = String(p?.clinicName || '').trim();
    if (explicitClinic) return explicitClinic;
    if (this.isClinic()) return this.displayName();
    return '';
  });

  readonly locationText = computed(() => {
    const p = this.provider();
    const fullAddress = String(p?.clinicAddress || p?.address || '').trim();
    if (fullAddress) return fullAddress;

    const cityState = [p?.city, p?.stateName || p?.state]
      .map((part: any) => String(part || '').trim())
      .filter(Boolean)
      .join(', ');
    if (cityState) return cityState;

    return String(p?.homeVisitAddress || '').trim();
  });

  readonly consultationModeLabel = computed(() => {
    const p = this.provider();
    if (!p) return '';
    return this.isClinic() ? 'In-Clinic Consultation' : 'Home Visit Consultation';
  });

  readonly selectedSlotText = computed(() => {
    const p = this.provider();
    const parts = [p?.selectedDay, p?.selectedTime]
      .map((part: any) => String(part || '').trim())
      .filter(Boolean);
    return parts.join(' • ');
  });

  readonly consultationFee = computed(() =>
    Number(this.provider()?.consultationFee ?? 0)
  );
}
