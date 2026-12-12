import { Component, Input, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, Router } from '@angular/router';
import { ConsultancyItem, MyBooking } from '../../../models/usermode';
import { SweetAlertService } from '../../../services/sweet-alert.service';
import { Userservice } from '../../../services/userservice';
import { Authservice } from '../../../services/authservice';
import { ClinicRelationshipService } from '../../../services/clinic-relationship.service';
import { SharedModule } from '../../../shared/shared-module';
import { ApiService } from '../../../services/api.service';
import { ApiEndPoints } from '../../../helper/api-endpoints';
import { parsePositiveId } from '../../../helper/utilities';

@Component({
  selector: 'app-patient-consultancy',
  standalone: true,
  imports: [SharedModule],
  templateUrl: './patient-consultancy.html',
  styleUrl: './patient-consultancy.css',
})
export class PatientConsultancy implements OnInit {

  private router = inject(Router);
  private sweetAlert = inject(SweetAlertService);
  private userService = inject(Userservice);
  private authService = inject(Authservice);
  private apiService = inject(ApiService);
  private relationshipService = inject(ClinicRelationshipService);

  isLoading = false;

  // Modal state
  selectedConsultancy: ConsultancyItem | null = null;
  showConsultancyModal = false;

  consultancy = signal<ConsultancyItem[]>([]);
  cancellingBookingId = signal<number | null>(null);

  ngOnInit(): void {
    this.GetAllConsultancy();
  }
  async GetAllConsultancy() {
    var result = await this.apiService.Get<ConsultancyItem[]>(ApiEndPoints.MyBookings, { showLoader: true });
    if (result.isSuccess == true) {
      this.consultancy.set(result.data);
    }
    else {
      this.consultancy.set([]);

    }
  }

  toggleConsultancyAccordion(item: ConsultancyItem): void {
    item.isExpanded = !item.isExpanded;
  }

  private resolveConsultancyId(item: ConsultancyItem): number | null {
    return parsePositiveId((item as any)?.consultancyId ?? item?.bookingId ?? item?.id);
  }

  isCancellingItem(item: ConsultancyItem): boolean {
    const id = this.resolveConsultancyId(item);
    return id !== null && this.cancellingBookingId() === id;
  }

  async cancelConsultancy(item: ConsultancyItem, event?: Event): Promise<void> {
    if (event) event.stopPropagation();
    if ((item.status || '').toLowerCase() === 'cancelled') return;

    const bookingId = this.resolveConsultancyId(item);
    if (!bookingId) {
      this.sweetAlert.toastError('No linked consultancy record found.');
      return;
    }

    const doctor = item.assignedPractitionerName || item.doctorName || 'Doctor';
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
        item.status = 'Cancelled';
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

  rescheduleConsultancy(item: ConsultancyItem, event?: Event): void {
    if (event) event.stopPropagation();
    if (item.status === 'Cancelled') return;
    this.router.navigate(['/find-doctors']);
  }

  openConsultancyDetails(item: ConsultancyItem): void {
    this.selectedConsultancy = item;
    this.showConsultancyModal = true;
  }

  closeConsultancyDetails(): void {
    this.showConsultancyModal = false;
    this.selectedConsultancy = null;
  }
}
