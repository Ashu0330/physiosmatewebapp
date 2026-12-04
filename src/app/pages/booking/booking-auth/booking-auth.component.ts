import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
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
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private exploreService = inject(ExploreService);
  private authService = inject(Authservice);
  private bookingService = inject(BookingService);

  providerId: string | number = '';
  isClinicBooking = false;
  branchId: number | null = null;
  provider: any = null;
  loadingProvider = true;
  authMode: 'login' | 'signup' = 'login';
  isOtpVerified = false;
  verifiedEmail = '';

  ngOnInit(): void {
    // Check if user is already authenticated with a completed profile
    const pId = this.route.snapshot.paramMap.get('providerId') || '1';
    this.providerId = pId;

    const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl') || '';
    const pendingSlot = this.bookingService.getPendingSlot();
    const branchParam = this.route.snapshot.queryParamMap.get('branchId');
    const parsedBranch = branchParam && !isNaN(Number(branchParam)) ? Number(branchParam) : null;
    this.branchId = parsedBranch && parsedBranch > 0
      ? parsedBranch
      : (pendingSlot?.clinicBranchId && pendingSlot.clinicBranchId > 0 ? pendingSlot.clinicBranchId : null);
    this.isClinicBooking =
      this.route.snapshot.queryParamMap.get('isClinic') === 'true' ||
      returnUrl.includes('/clinic') ||
      Boolean(pendingSlot?.isClinic);

    const pending = this.authService.getPendingVerification();
    const currentUser = this.authService.getCurrentUser();
    const hasIncompleteRegistration =
      Boolean(pending?.isOtpVerified && !pending?.isProfileCompleted) ||
      (currentUser !== null && currentUser.isProfileCompleted === false);

    if (this.authService.isLoggedIn() && !hasIncompleteRegistration) {
      this.onAuthSuccess(true);
      return;
    }

    if (pending?.isOtpVerified && !pending?.isProfileCompleted && (pending?.email || currentUser?.email)) {
      this.isOtpVerified = true;
      this.verifiedEmail = pending.email || currentUser?.email || '';
    }

    // Read query params for auth mode if provided (e.g. ?mode=signup)
    const modeParam = this.route.snapshot.queryParamMap.get('mode');
    if (modeParam === 'signup' || modeParam === 'login') {
      this.authMode = modeParam;
    }

    // Subscribe to route paramMap to get providerId
    this.route.paramMap.subscribe(params => {
      const idParam = params.get('providerId');
      if (idParam) {
        this.providerId = idParam;
        this.loadProviderData(idParam);
      }
    });
  }

  loadProviderData(rawId: string): void {
    this.loadingProvider = true;
    const numericId = ExploreService.extractIdFromSlug(rawId) || parseInt(rawId, 10) || 1;
    const currentUserId = this.authService.getuserid() || 0;

    if (this.isClinicBooking) {
      this.exploreService.getClinicById(numericId, currentUserId, this.branchId).subscribe({
        next: (res) => {
          this.loadingProvider = false;
          const c: any = res?.data;
          if (c) {
            const fullAddress = [c.address, c.city, c.stateName || c.state, c.pincode]
              .filter((part: any) => Boolean(part && String(part).trim()))
              .join(', ');
            this.provider = {
              ...c,
              id: c.id || numericId,
              clinicId: c.id || numericId,
              fullName: c.clinicName || 'Physiotherapy Clinic',
              name: c.clinicName || 'Physiotherapy Clinic',
              specialization: c.specialization || 'Physiotherapy Clinic',
              clinicName: c.clinicName || '',
              clinicAddress: fullAddress,
              consultationFee: Number(c.consultancyFees ?? c.consultationFee ?? 0),
              photoUrl: c.logoUrl || c.logo || c.bannerImageUrl || c.bannerImage || '',
              profileImage: c.logoUrl || c.logo || c.bannerImageUrl || c.bannerImage || '',
            };
            this.bookingService.setProvider(this.provider);
          } else {
            this.useFallbackProvider(numericId);
          }
        },
        error: () => {
          this.loadingProvider = false;
          this.useFallbackProvider(numericId);
        }
      });
      return;
    }

    this.exploreService.getPractitionerById(numericId, currentUserId).subscribe({
      next: (res) => {
        this.loadingProvider = false;
        if (res && res.data) {
          this.provider = res.data;
          this.bookingService.setProvider(this.provider);
        } else {
          this.useFallbackProvider(numericId);
        }
      },
      error: () => {
        this.loadingProvider = false;
        this.useFallbackProvider(numericId);
      }
    });
  }

  private useFallbackProvider(id: number): void {
    const existing = this.bookingService.getPendingSlot();
    this.provider = {
      id: id,
      practitionerId: id,
      fullName: existing?.providerName || 'Healthcare Provider',
      name: existing?.providerName || 'Healthcare Provider',
      specialization: existing?.providerSpecialty || 'Physiotherapist',
      specialtyTitle: '(Physiotherapist)',
      avgRating: 0,
      totalReviews: 0,
      clinicName: existing?.clinicName || '',
      clinicAddress: existing?.clinicAddress || '',
      city: '',
      consultationFee: existing?.consultationFee || 0,
      photoUrl: existing?.providerImage || '',
      profileImage: existing?.providerImage || ''
    };
    this.bookingService.setProvider(this.provider);
  }

  onModeChange(mode: 'login' | 'signup'): void {
    this.authMode = mode;
    this.isOtpVerified = false;
    this.authService.clearPendingVerification();
  }

  onOtpVerified(data: { email: string }): void {
    this.verifiedEmail = data.email;
    this.isOtpVerified = true;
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
    this.isOtpVerified = false;
    this.verifiedEmail = '';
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
      this.router.navigate([this.isClinicBooking ? '/clinic-detail' : '/doctor-detail', this.providerId], {
        queryParams: {
          bookingConfirmed: 'true',
          ...(this.isClinicBooking && this.branchId ? { branchId: this.branchId } : {}),
        },
        replaceUrl
      });
    }
  }
}
