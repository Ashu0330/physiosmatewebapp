import { Component, DestroyRef, OnInit, PendingTasks, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, ParamMap, Router, RouterLink } from '@angular/router';
import { combineLatest, firstValueFrom } from 'rxjs';
import { ExploreService } from '../../../services/explore.service';
import { Authservice } from '../../../services/authservice';
import { BookingService } from '../booking.service';
import { ProviderSummaryComponent } from '../provider-summary/provider-summary.component';
import { AuthFormComponent } from '../../../auth/auth-form/auth-form.component';
import { RegisterComponent } from '../../../auth/register-component/register-component';

@Component({
  selector: 'app-booking-auth',
  standalone: true,
  imports: [CommonModule, RouterLink, ProviderSummaryComponent, AuthFormComponent, RegisterComponent],
  templateUrl: './booking-auth.component.html',
  styleUrl: './booking-auth.component.css'
})
export class BookingAuthComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly pendingTasks = inject(PendingTasks);
  private readonly exploreService = inject(ExploreService);
  private readonly authService = inject(Authservice);
  private readonly bookingService = inject(BookingService);

  readonly providerId = signal<string | number>('');
  readonly isClinicBooking = signal<boolean>(false);
  readonly branchId = signal<number | null>(null);
  readonly provider = signal<any>(null);
  readonly loadingProvider = signal<boolean>(true);
  readonly authMode = signal<'login' | 'signup'>('login');
  readonly isOtpVerified = signal<boolean>(false);
  readonly verifiedEmail = signal<string>('');

  private providerLoadSeq = 0;
  private lastLoadedProviderKey = '';

  ngOnInit(): void {
    const pending = this.authService.getPendingVerification();
    const currentUser = this.authService.getCurrentUser();
    const hasIncompleteRegistration =
      Boolean(pending?.isOtpVerified && !pending?.isProfileCompleted) ||
      (currentUser !== null && currentUser.isProfileCompleted === false);

    if (this.authService.isLoggedIn() && !hasIncompleteRegistration) {
      this.syncRouteSignals(
        this.route.snapshot.paramMap.get('providerId') || '1',
        this.route.snapshot.queryParamMap
      );
      this.onAuthSuccess(true);
      return;
    }

    if (pending?.isOtpVerified && !pending?.isProfileCompleted && (pending?.email || currentUser?.email)) {
      this.isOtpVerified.set(true);
      this.verifiedEmail.set(pending.email || currentUser?.email || '');
    }

    combineLatest([this.route.paramMap, this.route.queryParamMap])
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(([params, queryParams]) => {
        const idParam = params.get('providerId') || '1';
        this.syncRouteSignals(idParam, queryParams);

        const providerKey = `${idParam}|${this.isClinicBooking()}|${this.branchId() ?? ''}`;
        if (providerKey !== this.lastLoadedProviderKey) {
          this.lastLoadedProviderKey = providerKey;
          void this.loadProviderData(idParam);
        }
      });
  }

  private syncRouteSignals(idParam: string, queryParams: ParamMap): void {
    this.providerId.set(idParam);

    const returnUrl = queryParams.get('returnUrl') || '';
    const numericId = ExploreService.extractIdFromSlug(idParam) || parseInt(idParam, 10) || 1;
    const rawPending = this.bookingService.getPendingSlot();
    const pendingSlot = rawPending && Number(rawPending.providerId) === numericId ? rawPending : null;
    const branchParam = queryParams.get('branchId');
    const parsedBranch = branchParam && !isNaN(Number(branchParam)) ? Number(branchParam) : null;
    const resolvedBranchId = parsedBranch && parsedBranch > 0
      ? parsedBranch
      : (pendingSlot?.clinicBranchId && pendingSlot.clinicBranchId > 0 ? pendingSlot.clinicBranchId : null);

    this.branchId.set(resolvedBranchId);
    this.isClinicBooking.set(
      queryParams.get('isClinic') === 'true' ||
      returnUrl.includes('/clinic') ||
      Boolean(pendingSlot?.isClinic)
    );

    const modeParam = queryParams.get('mode');
    if (modeParam === 'signup' || modeParam === 'login') {
      this.authMode.set(modeParam);
    }
  }

  async loadProviderData(rawId: string): Promise<void> {
    const reqSeq = ++this.providerLoadSeq;
    this.loadingProvider.set(true);

    const numericId = ExploreService.extractIdFromSlug(rawId) || parseInt(rawId, 10) || 1;
    const currentUserId = this.authService.getuserid() || 0;
    const isClinic = this.isClinicBooking();
    const resolvedBranchId = this.branchId();

    const rawPending = this.bookingService.getPendingSlot();
    const matchingSlot = rawPending && Number(rawPending.providerId) === numericId ? rawPending : null;

    await this.pendingTasks.run(async () => {
      try {
        if (isClinic) {
          const res = await firstValueFrom(
            this.exploreService.getClinicById(numericId, currentUserId, resolvedBranchId)
          );
          if (reqSeq !== this.providerLoadSeq) return;

          const c: any = res?.data;
          if (c) {
            const fullAddress = [c.address, c.city, c.stateName || c.state, c.pincode]
              .filter((part: any) => Boolean(part && String(part).trim()))
              .join(', ');
            const mapped = {
              ...c,
              id: c.id || numericId,
              clinicId: c.id || numericId,
              isClinic: true,
              isVerified: Boolean(c.isApproved ?? c.isVerified),
              avgRating: Number(c.avgRating ?? 0),
              totalReviews: Number(c.totalReviews ?? 0),
              fullName: c.clinicName || '',
              name: c.clinicName || '',
              specialization: c.specialization || '',
              clinicName: c.clinicName || '',
              clinicAddress: fullAddress || matchingSlot?.clinicAddress || '',
              consultationFee: Number(c.consultancyFees ?? c.consultationFee ?? 0),
              photoUrl: c.logoUrl || c.logo || c.bannerImageUrl || c.bannerImage || '',
              profileImage: c.logoUrl || c.logo || c.bannerImageUrl || c.bannerImage || '',
              selectedDay: matchingSlot?.selectedDay || null,
              selectedTime: matchingSlot?.selectedTime || null,
            };
            this.provider.set(mapped);
            this.bookingService.setProvider(mapped);
          } else {
            this.useFallbackProvider(numericId);
          }
        } else {
          const res = await firstValueFrom(
            this.exploreService.getPractitionerById(numericId, currentUserId)
          );
          if (reqSeq !== this.providerLoadSeq) return;

          const d: any = res?.data;
          if (d) {
            const mapped = {
              ...d,
              isClinic: false,
              clinicName: d.clinicName || matchingSlot?.clinicName || null,
              clinicAddress: d.clinicAddress || d.address || matchingSlot?.clinicAddress || null,
              city: d.city || null,
              state: d.stateName || d.state || null,
              homeVisitAddress: matchingSlot?.homeVisitAddress || null,
              selectedDay: matchingSlot?.selectedDay || null,
              selectedTime: matchingSlot?.selectedTime || null,
            };
            this.provider.set(mapped);
            this.bookingService.setProvider(mapped);
          } else {
            this.useFallbackProvider(numericId);
          }
        }
      } catch {
        if (reqSeq !== this.providerLoadSeq) return;
        this.useFallbackProvider(numericId);
      } finally {
        if (reqSeq === this.providerLoadSeq) {
          this.loadingProvider.set(false);
        }
      }
    });
  }

  private useFallbackProvider(id: number): void {
    const rawPending = this.bookingService.getPendingSlot();
    const existing = rawPending && Number(rawPending.providerId) === id ? rawPending : null;
    const isClinic = this.isClinicBooking();
    const fallback = {
      id: id,
      practitionerId: isClinic ? null : id,
      clinicId: isClinic ? id : null,
      isClinic,
      fullName: existing?.providerName || '',
      name: existing?.providerName || '',
      specialization: existing?.providerSpecialty || '',
      avgRating: 0,
      totalReviews: 0,
      isVerified: false,
      clinicName: existing?.clinicName || '',
      clinicAddress: existing?.clinicAddress || '',
      city: '',
      homeVisitAddress: existing?.homeVisitAddress || '',
      selectedDay: existing?.selectedDay || '',
      selectedTime: existing?.selectedTime || '',
      consultationFee: existing?.consultationFee ?? 0,
      photoUrl: existing?.providerImage || '',
      profileImage: existing?.providerImage || ''
    };
    this.provider.set(fallback);
    this.bookingService.setProvider(fallback);
  }

  onModeChange(mode: 'login' | 'signup'): void {
    this.authMode.set(mode);
    this.isOtpVerified.set(false);
    this.authService.clearPendingVerification();
  }

  onOtpVerified(data: { email: string }): void {
    this.verifiedEmail.set(data.email);
    this.isOtpVerified.set(true);
    const pending = this.authService.getPendingVerification();
    this.authService.setPendingVerification({
      ...pending,
      email: data.email,
      isOtpVerified: true,
      isProfileCompleted: false,
      soloSetupMode: false,
    });
  }

  onBackToAuth(): void {
    this.isOtpVerified.set(false);
    this.verifiedEmail.set('');
    this.authService.clearPendingVerification();
    if (this.authService.getCurrentUser()?.isProfileCompleted === false) {
      this.authService.logout();
    }
  }

  onAuthSuccess(replaceUrl = false): void {
    this.authService.clearPendingVerification();
    // Redirect directly back to the doctor detailed page with the confirmed popup
    const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
    if (returnUrl) {
      const glue = returnUrl.includes('?') ? '&' : '?';
      const targetUrl = returnUrl.includes('bookingConfirmed=')
        ? returnUrl
        : `${returnUrl}${glue}bookingConfirmed=true`;
      this.router.navigateByUrl(targetUrl, { replaceUrl });
    } else {
      const branch = this.branchId();
      this.router.navigate([this.isClinicBooking() ? '/clinic-detail' : '/doctor-detail', this.providerId()], {
        queryParams: {
          bookingConfirmed: 'true',
          ...(this.isClinicBooking() && branch ? { branchId: branch } : {}),
        },
        replaceUrl
      });
    }
  }
}
