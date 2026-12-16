import { Component, PLATFORM_ID, signal, computed, effect, OnInit, OnDestroy, inject, HostListener, PendingTasks } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { FormGroup, FormsModule } from '@angular/forms';
import { RouterModule, Router, ActivatedRoute, NavigationEnd } from '@angular/router';
import { Subscription } from 'rxjs';
import { BaseComponent } from '../../helper/base-component';
import { PractitionerModel, PractitionerFilterViewModel, ClinicFilter } from '../../models/practitioner.model';
import { ClinicBranchDto } from '../../models/clinic.model';
import { ApiEndPoints } from '../../helper/api-endpoints';
import { SharedModule } from '../../shared/shared-module';
import { SearchBarComponent } from '../../shared/components/search-bar/search-bar.component';
import { SeoService } from '../../services/seo.service';
import { LocationService, MasterLocationOption } from '../../services/location.service';


export interface ClinicItem {
  id: number;
  name: string;
  image: string | null;
  bannerImage?: string | null;
  rating: number;
  reviewsCount: number;
  location: string; // Strictly without distance / 'km away'
  city?: string;
  state?: string;
  pincode?: string;
  specialties: string[];
  branches: ClinicBranchDto[];
  price: number;
  isVerified: boolean;
  phone?: string;
  email?: string;
  description?: string;
  fullAddress?: string;
  doctorsCount: number;
}

@Component({
  selector: 'app-doctors',
  standalone: true,
  imports: [SharedModule, SearchBarComponent],
  templateUrl: './doctors.html',
  styleUrl: './doctors.css',
})
export class Doctors extends BaseComponent implements OnInit, OnDestroy {
  form: FormGroup;
  private route = inject(ActivatedRoute);
  private readonly seoService = inject(SeoService);
  private readonly pendingTasks = inject(PendingTasks);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly locationService = inject(LocationService);
  private readonly isBrowser = isPlatformBrowser(this.platformId);
  private hasManualCitySelection = false;
  private navSub?: Subscription;
  private searchDebounceTimer: any = null;
  private skeletonRegistered = false;
  readonly PractitionerList = signal<PractitionerModel[]>([]);
  readonly isLoading = signal<boolean>(true);

  constructor() {
    super();
    effect(() => {
      this.syncSkeletonState(this.isLoading());
    });
  }

  private syncSkeletonState(loading: boolean): void {
    if (!this.isBrowser) return;
    if (loading && !this.skeletonRegistered) {
      this.loader.registerSkeleton();
      this.skeletonRegistered = true;
    } else if (!loading && this.skeletonRegistered) {
      this.loader.unregisterSkeleton();
      this.skeletonRegistered = false;
    }
  }

  // Distinguishes Doctor Mode vs Clinic Mode
  readonly isClinic = signal<boolean>(false);

  // City, State and Search filter context
  readonly selectedCity = signal<string>('All Cities');
  readonly selectedState = signal<string | null>(null);
  readonly searchQuery = signal<string>('');
  readonly isCityOpen = signal<boolean>(false);
  readonly stateList = signal<MasterLocationOption[]>([]);
  readonly cityList = signal<MasterLocationOption[]>([]);
  readonly isLoadingCities = signal<boolean>(false);
  private latestCityLoadSeq = 0;

  private readonly baseCities = [
    'All Cities',
    'Kota',
    'Jaipur',
    'Mumbai',
    'Delhi NCR',
    'Bangalore',
    'Hyderabad',
    'Pune',
  ];

  readonly stateOptions = computed<string[]>(() => this.stateList().map(s => s.name));

  readonly popularCities = computed<string[]>(() =>
    this.locationService.buildCityDropdownOptions(
      this.selectedState(),
      this.cityList(),
      this.baseCities,
      true,
      this.selectedCity()
    )
  );

  readonly currentSpecialty = signal<string>('Physiotherapists');

  // Filter state for ribbon (Doctors)
  readonly selectedGender = signal<string>('all');
  readonly selectedExperience = signal<string>('all');
  readonly selectedStories = signal<string>('all');

  // Filter state for ribbon (Clinics)
  readonly selectedSpecialty = signal<string>('all');

  // Shared Sort state
  readonly sortBy = signal<string>('relevance');

  // Active dropdown menu for filter ribbon
  readonly activeDropdown = signal<string | null>(null);
  readonly dropdownPosition = signal<{ top: number; left: number } | null>(null);

