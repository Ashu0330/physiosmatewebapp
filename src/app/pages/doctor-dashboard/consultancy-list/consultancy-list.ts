import { Component, ElementRef, OnInit, PLATFORM_ID, ViewChild, effect, inject, signal, computed, output } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { ApiService } from '../../../services/api.service';
import { ApiEndPoints } from '../../../helper/api-endpoints';
import {
  ConsultancySlotOption,
  DateHelper,
  closeBootstrapModal,
  findMatchingSlotId,
  parsePositiveId,
  validateConsultancyUpdateInput
} from '../../../helper/utilities';
import { SweetAlertService } from '../../../services/sweet-alert.service';
import { Authservice } from '../../../services/authservice';
import { ClinicRelationshipService } from '../../../services/clinic-relationship.service';
import { ClinicPermissionService } from '../../../services/clinic-permission.service';
import { PatientConsultancyDetails, PaymentModel } from '../../../models/doctor-dashboard.model';
import { SkeletonLoaderComponent } from '../../../shared/components/skeleton-loader/skeleton-loader.component';
import { PaginationComponent } from '../../../shared/components/pagination/pagination.component';

@Component({
  selector: 'app-consultancy-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, SkeletonLoaderComponent, PaginationComponent],
  templateUrl: './consultancy-list.html',
  styleUrl: './consultancy-list.css',
})
export class ConsultancyList implements OnInit {
  readonly Math = Math;
  private apiService = inject(ApiService);
  private alertService = inject(SweetAlertService);
  private authService = inject(Authservice);
  private relationshipService = inject(ClinicRelationshipService);
  private permissionService = inject(ClinicPermissionService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private platformId = inject(PLATFORM_ID);

  readonly canAddConsultation = computed(() => this.permissionService.canAdd('consultations'));
  readonly canEditConsultationList = computed(() =>
    this.permissionService.canEdit('consultancy-list') || this.permissionService.canEdit('consultations')
  );
  readonly canFilterByPractitioner = computed(() => this.authService.canAssignPractitioner());
  practitioners = signal<{ id: number; name: string }[]>([]);
  selectedPractitionerId = signal<number | null>(null);

  private lastWorkspaceKey = '';
  private readonly workspaceReloadEffect = effect(() => {
    const key = this.authService.getWorkspaceKey();
    if (!this.lastWorkspaceKey) {
      this.lastWorkspaceKey = key;
      return;
    }
    if (this.lastWorkspaceKey === key) return;
    this.lastWorkspaceKey = key;
    this.selectedPractitionerId.set(null);
    void this.loadPractitionerFilterOptions();
    this.loadConsultancies();
  });

  // Events emitted to parent (if hosted inside doctordashboard tabs)
  readonly backToDashboard = output<void>();
  readonly startConsultation = output<PatientConsultancyDetails>();

  // Data signals
  consultancies = signal<PatientConsultancyDetails[]>([]);
  isLoading = signal<boolean>(false);

  // Filters
  searchQuery = signal<string>('');
  statusFilter = signal<string>('all');
  paymentFilter = signal<string>('all');
  dateRangePreset = signal<'today' | 'week' | 'month' | 'all'>('today');
  customFromDate = signal<string>('');
  customToDate = signal<string>('');

  // Selected item for payment modal
  @ViewChild('paymentModalCloseBtn') paymentModalCloseBtn?: ElementRef<HTMLButtonElement>;
  selectedPaymentItem = signal<PatientConsultancyDetails | null>(null);
  paymentAmount = signal<number>(0);
  paymentMode = signal<string>('Cash');
  paymentStatusInput = signal<string>('Paid');
  isUpdatingPayment = signal<boolean>(false);
  private savedPaymentMethods = new Map<number, string>();

  readonly paymentMethodOptions = [
    { value: 'Cash', label: 'Cash' },
    { value: 'Card', label: 'Credit / Debit Card' },
    { value: 'UPI', label: 'UPI / QR Code' },
    { value: 'NetBanking', label: 'Net Banking' },
    { value: 'Online', label: 'Online' },
  ];

  readonly paymentStatusOptions = [
    { value: 'Paid', label: 'Paid' },
    { value: 'Due', label: 'Due' },
  ];

  // Selected item for edit consultancy modal
  @ViewChild('editConsultancyModalCloseBtn') editConsultancyModalCloseBtn?: ElementRef<HTMLButtonElement>;
  selectedEditConsultancy = signal<PatientConsultancyDetails | null>(null);
  editConsultancyDate = signal<string>('');
  editConsultancyStartTime = signal<string>('');
  editConsultancyEndTime = signal<string>('');
  editConsultancyPractitionerId = signal<number | null>(null);
  editPractitioners = signal<{ id: number; name: string }[]>([]);
  isLoadingEditPractitioners = signal<boolean>(false);
  editConsultancySlots = signal<ConsultancySlotOption[]>([]);
  editConsultancySlotId = signal<number | null>(null);
  isLoadingEditSlots = signal<boolean>(false);
  isUpdatingConsultancy = signal<boolean>(false);
  cancellingConsultancyId = signal<number | null>(null);

  // Pagination
  currentPage = signal<number>(1);
  pageSize = signal<number>(10);

  // Computed filtered list
  filteredConsultancies = computed<PatientConsultancyDetails[]>(() => {
    const list = this.consultancies();
    const query = this.searchQuery().toLowerCase().trim();
    const status = this.statusFilter();
    const payment = this.paymentFilter();

    return list.filter(item => {
      // Search match
      const nameMatch = !query ||
        (item.fullName && item.fullName.toLowerCase().includes(query)) ||
        (item.mobile && item.mobile.includes(query)) ||
        (item.patientId && String(item.patientId).includes(query));

      // Status match
      let statusMatch = true;
      if (status !== 'all') {
        statusMatch = (item.consultancyStatus || '').toLowerCase() === status.toLowerCase();
      }

      // Payment match
      let paymentMatch = true;
      if (payment !== 'all') {
        const itemPay = (item.paymentStatus || 'Due').toLowerCase();
        paymentMatch = itemPay === payment.toLowerCase();
      }

      return nameMatch && statusMatch && paymentMatch;
    });
  });

  // KPI Metrics computed
  totalCount = computed(() => this.consultancies().length);
  todayCount = computed(() => {
    const todayStr = new Date().toISOString().slice(0, 10);
    return this.consultancies().filter(c => c.consultancyDate && c.consultancyDate.slice(0, 10) === todayStr).length;
  });
  completedCount = computed(() => {
    return this.consultancies().filter(c => (c.consultancyStatus || '').toLowerCase() === 'completed').length;
  });
  pendingPaymentAmount = computed(() => {
    return this.consultancies()
      .filter(c => (c.paymentStatus || '').toLowerCase() !== 'paid')
      .reduce((sum, c) => sum + (c.fees || 0), 0);
  });
  pendingPaymentCount = computed(() => {
    return this.consultancies().filter(c => (c.paymentStatus || '').toLowerCase() !== 'paid').length;
  });

  // Paged list
  totalPages = computed(() => {
    const count = this.filteredConsultancies().length;
    return Math.max(1, Math.ceil(count / this.pageSize()));
  });

  pagedConsultancies = computed(() => {
    const list = this.filteredConsultancies();
    const start = (this.currentPage() - 1) * this.pageSize();
    return list.slice(start, start + this.pageSize());
  });

  ngOnInit(): void {
    void this.loadPractitionerFilterOptions();
    this.loadConsultancies();
  }

  async loadPractitionerFilterOptions(): Promise<void> {
    if (!this.canFilterByPractitioner()) {
      this.practitioners.set([]);
      this.selectedPractitionerId.set(null);
      return;
    }
    const routeBranchId = this.route.snapshot.queryParamMap.get('branchId');
    const branchId = this.authService.getActiveClinicBranchId(routeBranchId);
    const list = await this.relationshipService.loadActivePractitionerOptions(branchId);
    this.practitioners.set(list);
    const current = this.selectedPractitionerId();
    if (current && !list.some((p) => p.id === current)) {
      this.selectedPractitionerId.set(null);
    }
  }

  onPractitionerFilterChange(value: number | string | null): void {
    const parsed = value !== null && value !== undefined && Number(value) > 0 ? Number(value) : null;
    this.selectedPractitionerId.set(parsed);
    this.currentPage.set(1);
    void this.loadConsultancies();
  }

  setDatePreset(preset: 'today' | 'week' | 'month' | 'all'): void {
    this.dateRangePreset.set(preset);
    this.currentPage.set(1);
    this.loadConsultancies();
  }

  onStatusFilterChange(status: string): void {
    this.statusFilter.set(status);
    this.currentPage.set(1);
    void this.loadConsultancies();
  }

  onPaymentFilterChange(payment: string): void {
    this.paymentFilter.set(payment);
    this.currentPage.set(1);
    void this.loadConsultancies();
  }

  async loadConsultancies(): Promise<void> {
    this.isLoading.set(true);

    let fromDate: string | null = null;
    let toDate: string | null = null;

    const preset = this.dateRangePreset();
    const now = new Date();

    if (preset === 'today') {
      fromDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0).toISOString();
      toDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999).toISOString();
    } else if (preset === 'week') {
      const day = now.getDay();
      const diffToMonday = (day === 0 ? -6 : 1) - day;
      const monday = new Date(now);
      monday.setDate(now.getDate() + diffToMonday);
      monday.setHours(0, 0, 0, 0);

      const sunday = new Date(monday);
      sunday.setDate(monday.getDate() + 6);
      sunday.setHours(23, 59, 59, 999);

      fromDate = monday.toISOString();
      toDate = sunday.toISOString();
    } else if (preset === 'month') {
      const firstDay = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
      const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
      fromDate = firstDay.toISOString();
      toDate = lastDay.toISOString();
    }

