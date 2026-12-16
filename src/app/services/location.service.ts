import { isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { ApiEndPoints } from '../helper/api-endpoints';
import { ApiService } from './api.service';

export type LocationPermissionState = 'granted' | 'denied' | 'unavailable';

export interface MasterLocationOption {
  id: number;
  name: string;
}

export interface StoredUserLocation {
  status: LocationPermissionState;
  latitude: number | null;
  longitude: number | null;
  accuracy: number | null;
  city: string | null;
  state: string | null;
  updatedAt: string;
}

const USER_LOCATION_STORAGE_KEY = 'physiosmate_user_location';

@Injectable({
  providedIn: 'root',
})
export class LocationService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly apiService = inject(ApiService);
  private readonly isBrowser = isPlatformBrowser(this.platformId);
  private isRequestInFlight = false;
  private pendingCityResolve: Promise<StoredUserLocation | null> | null = null;
  private pendingStatesLoad: Promise<MasterLocationOption[]> | null = null;
  private readonly citiesByStateCache = new Map<number, MasterLocationOption[]>();

  readonly location = signal<StoredUserLocation | null>(this.readStoredLocation());
  readonly states = signal<MasterLocationOption[]>([]);
  readonly detectedCity = computed<string | null>(() => this.location()?.city ?? null);
  readonly detectedState = computed<string | null>(() => this.location()?.state ?? null);

  /** Loads master states once from Master/GetAllState and caches them in a signal. */
  async loadStates(): Promise<MasterLocationOption[]> {
    const cached = this.states();
    if (cached.length > 0) {
      return cached;
    }
    if (this.pendingStatesLoad) {
      return this.pendingStatesLoad;
    }

    const request = (async () => {
      try {
        const res = await this.apiService.Get<any[]>(ApiEndPoints.GetAllState, { skipLoader: true });
        const list = res?.isSuccess && Array.isArray(res.data)
          ? res.data
              .map((item: any) => ({
                id: Number(item?.id ?? item?.Id ?? 0),
                name: String(item?.name ?? item?.Name ?? '').trim(),
              }))
              .filter((item: MasterLocationOption) => item.id > 0 && item.name.length > 0)
          : [];
        this.states.set(list);
        return list;
      } catch {
        return [];
      } finally {
        this.pendingStatesLoad = null;
      }
    })();

    this.pendingStatesLoad = request;
    return request;
  }

  /** Loads cities for a stateId from Master/GetAllCity?stateId=... with per-state caching. */
  async loadCitiesByStateId(stateId: number): Promise<MasterLocationOption[]> {
    if (!stateId || stateId <= 0) {
      return [];
    }
    const cached = this.citiesByStateCache.get(stateId);
    if (cached) {
      return cached;
    }

    try {
      const res = await this.apiService.Get<any[]>(
        `${ApiEndPoints.GetAllCity}?stateId=${stateId}`,
        { skipLoader: true }
      );
      const list = res?.isSuccess && Array.isArray(res.data)
        ? res.data
            .map((item: any) => ({
              id: Number(item?.id ?? item?.Id ?? 0),
              name: String(item?.name ?? item?.Name ?? '').trim(),
            }))
            .filter((item: MasterLocationOption) => item.name.length > 0)
        : [];
      if (list.length > 0) {
        this.citiesByStateCache.set(stateId, list);
      }
      return list;
    } catch {
      return [];
    }
  }

  findOptionByName(
    name?: string | null,
    options: readonly MasterLocationOption[] = []
  ): MasterLocationOption | null {
    const normalized = name?.trim().toLowerCase();
    if (!normalized || options.length === 0) {
      return null;
    }
    return options.find((opt) => opt.name.trim().toLowerCase() === normalized) ?? null;
  }

  /** Loads states, matches desired state, fetches its cities via API, and matches desired city. */
  async resolveStateAndCities(
    desiredState?: string | null,
    desiredCity?: string | null
  ): Promise<{
    states: MasterLocationOption[];
    matchedState: MasterLocationOption | null;
    cities: MasterLocationOption[];
    matchedCity: MasterLocationOption | null;
  }> {
    const states = await this.loadStates();
    const matchedState = this.findOptionByName(desiredState, states);
    const cities = matchedState ? await this.loadCitiesByStateId(matchedState.id) : [];
    const matchedCity = this.findOptionByName(desiredCity, cities);
    return { states, matchedState, cities, matchedCity };
  }

  /** Builds dropdown city strings from API cities when a state is selected, or fallback list. */
  buildCityDropdownOptions(
    selectedState: string | null,
    apiCities: readonly MasterLocationOption[],
    fallbackCities: readonly string[],
    includeAllCities: boolean,
    activeCity?: string | null
  ): string[] {
    if (selectedState && apiCities.length > 0) {
      const apiNames = apiCities.map((c) => c.name);
      const extraActive =
        activeCity && activeCity !== 'All Cities' && !this.findOptionByName(activeCity, apiCities)
          ? [activeCity]
          : [];
      return Array.from(new Set([...(includeAllCities ? ['All Cities'] : []), ...extraActive, ...apiNames]));
    }
    return this.mergeCityOptions(fallbackCities, includeAllCities ? ['All Cities'] : []);
  }

  /** Prompts once on first visit, then resolves and stores coordinates plus city/state. */
  async requestLocationOnFirstVisit(): Promise<StoredUserLocation | null> {
    if (!this.isBrowser) {
      return null;
    }

    const existing = this.readStoredLocation();
    if (existing) {
      this.location.set(existing);
      return this.backfillCityAndState(existing);
    }

    return this.requestCurrentLocation();
  }

  /** Ensures stored coordinates are reverse-geocoded into city/state without re-prompting permission. */
  async resolveCityAndStateIfNeeded(): Promise<StoredUserLocation | null> {
    if (!this.isBrowser) {
      return null;
    }

    const existing = this.location() ?? this.readStoredLocation();
    if (!existing) {
      return null;
    }
    this.location.set(existing);
    return this.backfillCityAndState(existing);
  }

  /** Requests browser coordinates, reverse-geocodes city and state, and persists the result. */
  async requestCurrentLocation(): Promise<StoredUserLocation | null> {
    if (!this.isBrowser) {
      return null;
    }
    if (this.isRequestInFlight) {
      return this.location();
    }
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      return this.persistLocation({
        status: 'unavailable',
        latitude: null,
        longitude: null,
        accuracy: null,
        city: null,
        state: null,
        updatedAt: new Date().toISOString(),
      });
    }

    this.isRequestInFlight = true;
    const rawLocation = await new Promise<StoredUserLocation>((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          this.isRequestInFlight = false;
          resolve(
            this.persistLocation({
              status: 'granted',
              latitude: position.coords.latitude,
              longitude: position.coords.longitude,
              accuracy: position.coords.accuracy,
              city: null,
              state: null,
              updatedAt: new Date().toISOString(),
            })
          );
        },
        (error) => {
          this.isRequestInFlight = false;
          const status: LocationPermissionState =
            error?.code === 1 ? 'denied' : 'unavailable';
          resolve(
            this.persistLocation({
              status,
              latitude: null,
              longitude: null,
              accuracy: null,
              city: null,
              state: null,
              updatedAt: new Date().toISOString(),
            })
          );
        },
        {
          enableHighAccuracy: false,
          timeout: 10_000,
          maximumAge: 300_000,
        }
      );
    });

    if (rawLocation.status !== 'granted') {
      return rawLocation;
    }

    return this.backfillCityAndState(rawLocation);
  }

  getStoredLocation(): StoredUserLocation | null {
    return this.location() ?? this.readStoredLocation();
  }

  /** Merges API/detected city options without duplicates. */
  mergeCityOptions(baseCities: readonly string[], leadingOptions: readonly string[] = []): string[] {
    const detected = [this.detectedCity(), this.detectedState()]
      .filter((val): val is string => Boolean(val));
    return Array.from(new Set([...leadingOptions, ...detected, ...baseCities]));
  }

  /** Returns detected state only when the active selection matches the detected city or state. */
  resolveStateForCity(city?: string | null): string | null {
    const normalized = city?.trim().toLowerCase();
    if (!normalized || normalized === 'all cities') {
      return null;
    }
    const detectedCity = this.detectedCity()?.toLowerCase();
    const detectedState = this.detectedState();
    if (
      detectedState &&
      ((detectedCity && normalized === detectedCity) || normalized === detectedState.toLowerCase())
    ) {
      return detectedState;
    }
    return null;
  }

  clearStoredLocation(): void {
    if (this.isBrowser && typeof localStorage !== 'undefined') {
      try {
        localStorage.removeItem(USER_LOCATION_STORAGE_KEY);
      } catch {
        // Ignore storage errors in restricted browser modes.
      }
    }
    this.location.set(null);
  }

  private async backfillCityAndState(current: StoredUserLocation): Promise<StoredUserLocation> {
    if (
      current.status !== 'granted' ||
      current.latitude === null ||
      current.longitude === null ||
      (current.city && current.state)
    ) {
      return current;
    }

    if (this.pendingCityResolve) {
      return (await this.pendingCityResolve) ?? current;
    }

    const resolvePromise = (async () => {
      const geo = await this.reverseGeocode(current.latitude!, current.longitude!);
      if (!geo.city && !geo.state) {
        return current;
      }
      return this.persistLocation({
        ...current,
        city: current.city ?? geo.city,
        state: current.state ?? geo.state,
        updatedAt: new Date().toISOString(),
      });
    })();

    this.pendingCityResolve = resolvePromise;
    try {
      return await resolvePromise;
    } finally {
      this.pendingCityResolve = null;
    }
  }

  private async reverseGeocode(
    latitude: number,
    longitude: number
  ): Promise<{ city: string | null; state: string | null }> {
    const clean = (val: unknown): string | null =>
      typeof val === 'string' && val.trim().length > 0 ? val.trim() : null;

    // Use native fetch so AuthInterceptor does not attach app Bearer/Clinic headers to third-party APIs.
    let city: string | null = null;
    let state: string | null = null;

    try {
      const bdcUrl =
        `https://api.bigdatacloud.net/data/reverse-geocode-client` +
        `?latitude=${encodeURIComponent(latitude)}&longitude=${encodeURIComponent(longitude)}&localityLanguage=en`;
      const res = await fetch(bdcUrl);
      if (res.ok) {
        const data = await res.json();
        city = clean(data?.city) ?? clean(data?.locality);
        state = clean(data?.principalSubdivision);
      }
    } catch {
      // Fall through to Nominatim fallback below.
    }

    if (!city || !state) {
      try {
        const nomUrl =
          `https://nominatim.openstreetmap.org/reverse` +
          `?format=jsonv2&lat=${encodeURIComponent(latitude)}&lon=${encodeURIComponent(longitude)}&accept-language=en`;
        const res = await fetch(nomUrl);
        if (res.ok) {
          const data = await res.json();
          const addr = data?.address;
          city =
            city ??
            clean(addr?.city) ??
            clean(addr?.town) ??
            clean(addr?.village) ??
            clean(addr?.state_district);
          state = state ?? clean(addr?.state);
        }
      } catch {
        // Leave unresolved if network reverse-geocoding fails.
      }
    }

    return { city, state };
  }

  private readStoredLocation(): StoredUserLocation | null {
    if (!this.isBrowser || typeof localStorage === 'undefined') {
      return null;
    }
    try {
      const raw = localStorage.getItem(USER_LOCATION_STORAGE_KEY);
      if (!raw) {
        return null;
      }
      const parsed = JSON.parse(raw) as Partial<StoredUserLocation>;
      if (
        parsed.status !== 'granted' &&
        parsed.status !== 'denied' &&
        parsed.status !== 'unavailable'
      ) {
        return null;
      }
      return {
        status: parsed.status,
        latitude: typeof parsed.latitude === 'number' ? parsed.latitude : null,
        longitude: typeof parsed.longitude === 'number' ? parsed.longitude : null,
        accuracy: typeof parsed.accuracy === 'number' ? parsed.accuracy : null,
        city: typeof parsed.city === 'string' && parsed.city.trim() ? parsed.city.trim() : null,
        state: typeof parsed.state === 'string' && parsed.state.trim() ? parsed.state.trim() : null,
        updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : '',
      };
    } catch {
      return null;
    }
  }

  private persistLocation(record: StoredUserLocation): StoredUserLocation {
    if (this.isBrowser && typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem(USER_LOCATION_STORAGE_KEY, JSON.stringify(record));
      } catch {
        // Ignore quota/storage errors in restricted browser modes.
      }
    }
    this.location.set(record);
    return record;
  }
}
