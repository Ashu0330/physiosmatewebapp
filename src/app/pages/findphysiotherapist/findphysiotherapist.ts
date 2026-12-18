import { Component, PLATFORM_ID, inject, OnInit, PendingTasks, ViewEncapsulation } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { BaseComponent } from '../../helper/base-component';
import { ApiEndPoints } from '../../helper/api-endpoints';
import { PractitionerModel } from '../../models/practitioner.model';
import { SharedModule } from '../../shared/shared-module';
import { SeoService } from '../../services/seo.service';
import { LocationService, MasterLocationOption } from '../../services/location.service';

export interface BadgeItem {
  iconType: 'verified' | 'clinic' | 'booking';
  line1: string;
  line2: string;
}

export interface ConditionCard {
  title: string;
  image: string;
  bgColor: string;
  route: string;
}

export interface FocusAreaCard {
  title: string;
  image: string;
  route: string;
}



export interface StepItem {
  num: number;
  title: string;
  description: string;
  iconType: 'search' | 'book' | 'consult' | 'heart';
}

export interface TestimonialItem {
  quote: string;
  name: string;
  city: string;
  rating: number;
  avatar: string;
}

export interface ValuePropItem {
  title: string;
  subtitle: string;
  iconType: 'hand' | 'walk' | 'dumbbell' | 'heart';
}

@Component({
  selector: 'app-findphysiotherapist',
  standalone: true,
  imports: [SharedModule],
  templateUrl: './findphysiotherapist.html',
  styleUrl: './findphysiotherapist.css',
  encapsulation: ViewEncapsulation.None,
})
export class Findphysiotherapist extends BaseComponent implements OnInit {
  private readonly seoService = inject(SeoService);
  private readonly pendingTasks = inject(PendingTasks);
  private readonly locationService = inject(LocationService);
  private readonly platformId = inject(PLATFORM_ID);

  // Search state
  selectedCity = 'All Cities';
  selectedState: string | null = null;
  isStateOpen = false;
  isCityOpen = false;
  stateList: MasterLocationOption[] = [];
  cityList: MasterLocationOption[] = [];
  PractitionerList: PractitionerModel[]
  searchQuery = '';
  private readonly baseCities = [
    'All Cities', 'Mumbai', 'Delhi NCR', 'Bangalore', 'Hyderabad', 'Pune', 'Chennai', 'Kolkata', 'Kota'
  ];
  popularCities = [...this.baseCities];

  async ngOnInit(): Promise<void> {
    this.seoService.updateSeo({
      title: 'Find a Physiotherapist Near You | Home & Clinic Visits — PhysiosMate',
      description: 'Connect with verified physiotherapists for back pain, neck pain, knee rehab, sports injuries, and post-surgical care. Book home or in-clinic visits online.',
      canonicalPath: '/find-physiotherapist',
      keywords: 'find physiotherapist, home visit physiotherapy, sports physiotherapy, back pain specialist, PhysiosMate',
      image: 'assets/images/physio_home_care.jpg',
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'MedicalWebPage',
        name: 'Find a Physiotherapist',
        url: `${this.seoService.siteUrl}/find-physiotherapist`,
        description: 'Discover and book verified physiotherapists for home visits and clinic consultations.',
      },
    });

