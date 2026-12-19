import { Component, computed, effect, OnInit, AfterViewInit, OnDestroy, HostListener, inject, ElementRef, PLATFORM_ID, PendingTasks, signal, ViewChild } from '@angular/core';
import Swiper from 'swiper';
import { Navigation } from 'swiper/modules';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { isPlatformBrowser } from '@angular/common';
import { FormGroup, Validators } from '@angular/forms';
import { RouterLink, ActivatedRoute } from '@angular/router';
import { ExploreService } from '../../services/explore.service';
import { BookingService } from '../booking/booking.service';
import { SeoService } from '../../services/seo.service';
import { BaseComponent } from '../../helper/base-component';
import { ApiEndPoints } from '../../helper/api-endpoints';
import { Availability, BookingState, CarouselDay, PractitionerDetailedData, providerReview, slots } from '../../models/practitioner.model';
import { SharedModule } from '../../shared/shared-module';
import { DateHelper } from '../../helper/utilities';


@Component({
  selector: 'app-doctordetail',
  standalone: true,
  imports: [SharedModule, RouterLink],
  templateUrl: './doctordetail.html',
  styleUrl: './doctordetail.css',
})
export class Doctordetail extends BaseComponent implements OnInit, AfterViewInit, OnDestroy {


  private readonly route = inject(ActivatedRoute);
  private readonly bookingService = inject(BookingService);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly elRef = inject(ElementRef);
  private readonly seoService = inject(SeoService);
  private readonly pendingTasks = inject(PendingTasks);
  private scrollRafId: number | null = null;
  private inFlightDoctorLoad: Promise<void> | null = null;

  @ViewChild('daySwiperRef') daySwiperRef?: ElementRef<HTMLElement>;
  @ViewChild('dayPrevBtn') dayPrevBtn?: ElementRef<HTMLElement>;
  @ViewChild('dayNextBtn') dayNextBtn?: ElementRef<HTMLElement>;
  private daySwiper?: Swiper;

  @ViewChild('associatedDoctorsSwiperRef') associatedDoctorsSwiperRef?: ElementRef<HTMLElement>;
  @ViewChild('associatedPrevBtn') associatedPrevBtn?: ElementRef<HTMLElement>;
  @ViewChild('associatedNextBtn') associatedNextBtn?: ElementRef<HTMLElement>;
  private associatedDoctorsSwiper?: Swiper;
  private associatedSwiperTimer: ReturnType<typeof setTimeout> | null = null;


  practitionerId: number = 0;
  readonly selectedBranchId = signal<number | null>(null);
  readonly selectedBranchIndex = signal<number | null>(null);
  readonly isClinic = signal<boolean>(false);
  readonly doctorDetail = signal<PractitionerDetailedData | null>(null);
  readonly clinicRawDetail = signal<any | null>(null);
  readonly clinicBannerUrl = computed<string>(() => {
    if (!this.isClinic()) return '';
    const c = this.clinicRawDetail();
    return c?.bannerImageUrl || c?.bannerImage || '';
  });
  readonly preservedClinicBranches = signal<any[]>([]);
  readonly clinicBranches = computed<any[]>(() => {
    const branches = this.clinicRawDetail()?.branches;
    if (Array.isArray(branches) && branches.length > 0) {
      return branches;
    }
    return this.preservedClinicBranches();
  });
  readonly isSaved = signal<boolean>(false);
  readonly isSavingDoctor = signal<boolean>(false);

  readonly availabilitySlots = signal<Availability[]>([]);
  readonly isLoadingAvailability = signal<boolean>(false);
  readonly selectedSlots = signal<slots[]>([]);
  readonly dayList = signal<CarouselDay[]>([]);
  readonly selectedDay = signal<CarouselDay | null>(null);
  readonly weekOffset = signal<number>(0);
  readonly selectedDayIndex = signal<number>(0);
  readonly selectedSlotTime = signal<string>('');
  readonly selectedStartTime = signal<string>('');
  readonly selectedEndTime = signal<string>('');

  bookingForm!: FormGroup;
  reviewForm!: FormGroup;
  readonly isSubmittingReview = signal<boolean>(false);
  readonly Review = signal<providerReview[]>([]);
  readonly selectedVisitReasons = signal<string[]>([]);
  readonly showCustomVisit = signal<boolean>(false);
  readonly customVisitText = signal<string>('');
  readonly selectedHappyAbout = signal<string[]>([]);
  readonly showCustomHappyAbout = signal<boolean>(false);
  readonly customHappyAboutText = signal<string>('');

  readonly bookingSuccess = signal<boolean>(false);
  readonly bookingMessage = signal<string>('');

  readonly bookingConfirmationDetails = signal<{
    doctorName: string;
    doctorSpecialty: string;
    doctorPhoto: string;
    clinicName: string;
    clinicAddress: string;
    day: string;
    date?: string;
    time: string;
    amount: number;
    bookingRefId: string;
    patientName: string;
  } | null>(null);

  readonly selectedAssociatedDoctor = signal<any | null>(null);

  readonly activeSection = signal<string>('info');
  readonly selectedCity = signal<string>('');

  readonly breadcrumbListingRoute = computed(() =>
    this.isClinic() ? '/clinics' : '/doctors'
  );

  readonly breadcrumbCity = computed(() => {
    const detail = this.doctorDetail();
    const clinic = this.clinicRawDetail();
    return (
      this.selectedCity() ||
      detail?.city ||
      clinic?.city ||
      detail?.stateName ||
      clinic?.stateName ||
      detail?.state ||
      clinic?.state ||
      ''
    ).trim();
  });

  readonly breadcrumbSpecialization = computed(() =>
    (this.doctorDetail()?.specialization || '').trim()
  );

  readonly breadcrumbSpecializationRoute = computed<string[]>(() => {
    const base = this.breadcrumbListingRoute();
    const spec = this.breadcrumbSpecialization();
    if (!spec) {
      return [base];
    }
    const primarySpec = spec.split(',')[0].trim();
    const slug = primarySpec
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    return slug ? [base, slug] : [base];
  });

  readonly breadcrumbLocation = computed(() => {
    const detail = this.doctorDetail();
    const clinic = this.clinicRawDetail();
    const branches = this.preservedClinicBranches();
    const selectedBranchId = this.selectedBranchId();
    const activeBranch = selectedBranchId
      ? branches.find(b => this.getBranchId(b) === selectedBranchId)
      : null;

    const explicitLocality = (
      activeBranch?.branchName ||
      detail?.locality ||
      detail?.area ||
      clinic?.locality ||
      clinic?.area ||
      ''
    ).trim();
    if (explicitLocality && explicitLocality.toLowerCase() !== (detail?.fullName || '').trim().toLowerCase()) {
      return explicitLocality;
    }

    if (!this.isClinic()) {
      const clinicName = (detail?.clinicName || '').trim();
      if (clinicName) {
        return clinicName;
      }
    }

    return '';
  });

  readonly breadcrumbLocationClinicId = computed(() => {
    if (this.isClinic()) {
      return null;
    }
    const detail = this.doctorDetail();
    const hasClinicSegment =
      !detail?.locality &&
      !detail?.area &&
      Boolean((detail?.clinicName || '').trim()) &&
      Number(detail?.clinicId || 0) > 0;
    return hasClinicSegment ? Number(detail?.clinicId) : null;
  });
  readonly providerPhone = computed<string>(() => {
    const clinicPhone = this.clinicRawDetail()?.phone;
    const doc: any = this.doctorDetail();
    return String(clinicPhone || doc?.phone || doc?.mobileNumber || '').trim();
  });

