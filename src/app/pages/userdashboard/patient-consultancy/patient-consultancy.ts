import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, Router } from '@angular/router';
import { MyBooking } from '../../../models/usermode';
import { SweetAlertService } from '../../../services/sweet-alert.service';
import { ClinicRelationshipService } from '../../../services/clinic-relationship.service';
import { SharedModule } from '../../../shared/shared-module';
import { ApiService } from '../../../services/api.service';
import { ApiEndPoints } from '../../../helper/api-endpoints';
import { DateHelper, parsePositiveId } from '../../../helper/utilities';

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;

@Component({
  selector: 'app-patient-consultancy',
  standalone: true,
  imports: [CommonModule, RouterModule, SharedModule],
  templateUrl: './patient-consultancy.html',
  styleUrl: './patient-consultancy.css',
})
export class PatientConsultancy implements OnInit {
  private router = inject(Router);
  private sweetAlert = inject(SweetAlertService);
  private apiService = inject(ApiService);
  private relationshipService = inject(ClinicRelationshipService);

  readonly consultancy = signal<MyBooking[]>([]);
  readonly cancellingBookingId = signal<number | null>(null);

  ngOnInit(): void {
    void this.GetAllConsultancy();
  }

  async GetAllConsultancy(): Promise<void> {
    const result = await this.apiService.Get<MyBooking[]>(ApiEndPoints.MyBookings, { showLoader: true });
    if (result?.isSuccess && Array.isArray(result.data)) {
      this.consultancy.set(result.data);
    } else {
      this.consultancy.set([]);
    }
  }

  private resolveConsultancyId(item: MyBooking): number | null {
    return parsePositiveId(item?.bookingId);
  }

  hasText(value: string | null | undefined): boolean {
    return typeof value === 'string' && value.trim().length > 0;
  }

  hasPositiveNumber(value: number | string | null | undefined): boolean {
    return parsePositiveId(value) !== null;
  }

  isCancelledStatus(status?: string | null): boolean {
    return (status || '').trim().toLowerCase() === 'cancelled';
  }

  getStatusClass(status?: string | null): string {
    const normalized = (status || '').trim().toLowerCase();
    if (normalized === 'completed') return 'completed';
    if (normalized === 'cancelled') return 'cancelled';
    if (normalized === 'upcoming') return 'upcoming';
    if (normalized === 'rescheduled') return 'rescheduled';
    return 'scheduled';
  }

  getPainSeverityClass(severity?: string | null): string {
    const normalized = (severity || '').trim().toLowerCase();
    if (normalized.includes('mild') || normalized.includes('low')) return 'mild';
    if (normalized.includes('moderate') || normalized.includes('medium')) return 'moderate';
    if (normalized.includes('severe') || normalized.includes('high')) return 'severe';
    return 'neutral';
  }

  formatDisplayDate(raw?: string | null): string {
    const ymd = DateHelper.toDateInputValue(raw);
    if (!ymd) return (raw || '').trim();
    const [y, m, d] = ymd.split('-').map(Number);
    if (!y || !m || !d || m < 1 || m > 12) return (raw || '').trim();
    return `${String(d).padStart(2, '0')} ${SHORT_MONTHS[m - 1]} ${y}`;
  }

  getDayOfWeekLabel(rawDate?: string | null): string {
    const ymd = DateHelper.toDateInputValue(rawDate);
    if (!ymd) return '';
    const [y, m, d] = ymd.split('-').map(Number);
    const parsed = new Date(y, m - 1, d);
    return !Number.isNaN(parsed.getTime()) ? WEEKDAYS[parsed.getDay()] : '';
  }

  formatTimeRange(item: MyBooking): string {
    const startRaw = (item.startTime || '').trim();
    const endRaw = (item.endTime || '').trim();
    const hasStart = this.hasText(startRaw) && !(startRaw === '00:00:00' && (!endRaw || endRaw === '00:00:00'));
    const hasEnd = this.hasText(endRaw) && endRaw !== '00:00:00';

    if (!hasStart) return '';
    const startLabel = DateHelper.formatDisplayTime(startRaw);
    if (hasEnd && endRaw !== startRaw) {
      return `${startLabel} – ${DateHelper.formatDisplayTime(endRaw)}`;
    }
    return startLabel;
  }