  // App download mobile input
  readonly mobileNumber = signal<string>('');
  readonly appLinkSent = signal<boolean>(false);

  // Real Clinic Data loaded from API
  readonly allClinics = signal<ClinicItem[]>([]);

  readonly clinicSpecialties = computed<string[]>(() => {
    const unique = new Set<string>();
    for (const clinic of this.allClinics()) {
      for (const spec of clinic.specialties) {
        if (spec) {
          unique.add(spec);
        }
      }
    }
    return Array.from(unique).sort((a, b) => a.localeCompare(b));
  });

  // Filtered Clinics computed
  readonly filteredClinics = computed(() => {
    let list = [...this.allClinics()];

    const query = this.searchQuery().trim().toLowerCase();
    if (query) {
      list = list.filter(c =>
        c.name.toLowerCase().includes(query) ||
        c.location.toLowerCase().includes(query) ||
        (c.description && c.description.toLowerCase().includes(query)) ||
        c.specialties.some(s => s.toLowerCase().includes(query)) ||
        c.branches.some(b =>
          (b.branchName && b.branchName.toLowerCase().includes(query)) ||
          (b.city && b.city.toLowerCase().includes(query)) ||
          (b.address && b.address.toLowerCase().includes(query))
        )
      );
    }

    const spec = this.selectedSpecialty();
    if (spec !== 'all') {
      const normalized = spec.toLowerCase();
      list = list.filter(c =>
        c.specialties.some(s => s.toLowerCase().includes(normalized))
      );
    }

    const sort = this.sortBy();
    if (sort === 'rating') {
      list.sort((a, b) => b.rating - a.rating);
    } else if (sort === 'price-low') {
      list.sort((a, b) => a.price - b.price);
    } else if (sort === 'price-high') {
      list.sort((a, b) => b.price - a.price);
    } else if (sort === 'reviews' || sort === 'popularity') {
      list.sort((a, b) => b.reviewsCount - a.reviewsCount);
    }

    return list;
  });

  ngOnInit(): void {
    this.detectMode();
    this.applySpecialtyFromRoute();
    this.updateListingSeo();

    this.pendingTasks.run(async () => {
      await this.syncDetectedLocation();
      if (this.isClinic()) {
        await this.GetAllClinics();
      } else {
        await this.GetAllDoctors();
      }
    });

    this.navSub = this.router.events.subscribe(event => {
      if (event instanceof NavigationEnd) {
        const wasClinic = this.isClinic();
        const prevSpecialty = this.selectedSpecialty();
        this.detectMode();
        const specialtyChanged = this.applySpecialtyFromRoute() !== prevSpecialty;
        if (wasClinic !== this.isClinic() || (this.isClinic() && specialtyChanged)) {
          if (this.isClinic()) {
            this.GetAllClinics();
          } else {
            this.GetAllDoctors();
          }
        } else {
          this.updateListingSeo();
        }
      }
    });
  }