  readonly navTabs = computed(() => {
    const list = [
      { id: 'info', label: 'Info' },
      { id: 'stories', label: 'Stories' },
    ];
    if (this.isClinic() && this.associatedDoctors().length > 0) {
      list.push({ id: 'doctors', label: 'Associated Doctors' });
    }
    if ((this.doctorDetail()?.services?.length ?? 0) > 0) {
      list.push({ id: 'treatments', label: 'Services' });
    }
    if (this.clinicPhotos().length > 0) {
      list.push({ id: 'photos', label: 'Photos & Videos' });
    }
    if (this.isClinic() && this.clinicBranches().length > 0) {
      list.push({ id: 'branches', label: 'Branches' });
    }
    return list;
  });

  async ngOnInit(): Promise<void> {
    this.GetDate();
    const id = this.route.snapshot.paramMap.get('id');
    const parsedId = id ? (ExploreService.extractIdFromSlug(id) ?? Number(id)) : 0;
    this.practitionerId = Number.isFinite(parsedId) && parsedId > 0 ? parsedId : 0;

    const isClinicRoute =
      this.route.snapshot.data['isClinic'] === true ||
      this.router.url.includes('clinic') ||
      (this.route.snapshot.paramMap.get('id')?.startsWith('clinic') ?? false);
    this.isClinic.set(isClinicRoute);
    const branchParam = this.route.snapshot.queryParamMap.get('branchId');
    this.selectedBranchId.set(branchParam !== null && branchParam !== '' && !isNaN(Number(branchParam)) ? Number(branchParam) : null);
    this.initForms();

    this.createReviewForm();
    this.updateProfileSeo();

    // Fetch initial backend data in parallel and hold SSR stability until resolved
    await this.pendingTasks.run(async () => {
      await Promise.all([
        this.GetDoctorById(),
        this.GetAllReview(),
        this.loadAvailability()
      ]);
      this.autoSelectAvailableDay();
      this.updateProfileSeo();
    });

    if (isPlatformBrowser(this.platformId)) {
      setTimeout(() => {
        this.daySwiper?.update();
      }, 50);
    }

    if (typeof window !== 'undefined') {
      this.updateActiveSectionFromScroll();
    }

    // Handle branch query changes and confirmed booking redirects
    this.route.queryParams
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(params => {
        const rawBranch = params['branchId'];
        const nextBranchId = rawBranch !== undefined && rawBranch !== null && rawBranch !== '' && !isNaN(Number(rawBranch))
          ? Number(rawBranch)
          : null;
        if (this.isClinic() && nextBranchId !== this.selectedBranchId()) {
          this.selectedBranchId.set(nextBranchId);
          this.GetDoctorById();
          this.reloadAvailabilityAndRefreshSlots();
        }

        if (params['bookingConfirmed'] === 'true') {
          const pending = this.bookingService.getPendingSlot();

          if (pending && this.isLoggedIn) {
            const dayObj = {
              date: pending.selectedDate || new Date(),
              label: pending.selectedDay || 'Selected Day',
              fullDateStr: typeof pending.selectedDate === 'string' ? pending.selectedDate : ''
            };
            this.confirmAppointmentDirectly(
              dayObj,
              pending,
              pending.bookingId,
              pending.startTime,
              pending.endTime
            );
          }

          const remainingBranchId = this.isClinic() ? this.selectedBranchId() : null;
          this.router.navigate([], {
            relativeTo: this.route,
            queryParams: remainingBranchId && remainingBranchId > 0 ? { branchId: remainingBranchId } : {},
            replaceUrl: true
          });
        }
      });
  }

  ngAfterViewInit(): void {
    if (isPlatformBrowser(this.platformId)) {
      import('@fancyapps/ui').then(({ Fancybox }) => {
        Fancybox.bind(this.elRef.nativeElement, '[data-fancybox="clinic-gallery"]');
      });
      this.initDaySwiper();
      this.initAssociatedDoctorsSwiper();
      setTimeout(() => {
        if (!this.daySwiper) {
          this.initDaySwiper();
        } else {
          this.daySwiper.update();
        }
        if (this.isClinic() && this.associatedDoctors().length > 0) {
          if (!this.associatedDoctorsSwiper) {
            this.initAssociatedDoctorsSwiper();
          } else {
            this.associatedDoctorsSwiper.update();
          }
        }
      }, 80);
      setTimeout(() => {
        this.daySwiper?.update();
        this.associatedDoctorsSwiper?.update();
      }, 300);
    }
  }

  @HostListener('window:scroll', [])
  onWindowScroll(): void {
    if (typeof window === 'undefined') return;
    if (this.scrollRafId !== null) return;
    this.scrollRafId = window.requestAnimationFrame(() => {
      this.updateActiveSectionFromScroll();
      this.scrollRafId = null;
    });
  }


  ngOnDestroy(): void {
    if (this.daySwiper) {
      this.daySwiper.destroy(true, true);
    }
    if (this.associatedSwiperTimer) {
      clearTimeout(this.associatedSwiperTimer);
      this.associatedSwiperTimer = null;
    }
    this.destroyAssociatedDoctorsSwiper();
    if (typeof window !== 'undefined' && this.scrollRafId !== null) {
      window.cancelAnimationFrame(this.scrollRafId);
      this.scrollRafId = null;
    }
    if (isPlatformBrowser(this.platformId)) {
      import('@fancyapps/ui').then(({ Fancybox }) => {
        Fancybox.unbind(this.elRef.nativeElement);
        Fancybox.close();
      });
    }
  }

  private readonly syncAssociatedDoctorsSwiper = effect(() => {
    const showSlider = this.isClinic() && this.associatedDoctors().length > 0;
    if (!isPlatformBrowser(this.platformId)) return;

    if (this.associatedSwiperTimer) {
      clearTimeout(this.associatedSwiperTimer);
      this.associatedSwiperTimer = null;
    }

    if (!showSlider) {
      this.destroyAssociatedDoctorsSwiper();
      return;
    }

    this.associatedSwiperTimer = setTimeout(() => {
      this.associatedSwiperTimer = null;
      this.initAssociatedDoctorsSwiper();
    }, 0);
  });

  private destroyAssociatedDoctorsSwiper(): void {
    if (this.associatedDoctorsSwiper) {
      this.associatedDoctorsSwiper.destroy(true, true);
      this.associatedDoctorsSwiper = undefined;
    }
  }

  private initAssociatedDoctorsSwiper(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const root = this.elRef.nativeElement;
    const container = (this.associatedDoctorsSwiperRef?.nativeElement || root.querySelector('.associated-doctors-slider')) as HTMLElement;
    const prevBtn = (this.associatedPrevBtn?.nativeElement || root.querySelector('.associated-slider-prev')) as HTMLElement;
    const nextBtn = (this.associatedNextBtn?.nativeElement || root.querySelector('.associated-slider-next')) as HTMLElement;

    if (!container) return;

    this.destroyAssociatedDoctorsSwiper();

    this.associatedDoctorsSwiper = new Swiper(container, {
      modules: [Navigation],
      slidesPerView: 1,
      spaceBetween: 16,
      centerInsufficientSlides: true,
      watchOverflow: true,
      observer: true,
      observeParents: true,
      resizeObserver: true,
      updateOnWindowResize: true,
      navigation: {
        prevEl: prevBtn,
        nextEl: nextBtn,
      },
      breakpoints: {
        0: {
          slidesPerView: 1,
          spaceBetween: 12,
          centerInsufficientSlides: true,
        },
        640: {
          slidesPerView: 2,
          spaceBetween: 16,
          centerInsufficientSlides: true,
        },
      },
    });

    requestAnimationFrame(() => {
      this.associatedDoctorsSwiper?.update();
    });
  }

