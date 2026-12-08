import { Component, OnInit, effect, inject, signal, computed, output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { ApiService } from '../../../services/api.service';
import { ApiEndPoints } from '../../../helper/api-endpoints';
import { SweetAlertService } from '../../../services/sweet-alert.service';
import { Authservice } from '../../../services/authservice';
import { ClinicRelationshipService } from '../../../services/clinic-relationship.service';
import { ClinicPermissionService } from '../../../services/clinic-permission.service';
import { PatientConsultancyDetails } from '../../../models/doctor-dashboard.model';

@Component({
  selector: 'app-consultancy-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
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
  dateRangePreset = signal<'today' | 'week' | 'month' | 'all'>('all');
  customFromDate = signal<string>('');
  customToDate = signal<string>('');

  // Selected item for payment modal
  selectedPaymentItem = signal<PatientConsultancyDetails | null>(null);
  paymentAmount = signal<number>(1000);
  paymentMode = signal<string>('Cash');
  paymentStatusInput = signal<string>('Paid');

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
        payload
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
    this.paymentAmount.set(item.fees || 1000);
    const currentPay =
      item.paymentStatus === 'Paid' || item.paymentStatus === 'Due' || item.paymentStatus === 'PartiallyPaid'
        ? item.paymentStatus
        : 'Paid';
    this.paymentStatusInput.set(currentPay);
  }

  confirmPayment(): void {
    if (!this.canEditConsultationList()) {
      this.alertService.toastError('You do not have permission to edit consultation payments.');
      return;
    }
    const item = this.selectedPaymentItem();
    if (!item) return;

    // Update in local state
    this.consultancies.update(list =>
      list.map(c =>
        c.patientId === item.patientId
          ? { ...c, paymentStatus: this.paymentStatusInput(), fees: this.paymentAmount() }
          : c
      )
    );
    this.alertService.toastSuccess('Payment status updated successfully!');
  }
}