    const consultancyStatus = this.statusFilter() !== 'all' ? this.statusFilter() : null;
    const paymentStatus = this.paymentFilter() !== 'all' ? this.paymentFilter() : null;

    const routeBranchId = this.route.snapshot.queryParamMap.get('branchId');
    if (this.authService.hasUnauthorizedBranchlessReceptionistScope(routeBranchId)) {
      this.consultancies.set([]);
      this.isLoading.set(false);
      return;
    }

    const payload = this.authService.buildWorkspaceFilterPayload(
      {
        page: 1,
        pageSize: 500, // retrieve list for filtering & sorting
        fromDate,
        toDate,
        consultancyStatus,
        paymentStatus,
      },
      {
        routeBranchId,
        explicitPractitionerId: this.selectedPractitionerId()
      }
    );

    try {
      const res = await this.apiService.Post<PatientConsultancyDetails[]>(
        ApiEndPoints.ConsultancyPatient,
        payload,
        { skipLoader: true }
      );

      if (res && res.isSuccess && Array.isArray(res.data)) {
        this.consultancies.set(res.data);
      } else {
        this.consultancies.set([]);
      }
    } catch (err) {
      console.error('Error loading consultancies:', err);
      this.alertService.toastError('Failed to load consultancy list.');
    } finally {
      this.isLoading.set(false);
    }
  }

  onPageChange(page: number): void {
    if (page >= 1 && page <= this.totalPages()) {
      this.currentPage.set(page);
    }
  }

  getInitials(name: string): string {
    if (!name) return 'PT';
    const parts = name.trim().split(' ');
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  }

  goToDashboard(): void {
    this.backToDashboard.emit();
    const ws = this.authService.activeWorkspace();
    const target =
      (ws?.workspaceType === 'Clinic' && this.permissionService.getFirstAllowedRoute()) ||
      (this.authService.isClinicPractitionerWorkspace()
        ? '/doctor-dashboard/consultations'
        : '/doctor-dashboard/dashboard');
    this.router.navigate([target]);
  }

  openPayment(item: PatientConsultancyDetails): void {
    if (!this.canEditConsultationList()) {
      this.alertService.toastError('You do not have permission to edit consultation payments.');
      return;
    }
    this.selectedPaymentItem.set(item);
    const savedMethod = item.paymentId ? this.savedPaymentMethods.get(item.paymentId) : undefined;
    this.paymentMode.set(savedMethod ?? this.normalizePaymentMethod(item.paymentMethod) ?? 'Cash');
    this.paymentStatusInput.set(this.normalizePaymentStatus(item.paymentStatus) ?? 'Paid');
    this.paymentAmount.set(item.fees ?? 0);
  }

  onPaymentAmountChange(val: string | number): void {
    const n = typeof val === 'string' ? parseFloat(val) : val;
    this.paymentAmount.set(Number.isFinite(n) ? n : 0);
  }

  async confirmPayment(): Promise<void> {
    if (!this.canEditConsultationList()) {
      this.alertService.toastError('You do not have permission to edit consultation payments.');
      return;
    }
    const item = this.selectedPaymentItem();
    if (!item) return;

    if (!item.paymentId) {
      this.alertService.toastError('No linked payment record found for this transaction.');
      return;
    }

    const status = this.paymentStatusInput()?.trim();
    if (!status) {
      this.alertService.toastWarning('Please select a payment status.');
      return;
    }

    const amount = Number(this.paymentAmount());
    if (!Number.isFinite(amount) || amount < 0 || amount > 10000) {
      this.alertService.toastWarning('Consultation amount must be between ₹0 and ₹10,000.');
      return;
    }

    const method = this.paymentMode()?.trim();
    if (!method) {
      this.alertService.toastWarning('Please select a payment method.');
      return;
    }
    const payload: PaymentModel = {
      paymentId: item.paymentId,
      amount: amount > 0 ? amount : (item.fees ?? 0),
      status,
      paymentMethod: method
    };

    this.isUpdatingPayment.set(true);
    try {
      const res = await this.apiService.Post<any>(
        ApiEndPoints.UpdatePayment,
        payload
      );

      if (res?.isSuccess) {
        this.consultancies.update(list =>
          list.map(c =>
            c.paymentId === payload.paymentId
              ? { ...c, paymentStatus: status, fees: payload.amount, paymentMethod: method }
              : c
          )
        );

        if (method && payload.paymentId) {
          this.savedPaymentMethods.set(payload.paymentId, method);
        }

        this.isUpdatingPayment.set(false);
        this.closePaymentModal();
        this.alertService.toastSuccess(res.message || 'Payment updated successfully!');
        void this.loadConsultancies();
      } else {
        this.alertService.toastError(res?.message || 'Failed to update payment.');
      }
    } catch (err: any) {
      this.alertService.toastError(err?.error?.message || 'Unable to update payment. Please try again.');
    } finally {
      this.isUpdatingPayment.set(false);
    }
  }

  private normalizePaymentMethod(raw?: string): string | undefined {
    if (!raw) return undefined;
    const key = raw.trim().toLowerCase();
    const map: Record<string, string> = {
      cash: 'Cash',
      card: 'Card',
      'credit / debit card': 'Card',
      upi: 'UPI',
      'upi / qr': 'UPI',
      'upi / qr code': 'UPI',
      netbanking: 'NetBanking',
      'net banking': 'NetBanking',
      online: 'Online',
    };
    return map[key] ?? raw;
  }

  private normalizePaymentStatus(raw?: string): 'Paid' | 'Due' | 'PartiallyPaid' | undefined {
    if (!raw) return undefined;
    const key = raw.trim().toLowerCase();
    if (key === 'paid') return 'Paid';
    if (key === 'partiallypaid' || key === 'partially paid') return 'PartiallyPaid';
    return 'Due';
  }

  closePaymentModal(): void {
    closeBootstrapModal('consultancyPaymentModal', isPlatformBrowser(this.platformId), this.paymentModalCloseBtn?.nativeElement, () => {
      this.selectedPaymentItem.set(null);
    });
  }

  formatConsultancyTime(raw?: string | null): string {
    return DateHelper.formatDisplayTime(raw);
  }

  onEditPractitionerChange(val: number | string | null): void {
    const pid = parsePositiveId(val);
    this.editConsultancyPractitionerId.set(pid);
    const target = this.selectedEditConsultancy();
    void this.loadEditConsultancySlots(this.editConsultancyDate(), pid, target?.clinicBranchId ?? null);
  }

  onEditConsultancyDateChange(val: string): void {
    this.editConsultancyDate.set(val);
    const target = this.selectedEditConsultancy();
    void this.loadEditConsultancySlots(val, this.editConsultancyPractitionerId(), target?.clinicBranchId ?? null, true);
  }

  onEditConsultancySlotSelected(val: number | string | null): void {
    const slotId = parsePositiveId(val);
    this.editConsultancySlotId.set(slotId);
    const matched = this.editConsultancySlots().find(s => s.id === slotId);
    if (matched) {
      this.editConsultancyStartTime.set(matched.startTime);
      this.editConsultancyEndTime.set(matched.endTime);
    } else {
      this.editConsultancyStartTime.set('');
      this.editConsultancyEndTime.set('');
    }
  }

  private async loadEditConsultancySlots(
    date?: string | null,
    practitionerId?: number | null,
    branchId?: number | null,
    clearTimesIfUnmatched = false
  ): Promise<void> {
    this.isLoadingEditSlots.set(true);
    try {
      const slots = await this.relationshipService.loadAvailableConsultancySlots({
        date,
        practitionerId,
        branchId,
        routeBranchId: this.route.snapshot.queryParamMap.get('branchId'),
      });
      this.editConsultancySlots.set(slots);
      const matchedId = findMatchingSlotId(
        slots,
        this.editConsultancyStartTime(),
        this.editConsultancyEndTime()
      );
      this.editConsultancySlotId.set(matchedId);
      if (matchedId) {
        const matched = slots.find(s => s.id === matchedId);
        if (matched) {
          this.editConsultancyStartTime.set(matched.startTime);
          this.editConsultancyEndTime.set(matched.endTime);
        }
      } else if (clearTimesIfUnmatched && slots.length > 0) {
        this.editConsultancyStartTime.set('');
        this.editConsultancyEndTime.set('');
      }
    } finally {
      this.isLoadingEditSlots.set(false);
    }
  }

  async openEditConsultancy(item: PatientConsultancyDetails): Promise<void> {
    if (!this.canEditConsultationList()) {
      this.alertService.toastError('You do not have permission to edit consultancies.');
      return;
    }
    const consultancyId = Number(item?.consultancyId ?? 0);
    if (consultancyId <= 0) {
      this.alertService.toastError('No linked consultancy record found.');
      return;
    }

    const dateVal = DateHelper.toDateInputValue(item.consultancyDate);
    const practitionerId = parsePositiveId(item.assignedPractitionerId ?? null);
    this.selectedEditConsultancy.set(item);
    this.editConsultancyDate.set(dateVal);
    this.editConsultancyStartTime.set(item.startTime || '');
    this.editConsultancyEndTime.set(item.endTime || '');
    this.editConsultancyPractitionerId.set(practitionerId);
    this.editConsultancySlots.set([]);
    this.editConsultancySlotId.set(null);

    if (this.canFilterByPractitioner()) {
      this.isLoadingEditPractitioners.set(true);
      try {
        const routeBranchId = this.route.snapshot.queryParamMap.get('branchId');
        const branchId = parsePositiveId(item.clinicBranchId ?? null) ?? this.authService.getActiveClinicBranchId(routeBranchId);
        const list = await this.relationshipService.loadActivePractitionerOptions(branchId);
        this.editPractitioners.set(list);
      } catch {
        this.editPractitioners.set(this.practitioners());
      } finally {
        this.isLoadingEditPractitioners.set(false);
      }
    }

    await this.loadEditConsultancySlots(dateVal, practitionerId, item.clinicBranchId ?? null);
  }

  async submitConsultancyUpdate(): Promise<void> {
    if (!this.canEditConsultationList()) {
      this.alertService.toastError('You do not have permission to update consultancies.');
      return;
    }
    const target = this.selectedEditConsultancy();
    const consultancyId = Number(target?.consultancyId ?? 0);
    if (!target || consultancyId <= 0) {
      this.alertService.toastError('No linked consultancy record found.');
      return;
    }

    const validated = validateConsultancyUpdateInput(
      this.editConsultancyDate(),
      this.editConsultancyStartTime(),
      this.editConsultancyEndTime()
    );
    if (validated.error) {
      this.alertService.toastWarning(validated.error);
      return;
    }
    const { consultancyDate, startTime, endTime } = validated;

    const routeBranchId = this.route.snapshot.queryParamMap.get('branchId');
    const explicitBranchId = parsePositiveId(target.clinicBranchId ?? null) ?? this.authService.getActiveClinicBranchId(routeBranchId);
    const practitionerId = this.canFilterByPractitioner()
      ? this.editConsultancyPractitionerId()
      : (parsePositiveId(target.assignedPractitionerId ?? null) ?? parsePositiveId(this.authService.getEffectivePractitionerId() ?? null));

    const payload = this.authService.buildWorkspaceFilterPayload(
      {
        id: consultancyId,
        patientId: target.patientId,
        patientName: target.fullName,
        consultancyDate,
        startTime,
        endTime,
        slotTime: startTime && endTime ? `${startTime}-${endTime}` : null,
        amount: target.fees ?? 0,
        assignedPractitionerId: practitionerId,
      },
      {
        explicitBranchId,
        explicitPractitionerId: practitionerId,
      }
    );

    this.isUpdatingConsultancy.set(true);
    try {
      const res = await this.apiService.Post<number>(ApiEndPoints.BookConsultancy, payload, { showLoader: true });
      if (res?.isSuccess) {
        this.consultancies.update(list =>
          list.map(c =>
            c.consultancyId === consultancyId
              ? {
                ...c,
                consultancyDate,
                startTime: startTime ?? c.startTime,
                endTime: endTime ?? c.endTime,
                assignedPractitionerId: payload.assignedPractitionerId ?? practitionerId ?? null,
              }
              : c
          )
        );
        this.isUpdatingConsultancy.set(false);
        this.closeEditConsultancyModal();
        this.alertService.toastSuccess(res.message || 'Consultancy updated successfully!');
        void this.loadConsultancies();
      } else {
        this.alertService.toastError(res?.message || 'Failed to update consultancy.');
      }
    } catch (err: any) {
      this.alertService.toastError(err?.error?.message || 'Unable to update consultancy. Please try again.');
    } finally {
      this.isUpdatingConsultancy.set(false);
    }
  }

  async cancelConsultancy(item: PatientConsultancyDetails): Promise<void> {
    if (!this.canEditConsultationList()) {
      this.alertService.toastError('You do not have permission to cancel consultancies.');
      return;
    }
    const consultancyId = Number(item?.consultancyId ?? 0);
    if (consultancyId <= 0 || (item?.consultancyStatus || '').trim().toLowerCase() === 'cancelled') {
      return;
    }

    const confirmResult = await this.alertService.confirm(
      'Cancel Consultation?',
      `Are you sure you want to cancel consultation for ${item.fullName || 'this patient'}?`,
      'Yes, Cancel',
      'Keep Booking'
    );
    if (!confirmResult?.isConfirmed) return;

    this.cancellingConsultancyId.set(consultancyId);
    try {
      const res = await this.relationshipService.cancelConsultancyBooking(consultancyId);
      if (res?.isSuccess) {
        this.consultancies.update(list =>
          list.map(c =>
            c.consultancyId === consultancyId ? { ...c, consultancyStatus: 'Cancelled' } : c
          )
        );
        this.alertService.toastSuccess(res.message || 'Consultancy cancelled successfully!');
        void this.loadConsultancies();
      } else {
        this.alertService.toastError(res?.message || 'Failed to cancel consultancy.');
      }
    } catch (err: any) {
      this.alertService.toastError(err?.error?.message || 'Unable to cancel consultancy. Please try again.');
    } finally {
      this.cancellingConsultancyId.set(null);
    }
  }

  closeEditConsultancyModal(): void {
    closeBootstrapModal('consultancyEditModal', isPlatformBrowser(this.platformId), this.editConsultancyModalCloseBtn?.nativeElement, () => {
      this.selectedEditConsultancy.set(null);
      this.editConsultancySlots.set([]);
      this.editConsultancySlotId.set(null);
    });
  }
}