  private initDaySwiper(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const root = this.elRef.nativeElement;
    const container = (this.daySwiperRef?.nativeElement || root.querySelector('.day-tabs-slider')) as HTMLElement;
    const prevBtn = (this.dayPrevBtn?.nativeElement || root.querySelector('.day-nav-arrow-prev')) as HTMLElement;
    const nextBtn = (this.dayNextBtn?.nativeElement || root.querySelector('.day-nav-arrow-next')) as HTMLElement;

    if (!container) return;

    if (this.daySwiper) {
      this.daySwiper.destroy(true, true);
      this.daySwiper = undefined;
    }

    this.daySwiper = new Swiper(container, {
      modules: [Navigation],
      slidesPerView: 4,
      slidesPerGroup: 2,
      spaceBetween: 8,
      watchOverflow: true,
      observer: true,
      observeParents: true,
      resizeObserver: true,
      updateOnWindowResize: true,
      navigation: {
        prevEl: prevBtn,
        nextEl: nextBtn,
      },
    });

    requestAnimationFrame(() => {
      this.daySwiper?.update();
    });
  }



  // Associated Doctors list when in Clinic mode
  readonly associatedDoctors = signal<any[]>([]);

  // Clinic gallery images
  readonly clinicPhotos = signal<{ url: string; caption: string }[]>([]);

  // Predefined Visit Reasons for Review
  readonly predefinedVisitReasons = [
    'Knee Pain',
    'Back Pain',
    'Neck & Shoulder Pain',
    'Sports Injury',
    'Post-Op Rehab',
    'Frozen Shoulder',
    'Sciatica',
    'Arthritis',
    'Posture Correction'
  ];

  // Predefined "Happy About" items for Review
  readonly predefinedHappyAbout = [
    'Doctor Friendliness',
    'Explanation of Health Issue',
    'Detailed Consultation',
    'Treatment Satisfaction',
    'Value for Money',
    'Wait Time',
    'Clinic Hygiene & Ambience'
  ];


  getBranchId(branch: any): number {
    return Number(branch?.branchId ?? branch?.clinicBranchId ?? branch?.id ?? 0);
  }

  getBranchImage(branch: any): string {
    return (
      branch?.bannerImageUrl ||
      branch?.bannerImage ||
      branch?.logoUrl ||
      branch?.logo ||
      branch?.clinicGallery?.[0]?.imageUrl ||
      this.clinicBannerUrl() ||
      this.doctorDetail()?.profileImage ||
      ''
    );
  }

  private async reloadAvailabilityAndRefreshSlots(): Promise<void> {
    await this.loadAvailability();
    const days = this.dayList();
    if (days.length > 0) {
      const idx = Math.min(Math.max(this.selectedDayIndex(), 0), days.length - 1);
      this.onDayClick(days[idx], idx);
    }
  }

