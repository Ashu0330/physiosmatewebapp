import { CommonModule, isPlatformBrowser } from '@angular/common';
import {
  Component,
  HostListener,
  OnInit,
  PLATFORM_ID,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { ApiEndPoints } from '../../../helper/api-endpoints';
import { Payment } from '../../../models/doctor-dashboard.model';
import { ApiService } from '../../../services/api.service';
import { Authservice } from '../../../services/authservice';
import { SweetAlertService } from '../../../services/sweet-alert.service';
import { SharedModule } from '../../../shared/shared-module';

@Component({
  selector: 'app-patient-transaction',
  standalone: true,
  imports: [CommonModule, SharedModule],
  templateUrl: './patient-transaction.html',
  styleUrl: './patient-transaction.css',
})
export class PatientTransaction implements OnInit {
  readonly currentUser = input<any>(null);

  private readonly platformId = inject(PLATFORM_ID);
  private readonly isBrowser = isPlatformBrowser(this.platformId);
  private readonly apiService = inject(ApiService);
  private readonly authService = inject(Authservice);
  private readonly sweetAlert = inject(SweetAlertService);

  readonly PatientPayments = signal<Payment[]>([]);
  readonly isLoading = signal<boolean>(false);
  readonly showInvoiceModal = signal<boolean>(false);
  readonly selectedPayment = signal<any | null>(null);
  readonly selectedGroupDate = signal<string | null>(null);

  private lastLoadedPatientId: number | null = null;

  readonly totalPaymentCount = computed(() =>
    this.PatientPayments().reduce((sum, g) => sum + this.getGroupTotalCount(g), 0)
  );

  readonly totalPaymentAmount = computed(() =>
    this.PatientPayments().reduce((sum, g) => sum + this.getGroupTotalAmount(g), 0)
  );

  constructor() {
    effect(() => {
      if (!this.isBrowser) return;
      const pid = this.resolvePatientId();
      if (pid > 0 && pid !== this.lastLoadedPatientId) {
        void this.GetPayment(pid);
      }
    });
  }

  ngOnInit(): void {
    if (this.isBrowser) {
      const pid = this.resolvePatientId();
      if (pid > 0 && pid !== this.lastLoadedPatientId) {
        void this.GetPayment(pid);
      }
    }
  }

  @HostListener('document:keydown.escape')
  onEscapeKey(): void {
    if (this.isBrowser && this.showInvoiceModal()) {
      this.closeInvoice();
    }
  }

  private resolvePatientId(): number {
    const cu = this.currentUser();
    const sessionUser = this.authService.getCurrentUser();
    const explicitPatientId = Number(
      cu?.patientId ??
      cu?.PatientId ??
      this.authService.getPatientId() ??
      sessionUser?.patientId ??
      sessionUser?.PatientId ??
      0
    );
    if (Number.isFinite(explicitPatientId) && explicitPatientId > 0) {
      return explicitPatientId;
    }
    const fallbackId = Number(this.authService.getuserid() ?? cu?.id ?? 0);
    return Number.isFinite(fallbackId) && fallbackId > 0 ? fallbackId : 0;
  }

  async GetPayment(patientIdOverride?: number | null): Promise<void> {
    if (!this.isBrowser) return;

    const patientId =
      patientIdOverride && patientIdOverride > 0 ? patientIdOverride : this.resolvePatientId();
    if (!patientId || patientId <= 0) {
      this.PatientPayments.set([]);
      this.isLoading.set(false);
      return;
    }

    this.lastLoadedPatientId = patientId;
    this.isLoading.set(true);
    try {
      const response = await this.apiService.Get<any>(
        `${ApiEndPoints.GetAllPayment}?patientId=${patientId}`,
        { skipLoader: true }
      );
      if (response?.isSuccess) {
        const list = Array.isArray(response.data)
          ? response.data
          : response.data
          ? [response.data]
          : [];
        this.PatientPayments.set(list);
      } else {
        this.PatientPayments.set([]);
        if (response?.message) {
          this.sweetAlert.toastError(response.message);
        }
      }
    } catch (error) {
      console.error('Get payment error:', error);
      this.PatientPayments.set([]);
      this.sweetAlert.toastError('Error fetching payment details. Please try again.');
    } finally {
      this.isLoading.set(false);
    }
  }

  getGroupPayments(group: any): any[] {
    if (Array.isArray(group?.payments)) return group.payments;
    if (Array.isArray(group?.Payments)) return group.Payments;
    return group ? [group] : [];
  }

  getGroupTotalCount(group: any): number {
    const raw = group?.totalPayments ?? group?.TotalPayments;
    if (raw !== undefined && raw !== null) {
      const n = Number(raw);
      if (Number.isFinite(n)) return n;
    }
    return this.getGroupPayments(group).length;
  }

  getGroupTotalAmount(group: any): number {
    const raw = group?.totalAmount ?? group?.TotalAmount;
    if (raw !== undefined && raw !== null) {
      const n = Number(raw);
      if (Number.isFinite(n)) return n;
    }
    return this.getGroupPayments(group).reduce((sum, p) => sum + (Number(p?.amount) || 0), 0);
  }

  getPaymentStatusClass(status?: string | null): string {
    const normalized = (status || '').trim().toLowerCase().replace(/\s+/g, '');
    if (normalized === 'paid') return 'paid';
    if (normalized === 'partiallypaid') return 'partial';
    return 'due';
  }

  formatStatusLabel(status?: string | null): string {
    const trimmed = (status || '').trim();
    if (!trimmed) return 'Due';
    if (trimmed.toLowerCase() === 'partiallypaid') return 'Partially Paid';
    return trimmed;
  }

  openInvoice(payment: any, group?: any): void {
    this.selectedPayment.set(payment);
    this.selectedGroupDate.set(group?.date ?? null);
    this.showInvoiceModal.set(true);
  }

  closeInvoice(): void {
    this.showInvoiceModal.set(false);
    this.selectedPayment.set(null);
    this.selectedGroupDate.set(null);
  }

  printReceipt(): void {
    if (this.isBrowser) {
      window.print();
    }
  }
}