  private updateListingSeo(): void {
    const siteUrl = this.seoService.siteUrl;
    const clinicMode = this.isClinic();
    const city = this.selectedCity();
    const hasCity = Boolean(city && city !== 'All Cities');
    const citySuffix = hasCity ? ` in ${city}` : '';
    const specSlug = this.route.snapshot.paramMap.get('specialty');

    if (clinicMode) {
      const spec = this.selectedSpecialty();
      const specLabel = spec !== 'all' ? `${spec} Physiotherapy` : 'Physiotherapy';
      const clinics = this.filteredClinics();
      const canonicalPath = specSlug ? `/clinics/${specSlug}` : '/clinics';

      this.seoService.updateSeo({
        title: `${specLabel} Clinics${citySuffix} — Book Appointments | PhysiosMate`,
        description: `Browse ${clinics.length > 0 ? clinics.length + ' ' : ''}verified ${specLabel.toLowerCase()} clinics${citySuffix}. Compare specialists, clinic branches, consultation fees, and book online on PhysiosMate.`,
        canonicalPath,
        keywords: `${specLabel} clinics, physiotherapy clinic${hasCity ? ' ' + city : ''}, rehabilitation center, PhysiosMate`,
        image: 'assets/images/physio_clinic_near_you.jpg',
        jsonLd: [
          {
            '@context': 'https://schema.org',
            '@type': 'CollectionPage',
            name: `${specLabel} Clinics${citySuffix}`,
            url: `${siteUrl}${canonicalPath}`,
            mainEntity: {
              '@type': 'ItemList',
              numberOfItems: clinics.length,
              itemListElement: clinics.slice(0, 10).map((c, idx) => ({
                '@type': 'ListItem',
                position: idx + 1,
                name: c.name,
                url: `${siteUrl}/clinic-detail/${c.id}`,
              })),
            },
          },
          {
            '@context': 'https://schema.org',
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'Home', item: `${siteUrl}/` },
              { '@type': 'ListItem', position: 2, name: 'Clinics', item: `${siteUrl}/clinics` },
              ...(specSlug ? [{ '@type': 'ListItem', position: 3, name: specLabel, item: `${siteUrl}${canonicalPath}` }] : []),
            ],
          },
        ],
      });
      return;
    }

    const docs = this.PractitionerList();
    const roleLabel = this.currentSpecialty() || 'Physiotherapists';
    const canonicalPath = specSlug ? `/doctors/${specSlug}` : '/doctors';

    this.seoService.updateSeo({
      title: `Best ${roleLabel}${citySuffix} — Book Online Consultation | PhysiosMate`,
      description: `Compare ${docs.length > 0 ? docs.length + ' ' : ''}verified ${roleLabel.toLowerCase()}${citySuffix}. View qualifications, reviews, consultation fees, and book home or clinic visits on PhysiosMate.`,
      canonicalPath,
      keywords: `${roleLabel}, physiotherapist${hasCity ? ' ' + city : ''}, home physiotherapy, book physiotherapist, PhysiosMate`,
      image: 'assets/images/physio_find_doctor.jpg',
      jsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'CollectionPage',
          name: `${roleLabel}${citySuffix}`,
          url: `${siteUrl}${canonicalPath}`,
          mainEntity: {
            '@type': 'ItemList',
            numberOfItems: docs.length,
            itemListElement: docs.slice(0, 10).map((d, idx) => ({
              '@type': 'ListItem',
              position: idx + 1,
              name: d.fullName,
              url: `${siteUrl}/doctor-detail/${d.practitionerId}`,
            })),
          },
        },
        {
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Home', item: `${siteUrl}/` },
            { '@type': 'ListItem', position: 2, name: 'Physiotherapists', item: `${siteUrl}/doctors` },
            ...(specSlug ? [{ '@type': 'ListItem', position: 3, name: roleLabel, item: `${siteUrl}${canonicalPath}` }] : []),
          ],
        },
      ],
    });
  }

  private normalizeSpecialtyFromSlug(raw?: string | null): string {
    const trimmed = (raw || '').trim();
    if (!trimmed || trimmed.toLowerCase() === 'all') {
      return 'all';
    }
    if (!trimmed.includes(' ') && trimmed.includes('-')) {
      return trimmed
        .split('-')
        .filter(Boolean)
        .map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
        .join(' ');
    }
    return trimmed;
  }

  private async syncDetectedLocation(): Promise<void> {
    if (!this.isBrowser) return;

    const [states, storedLoc] = await Promise.all([
      this.locationService.loadStates(),
      this.locationService.resolveCityAndStateIfNeeded(),
    ]);
    this.stateList.set(states);
    if (this.hasManualCitySelection) return;

    const qpCity = this.route.snapshot.queryParamMap.get('city')?.trim();
    const qpState = this.route.snapshot.queryParamMap.get('state')?.trim();
    const initialStateName =
      qpState ||
      (!qpCity
        ? storedLoc?.state
        : (storedLoc?.state && storedLoc.city && qpCity.toLowerCase() === storedLoc.city.toLowerCase()
            ? storedLoc.state
            : null)) ||
      null;

    const matchedState = this.locationService.findOptionByName(initialStateName, states);
    if (matchedState) {
      this.selectedState.set(matchedState.name);
      const cities = await this.loadCitiesForState(matchedState.id);
      const desiredCity = qpCity || (!qpState ? storedLoc?.city : null);
      if (desiredCity) {
        const matchedCity = this.locationService.findOptionByName(desiredCity, cities);
        this.selectedCity.set(matchedCity?.name ?? desiredCity);
      }
      return;
    }

    if (initialStateName) {
      this.selectedState.set(initialStateName);
    }
    if (!qpCity && this.selectedCity() === 'All Cities') {
      const targetCity = storedLoc?.city || storedLoc?.state;
      if (targetCity) {
        this.selectedCity.set(targetCity);
      }
    }
  }

  private async loadCitiesForState(stateId: number): Promise<MasterLocationOption[]> {
    const seq = ++this.latestCityLoadSeq;
    if (!stateId || stateId <= 0) {
      this.cityList.set([]);
      this.isLoadingCities.set(false);
      return [];
    }

    this.isLoadingCities.set(true);
    try {
      const cities = await this.locationService.loadCitiesByStateId(stateId);
      if (seq !== this.latestCityLoadSeq) return [];
      this.cityList.set(cities);
      return cities;
    } finally {
      if (seq === this.latestCityLoadSeq) {
        this.isLoadingCities.set(false);
      }
    }
  }

  private applySpecialtyFromRoute(): string {
    const qpCity = this.route.snapshot.queryParamMap.get('city')?.trim();
    if (qpCity) {
      this.selectedCity.set(qpCity);
    }
    const qpState = this.route.snapshot.queryParamMap.get('state')?.trim();
    if (qpState) {
      this.selectedState.set(qpState);
    }
    const qpSearch = this.route.snapshot.queryParamMap.get('search')?.trim();
    if (qpSearch) {
      this.searchQuery.set(qpSearch);
    }
    const qpSpec = this.route.snapshot.queryParamMap.get('specialty');
    const pathSpec = this.route.snapshot.paramMap.get('specialty');
    const resolved = this.normalizeSpecialtyFromSlug(qpSpec ?? pathSpec);
    this.selectedSpecialty.set(resolved);
    return resolved;
  }

  private detectMode(): void {
    const isClinicRoute =
      this.route.snapshot.data['isClinic'] === true ||
      this.router.url.includes('clinic');
    this.isClinic.set(isClinicRoute);
  }

  readonly hasActiveFilters = computed(() => {
    const hasLocation = Boolean(this.selectedState()) || this.selectedCity() !== 'All Cities';
    if (this.isClinic()) {
      return (
        hasLocation ||
        this.selectedSpecialty() !== 'all' ||
        this.sortBy() !== 'relevance' ||
        this.searchQuery().trim().length > 0
      );
    }
    return (
      hasLocation ||
      this.selectedGender() !== 'all' ||
      this.selectedExperience() !== 'all' ||
      this.sortBy() !== 'relevance' ||
      this.searchQuery().trim().length > 0
    );
  });

  ngOnDestroy(): void {
    this.syncSkeletonState(false);
    this.navSub?.unsubscribe();
    if (this.searchDebounceTimer) {
      clearTimeout(this.searchDebounceTimer);
    }
  }

  toggleCity(): void {
    this.isCityOpen.update(v => !v);
  }

  selectCity(city: string): void {
    this.onCityChange(city);
    this.isCityOpen.set(false);
  }

  async onStateChange(stateName: string | null): Promise<void> {
    this.hasManualCitySelection = true;
    this.closeDropdown();
    const normalized = stateName?.trim() || '';
    if (!normalized || normalized === 'All States') {
      this.selectedState.set(null);
      this.cityList.set([]);
      this.selectedCity.set('All Cities');
      this.reloadListing();
      return;
    }

    const matchedState = this.locationService.findOptionByName(normalized, this.stateList());
    this.selectedState.set(matchedState?.name ?? normalized);
    this.selectedCity.set('All Cities');
    await this.loadCitiesForState(matchedState?.id ?? 0);
    this.reloadListing();
  }

  onCityChange(city: string): void {
    this.hasManualCitySelection = true;
    this.closeDropdown();
    this.selectedCity.set(city || 'All Cities');
    if (!this.selectedState()) {
      this.selectedState.set(this.locationService.resolveStateForCity(city));
    }
    this.reloadListing();
  }

  private reloadListing(): void {
    if (this.isClinic()) {
      void this.GetAllClinics(false);
    } else {
      void this.GetAllDoctors();
    }
  }

  onSearchQueryChange(query: string): void {
    this.searchQuery.set(query);
    if (this.searchDebounceTimer) {
      clearTimeout(this.searchDebounceTimer);
    }
    this.searchDebounceTimer = setTimeout(() => {
      if (this.isClinic()) {
        this.GetAllClinics(false);
      } else {
        this.GetAllDoctors();
      }
    }, 500);
  }

  onSearchSubmit(): void {
    if (this.searchDebounceTimer) {
      clearTimeout(this.searchDebounceTimer);
    }
    if (this.isClinic()) {
      this.GetAllClinics(false);
    } else {
      this.GetAllDoctors();
    }
  }

  toggleDropdown(name: string, triggerBtn?: HTMLElement): void {
    if (this.activeDropdown() === name) {
      this.closeDropdown();
      return;
    }

    if (triggerBtn) {
      const rect = triggerBtn.getBoundingClientRect();
      const estimatedWidth = name === 'sort' ? 220 : 190;
      const screenWidth = window.innerWidth;

      let left = rect.left;
      if (left + estimatedWidth > screenWidth - 12) {
        left = Math.max(12, screenWidth - estimatedWidth - 12);
      }
      if (left < 12) {
        left = 12;
      }

      this.dropdownPosition.set({
        top: Math.round(rect.bottom + 6),
        left: Math.round(left),
      });
    }

    this.activeDropdown.set(name);
  }

  closeDropdown(): void {
    this.activeDropdown.set(null);
    this.dropdownPosition.set(null);
  }

  setGenderFilter(val: string): void {
    this.selectedGender.set(val);
    this.closeDropdown();
    if (!this.isClinic()) {
      this.GetAllDoctors();
    }
  }

  setExperienceFilter(val: string): void {
    this.selectedExperience.set(val);
    this.closeDropdown();
    if (!this.isClinic()) {
      this.GetAllDoctors();
    }
  }

  setStoriesFilter(val: string): void {
    this.selectedStories.set(val);
    this.closeDropdown();
  }

  setSortBy(val: string): void {
    this.sortBy.set(val);
    this.closeDropdown();
    if (this.isClinic()) {
      this.GetAllClinics(false);
    } else {
      this.GetAllDoctors();
    }
  }

  resetFilters(): void {
    this.hasManualCitySelection = true;
    this.selectedGender.set('all');
    this.selectedExperience.set('all');
    this.selectedSpecialty.set('all');
    this.sortBy.set('relevance');
    this.searchQuery.set('');
    this.selectedState.set(null);
    this.cityList.set([]);
    this.selectedCity.set('All Cities');
    if (this.isClinic()) {
      void this.router.navigate([], {
        relativeTo: this.route,
        queryParams: { specialty: null, city: null, state: null },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
      this.GetAllClinics(false);
    } else {
      void this.router.navigate([], {
        relativeTo: this.route,
        queryParams: { city: null, state: null, search: null },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
      this.GetAllDoctors();
    }
  }

  selectSpecialty(spec: string): void {
    this.selectedSpecialty.set(spec);
    this.closeDropdown();
    if (this.isClinic()) {
      void this.router.navigate([], {
        relativeTo: this.route,
        queryParams: { specialty: spec === 'all' ? null : spec },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
      this.GetAllClinics(false);
    }
  }

  getBranchId(branch: ClinicBranchDto | any): number {
    return Number(branch?.branchId ?? branch?.clinicBranchId ?? branch?.id ?? 0);
  }

  getBranchQueryParams(branch: ClinicBranchDto | any): Record<string, number> {
    return { branchId: this.getBranchId(branch) };
  }

  getClinicInitials(name?: string | null): string {
    if (!name) return 'CL';
    return name
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map(part => part[0])
      .join('')
      .toUpperCase();
  }

  sendAppLink(): void {
    if (this.mobileNumber().trim().length >= 10) {
      this.appLinkSent.set(true);
      setTimeout(() => {
        this.appLinkSent.set(false);
        this.mobileNumber.set('');
      }, 4000);
    }
  }

  async GetAllClinics(allowAllCitiesFallback = true): Promise<void> {
    this.isLoading.set(true);
    try {
      const rawCity = this.selectedCity()?.trim() || '';
      const city = !rawCity || rawCity === 'All Cities' ? null : rawCity;
      const state = this.selectedState()?.trim() || null;
      const search = this.searchQuery()?.trim() || null;
      const specialty = this.selectedSpecialty() === 'all' ? null : this.selectedSpecialty();

      const payload: ClinicFilter = {
        city,
        state,
        search,
        specialty,
        sortBy: this.sortBy(),
        page: 1,
        pageSize: 50,
      };

      const res = await this.apiService.Post<any>(ApiEndPoints.GetClinics, payload, { skipLoader: true });
      const rawList = res?.isSuccess && Array.isArray(res?.data) ? res.data : [];

      if (allowAllCitiesFallback && rawCity === 'Gumanpura, Kota' && !search && rawList.length === 0) {
        this.selectedCity.set('All Cities');
        await this.GetAllClinics(false);
        return;
      }

      const mapped: ClinicItem[] = rawList
        .map((c: any) => {
          const clinicId = Number(c.clinicId ?? c.id ?? 0);
          const branches: ClinicBranchDto[] = Array.isArray(c.branches) ? c.branches : [];
          const services: string[] = Array.isArray(c.services) ? c.services : [];
          const location = [c.address, c.city, c.stateName ?? c.state]
            .filter((part: any) => !!part && String(part).trim().length > 0)
            .join(', ');

          return {
            id: clinicId,
            name: c.clinicName || 'Physiotherapy Clinic',
            image: c.logoUrl || c.logo || c.bannerImageUrl || c.bannerImage || null,
            bannerImage: c.bannerImageUrl || c.bannerImage || null,
            rating: Number(c.avgRating ?? 0),
            reviewsCount: Number(c.totalReviews ?? 0),
            location: location || 'Location not specified',
            city: c.city ?? undefined,
            state: c.stateName ?? c.state ?? undefined,
            pincode: c.pincode ?? undefined,
            specialties: services,
            branches,
            price: Number(c.consultancyFees ?? 0),
            isVerified: Boolean(c.isApproved),
            phone: c.phone ?? undefined,
            email: c.email ?? undefined,
            description: c.description ?? undefined,
            fullAddress: c.address ?? undefined,
            doctorsCount: Number(c.doctorsCount ?? 0),
          };
        })
        .filter((c: ClinicItem) => c.id > 0);

      this.allClinics.set(mapped);
    } catch (error) {
      console.error('GetAllClinics ERROR:', error);
      this.allClinics.set([]);
    } finally {
      this.isLoading.set(false);
      this.updateListingSeo();
    }
  }

  async GetAllDoctors(): Promise<void> {
    console.log('GetAllDoctors started with filters');
    this.isLoading.set(true);

    try {
      // 1. SortBy mapping
      let sortParam = 'Relevance';
      const sort = this.sortBy();
      if (sort === 'popularity') sortParam = 'Popularity';
      else if (sort === 'rating') sortParam = 'RatingHighToLow';
      else if (sort === 'experience') sortParam = 'ExperienceHighToLow';
      else if (sort === 'fee' || sort === 'price-low') sortParam = 'FeeLowToHigh';

      // 2. Gender mapping: 'all' -> null, 'male' -> 'Male', 'female' -> 'Female'
      let genderParam: string | null = null;
      const g = this.selectedGender().toLowerCase();
      if (g.includes('male') && !g.includes('female')) genderParam = 'Male';
      else if (g.includes('female')) genderParam = 'Female';

      // 3. Experience mapping: 'all' -> null, '5' -> 5, '10' -> 10, '15' -> 15
      let expParam: number | null = null;
      if (this.selectedExperience() !== 'all') {
        const parsed = parseInt(this.selectedExperience(), 10);
        if (!isNaN(parsed) && parsed > 0) {
          expParam = parsed;
        }
      }

      // 4. City, State & Search
      const rawCity = this.selectedCity()?.trim() || '';
      const city = !rawCity || rawCity === 'All Cities' ? null : rawCity;
      const state = this.selectedState()?.trim() || null;
      const search = this.searchQuery()?.trim() || null;

      const payload: PractitionerFilterViewModel = {
        city: city || null,
        state,
        search: search || null,
        gender: genderParam,
        minExperience: expParam,
        sortBy: sortParam,
        page: 1,
        pageSize: 50,
      };

      console.log('GetAllDoctors payload:', payload);

      const res = await this.apiService.Post<any>(
        ApiEndPoints.GetPractitioners,
        payload,
        { skipLoader: true }
      );

      console.log('GetAllDoctors response:', res);

      this.PractitionerList.set(
        res?.isSuccess && Array.isArray(res?.data) ? res.data : []
      );
    } catch (error) {
      console.error('GetAllDoctors ERROR:', error);
      this.PractitionerList.set([]);
    } finally {
      this.isLoading.set(false);
      this.updateListingSeo();
    }
  }

}