  selectBranch(branch: any, index?: number): void {
    if (!branch) {
      this.selectedBranchId.set(null);
      this.selectedBranchIndex.set(null);
      this.router.navigate([], {
        relativeTo: this.route,
        queryParams: { branchId: null },
        queryParamsHandling: 'merge',
      });
      this.GetDoctorById();
      this.reloadAvailabilityAndRefreshSlots();
      return;
    }

    const clinicId = Number(branch?.clinicId || this.practitionerId || this.clinicRawDetail()?.id || 0);
    if (clinicId > 0) {
      this.practitionerId = clinicId;
    }
    const branchId = this.getBranchId(branch);
    this.selectedBranchId.set(branchId);
    this.selectedBranchIndex.set(index ?? null);

    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { branchId },
      queryParamsHandling: 'merge',
    });
    this.GetDoctorById();
    this.reloadAvailabilityAndRefreshSlots();
  }

  /** API 1: Fetch Doctor or Clinic Profile Details */
  async GetDoctorById(): Promise<void> {
    const loadPromise = this.fetchDoctorOrClinicDetails().finally(() => {
      if (this.inFlightDoctorLoad === loadPromise) {
        this.inFlightDoctorLoad = null;
      }
    });
    this.inFlightDoctorLoad = loadPromise;
    await loadPromise;
  }

  private async ensureDoctorDetailLoaded(): Promise<PractitionerDetailedData | null> {
    if (this.doctorDetail()) {
      return this.doctorDetail();
    }
    if (this.inFlightDoctorLoad) {
      await this.inFlightDoctorLoad;
      if (this.doctorDetail()) {
        return this.doctorDetail();
      }
    }
    const targetId = this.practitionerId || this.clinicRawDetail()?.id || 0;
    if (targetId > 0) {
      await this.GetDoctorById();
    }
    return this.doctorDetail();
  }

  private resolveFeeValue(...candidates: unknown[]): number {
    for (const raw of candidates) {
      if (raw !== null && raw !== undefined && raw !== '') {
        const parsed = Number(raw);
        if (Number.isFinite(parsed) && parsed >= 0) {
          return parsed;
        }
      }
    }
    return 0;
  }

  private async fetchDoctorOrClinicDetails(): Promise<void> {
    const userId = Number(this.authService.getuserid() || 0);
    if (this.isClinic()) {
      const clinicId = Number(this.practitionerId || this.clinicRawDetail()?.id || 0);
      const branchId = this.selectedBranchId();
      const branchQuery = branchId !== null ? `&branchId=${branchId}` : '';
      const endpoint = `${ApiEndPoints.GetClinicById}?clinicId=${clinicId}&userId=${userId}${branchQuery}`;
      const res = await this.apiService.Get<any>(endpoint, { showLoader: true });
      const c = res?.data ?? null;
      this.clinicRawDetail.set(c);
      if (Array.isArray(c?.branches) && c.branches.length > 0 && (branchId === null || this.preservedClinicBranches().length === 0)) {
        this.preservedClinicBranches.set(c.branches);
      }

      if (c) {
        this.selectedCity.set((c.city || c.stateName || c.state || '').trim());

        const specNames: string[] = [];
        const rawSpecs = Array.isArray(c.specializations) && c.specializations.length > 0
          ? c.specializations
          : (Array.isArray(c.specialities) ? c.specialities : []);
        for (const s of rawSpecs) {
          const label = typeof s === 'string' ? s : (s?.specializationName || s?.name || '');
          if (label) specNames.push(label);
        }
        const specializationLabel = specNames.join(', ') || c.specialization ;

        const fullAddress = [c.address, c.city, c.stateName || c.state, c.pincode]
          .filter((part: any) => Boolean(part && String(part).trim()))
          .join(', ');

        const metaLines: any[] = [];
        if (fullAddress) metaLines.push({ qualificationName: fullAddress });
        if (c.phone) metaLines.push({ qualificationName: `Phone: ${c.phone}` });
        if (c.email) metaLines.push({ qualificationName: `Email: ${c.email}` });
        if (c.establishedYear) metaLines.push({ qualificationName: `Est. ${c.establishedYear}` });
        if (Array.isArray(c.languages) && c.languages.length > 0) {
          const langs = c.languages.map((l: any) => l?.languageName || l?.name).filter(Boolean).join(', ');
          if (langs) metaLines.push({ qualificationName: `Languages: ${langs}` });
        }

        const uniqueServices: any[] = [];
        const seenServiceKeys = new Set<string>();
        for (const svc of (Array.isArray(c.services) ? c.services : [])) {
          const key = svc?.serviceId
            ? `sid:${svc.serviceId}`
            : (svc?.serviceName ? `name:${String(svc.serviceName).toLowerCase()}` : `row:${svc?.id}`);
          if (!seenServiceKeys.has(key)) {
            seenServiceKeys.add(key);
            uniqueServices.push(svc);
          }
        }

        const gallery: { url: string; caption: string }[] = (Array.isArray(c.clinicGallery) ? c.clinicGallery : [])
          .filter((g: any) => Boolean(g?.imageUrl))
          .map((g: any, idx: number) => ({
            url: g.imageUrl,
            caption: `${c.clinicName || 'Clinic'} Photo ${idx + 1}`
          }));
        if (c.bannerImageUrl && !gallery.some(p => p.url === c.bannerImageUrl)) {
          gallery.push({
            url: c.bannerImageUrl,
            caption: `${c.clinicName || 'Clinic'} Banner`
          });
        }
        this.clinicPhotos.set(gallery);

        const practitioners = Array.isArray(c.practitioners) ? c.practitioners : [];
        this.associatedDoctors.set(
          practitioners.map((p: any) => ({
            id: String(p.practitionerId ?? p.id ?? ''),
            name: p.fullName || '',
            degree: p.qualification || p.degree || '',
            specialist: p.specialization || '',
            experienceYears: Number(p.experienceYears ?? 0),
            ratingPercent: Number(p.avgRating ?? 0),
            patientStoriesCount: Number(p.totalReviews ?? 0),
            availableText: 'Available',
            consultationFee: Number(p.consultationFee ?? c.consultancyFees ?? 0),
            photo: p.profileImage || '',
            gender: 'all',
            prime: Boolean(p.isVerified),
            isVerified: Boolean(p.isVerified),
            specialties: p.specialization ? [p.specialization] : [],
          }))
        );

        const activeBranch = branchId
          ? this.clinicBranches().find((b: any) => this.getBranchId(b) === branchId)
          : null;
        const resolvedClinicFee = this.resolveFeeValue(
          c.consultancyFees,
          c.consultationFee,
          c.consultancyFee,
          c.defaultConsultationFee,
          activeBranch?.defaultConsultationFee,
          activeBranch?.consultancyFees,
          activeBranch?.consultationFee
        );

        const mappedClinic: any = {
          ...c,
          id: c.id,
          practitionerId: c.id,
          clinicId: c.id,
          fullName: c.clinicName || '',
          profileImage: c.logoUrl || c.logo || c.bannerImageUrl || c.bannerImage || null,
          specializationId: c.specializationId ?? 0,
          specialization: specializationLabel,
          experienceYears: c.establishedYear ? Math.max(0, new Date().getFullYear() - Number(c.establishedYear)) : 0,
          savedPractitioner: Boolean(c.savedClinic),
          about: c.description || '',
          consultationFee: resolvedClinicFee,
          avgRating: Number(c.avgRating ?? 0),
          totalReviews: Number(c.totalReviews ?? 0),
          isVerified: Boolean(c.isApproved),
          isActive: c.isActive !== false,
          clinicName: c.clinicName || null,
          clinicAddress: fullAddress,
          services: uniqueServices,
          languages: Array.isArray(c.languages) ? c.languages : [],
          qualifications: metaLines,
        };

        this.doctorDetail.set(mappedClinic);
        this.isSaved.set(Boolean(c.savedClinic));
        if (this.bookingForm) {
          this.bookingForm.patchValue({
            practitionerId: this.practitionerId || c.id || 0,
            doctorName: mappedClinic.fullName,
            consultationFee: mappedClinic.consultationFee
          });
        }
      } else {
        this.doctorDetail.set(null);
        this.selectedCity.set('');
        this.associatedDoctors.set([]);
        this.clinicPhotos.set([]);
      }
      return;
    }

    const endpoint = `${ApiEndPoints.GetPractitionerById}?PractitionerId=${this.practitionerId}&UserId=${userId}`;
    const res = await this.apiService.Get<PractitionerDetailedData>(endpoint, { showLoader: true });
    this.associatedDoctors.set([]);
    if (res?.data) {
      const d: any = res.data;
      const resolvedPractitionerFee = this.resolveFeeValue(
        d.consultationFee,
        d.consultancyFees,
        d.consultancyFee
      );
      const normalizedDetail: PractitionerDetailedData = {
        ...res.data,
        consultationFee: resolvedPractitionerFee,
      };
      this.doctorDetail.set(normalizedDetail);
      const gallerySource = Array.isArray(d.clinicGallery)
        ? d.clinicGallery
        : (Array.isArray(d.gallery) ? d.gallery : []);
      this.clinicPhotos.set(
        gallerySource
          .filter((g: any) => Boolean(g?.imageUrl || g?.url))
          .map((g: any, idx: number) => ({
            url: g.imageUrl || g.url,
            caption: g.caption || `${d.fullName || 'Practitioner'} Photo ${idx + 1}`
          }))
      );
      const practitionerCity = (
        res.data.city ||
        res.data.stateName ||
        res.data.state ||
        ''
      ).trim();
      this.selectedCity.set(practitionerCity);
      const isSaved = Boolean(res.data.savedPractitioner || (res.data as any).savedDoctor);
      this.isSaved.set(isSaved);
      if (this.bookingForm) {
        this.bookingForm.patchValue({
          practitionerId: this.practitionerId || res.data.practitionerId || 0,
          doctorName: res.data.fullName || '',
          consultationFee: resolvedPractitionerFee
        });
      }
    } else {
      this.doctorDetail.set(null);
      this.clinicPhotos.set([]);
      this.selectedCity.set('');
    }
  }

  private updateProfileSeo(): void {
    const siteUrl = this.seoService.siteUrl;
    const clinicMode = this.isClinic();
    const doc = this.doctorDetail() as any;
    const idPart = this.practitionerId > 0 ? `/${this.practitionerId}` : '';
    const canonicalPath = clinicMode ? `/clinic-detail${idPart}` : `/doctor-detail${idPart}`;

    if (!doc?.fullName) {
      this.seoService.updateSeo({
        title: clinicMode
          ? 'Physiotherapy Clinic Profile & Booking | PhysiosMate'
          : 'Physiotherapist Profile & Appointment Booking | PhysiosMate',
        description: clinicMode
          ? 'View physiotherapy clinic details, specialist team, services, and available appointment slots on PhysiosMate.'
          : 'View physiotherapist qualifications, patient reviews, experience, and book an appointment online on PhysiosMate.',
        canonicalPath,
        type: clinicMode ? 'website' : 'profile',
      });
      return;
    }

    const name: string = doc.fullName;
    const rawCity = (doc.city || doc.stateName || doc.state || '').trim();
    const citySuffix = rawCity ? ` in ${rawCity}` : '';
    const spec = (doc.specialization || 'Physiotherapist').trim();
    const aboutText = (doc.about || '').trim();
    const fallbackDescription = clinicMode
      ? `${name}${doc.clinicAddress ? ' at ' + doc.clinicAddress : ''}. View physiotherapy services, verified reviews, and book clinic visits on PhysiosMate.`
      : `Book an appointment with ${name} (${spec})${doc.experienceYears ? `, ${doc.experienceYears} years experience` : ''}${citySuffix}. Read verified patient reviews on PhysiosMate.`;
    const rawDescription = aboutText.length >= 40 ? aboutText : fallbackDescription;
    const description = rawDescription.length > 160 ? `${rawDescription.slice(0, 157)}...` : rawDescription;
    const image = clinicMode ? (this.clinicBannerUrl() || doc.profileImage) : doc.profileImage;
    const ratingValue = Number(doc.avgRating ?? 0);
    const reviewCount = Number(doc.totalReviews ?? 0);

    const profileSchema: Record<string, unknown> = {
      '@context': 'https://schema.org',
      '@type': clinicMode ? 'MedicalClinic' : 'Physician',
      name,
      description,
      url: `${siteUrl}${canonicalPath}`,
      image: this.seoService.resolveImageUrl(image),
    };

    if (clinicMode) {
      if (doc.clinicAddress) {
        profileSchema['address'] = doc.clinicAddress;
      }
      if (doc.phone) {
        profileSchema['telephone'] = doc.phone;
      }
    } else {
      profileSchema['medicalSpecialty'] = spec;
      if (doc.clinicName) {
        profileSchema['worksFor'] = { '@type': 'MedicalClinic', name: doc.clinicName };
      }
    }

    if (reviewCount > 0 && ratingValue > 0) {
      profileSchema['aggregateRating'] = {
        '@type': 'AggregateRating',
        ratingValue,
        reviewCount,
      };
    }

    this.seoService.updateSeo({
      title: clinicMode
        ? `${name} — Physiotherapy Clinic${citySuffix} | PhysiosMate`
        : `${name} — ${spec}${citySuffix} | PhysiosMate`,
      description,
      canonicalPath,
      type: clinicMode ? 'website' : 'profile',
      keywords: `${name}, ${spec}, physiotherapy${rawCity ? ', ' + rawCity : ''}, book appointment, PhysiosMate`,
      image,
      jsonLd: [
        profileSchema,
        {
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Home', item: `${siteUrl}/` },
            {
              '@type': 'ListItem',
              position: 2,
              name: clinicMode ? 'Clinics' : 'Physiotherapists',
              item: `${siteUrl}${clinicMode ? '/clinics' : '/doctors'}`,
            },
            { '@type': 'ListItem', position: 3, name, item: `${siteUrl}${canonicalPath}` },
          ],
        },
      ],
    });
  }

  /** Bookmark / Save Doctor toggle */
  async toggleSaveDoctor(): Promise<void> {
    if (!this.isLoggedIn) {
      this.showError('Please log in to save to your bookmarks.');
      return;
    }

    if (this.isSavingDoctor()) return;

    const userId = Number(this.authService.getuserid() || 0);
    if (!userId) {
      this.showError('User session expired. Please log in again.');
      return;
    }

    const doc = this.doctorDetail();
    const id = Number(this.practitionerId || doc?.practitionerId || doc?.id || 0);
    if (!id) {
      this.showError('Doctor details not loaded.');
      return;
    }

    this.isSavingDoctor.set(true);

    try {
      if (this.isClinic()) {
        if (this.isSaved()) {
          const res = await this.apiService.Get<boolean>(
            `${ApiEndPoints.RemoveSavedClinic}?userId=${userId}&clinicId=${id}`
          );
          if (res?.isSuccess) {
            this.isSaved.set(false);
            if (this.doctorDetail()) {
              this.doctorDetail.update(d => d ? ({ ...d, savedClinic: false } as any) : null);
            }
            this.showSuccess('Clinic removed from bookmarks.');
          } else {
            this.showError(res?.message || 'Failed to remove saved clinic.');
          }
        } else {
          const res = await this.apiService.Post<boolean>(ApiEndPoints.SaveClinic, {
            userId,
            clinicId: id
          }, { showLoader: true });
          if (res?.isSuccess) {
            this.isSaved.set(true);
            if (this.doctorDetail()) {
              this.doctorDetail.update(d => d ? ({ ...d, savedClinic: true } as any) : null);
            }
            this.showSuccess('Clinic saved to bookmarks.');
          } else {
            this.showError(res?.message || 'Failed to save clinic.');
          }
        }
      } else {
        if (this.isSaved()) {
          const res = await this.apiService.Get<boolean>(
            `${ApiEndPoints.RemoveSavedPractitioner}?practitionerId=${id}`
          );
          if (res?.isSuccess) {
            this.isSaved.set(false);
            if (this.doctorDetail()) {
              this.doctorDetail.update(d => d ? { ...d, savedPractitioner: false } : null);
            }
            this.showSuccess('Doctor removed from bookmarks.');
          } else {
            this.showError(res?.message || 'Failed to remove saved doctor.');
          }
        } else {
          const res = await this.apiService.Post<boolean>(ApiEndPoints.SavePractitioner, {
            userId,
            practitionerId: id
          }, { showLoader: true });
          if (res?.isSuccess) {
            this.isSaved.set(true);
            if (this.doctorDetail()) {
              this.doctorDetail.update(d => d ? { ...d, savedPractitioner: true } : null);
            }
            this.showSuccess('Doctor saved to bookmarks.');
          } else {
            this.showError(res?.message || 'Failed to save doctor.');
          }
        }
      }
    } catch (e: any) {
      console.error('Error toggling save status', e);
      this.showError('An error occurred. Please try again.');
    } finally {
      this.isSavingDoctor.set(false);
    }
  }

  /** API 2: Fetch Doctor or Clinic Availability Slots (Weekly / By Date) */
  async loadAvailability(): Promise<void> {
    this.isLoadingAvailability.set(true);
    try {
      let queryParam = '';

      if (this.isClinic()) {
        const clinicId = Number(
          this.practitionerId || this.clinicRawDetail()?.id || 0
        );

        const branchId = this.selectedBranchId();

        if (branchId !== null && branchId > 0) {
          queryParam = `clinicId=${clinicId}&branchId=${branchId}`;
        } else {
          queryParam = `clinicId=${clinicId}`;
        }

      } else {
        queryParam = `practitionerId=${this.practitionerId}`;
      }

      const res = await this.apiService.Get<any>(`${ApiEndPoints.GetAvailability}?${queryParam}`);
      if (res && res.isSuccess) {
        const slotsData = Array.isArray(res.data)
          ? res.data
          : (Array.isArray(res.data?.slots) ? res.data.slots : []);
        this.availabilitySlots.set(slotsData);
      } else {
        this.availabilitySlots.set([]);
      }
    } catch (e) {
      console.error('Error loading availability', e);
      this.availabilitySlots.set([]);
    } finally {
      this.isLoadingAvailability.set(false);
    }
  }

  GetDate(): void {
    const today = new Date();
    const days: CarouselDay[] = [];
    for (let i = 0; i < 8; i++) {
      const date = new Date(today);
      date.setDate(today.getDate() + i);
      const dayNum = date.getDate();
      const monthName = date.toLocaleString('en-US', { month: 'short' });
      const dayOfWeek = date.getDay(); // 0 = Sun, 1 = Mon, ...
      const dayName = date.toLocaleString('en-US', { weekday: 'short' });
      days.push({
        date,
        label: dayName,
        dateStr: `${dayNum} ${monthName}`,
        fullDateStr: date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
        dayOfWeek,
        hasSlots: false,
        slotCount: 0,
        availableSlots: []
      });
    }
    this.dayList.set(days);
  }

  onDayClick(day: CarouselDay, index: number): void {
    this.selectedDayIndex.set(index);
    this.selectedDay.set(day);
    this.selectedSlotTime.set('');
    this.selectedStartTime.set('');
    this.selectedEndTime.set('');

    const resolvedDate: Date = (day.date instanceof Date && !isNaN(day.date.getTime()))
      ? day.date
      : (typeof day.date === 'string' && day.date ? new Date(day.date) : new Date());
    const formattedDate = DateHelper.formatLocalDate(resolvedDate);

    if (this.bookingForm) {
      this.bookingForm.patchValue({
        consultancydate: formattedDate,
        appointmentDate: formattedDate,
        slotDate: formattedDate,
        slotTime: '',
        startTime: '',
        endTime: '',
        starttime: '',
        endtime: '',
        slotId: null // dayReset
      });
    }

    const availability = this.availabilitySlots().find(
      x => x.dayOfWeek === day.dayOfWeek
    );
    const slots = availability?.slots ?? [];
    this.selectedSlots.set(slots.filter(s => s.isActive !== false));
  }
  async GetAllReview(): Promise<void> {
    const res = await this.apiService.Post<providerReview[]>(ApiEndPoints.GetAllReviews, {
      PractitionerId: this.practitionerId
    });
    const reviews = res.isSuccess ? (res.data ?? []) : [];
    this.Review.set(reviews);
    this.autoSelectPatientReview(reviews);
  }



  async AddReview(): Promise<void> {
    if (!this.isLoggedIn) {
      this.showError('Please log in to submit a review.');
      return;
    }
    if (this.reviewForm.invalid) {
      this.reviewForm.markAllAsTouched();
      this.showError('Please fill rating and review before submitting.');
      return;
    }
    this.isSubmittingReview.set(true);
    try {
      const formVal = this.reviewForm.value;
      const payload = {
        rating: formVal.rating,
        review: formVal.review,
        practitionerId: this.practitionerId,
        review1: formVal.review,
        isRecommended: !!formVal.isRecommended,
        visitedFor: formVal.visitedFor?.trim() || null,
        happyAbout: formVal.happyAbout?.trim() || null
      };
      const res = await this.apiService.Post<boolean>(ApiEndPoints.AddReview, payload, { showLoader: true });
      if (res.isSuccess) {
        this.showSuccess(res.message || 'Review submitted successfully!');
        this.createReviewForm();

        await this.GetAllReview();
      } else {
        this.showError(res.message || 'Failed to submit review.');
      }
    } finally {
      this.isSubmittingReview.set(false);
    }
  }

  async BookConsultancyApi(payload: any): Promise<any> {
    return await this.apiService.Post<any>(ApiEndPoints.BookConsultancy, payload, { showLoader: true });
  }



  autoSelectAvailableDay(): void {
    const days = this.dayList();
    if (days.length > 0) {
      this.onDayClick(days[0], 0);
    }
  }

  selectDay(index: number): void {
    this.selectedDayIndex.set(index);
    // const days = this.dayList();
    // const day = days[index];
    // if (day?.hasSlots && day.availableSlots.length > 0) {
    //   this.selectedSlotTime.set(day.availableSlots[0]);
    // }
  }

  selectSlot(slotOrStart: slots | string, end?: string): void {
    let sTime = '';
    let eTime = '';
    let slotId: number | null = null;
    let sTimeStr = '';

    if (slotOrStart && typeof slotOrStart === 'object' && 'startTime' in slotOrStart) {
      const s = slotOrStart as slots; // current
      /* start real */
      sTime = s.startTime || '';
      eTime = s.endTime || '';
      slotId = s.id || null;
      sTimeStr = s.startTime && s.endTime ? `${s.startTime}–${s.endTime}` : (s.startTime || '');
    } else if (typeof slotOrStart === 'string') {
      if (end) {
        sTime = slotOrStart;
        eTime = end;
        sTimeStr = `${slotOrStart}–${end}`;
      } else {
        sTimeStr = slotOrStart;
        const parts = slotOrStart.split(/[–\-]/).map(x => x.trim());
        if (parts.length >= 2) {
          sTime = parts[0];
          eTime = parts[1];
        } else {
          sTime = slotOrStart;
        }
      }
    }

    this.selectedStartTime.set(sTime);
    this.selectedEndTime.set(eTime);
    this.selectedSlotTime.set(sTimeStr);

    if (this.bookingForm) {
      this.bookingForm.patchValue({
        slotTime: sTimeStr,
        startTime: sTime,
        endTime: eTime,
        starttime: sTime,
        endtime: eTime,
        slotId: slotId
      });
    }
  }

  formatTime(timeStr: string): string {
    if (!timeStr) return '';
    const parts = timeStr.split(':');
    let hours = parseInt(parts[0], 10);
    const minutes = parts[1] || '00';
    if (isNaN(hours)) return timeStr;
    const ampm = hours >= 12 ? 'PM' : 'AM';
    hours = hours % 12 || 12;
    const hrsStr = hours < 10 ? `0${hours} ` : `${hours} `;
    return `${hrsStr}:${minutes} ${ampm} `;
  }

  private expandRange(startTime: string, endTime: string): string[] {
    const toMins = (t: string) => {
      const [h, m] = t.split(':').map(Number);
      return h * 60 + (m || 0);
    };
    const chips: string[] = [];
    let cur = toMins(startTime);
    const end = toMins(endTime);
    while (cur < end) {
      chips.push(this.formatMinutesToTime(cur));
      cur += 30;
    }
    return chips;
  }

  private formatMinutesToTime(totalMins: number): string {
    let hours = Math.floor(totalMins / 60);
    const minutes = String(totalMins % 60).padStart(2, '0');
    const ampm = hours >= 12 ? 'PM' : 'AM';
    hours = hours % 12 || 12;
    const hrsStr = hours < 10 ? `0${hours} ` : `${hours} `;
    return `${hrsStr}:${minutes} ${ampm} `;
  }

  // ─────────────────────────────────────────────────────────────────────────
  // 5.3 Review Form Helpers
  // ─────────────────────────────────────────────────────────────────────────
  initForms(): void {
    const doc = this.doctorDetail();
    this.bookingForm = this.fb.group({
      practitionerId: [this.practitionerId || doc?.practitionerId || 0, [Validators.required]],
      doctorName: [doc?.fullName || ''],
      visitType: [this.isClinic() ? 'Clinic' : 'Home'],
      bookingRefId: [''],
      consultancydate: ['', [Validators.required]],
      appointmentDate: [''],
      slotDate: [''],
      slotTime: ['', [Validators.required]],
      startTime: ['', [Validators.required]],
      endTime: ['', [Validators.required]],
      starttime: [''],
      endtime: [''],
      slotId: [null],
      consultationFee: [doc?.consultationFee ?? 0],
      mode: [this.isClinic() ? 'In-Clinic' : 'Home'],
      patientName: [''],
      homeVisitAddress: [''],
      address: ['']
    });
  }

  createReviewForm(): void {
    this.reviewForm = this.fb.group({
      rating: [0, [Validators.required, Validators.min(1), Validators.max(5)]],
      review: ['', [Validators.required, Validators.minLength(3)]],
      practitionerId: [this.practitionerId, [Validators.required]],
      visitedFor: [''],
      happyAbout: [''],
      isRecommended: [true],
    });
    this.selectedVisitReasons.set([]);
    this.showCustomVisit.set(false);
    this.customVisitText.set('');
    this.selectedHappyAbout.set([]);
    this.showCustomHappyAbout.set(false);
    this.customHappyAboutText.set('');
  }

  toggleVisitReason(reason: string): void {
    const current = this.selectedVisitReasons();
    const updated = current.includes(reason)
      ? current.filter(r => r !== reason)
      : [...current, reason];
    this.selectedVisitReasons.set(updated);
    this.syncReviewControl('visitedFor', updated, this.customVisitText());
    this.reviewForm.markAsDirty();
  }

  isVisitReasonSelected(reason: string): boolean {
    return this.selectedVisitReasons().includes(reason);
  }

  toggleCustomVisit(): void {
    const next = !this.showCustomVisit();
    this.showCustomVisit.set(next);
    if (!next) {
      this.customVisitText.set('');
      this.syncReviewControl('visitedFor', this.selectedVisitReasons(), '');
      this.reviewForm.markAsDirty();
    }
  }

  onCustomVisitChange(event: Event): void {
    const val = (event.target as HTMLInputElement).value;
    this.customVisitText.set(val);
    this.syncReviewControl('visitedFor', this.selectedVisitReasons(), val);
    this.reviewForm.markAsDirty();
  }

  toggleHappyAbout(option: string): void {
    const current = this.selectedHappyAbout();
    const updated = current.includes(option)
      ? current.filter(o => o !== option)
      : [...current, option];
    this.selectedHappyAbout.set(updated);
    this.syncReviewControl('happyAbout', updated, this.customHappyAboutText());
    this.reviewForm.markAsDirty();
  }

  isHappyAboutSelected(option: string): boolean {
    return this.selectedHappyAbout().includes(option);
  }

  toggleCustomHappyAbout(): void {
    const next = !this.showCustomHappyAbout();
    this.showCustomHappyAbout.set(next);
    if (!next) {
      this.customHappyAboutText.set('');
      this.syncReviewControl('happyAbout', this.selectedHappyAbout(), '');
      this.reviewForm.markAsDirty();
    }
  }

  onCustomHappyAboutChange(event: Event): void {
    const val = (event.target as HTMLInputElement).value;
    this.customHappyAboutText.set(val);
    this.syncReviewControl('happyAbout', this.selectedHappyAbout(), val);
    this.reviewForm.markAsDirty();
  }

  splitCommaList(raw?: string | null): string[] {
    if (!raw || typeof raw !== 'string') return [];
    const seen = new Set<string>();
    const items: string[] = [];
    for (const part of raw.split(',')) {
      const cleaned = part.trim();
      if (!cleaned) continue;
      const key = cleaned.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      items.push(cleaned);
    }
    return items;
  }

  formatCommaSeparated(raw?: string | null): string {
    return this.splitCommaList(raw).join(', ');
  }

  private parseCommaSelections(
    raw: string | null | undefined,
    predefined: readonly string[]
  ): { selected: string[]; customText: string } {
    const tokens = this.splitCommaList(raw);
    const selected: string[] = [];
    const custom: string[] = [];

    for (const token of tokens) {
      const lower = token.toLowerCase();
      const match = predefined.find(opt => opt.toLowerCase() === lower);
      if (match) {
        selected.push(match);
      } else {
        custom.push(token);
      }
    }

    return {
      selected,
      customText: custom.join(', '),
    };
  }

  private autoSelectPatientReview(reviews: providerReview[]): void {
    if (!isPlatformBrowser(this.platformId) || !reviews.length || this.reviewForm?.dirty) {
      return;
    }

    const currentUserId = Number(this.authService.getuserid() ?? this.currentUser?.id ?? 0);
    const currentPatientId = Number(this.authService.getPatientId() ?? this.currentUser?.patientId ?? 0);
    if (currentUserId <= 0 && currentPatientId <= 0) {
      return;
    }

    const myReview = reviews.find(r => {
      const revUserId = Number((r as any)?.userId ?? (r as any)?.UserId ?? 0);
      const revPatientId = Number((r as any)?.patientId ?? (r as any)?.PatientId ?? 0);
      return (
        (currentUserId > 0 && revUserId === currentUserId) ||
        (currentPatientId > 0 && revPatientId === currentPatientId)
      );
    });
    if (!myReview) return;

    const visitParsed = this.parseCommaSelections(myReview.visitedFor, this.predefinedVisitReasons);
    this.selectedVisitReasons.set(visitParsed.selected);
    this.customVisitText.set(visitParsed.customText);
    this.showCustomVisit.set(visitParsed.customText.length > 0);

    const happyParsed = this.parseCommaSelections(myReview.happyAbout, this.predefinedHappyAbout);
    this.selectedHappyAbout.set(happyParsed.selected);
    this.customHappyAboutText.set(happyParsed.customText);
    this.showCustomHappyAbout.set(happyParsed.customText.length > 0);

    this.reviewForm.patchValue({
      rating: Number(myReview.rating || 0),
      review: (myReview.review || myReview.review1 || '').trim(),
      isRecommended: myReview.isRecommended !== false,
    });
    this.syncReviewControl('visitedFor', visitParsed.selected, visitParsed.customText);
    this.syncReviewControl('happyAbout', happyParsed.selected, happyParsed.customText);
    this.reviewForm.markAsPristine();
  }

  private syncReviewControl(controlName: 'visitedFor' | 'happyAbout', selected: string[], custom: string): void {
    const items = this.splitCommaList([...selected, ...this.splitCommaList(custom)].join(', '));
    this.reviewForm.patchValue({ [controlName]: items.join(', ') });
  }

  selectDoctorForBooking(doc: any): void {
    this.selectedAssociatedDoctor.set(doc);
    this.scrollToSection('appointment-slots');
  }

  private buildBookingTarget(source?: (Partial<BookingState> & Record<string, any>) | null): {
    isClinic: boolean;
    practitionerId?: number;
    clinicId?: number;
    clinicBranchId?: number;
  } {
    const doc = this.doctorDetail() as any;
    const clinicMode = typeof source?.isClinic === 'boolean' ? source.isClinic : this.isClinic();

    if (clinicMode) {
      const clinicId = Number(
        source?.clinicId || this.clinicRawDetail()?.id || this.practitionerId || doc?.clinicId || 0
      );
      const rawBranchId = source?.clinicBranchId ?? this.selectedBranchId();
      const clinicBranchId = rawBranchId !== null && rawBranchId !== undefined && Number(rawBranchId) > 0
        ? Number(rawBranchId)
        : undefined;

      return {
        isClinic: true,
        ...(clinicId > 0 ? { clinicId } : {}),
        ...(clinicBranchId ? { clinicBranchId } : {}),
      };
    }

    const practitionerId = Number(
      source?.practitionerId || this.practitionerId || doc?.practitionerId || 0
    );
    return {
      isClinic: false,
      ...(practitionerId > 0 ? { practitionerId } : {}),
    };
  }

  async confirmAppointmentDirectly(day: any, slotTimeOrForm?: any, existingRef?: string, startTime?: string, endTime?: string): Promise<void> {
    await this.ensureDoctorDetailLoaded();
    const user = this.authService.getCurrentUser();
    const doc = this.doctorDetail() as any;
    const ref = existingRef || `PHY - ${Math.floor(100000 + Math.random() * 900000)} `;
    const dateDisplay = day.fullDateStr || (day.dateStr ? `${day.label} (${day.dateStr})` : day.label);

    // Resolve date to Date instance and YYYY-MM-DD date format
    const resolvedDate: Date = (day.date instanceof Date && !isNaN(day.date.getTime()))
      ? day.date
      : (typeof day.date === 'string' && day.date ? new Date(day.date) : new Date());
    const formattedDate = DateHelper.formatLocalDate(resolvedDate);

    const isFormObj = typeof slotTimeOrForm === 'object' && slotTimeOrForm !== null;
    const formValues = isFormObj ? slotTimeOrForm : (this.bookingForm ? this.bookingForm.value : {});
    const pendingSlot = isFormObj && 'selectedTime' in slotTimeOrForm ? slotTimeOrForm as BookingState : null;
    const slotTime = pendingSlot?.selectedTime
      || (isFormObj ? (formValues.slotTime || this.selectedSlotTime()) : (slotTimeOrForm || this.selectedSlotTime()));
    const startTimeVal = startTime || formValues.startTime || this.selectedStartTime() || (slotTime ? slotTime.split(/[–\-]/)[0]?.trim() : '');
    const endTimeVal = endTime || formValues.endTime || this.selectedEndTime() || (slotTime ? slotTime.split(/[–\-]/)[1]?.trim() : '');
    const target = this.buildBookingTarget(formValues);

    const targetProviderId = Number(target.clinicId ?? target.practitionerId ?? this.practitionerId ?? 0);
    const savedState = this.bookingService.bookingState();
    const matchingSaved =
      savedState && (!targetProviderId || Number(savedState.providerId) === targetProviderId)
        ? savedState
        : null;

    const doctorName = String(
      doc?.fullName ||
      pendingSlot?.providerName ||
      formValues?.doctorName ||
      matchingSaved?.providerName ||
      ''
    ).trim();

    const docFeeRaw =
      doc?.consultationFee ??
      doc?.consultancyFees ??
      doc?.consultancyFee ??
      doc?.defaultConsultationFee;
    const pendingFee =
      pendingSlot?.consultationFee !== undefined &&
      pendingSlot?.consultationFee !== null &&
      Number(pendingSlot.consultationFee) > 0
        ? Number(pendingSlot.consultationFee)
        : undefined;
    const formFee =
      formValues?.consultationFee !== undefined &&
      formValues?.consultationFee !== null &&
      Number(formValues.consultationFee) > 0
        ? Number(formValues.consultationFee)
        : undefined;
    const savedFee =
      matchingSaved?.consultationFee !== undefined &&
      matchingSaved?.consultationFee !== null &&
      Number(matchingSaved.consultationFee) > 0
        ? Number(matchingSaved.consultationFee)
        : undefined;
    const amount = this.resolveFeeValue(
      doc && (Number(docFeeRaw) > 0 || (!pendingFee && !formFee && !savedFee)) ? docFeeRaw : undefined,
      pendingFee,
      formFee,
      savedFee
    );

    // Send booking to backend API
    if (this.isLoggedIn) {
      try {
        const payload = {
          ...(target.isClinic
            ? {
                ...(target.clinicId ? { clinicId: target.clinicId } : {}),
                ...(target.clinicBranchId ? { clinicBranchId: target.clinicBranchId } : {}),
              }
            : {
                ...(target.practitionerId ? { practitionerId: target.practitionerId } : {}),
              }),
          doctorName,
          visitType: target.isClinic ? 'Clinic' : 'Home',
          bookingRefId: ref,
          consultancydate: formattedDate,
          appointmentDate: formattedDate,
          slotDate: formattedDate,
          slotTime,
          startTime: startTimeVal,
          endTime: endTimeVal,
          starttime: startTimeVal,
          endtime: endTimeVal,
          amount,
          mode: target.isClinic ? 'Clinic' : 'Home',
          patientName: user?.fullName || this.authService.getUserName() || 'Patient',
          homeVisitAddress: formValues.homeVisitAddress || formValues.address || null,
        };
        const res = await this.BookConsultancyApi(payload);
        if (!res?.isSuccess) {
          this.showError(res?.message || 'Unable to book consultation.');
          this.bookingService.clearPendingSlot();
          return;
        }
      } catch (err) {
        console.error('BookConsultancy API error:', err);
        this.showError('Unable to book consultation. Please try again.');
        this.bookingService.clearPendingSlot();
        return;
      }
    }

    this.bookingConfirmationDetails.set({
      doctorName,
      doctorSpecialty: doc?.specialization || pendingSlot?.providerSpecialty || matchingSaved?.providerSpecialty || '',
      doctorPhoto: doc?.profileImage || pendingSlot?.providerImage || matchingSaved?.providerImage || '',
      clinicName: doc?.clinicName || pendingSlot?.clinicName || matchingSaved?.clinicName || '',
      clinicAddress: doc?.clinicAddress || doc?.address || pendingSlot?.clinicAddress || matchingSaved?.clinicAddress || '',
      day: dateDisplay,
      date: formattedDate,
      time: slotTime,
      amount,
      bookingRefId: ref,
      patientName: user?.fullName || this.authService.getUserName() || 'Patient'
    });

    this.bookingMessage.set('Your consultation has been booked successfully.');
    this.bookingSuccess.set(true);
    this.bookingService.clearPendingSlot();
  }

  async bookConsultancy(): Promise<void> {
    if (!this.bookingForm) {
      this.initForms();
    }
    if (this.bookingForm.invalid) {
      this.bookingForm.markAllAsTouched();
      if (!this.bookingForm.get('consultancydate')?.value) {
        this.showError('Please select an appointment date.');
        return;
      }
      if (!this.bookingForm.get('slotTime')?.value) {
        this.showError('Please select a time slot.');
        return;
      }
      this.showError('Please complete all required booking details.');
      return;
    }
    await this.ensureDoctorDetailLoaded();
    const formVal = this.bookingForm.value;
    const day = this.selectedDay() || { date: new Date(), label: 'Today', dateStr: 'Today', fullDateStr: '' };
    const doc = this.doctorDetail() as any;
    const paramId = this.route.snapshot.paramMap.get('id') || '';
    const providerId = ExploreService.extractIdFromSlug(paramId) || paramId || this.practitionerId || 0;
    if (this.authService.isLoggedIn()) {
      await this.confirmAppointmentDirectly(day, formVal);
    } else {
      const target = this.buildBookingTarget(formVal);
      const fee = this.resolveFeeValue(
        doc?.consultationFee,
        doc?.consultancyFees,
        doc?.consultancyFee,
        doc?.defaultConsultationFee,
        formVal?.consultationFee
      );
      this.bookingService.savePendingSlot({
        providerId: Number(providerId) || 0,
        isClinic: target.isClinic,
        practitionerId: target.practitionerId ?? null,
        clinicId: target.clinicId ?? null,
        clinicBranchId: target.clinicBranchId ?? null,
        providerName: doc?.fullName || formVal?.doctorName || '',
        providerSpecialty: doc?.specialization || '',
        providerImage: doc?.profileImage || null,
        clinicName: doc?.clinicName || null,
        clinicAddress: doc?.clinicAddress || doc?.address || null,
        consultationFee: fee,
        homeVisitAddress: formVal.homeVisitAddress || formVal.address || null,
        selectedTime: formVal.slotTime || this.selectedSlotTime(),
        selectedDay: (day as any).label,
        selectedDate: (day as any).date,
        startTime: formVal.startTime || this.selectedStartTime(),
        endTime: formVal.endTime || this.selectedEndTime()
      });

      const returnPath = target.isClinic
        ? `/clinic-detail/${providerId}`
        : `/doctor-detail/${providerId}`;
      const returnUrl = target.clinicBranchId
        ? `${returnPath}?branchId=${target.clinicBranchId}`
        : returnPath;

      this.router.navigate(['/booking/consultancy', providerId], {
        queryParams: {
          returnUrl,
          ...(target.isClinic ? { isClinic: 'true' } : {}),
          ...(target.clinicBranchId ? { branchId: target.clinicBranchId } : {}),
        },
      });
    }
  }

  bookAppointment(): void {
    this.bookConsultancy();
  }

  printReceipt(): void {
    if (typeof window !== 'undefined') {
      window.print();
    }
  }

  closeBookingSuccess(): void {
    this.bookingSuccess.set(false);
  }

  // ─────────────────────────────────────────────────────────────────────────
  // 5.5 Navigation, Scroll Spy & City Dropdown Methods
  // ─────────────────────────────────────────────────────────────────────────
  scrollToSection(sectionId: string): void {
    this.activeSection.set(sectionId);
    if (typeof window === 'undefined') return;
    const element = document.getElementById(sectionId);
    if (element) {
      const yOffset = -140;
      const y = element.getBoundingClientRect().top + window.pageYOffset + yOffset;
      window.scrollTo({ top: y, behavior: 'smooth' });
    }
  }

  private updateActiveSectionFromScroll(): void {
    if (typeof window === 'undefined') return;
    const sectionIds = this.navTabs().map(tab => tab.id);
    const scrollPosition = window.pageYOffset + 200;

    for (let i = sectionIds.length - 1; i >= 0; i--) {
      const element = document.getElementById(sectionIds[i]);
      if (element && scrollPosition >= element.offsetTop) {
        this.activeSection.set(sectionIds[i]);
        break;
      }
    }
  }
}
