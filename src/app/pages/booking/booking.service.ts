import { Injectable, signal } from '@angular/core';
import { BookingState, PractitionerDetailedData } from '../../models/practitioner.model';



@Injectable({
  providedIn: 'root'
})
export class BookingService {
  private readonly state = signal<BookingState | null>(null);

  get bookingState() {
    return this.state.asReadonly();
  }

  setProvider(provider: Partial<PractitionerDetailedData> | any): void {
    const incomingId = Number(provider.id || provider.practitionerId || provider.clinicId || 0);
    const existing = this.state();
    const sameProvider = existing && incomingId > 0 && Number(existing.providerId) === incomingId;
    const base: BookingState = sameProvider
      ? existing
      : {
          providerId: incomingId,
          providerName: '',
          providerSpecialty: '',
          providerImage: null,
          clinicName: null,
          clinicAddress: null,
          consultationFee: 0,
        };

    const nextState: BookingState = {
      ...base,
      providerId: incomingId || base.providerId,
      providerName: provider.fullName || provider.name || base.providerName,
      providerSpecialty: provider.specialization || provider.specializations || base.providerSpecialty,
      providerImage: provider.profileImage ?? provider.photoUrl ?? base.providerImage,
      clinicName: provider.clinicName ?? base.clinicName ?? null,
      clinicAddress: provider.clinicAddress ?? provider.address ?? base.clinicAddress ?? null,
      consultationFee: Number(
        provider.consultationFee ??
        provider.consultancyFees ??
        provider.consultancyFee ??
        base.consultationFee ??
        0
      ),
    };
    this.state.set(nextState);

    if (typeof sessionStorage !== 'undefined') {
      const savedRaw = sessionStorage.getItem('pendingBooking');
      if (savedRaw) {
        try {
          const saved = JSON.parse(savedRaw);
          if (incomingId > 0 && Number(saved?.providerId) === incomingId) {
            sessionStorage.setItem(
              'pendingBooking',
              JSON.stringify({
                ...saved,
                providerName: nextState.providerName || saved.providerName,
                providerSpecialty: nextState.providerSpecialty || saved.providerSpecialty,
                providerImage: nextState.providerImage ?? saved.providerImage,
                clinicName: nextState.clinicName ?? saved.clinicName,
                clinicAddress: nextState.clinicAddress ?? saved.clinicAddress,
                consultationFee: nextState.consultationFee > 0 ? nextState.consultationFee : (saved.consultationFee ?? 0),
              })
            );
          }
        } catch { }
      }
    }
  }

  updateDetails(details: Partial<BookingState>): void {
    const current = this.state() || {
      providerId: 0,
      providerName: '',
      providerSpecialty: '',
      consultationFee: 0
    };
    this.state.set({ ...current, ...details });
  }

  savePendingSlot(data: Partial<BookingState>): void {
    this.updateDetails(data);
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem('pendingBooking', JSON.stringify(this.state()));
    }
  }

  getPendingSlot(): BookingState | null {
    if (this.state()?.selectedDay) {
      return this.state();
    }
    if (typeof sessionStorage !== 'undefined') {
      const saved = sessionStorage.getItem('pendingBooking');
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          this.state.set(parsed);
          return parsed;
        } catch { }
      }
    }
    return this.state();
  }

  clearPendingSlot(): void {
    this.state.set(null);
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.removeItem('pendingBooking');
    }
  }

  generateBookingId(): string {
    const random = Math.floor(100000 + Math.random() * 900000);
    return `PHY-${random}`;
  }

  reset(): void {
    this.clearPendingSlot();
  }
}
