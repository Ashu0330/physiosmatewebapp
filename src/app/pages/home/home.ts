import { Component, signal, computed, ViewChild, ElementRef, OnInit, AfterViewInit, OnDestroy, inject, PLATFORM_ID } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import Swiper from 'swiper';
import { Navigation } from 'swiper/modules';
import { SearchBarComponent } from '../../shared/components/search-bar/search-bar.component';
import { SeoService } from '../../services/seo.service';
import { LocationService, MasterLocationOption } from '../../services/location.service';

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, SearchBarComponent],
  templateUrl: './home.html',
  styleUrl: './home.css',
})
export class Home implements OnInit, AfterViewInit, OnDestroy {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly seoService = inject(SeoService);
  private readonly locationService = inject(LocationService);
  private readonly router = inject(Router);
  private hasManualCitySelection = false;

  ngOnInit(): void {
    const siteUrl = this.seoService.siteUrl;
    this.seoService.updateSeo({
      title: 'PhysiosMate — Book Trusted Physiotherapists & Rehab Clinics Online',
      description: 'Find verified physiotherapists and rehabilitation clinics near you. Book home visits or in-clinic consultations for orthopedic, neurological, sports, and pediatric care.',
      canonicalPath: '/',
      keywords: 'physiotherapy, physiotherapist near me, home physiotherapy, physiotherapy clinic, rehabilitation, orthopedic physiotherapy, PhysiosMate',
      image: 'assets/images/physio_find_doctor.jpg',
      jsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'MedicalOrganization',
          name: 'PhysiosMate',
          url: `${siteUrl}/`,
          logo: `${siteUrl}/assets/logo.png`,
          description: 'Online discovery and appointment booking platform for verified physiotherapists and rehabilitation clinics.',
          email: 'support@physiosmate.com',
        },
        {
          '@context': 'https://schema.org',
          '@type': 'WebSite',
          name: 'PhysiosMate',
          url: `${siteUrl}/`,
          potentialAction: {
            '@type': 'SearchAction',
            target: `${siteUrl}/doctors?search={search_term_string}`,
            'query-input': 'required name=search_term_string',
          },
        },
      ],
    });
  }
  @ViewChild('inClinicSwiper') inClinicSwiperRef?: ElementRef<HTMLDivElement>;
  @ViewChild('conditionsSwiper') conditionsSwiperRef?: ElementRef<HTMLDivElement>;

  private swiperInstance?: Swiper;
  private conditionsSwiperInstance?: Swiper;

  readonly selectedCity = signal<string>('All Cities');
  readonly selectedState = signal<string | null>(null);
  readonly searchQuery = signal<string>('');
  readonly isCityOpen = signal<boolean>(false);
  readonly stateList = signal<MasterLocationOption[]>([]);
  readonly cityList = signal<MasterLocationOption[]>([]);
  private latestCityLoadSeq = 0;

  private readonly baseCities = [
    'All Cities', 'Mumbai', 'Delhi NCR', 'Bangalore', 'Hyderabad', 'Pune', 'Chennai', 'Kolkata'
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

  // 4 Featured Cards (Using Green/Mint/Aqua tones from variable.css)
  readonly cards = [
    {
      title: 'Home Physiotherapy',
      subtitle: 'Get expert physiotherapy at your doorstep',
      image: 'assets/images/physio_home_care.jpg',
      icon: 'home',
      route: '/find-doctors'
    },
    {
      title: 'Clinic Near You',
      subtitle: 'Discover trusted physiotherapy clinics near you',
      image: 'assets/images/physio_clinic_near_you.jpg',
      icon: 'clinic',
      route: '/find-clinics'
    },
    {
      title: 'Find a Physiotherapist',
      subtitle: 'Explore physiotherapists by expertise, experience and location',
      image: 'assets/images/physio_find_doctor.jpg',
      icon: 'doctor',
      route: '/find-physiotherapist'
    },
    {
      title: 'Explore Conditions',
      subtitle: 'Understand your condition and find the right care',
      image: 'assets/images/physio_explore_conditions.jpg',
      icon: 'conditions',
      route: '/conditions'
    }
  ];

  // 6 Conditions (Using brand green, teal, and aqua from variable.css)
  readonly conditions = [
    {
      name: 'Neck pain',
      icon: 'neck',
      image: 'assets/images/conditions/neck-pain.jpg',
      route: ['/condition', 'neck-pain'],
      bgColor: '#E8F8F5',
      iconColor: '#087F76'
    },
    {
      name: 'Back pain',
      icon: 'back',
      image: 'assets/images/conditions/back-pain.jpg',
      route: ['/condition', 'back-pain'],
      bgColor: '#E9FAF9',
      iconColor: '#10A896'
    },
    {
      name: 'Lower pain',
      icon: 'lower',
      image: 'assets/images/conditions/posture-correction.jpg',
      route: ['/condition', 'lower-pain'],
      bgColor: '#D5F3EF',
      iconColor: '#087F76'
    },
    {
      name: 'Knee pain',
      icon: 'knee',
      image: 'assets/images/conditions/knee-pain.jpg',
      route: ['/condition', 'knee-pain'],
      bgColor: '#E8F8F5',
      iconColor: '#10A896'
    },
    {
      name: 'Shoulder pain',
      icon: 'shoulder',
      image: 'assets/images/conditions/shoulder-pain.jpg',
      route: ['/condition', 'shoulder-pain'],
      bgColor: '#E9FAF9',
      iconColor: '#32AAA5'
    },
    {
      name: 'Sports injury',
      icon: 'sports',
      image: 'assets/images/conditions/sports-injury.jpg',
      route: ['/condition', 'sports-injury'],
      bgColor: '#D0F0E8',
      iconColor: '#087F76'
    }
  ];

  // In-Clinic Consultation Cards
  readonly inClinicConsultations = [
    {
      title: 'Orthopedic Physiotherapy',
      specialty: 'Orthopedic',
      subtitle: 'Pain, injuries, joints, bones & musculoskeletal conditions',
      image: 'https://images.unsplash.com/photo-1629909613654-28e377c37b09?auto=format&fit=crop&w=500&q=80',
      route: '/clinics'
    },
    {
      title: 'Neurological Physiotherapy',
      specialty: 'Neurological',
      subtitle: 'Stroke recovery, nerve conditions & movement disorders',
      image: 'https://images.unsplash.com/photo-1579684385127-1ef15d508118?auto=format&fit=crop&w=500&q=80',
      route: '/clinics'
    },
    {
      title: 'Sports Physiotherapy',
      specialty: 'Sports',
      subtitle: 'Sports injuries, performance & injury prevention',
      image: 'https://images.unsplash.com/photo-1490645935967-10de6ba17061?auto=format&fit=crop&w=500&q=80',
      route: '/clinics'
    },
    {
      title: 'Pediatric Physiotherapy',
      specialty: 'Pediatric',
      subtitle: 'Movement, development & rehabilitation for children',
      image: 'https://images.unsplash.com/photo-1576091160550-2173dba999ef?auto=format&fit=crop&w=500&q=80',
      route: '/clinics'
    },
    {
      title: 'Cardiopulmonary Physiotherapy',
      specialty: 'Cardiopulmonary',
      subtitle: 'Breathing, cardiac & respiratory rehabilitation',
      image: 'https://images.unsplash.com/photo-1576091160550-2173dba999ef?auto=format&fit=crop&w=500&q=80',
      route: '/clinics'
    }
  ];

  // Articles from Health Experts
  readonly articles = [
    {
      category: 'CORONAVIRUS',
      title: '12 Coronavirus Myths and Facts That You Should Be Aware Of',
      author: 'Dr. Diana Borgio',
      image: 'https://images.unsplash.com/photo-1584515979956-d9f6e5d09982?auto=format&fit=crop&w=500&q=80',
      route: '/articles/coronavirus-myths'
    },
    {
      category: 'VITAMINS AND SUPPLEMENTS',
      title: 'Eating Right to Build Immunity Against Cold and Viral Infections',
      author: 'Dr. Diana Borgio',
      image: 'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=500&q=80',
      route: '/articles/eating-right-immunity'
    }
  ];

  ngAfterViewInit(): void {
    if (isPlatformBrowser(this.platformId)) {
      void this.initHomeLocation();

      // 1. In-Clinic Consultations Swiper
      if (this.inClinicSwiperRef?.nativeElement) {
        const container = this.inClinicSwiperRef.nativeElement;
        const wrapper = container.closest('.physios-inclinic-cards-wrapper');

        setTimeout(() => {
          const nextBtn = wrapper?.querySelector('.physios-carousel-next') as HTMLElement;
          const prevBtn = wrapper?.querySelector('.physios-carousel-prev') as HTMLElement;

          this.swiperInstance = new Swiper(container, {
            modules: [Navigation],
            slidesPerView: 4,
            spaceBetween: 20,
            observer: true,
            observeParents: true,
            navigation: {
              nextEl: nextBtn,
              prevEl: prevBtn,
            },
            breakpoints: {
              0: { slidesPerView: 1, spaceBetween: 16 },
              576: { slidesPerView: 2, spaceBetween: 16 },
              768: { slidesPerView: 3, spaceBetween: 20 },
              1024: { slidesPerView: 4, spaceBetween: 20 },
            },
          });
        }, 0);
      }

      // 2. Conditions Swiper (6 till 1280px, 4 till 768px, 2 for mobile)
      if (this.conditionsSwiperRef?.nativeElement) {
        const condContainer = this.conditionsSwiperRef.nativeElement;
        const condWrapper = condContainer.closest('.physios-conditions-cards-wrapper');

        setTimeout(() => {
          const nextBtn = condWrapper?.querySelector('.physios-carousel-next') as HTMLElement;
          const prevBtn = condWrapper?.querySelector('.physios-carousel-prev') as HTMLElement;

          this.conditionsSwiperInstance = new Swiper(condContainer, {
            modules: [Navigation],
            slidesPerView: 6,
            spaceBetween: 20,
            observer: true,
            observeParents: true,
            navigation: {
              nextEl: nextBtn,
              prevEl: prevBtn,
            },
            breakpoints: {
              0: { slidesPerView: 2, spaceBetween: 16 },
              768: { slidesPerView: 4, spaceBetween: 20 },
              1280: { slidesPerView: 6, spaceBetween: 20 },
            },
          });
        }, 0);
      }
    }
  }

  ngOnDestroy(): void {
    if (this.swiperInstance) {
      this.swiperInstance.destroy(true, true);
    }
    if (this.conditionsSwiperInstance) {
      this.conditionsSwiperInstance.destroy(true, true);
    }
  }

  private async initHomeLocation(): Promise<void> {
    const [states, resolved] = await Promise.all([
      this.locationService.loadStates(),
      this.locationService.requestLocationOnFirstVisit(),
    ]);
    this.stateList.set(states);
    if (!resolved || this.hasManualCitySelection) {
      return;
    }

    const matchedState = this.locationService.findOptionByName(resolved.state, states);
    if (matchedState) {
      this.selectedState.set(matchedState.name);
      const cities = await this.loadCitiesForState(matchedState.id);
      if (resolved.city) {
        const matchedCity = this.locationService.findOptionByName(resolved.city, cities);
        this.selectedCity.set(matchedCity?.name ?? resolved.city);
      }
      return;
    }

    if (resolved.state) {
      this.selectedState.set(resolved.state);
    }
    const resolvedCity = resolved.city || resolved.state;
    if (resolvedCity) {
      this.selectedCity.set(resolvedCity);
    }
  }

  private async loadCitiesForState(stateId: number): Promise<MasterLocationOption[]> {
    const seq = ++this.latestCityLoadSeq;
    if (!stateId || stateId <= 0) {
      this.cityList.set([]);
      return [];
    }
    const cities = await this.locationService.loadCitiesByStateId(stateId);
    if (seq !== this.latestCityLoadSeq) return [];
    this.cityList.set(cities);
    return cities;
  }

  toggleCity(): void {
    this.isCityOpen.update(v => !v);
  }

  async onStateChange(stateName: string | null): Promise<void> {
    this.hasManualCitySelection = true;
    const normalized = stateName?.trim() || '';
    if (!normalized || normalized === 'All States') {
      this.selectedState.set(null);
      this.cityList.set([]);
      this.selectedCity.set('All Cities');
      return;
    }
    const matchedState = this.locationService.findOptionByName(normalized, this.stateList());
    this.selectedState.set(matchedState?.name ?? normalized);
    this.selectedCity.set('All Cities');
    await this.loadCitiesForState(matchedState?.id ?? 0);
  }

  selectCity(city: string): void {
    this.hasManualCitySelection = true;
    this.selectedCity.set(city);
    if (!this.selectedState()) {
      this.selectedState.set(this.locationService.resolveStateForCity(city));
    }
    this.isCityOpen.set(false);
  }

  onSearchSubmit(event: { query: string; city: string; state: string | null }): void {
    const city = event.city?.trim();
    const search = event.query?.trim();
    const state = (event.state ?? this.selectedState())?.trim() || null;
    void this.router.navigate(['/doctors'], {
      queryParams: {
        ...(city && city !== 'All Cities' ? { city } : {}),
        ...(state ? { state } : {}),
        ...(search ? { search } : {}),
      },
    });
  }
}