  formatBookedAt(raw?: string | null): string {
    if (!this.hasText(raw)) return '';
    const trimmed = raw!.trim();
    const date = new Date(trimmed);
    if (Number.isNaN(date.getTime())) return trimmed;

    const dd = String(date.getDate()).padStart(2, '0');
    const month = SHORT_MONTHS[date.getMonth()];
    const year = date.getFullYear();
    let hours = date.getHours();
    const minutes = String(date.getMinutes()).padStart(2, '0');
    const ampm = hours >= 12 ? 'PM' : 'AM';
    hours = hours % 12 || 12;
    return `${dd} ${month} ${year}, ${String(hours).padStart(2, '0')}:${minutes} ${ampm}`;
  }

  hasMetaInfo(item: MyBooking): boolean {
    return (
      this.hasText(item.practitionerName) ||
      this.hasText(item.assignedPractitionerName) ||
      this.hasPositiveNumber(item.assignedPractitionerId) ||
      this.hasText(item.clinicName) ||
      this.hasText(item.clinicAddress) ||
      this.hasText(item.homeVisitAddress)
    );
  }

  hasVitalsOrPain(item: MyBooking): boolean {
    return (
      this.hasText(item.painSeverity) ||
      this.hasText(item.bloodPressure) ||
      this.hasText(item.pulse)
    );
  }

  hasClinicalBlocks(item: MyBooking): boolean {
    return (
      this.hasText(item.chiefComplaint) ||
      this.hasText(item.clinicalFindings) ||
      this.hasText(item.provisionalDiagnosis) ||
      this.hasText(item.treatmentGiven) ||
      this.hasText(item.clinicalAdvice) ||
      this.hasText(item.investigation)
    );
  }

  isCancellingItem(item: MyBooking): boolean {
    const id = this.resolveConsultancyId(item);
    return id !== null && this.cancellingBookingId() === id;
  }

  async cancelConsultancy(item: MyBooking, event?: Event): Promise<void> {
    if (event) event.stopPropagation();
    if (this.isCancelledStatus(item.status)) return;

    const bookingId = this.resolveConsultancyId(item);
    if (!bookingId) {
      this.sweetAlert.toastError('No linked consultancy record found.');
      return;
    }

    const doctor = item.assignedPractitionerName?.trim() || item.practitionerName?.trim() || 'Doctor';
    const confirmResult = await this.sweetAlert.confirm(
      'Cancel Consultation?',
      `Are you sure you want to cancel your consultation with ${doctor}?`,
      'Yes, Cancel',
      'Keep Booking'
    );
    if (!confirmResult?.isConfirmed) return;

    this.cancellingBookingId.set(bookingId);
    try {
      const res = await this.relationshipService.cancelConsultancyBooking(bookingId, { isPatient: true });
      if (res?.isSuccess) {
        this.consultancy.update(list =>
          list.map(c => (this.resolveConsultancyId(c) === bookingId ? { ...c, status: 'Cancelled' } : c))
        );
        this.sweetAlert.toastSuccess(res.message || 'Consultation cancelled successfully');
        void this.GetAllConsultancy();
      } else {
        this.sweetAlert.toastError(res?.message || 'Failed to cancel consultation.');
      }
    } catch (err: any) {
      this.sweetAlert.toastError(err?.error?.message || 'Unable to cancel consultation. Please try again.');
    } finally {
      this.cancellingBookingId.set(null);
    }
  }

  rescheduleConsultancy(item: MyBooking, event?: Event): void {
    if (event) event.stopPropagation();
    if (this.isCancelledStatus(item.status)) return;
    this.router.navigate(['/find-doctors']);
  }
}