    await this.pendingTasks.run(async () => {
      if (isPlatformBrowser(this.platformId)) {
        const [states, stored] = await Promise.all([
          this.locationService.loadStates(),
          this.locationService.resolveCityAndStateIfNeeded(),
        ]);
        this.stateList = states;
        if (stored?.state || stored?.city) {
          const matchedState = this.locationService.findOptionByName(stored.state, states);
          if (matchedState) {
            this.selectedState = matchedState.name;
            this.cityList = await this.locationService.loadCitiesByStateId(matchedState.id);
            const matchedCity = this.locationService.findOptionByName(stored.city, this.cityList);
            this.selectedCity = matchedCity?.name ?? stored.city ?? 'All Cities';
          } else {
            this.selectedState = stored.state ?? null;
            this.selectedCity = stored.city || stored.state || this.selectedCity;
          }
          this.popularCities = this.locationService.buildCityDropdownOptions(
            this.selectedState,
            this.cityList,
            this.baseCities,
            true,
            this.selectedCity
          );
        }
      }
      await Promise.all([
        this.GetAllDoctors()
      ]);
    });
  }

  // Content Data
  readonly heroContent = {
    eyebrow: 'MOVE BETTER. LIVE HEALTHIER.',
    title: 'Find a Physiotherapist',
    subtitle: 'Expert care for a pain-free, active life',
    description: 'Book appointments with verified physiotherapists near you for personalized treatment and faster recovery.',
    heroImage: 'assets/images/physio_home_care.jpg',
    accentText: {
      line1: 'Stronger',
      line2: 'Movement',
      line3: 'Happier You'
    },
    badges: [
      {
        iconType: 'verified',
        line1: 'Verified',
        line2: 'Physiotherapists'
      },
      {
        iconType: 'clinic',
        line1: 'Top Clinics',
        line2: 'Near You'
      },
      {
        iconType: 'booking',
        line1: 'Easy Online',
        line2: 'Booking'
      }
    ] as BadgeItem[]
  };

  readonly conditions: ConditionCard[] = [
    {
      title: 'Back Pain Relief',
      image: 'assets/images/conditions/back-pain.jpg',
      bgColor: '#EBF5FB',
      route: '/condition/back-pain'
    },
    {
      title: 'Neck Pain Management',
      image: 'assets/images/conditions/neck-pain.jpg',
      bgColor: '#E8F8F5',
      route: '/condition/neck-pain'
    },
    {
      title: 'Sports Injury',
      image: 'assets/images/conditions/sports-injury.jpg',
      bgColor: '#FEF2F2',
      route: '/condition/sports-injury'
    },
    {
      title: 'Post-Surgical Rehabilitation',
      image: 'assets/images/conditions/post-surgical-rehabilitation.jpg',
      bgColor: '#F5EEF8',
      route: '/condition/post-surgical-rehabilitation'
    }
  ];

  readonly focusAreas: FocusAreaCard[] = [
    {
      title: 'Pediatric Physiotherapy',
      image: 'assets/images/conditions/pediatric-physiotherapy.jpg',
      route: '/condition/pediatric-physiotherapy'
    },
    {
      title: 'Geriatric Physiotherapy',
      image: 'assets/images/conditions/geriatric-care.jpg',
      route: '/condition/geriatric-care'
    },
    {
      title: "Women's Health",
      image: 'assets/images/conditions/womens-health.jpg',
      route: '/condition/womens-health'
    },
    {
      title: 'Pain Management',
      image: 'assets/images/conditions/shoulder-pain.jpg',
      route: '/condition/shoulder-pain'
    }
  ];
  featuredDoctors: PractitionerModel[]
  // readonly featuredDoctors: PractitionerModel[] = [
  //   {
  //     name: 'Dr. Rohan Mehta',
  //     specialty: 'Sports Physiotherapist',
  //     rating: 4.8,
  //     reviewsCount: 120,
  //     tags: ['Sports Injury', 'Post-Surgical'],
  //     location: 'Gumanpura, Kota',
  //     image: 'assets/images/physio_find_doctor.jpg'
  //   },
  //   {
  //     name: 'Dr. Priya Sharma',
  //     specialty: 'Pediatric Physiotherapist',
  //     rating: 4.9,
  //     reviewsCount: 95,
  //     tags: ['Pediatric', 'Neuro Rehab'],
  //     location: 'Vigyan Nagar, Kota',
  //     image: 'assets/images/physio_book_consultation.jpg'
  //   },
  //   {
  //     name: 'Dr. Amit Verma',
  //     specialty: 'Orthopedic Physiotherapist',
  //     rating: 4.7,
  //     reviewsCount: 110,
  //     tags: ['Back Pain', 'Joint Care'],
  //     location: 'Talwandi, Kota',
  //     image: 'assets/images/physio_find_doctor.jpg'
  //   },
  //   {
  //     name: 'Dr. Sneha Kapoor',
  //     specialty: "Women's Health Physio",
  //     rating: 4.8,
  //     reviewsCount: 90,
  //     tags: ["Women's Health", 'Pelvic Care'],
  //     location: 'Gumanpura, Kota',
  //     image: 'assets/images/physio_book_consultation.jpg'
  //   }
  // ];

  readonly steps: StepItem[] = [
    {
      num: 1,
      title: 'Search',
      description: 'Find physiotherapists by location, condition or specialty',
      iconType: 'search'
    },
    {
      num: 2,
      title: 'Book',
      description: 'Choose a date & time that suits you',
      iconType: 'book'
    },
    {
      num: 3,
      title: 'Consult',
      description: 'Get expert guidance in-clinic or at home',
      iconType: 'consult'
    },
    {
      num: 4,
      title: 'Feel Better',
      description: 'Start your journey to a pain-free, active life',
      iconType: 'heart'
    }
  ];

  readonly testimonials: TestimonialItem[] = [
    {
      quote: 'The physiotherapy sessions helped me recover from my knee surgery faster than I expected. Highly recommended!',
      name: 'Ananya Singh',
      city: 'Kota',
      rating: 5.0,
      avatar: 'assets/images/physio_book_consultation.jpg'
    },
    {
      quote: 'Very professional and caring. My back pain has reduced significantly after just a few sessions.',
      name: 'Rahul Mehta',
      city: 'Kota',
      rating: 4.8,
      avatar: 'assets/images/physio_find_doctor.jpg'
    },
    {
      quote: 'Home visit therapy was so convenient for my mother. The physiotherapist was polite and highly skilled.',
      name: 'Neha Gupta',
      city: 'Kota',
      rating: 4.9,
      avatar: 'assets/images/physio_book_consultation.jpg'
    }
  ];

  readonly appFeatures = [
    'Book Appointments',
    'Manage Your Visits',
    'Personalized Exercise Plans',
    'Get Expert Advice',
    'Exclusive Health Tips'
  ];

  readonly valueProps: ValuePropItem[] = [
    {
      title: 'Relieve Pain',
      subtitle: 'Live without limitations',
      iconType: 'hand'
    },
    {
      title: 'Regain Mobility',
      subtitle: 'Do what you love again',
      iconType: 'walk'
    },
    {
      title: 'Stronger Everyday',
      subtitle: 'Build a healthier tomorrow',
      iconType: 'dumbbell'
    },
    {
      title: 'Supported Always',
      subtitle: 'Expert care at every step',
      iconType: 'heart'
    }
  ];

  toggleState(): void {
    this.isCityOpen = false;
    this.isStateOpen = !this.isStateOpen;
  }

  async selectState(stateName: string | null): Promise<void> {
    this.isStateOpen = false;
    if (!stateName) {
      this.selectedState = null;
      this.cityList = [];
      this.selectedCity = 'All Cities';
    } else {
      const matchedState = this.locationService.findOptionByName(stateName, this.stateList);
      this.selectedState = matchedState?.name ?? stateName;
      this.selectedCity = 'All Cities';
      this.cityList = matchedState ? await this.locationService.loadCitiesByStateId(matchedState.id) : [];
    }
    this.popularCities = this.locationService.buildCityDropdownOptions(
      this.selectedState,
      this.cityList,
      this.baseCities,
      true,
      this.selectedCity
    );
    void this.GetAllDoctors();
  }

  toggleCity(): void {
    this.isStateOpen = false;
    this.isCityOpen = !this.isCityOpen;
  }

  selectCity(city: string): void {
    this.selectedCity = city;
    if (!this.selectedState) {
      this.selectedState = this.locationService.resolveStateForCity(city);
    }
    this.isCityOpen = false;
    void this.GetAllDoctors();
  }
  async GetAllDoctors(): Promise<void> {
    const rawCity = this.selectedCity?.trim() || '';
    const payload = {
      city: !rawCity || rawCity === 'All Cities' ? null : rawCity,
      state: this.selectedState || null,
      search: this.searchQuery?.trim() || null,
      page: 1,
      pageSize: 50,
    };
    const res = await this.apiService.Post<PractitionerModel[]>(ApiEndPoints.GetPractitioners, payload, { showLoader: true });
    this.PractitionerList = res.isSuccess ? (res.data ?? []) : []
  }
}
