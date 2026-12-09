import { Component, ElementRef, OnInit, PLATFORM_ID, ViewChild, effect, inject, signal, computed, output, HostListener } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { ApiService } from '../../../services/api.service';
import { ApiEndPoints } from '../../../helper/api-endpoints';
import {
  DateHelper,
  closeBootstrapModal,
  findMatchingSlotId,
  parsePositiveId
} from '../../../helper/utilities';
import { SweetAlertService } from '../../../services/sweet-alert.service';
import { Authservice } from '../../../services/authservice';
import { ClinicRelationshipService } from '../../../services/clinic-relationship.service';
import { ClinicPermissionService } from '../../../services/clinic-permission.service';
import {
  TodayAppointmentScheduleItem,
  AppointmentAddOnItem,
  PaymentSelectableItem,
  PaymentModel,
  PaymentAddOnModel,
  TreatmentSlot
} from '../../../models/doctor-dashboard.model';
import { SharedModule } from '../../../shared/shared-module';

@Component({
  selector: 'app-appointmentlist',
  standalone: true,
  imports: [SharedModule],
  templateUrl: './appointmentlist.html',
  styleUrl: './appointmentlist.css',
})
export class Appointmentlist implements OnInit {
  readonly Math = Math;
  private apiService = inject(ApiService);
  private alertService = inject(SweetAlertService);
  private authService = inject(Authservice);
  private relationshipService = inject(ClinicRelationshipService);
  private permissionService = inject(ClinicPermissionService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private platformId = inject(PLATFORM_ID);

  readonly canAddTreatment = computed(() => this.permissionService.canAdd('schedule-treatment'));
  readonly canEditAppointmentList = computed(() =>
    this.permissionService.canEdit('appointment-list') || this.permissionService.canEdit('appointments')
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
    this.loadAppointments();
  });

  // Events emitted to parent (if hosted inside tabs)
  readonly backToDashboard = output<void>();

  // Data signals
  appointments = signal<TodayAppointmentScheduleItem[]>([]);
  isLoading = signal<boolean>(false);
  isUpdatingPayment = signal<boolean>(false);

  // Filters
  searchQuery = signal<string>('');
  statusFilter = signal<string>('all');
  paymentFilter = signal<string>('all');
  dateRangePreset = signal<'today' | 'week' | 'month' | 'all'>('all');

  // Selected item for payment modal
  selectedPaymentItem = signal<TodayAppointmentScheduleItem | null>(null);
  paymentItems = signal<PaymentSelectableItem[]>([]);
  isPaymentDropdownOpen = signal<boolean>(false);
  activePaymentTarget = signal<'main' | 'addon'>('main');
  activePaymentId = signal<number | null>(null);
  activeServiceLabel = signal<string>('Treatment');
  paymentAmount = signal<number>(0);
  paymentMode = signal<string>('Cash');
  paymentStatusInput = signal<string>('Paid');

  // Selected item for edit appointment modal
  @ViewChild('editAppointmentModalCloseBtn') editAppointmentModalCloseBtn?: ElementRef<HTMLButtonElement>;
  selectedEditAppointment = signal<TodayAppointmentScheduleItem | null>(null);
  editAppointmentDate = signal<string>('');
  editAppointmentStartTime = signal<string>('');
  editAppointmentEndTime = signal<string>('');
  editAppointmentPractitionerId = signal<number | null>(null);
  editPractitioners = signal<{ id: number; name: string }[]>([]);
  isLoadingEditPractitioners = signal<boolean>(false);
  editAppointmentSlots = signal<TreatmentSlot[]>([]);
  editAppointmentSlotId = signal<number | null>(null);
  isLoadingEditSlots = signal<boolean>(false);
  isUpdatingAppointment = signal<boolean>(false);
  cancellingAppointmentId = signal<number | null>(null);

  isAllSelected = computed(() => {
    const unpaid = this.paymentItems().filter(x => !x.isAlreadyPaid);
    return unpaid.length > 0 && unpaid.every(x => x.selected);
  });

  selectedCount = computed(() => {
    return this.paymentItems().filter(x => x.selected).length;
  });

  totalUnpaidAmount = computed(() => {
    return this.paymentItems().filter(x => !x.isAlreadyPaid).reduce((s, x) => s + x.amount, 0);
  });

  // Pagination
  currentPage = signal<number>(1);
  pageSize = signal<number>(10);

  // Status & payment helpers
  isMainDue(item: TodayAppointmentScheduleItem): boolean {
    const s = item.paymentStatus?.trim().toLowerCase();
    return !s || s === 'due' || s === 'partiallypaid';
  }

  isIndividualAddOnDue(addon: AppointmentAddOnItem): boolean {
    const s = (addon.paymentStatus || '').trim().toLowerCase();
    return !s || s === 'due' || s === 'partiallypaid';
  }

  isAddOnDue(item: TodayAppointmentScheduleItem): boolean {
    if (item.addOns && item.addOns.length > 0) {
      return item.addOns.some(a => this.isIndividualAddOnDue(a));
    }
    if (!item.hasAddOnTreatment) return false;
    const s = item.addOnPaymentStatus?.trim().toLowerCase();
    return !s || s === 'due' || s === 'partiallypaid';
  }

  isBothPaid(item: TodayAppointmentScheduleItem): boolean {
    const mainPaid = item.paymentStatus?.trim().toLowerCase() === 'paid';
    if (!mainPaid) return false;
    if (item.addOns && item.addOns.length > 0) {
      return item.addOns.every(a => {
        const s = (a.paymentStatus || '').trim().toLowerCase();
        return s === 'paid';
      });
    }
    if (!item.hasAddOnTreatment) {
      return !!mainPaid;
    }
    const addOnPaid = item.addOnPaymentStatus?.trim().toLowerCase() === 'paid';
    return !!mainPaid && !!addOnPaid;
  }

  // Computed filtered list
  filteredAppointments = computed<TodayAppointmentScheduleItem[]>(() => {
    const list = this.appointments();
    const query = this.searchQuery().toLowerCase().trim();
    const status = this.statusFilter();
    const payment = this.paymentFilter();

    return list.filter(item => {
      // Search match (name, mobile, patient ID, appointment ID)
      const nameMatch = !query ||
        (item.fullName && item.fullName.toLowerCase().includes(query)) ||
        (item.mobile && item.mobile.includes(query)) ||
        (item.patientId && String(item.patientId).includes(query)) ||
        (item.appointmentId && String(item.appointmentId).includes(query));

      // Status match
      let statusMatch = true;
      if (status !== 'all') {
        statusMatch = (item.appointmentStatus || '').toLowerCase() === status.toLowerCase();
      }

      // Payment match
      let paymentMatch = true;
      if (payment === 'Paid') {
        paymentMatch = this.isBothPaid(item);
      } else if (payment === 'Due') {
        paymentMatch = (item.paymentStatus || 'Due').trim().toLowerCase() === 'due';
      } else if (payment === 'PartiallyPaid') {
        paymentMatch = (item.paymentStatus || '').trim().toLowerCase() === 'partiallypaid';
      } else if (payment === 'addon-due') {
        paymentMatch = this.isAddOnDue(item);
      }

      return nameMatch && statusMatch && paymentMatch;
    });
  });

  // KPI Metrics computed
  totalCount = computed(() => this.appointments().length);

  todayCount = computed(() => {
    const todayStr = new Date().toISOString().slice(0, 10);
    return this.appointments().filter(a => a.appointmentDate && a.appointmentDate.slice(0, 10) === todayStr).length;
  });

  completedCount = computed(() => {
    return this.appointments().filter(a => (a.appointmentStatus || '').toLowerCase() === 'completed').length;
  });

  pendingPaymentAmount = computed(() => {
    return this.appointments().reduce((sum, a) => {
      let extra = 0;
      if (this.isMainDue(a)) {
        extra += (a.fees || 0);
      }
      if (this.isAddOnDue(a)) {
        extra += (a.addOnFees || 0);
      }
      return sum + extra;
    }, 0);
  });

  pendingPaymentCount = computed(() => {
    return this.appointments().filter(a => !this.isBothPaid(a)).length;
  });

  // Paged list
  totalPages = computed(() => {
    const count = this.filteredAppointments().length;
    return Math.max(1, Math.ceil(count / this.pageSize()));
  });

  pagedAppointments = computed(() => {
    const list = this.filteredAppointments();
    const start = (this.currentPage() - 1) * this.pageSize();
    return list.slice(start, start + this.pageSize());
  });

  ngOnInit(): void {
    void this.loadPractitionerFilterOptions();
    this.loadAppointments();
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
    void this.loadAppointments();
  }

  setDatePreset(preset: 'today' | 'week' | 'month' | 'all'): void {
    this.dateRangePreset.set(preset);
    this.currentPage.set(1);
    this.loadAppointments();
  }

  async loadAppointments(): Promise<void> {
    this.isLoading.set(true);

    let fromDate: string | undefined;
    let toDate: string | undefined;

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

    const routeBranchId = this.route.snapshot.queryParamMap.get('branchId');
    if (this.authService.hasUnauthorizedBranchlessReceptionistScope(routeBranchId)) {
      this.appointments.set([]);
      this.isLoading.set(false);
      return;
    }

    const payload = this.authService.buildWorkspaceFilterPayload(
      {
        page: 1,
        pageSize: 100,
        fromDate,
        toDate,
      },
      {
        routeBranchId,
        explicitPractitionerId: this.selectedPractitionerId()
      }
    );

    try {
      const res = await this.apiService.Post<TodayAppointmentScheduleItem[]>(
        ApiEndPoints.GetPractitionerAppointments,
        payload
      );

      if (res && res.isSuccess && Array.isArray(res.data)) {
        this.appointments.set(res.data);
      } else {
        this.appointments.set([]);
      }
    } catch (err) {
      console.error('Error loading appointments:', err);
      this.alertService.toastError('Failed to load appointments list.');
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
        ? '/doctor-dashboard/appointments'
        : '/doctor-dashboard/dashboard');
    this.router.navigate([target]);
  }

  toggleSelectAll(checked: boolean): void {
    this.paymentItems.update(items =>
      items.map(it => it.isAlreadyPaid ? it : { ...it, selected: checked })
    );
    this.recalculatePaymentAmount();
  }

  toggleItem(item: PaymentSelectableItem): void {
    if (item.isAlreadyPaid) return;
    this.paymentItems.update(items =>
      items.map(it => it.id === item.id && it.isTreatment === item.isTreatment ? { ...it, selected: !it.selected } : it)
    );
    this.recalculatePaymentAmount();
  }

  recalculatePaymentAmount(): void {
    const total = this.paymentItems().filter(x => x.selected).reduce((s, x) => s + x.amount, 0);
    this.paymentAmount.set(total);
  }

  getDropdownTriggerText(): string {
    const items = this.paymentItems();
    if (!items || items.length === 0) return 'Select item to update';
    if (this.isAllSelected()) {
      return `All Pending Payments (₹${this.totalUnpaidAmount().toLocaleString()})`;
    }
    const selected = items.filter(x => x.selected);
    if (selected.length === 1) {
      const it = selected[0];
      return `${it.name} – ₹${it.amount.toLocaleString()} (${it.isAlreadyPaid ? 'Paid' : 'Due'})`;
    }
    if (selected.length > 1) {
      return `${selected.length} items selected (₹${this.paymentAmount().toLocaleString()})`;
    }
    return 'Select item to update';
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (this.isPaymentDropdownOpen()) {
      const target = event.target as HTMLElement;
      if (target && !target.closest('.payment-select-container')) {
        this.isPaymentDropdownOpen.set(false);
      }
    }
  }

  openPayment(
    item: TodayAppointmentScheduleItem,
    target: 'main' | 'addon' | 'all' = 'main',
    specificAddon?: AppointmentAddOnItem
  ): void {
    this.selectedPaymentItem.set(item);
    this.isPaymentDropdownOpen.set(false);

    const items: PaymentSelectableItem[] = [];

    // Main treatment fee
    const isMainPaid = !this.isMainDue(item);
    items.push({
      id: item.paymentId ?? 0,
      name: 'Treatment Fee',
      amount: item.fees ?? 0,
      isTreatment: true,
      isAlreadyPaid: isMainPaid,
      selected: false
    });

    // Addons
    if (item.addOns && item.addOns.length > 0) {
      item.addOns.forEach(addon => {
        const isAddonPaid = !this.isIndividualAddOnDue(addon);
        items.push({
          id: addon.paymentId ?? 0,
          name: addon.addOnName || 'Add-on Treatment',
          amount: addon.amount ?? 0,
          isTreatment: false,
          isAlreadyPaid: isAddonPaid,
          selected: false
        });
      });
    } else if (item.hasAddOnTreatment && (item.addOnFees ?? 0) > 0) {
      const isAddonPaid = !this.isAddOnDue(item);
      items.push({
        id: item.addOnPaymentId ?? 0,
        name: 'Add-on Treatment',
        amount: item.addOnFees ?? 0,
        isTreatment: false,
        isAlreadyPaid: isAddonPaid,
        selected: false
      });
    }

    // Set initial selection
    if (target === 'all') {
      items.forEach(it => { if (!it.isAlreadyPaid) it.selected = true; });
    } else if (target === 'addon' && specificAddon) {
      const match = items.find(it => !it.isTreatment && it.id === specificAddon.paymentId);
      if (match) match.selected = true;
      else {
        const firstUnpaidAddon = items.find(it => !it.isTreatment && !it.isAlreadyPaid);
        if (firstUnpaidAddon) firstUnpaidAddon.selected = true;
      }
    } else if (target === 'addon') {
      const firstUnpaidAddon = items.find(it => !it.isTreatment && !it.isAlreadyPaid);
      if (firstUnpaidAddon) firstUnpaidAddon.selected = true;
    } else {
      const mainIt = items.find(it => it.isTreatment);
      if (mainIt && !mainIt.isAlreadyPaid) {
        mainIt.selected = true;
      } else {
        const firstUnpaid = items.find(it => !it.isAlreadyPaid);
        if (firstUnpaid) firstUnpaid.selected = true;
      }
    }

    this.paymentItems.set(items);

    const isAddon = target === 'addon';
    const paymentId = isAddon
      ? (specificAddon?.paymentId ?? item.addOnPaymentId)
      : item.paymentId;
    const currentStatus = isAddon
      ? (specificAddon?.paymentStatus ?? item.addOnPaymentStatus)
      : item.paymentStatus;
    const serviceLabel = items.length > 1 ? 'Treatment & Add-ons' : 'Treatment';

    this.activePaymentTarget.set(isAddon ? 'addon' : 'main');
    this.activePaymentId.set(paymentId ?? null);
    this.activeServiceLabel.set(serviceLabel);
    this.paymentStatusInput.set('Paid');
    this.paymentMode.set(specificAddon?.paymentMethod || item.paymentMethod || 'Cash');

    this.recalculatePaymentAmount();
    if (this.paymentAmount() === 0 && items.length <= 1) {
      this.paymentAmount.set(item.fees ?? 0);
    }
  }

  async confirmPayment(): Promise<void> {
    if (!this.canEditAppointmentList()) {
      this.alertService.toastError('You do not have permission to update appointment payments.');
      return;
    }
    const item = this.selectedPaymentItem();
    const pItems = this.paymentItems();
    const status = this.paymentStatusInput()?.trim();

    if (!status) {
      this.alertService.toastWarning('Please select a payment status.');
      return;
    }

    const enteredAmount = Number(this.paymentAmount());
    if (!Number.isFinite(enteredAmount) || enteredAmount < 0 || enteredAmount > 10000) {
      this.alertService.toastWarning('Payment amount must be between ₹0 and ₹10,000.');
      return;
    }

    const method = this.paymentMode();
    let payload: PaymentModel;

    if (item && pItems.length > 1) {
      const selected = pItems.filter(x => x.selected);
      if (selected.length === 0) {
        this.alertService.toastWarning('Please select at least one item to update.');
        return;
      }

      const treatmentItem = selected.find(x => x.isTreatment);
      const addOnItems = selected.filter(x => !x.isTreatment);

      if (treatmentItem) {
        payload = {
          paymentId: treatmentItem.id,
          amount: treatmentItem.amount,
          status: status,
          paymentMethod: method,
          addOns: addOnItems.map(ao => ({
            paymentId: ao.id,
            amount: ao.amount,
            status: status,
            paymentMethod: method
          }))
        };
      } else {
        const firstAddon = addOnItems[0];
        const remainingAddons = addOnItems.slice(1);
        payload = {
          paymentId: firstAddon.id,
          amount: firstAddon.amount,
          status: status,
          paymentMethod: method,
          addOns: remainingAddons.map(ao => ({
            paymentId: ao.id,
            amount: ao.amount,
            status: status,
            paymentMethod: method
          }))
        };
      }
    } else {
      const paymentId = this.activePaymentId();
      if (!paymentId) {
        this.alertService.toastError('No linked payment transaction found.');
        return;
      }
      const amount = this.paymentAmount();
      payload = {
        paymentId: paymentId,
        amount: amount > 0 ? amount : (item?.fees ?? 0),
        status: status,
        paymentMethod: method,
        addOns: []
      };
    }

    this.isUpdatingPayment.set(true);
    try {
      const res = await this.apiService.Post<any>(
        ApiEndPoints.UpdatePayment,
        payload
      );

      if (res && res.isSuccess) {
        const updatedIds = new Set<number>();
        if (payload.paymentId) updatedIds.add(payload.paymentId);
        if (payload.addOns) {
          payload.addOns.forEach(ao => { if (ao.paymentId) updatedIds.add(ao.paymentId); });
        }

        this.appointments.update(list =>
          list.map(a => {
            let updatedA = { ...a };
            if (a.paymentId && updatedIds.has(a.paymentId)) {
              updatedA = { ...updatedA, paymentStatus: status, paymentMethod: method };
            }
            if (a.addOnPaymentId && updatedIds.has(a.addOnPaymentId)) {
              updatedA = { ...updatedA, addOnPaymentStatus: status };
            }
            if (a.addOns && a.addOns.length > 0) {
              updatedA = {
                ...updatedA,
                addOns: a.addOns.map(ao =>
                  ao.paymentId && updatedIds.has(ao.paymentId)
                    ? { ...ao, paymentStatus: status, paymentMethod: method }
                    : ao
                )
              };
            }
            return updatedA;
          })
        );

        this.alertService.toastSuccess('Payment status updated successfully!');
        this.loadAppointments();
      } else {
        this.alertService.toastError(res?.message || 'Failed to update payment.');
      }
    } catch (err) {
      console.error('Error updating payment:', err);
      this.alertService.toastError('Unable to update payment. Please try again.');
    } finally {
      this.isUpdatingPayment.set(false);
    }
  }

  formatAppointmentTime(raw?: string | null): string {
    return DateHelper.formatDisplayTime(raw);
  }

  onEditPractitionerChange(val: number | string | null): void {
    const pid = parsePositiveId(val);
    this.editAppointmentPractitionerId.set(pid);
    const target = this.selectedEditAppointment();
    void this.loadEditAppointmentSlots(this.editAppointmentDate(), pid, target?.clinicBranchId ?? null);
  }

  onEditAppointmentDateChange(val: string): void {
    this.editAppointmentDate.set(val);
    const target = this.selectedEditAppointment();
    void this.loadEditAppointmentSlots(val, this.editAppointmentPractitionerId(), target?.clinicBranchId ?? null, true);
  }

  onEditAppointmentSlotSelected(val: number | string | null): void {
    const slotId = parsePositiveId(val);
    this.editAppointmentSlotId.set(slotId);
    const matched = this.editAppointmentSlots().find(s => s.slotId === slotId);
    if (matched) {
      this.editAppointmentStartTime.set(matched.startTime);
      this.editAppointmentEndTime.set(matched.endTime);
    } else {
      this.editAppointmentStartTime.set('');
      this.editAppointmentEndTime.set('');
    }
  }

  private async loadEditAppointmentSlots(
    date?: string | null,
    practitionerId?: number | null,
    branchId?: number | null,
    clearTimesIfUnmatched = false
  ): Promise<void> {
    const normalizedDate = DateHelper.toDateInputValue(date);
    if (!normalizedDate) {
      this.editAppointmentSlots.set([]);
      this.editAppointmentSlotId.set(null);
      return;
    }

    this.isLoadingEditSlots.set(true);
    try {
      const routeBranchId = this.route.snapshot.queryParamMap.get('branchId');
      const resolvedBranch = parsePositiveId(branchId) ?? this.authService.getActiveClinicBranchId(routeBranchId);
      let query = '';
      const isClinicSlotScope = this.authService.isReceptionistWorkspace() || this.authService.canAssignPractitioner();

      if (isClinicSlotScope) {
        const clinicId = await this.relationshipService.resolveCurrentClinicId();
        if (clinicId > 0) {
          const branchQuery = resolvedBranch && resolvedBranch > 0 ? `&branchId=${resolvedBranch}` : '';
          query = `clinicId=${clinicId}${branchQuery}&date=${encodeURIComponent(normalizedDate)}`;
        }
      }

      if (!query) {
        const pid = parsePositiveId(practitionerId) ?? parsePositiveId(this.authService.getEffectivePractitionerId() ?? null);
        if (pid && pid > 0) {
          query = `practitionerId=${pid}&date=${encodeURIComponent(normalizedDate)}`;
        } else {
          const clinicId = await this.relationshipService.resolveCurrentClinicId();
          if (clinicId > 0) {
            const branchQuery = resolvedBranch && resolvedBranch > 0 ? `&branchId=${resolvedBranch}` : '';
            query = `clinicId=${clinicId}${branchQuery}&date=${encodeURIComponent(normalizedDate)}`;
          }
        }
      }

      let slots: TreatmentSlot[] = [];
      if (query) {
        const res = await this.apiService.Get<any>(`${ApiEndPoints.GetAvailableAppointmentSlots}?${query}`);
        if (res?.isSuccess && res.data) {
          const raw = Array.isArray(res.data) ? res.data : [res.data];
          slots = raw
            .map((s: any) => ({
              slotId: Number(s.slotId ?? s.SlotId ?? s.id ?? 0),
              slotDate: String(s.slotDate ?? s.SlotDate ?? normalizedDate),
              startTime: String(s.startTime ?? s.StartTime ?? ''),
              endTime: String(s.endTime ?? s.EndTime ?? ''),
              maxCapacity: Number(s.maxCapacity ?? s.MaxCapacity ?? 0),
              currentBookings: Number(s.currentBookings ?? s.CurrentBookings ?? 0),
              remainingSpots: Number(s.remainingSpots ?? s.RemainingSpots ?? 0),
              isOpen: Boolean(s.isOpen ?? s.IsOpen ?? true)
            }))
            .filter((s: TreatmentSlot) => s.slotId > 0 && s.isOpen);
        }
      }

      this.editAppointmentSlots.set(slots);
      const slotOptions = slots.map(s => ({
        id: s.slotId,
        startTime: s.startTime,
        endTime: s.endTime,
        isActive: s.isOpen
      }));
      const matchedId = findMatchingSlotId(
        slotOptions,
        this.editAppointmentStartTime(),
        this.editAppointmentEndTime()
      );
      this.editAppointmentSlotId.set(matchedId);
      if (matchedId) {
        const matched = slots.find(s => s.slotId === matchedId);
        if (matched) {
          this.editAppointmentStartTime.set(matched.startTime);
          this.editAppointmentEndTime.set(matched.endTime);
        }
      } else if (clearTimesIfUnmatched && slots.length > 0) {
        this.editAppointmentStartTime.set('');
        this.editAppointmentEndTime.set('');
      }
    } finally {
      this.isLoadingEditSlots.set(false);
    }
  }

  async openEditAppointment(item: TodayAppointmentScheduleItem): Promise<void> {
    if (!this.canEditAppointmentList()) {
      this.alertService.toastError('You do not have permission to edit treatments.');
      return;
    }
    const appointmentId = Number(item?.appointmentId ?? 0);
    if (appointmentId <= 0) {
      this.alertService.toastError('No linked appointment record found.');
      return;
    }

    const dateVal = DateHelper.toDateInputValue(item.appointmentDate);
    const practitionerId = parsePositiveId(item.assignedPractitionerId ?? null);
    this.selectedEditAppointment.set(item);
    this.editAppointmentDate.set(dateVal);
    this.editAppointmentStartTime.set(item.startTime || '');
    this.editAppointmentEndTime.set(item.endTime || '');
    this.editAppointmentPractitionerId.set(practitionerId);
    this.editAppointmentSlots.set([]);
    this.editAppointmentSlotId.set(null);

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

    await this.loadEditAppointmentSlots(dateVal, practitionerId, item.clinicBranchId ?? null);
  }

  async submitAppointmentUpdate(): Promise<void> {
    if (!this.canEditAppointmentList()) {
      this.alertService.toastError('You do not have permission to update treatments.');
      return;
    }
    const target = this.selectedEditAppointment();
    const appointmentId = Number(target?.appointmentId ?? 0);
    if (!target || appointmentId <= 0) {
      this.alertService.toastError('No linked appointment record found.');
      return;
    }

    const appointmentDate = (this.editAppointmentDate() || '').trim();
    const startTime = DateHelper.toApiTimeString(this.editAppointmentStartTime()) || null;
    const endTime = DateHelper.toApiTimeString(this.editAppointmentEndTime()) || null;

    if (!appointmentDate) {
      this.alertService.toastWarning('Please select an appointment date.');
      return;
    }
    if ((startTime && !endTime) || (!startTime && endTime)) {
      this.alertService.toastWarning('Please enter both start time and end time.');
      return;
    }
    if (startTime && endTime && startTime >= endTime) {
      this.alertService.toastWarning('End time must be after start time.');
      return;
    }

    const routeBranchId = this.route.snapshot.queryParamMap.get('branchId');
    const explicitBranchId = parsePositiveId(target.clinicBranchId ?? null) ?? this.authService.getActiveClinicBranchId(routeBranchId);
    const practitionerId = this.canFilterByPractitioner()
      ? this.editAppointmentPractitionerId()
      : (parsePositiveId(target.assignedPractitionerId ?? null) ?? parsePositiveId(this.authService.getEffectivePractitionerId() ?? null));

    const payload = this.authService.buildWorkspaceFilterPayload(
      {
        id: appointmentId,
        appointmentId,
        patientId: target.patientId,
        appointmentDate,
        appointmentSlotId: this.editAppointmentSlotId() ?? 0,
        startTime,
        endTime,
        bookingType: 'Treatment',
        amount: target.fees ?? 0,
        assignedPractitionerId: practitionerId,
      },
      {
        explicitBranchId,
        explicitPractitionerId: practitionerId,
      }
    );

    this.isUpdatingAppointment.set(true);
    try {
      const res = await this.apiService.Post<any>(ApiEndPoints.BookAppointment, payload);
      if (res?.isSuccess) {
        this.appointments.update(list =>
          list.map(a =>
            a.appointmentId === appointmentId
              ? {
                  ...a,
                  appointmentDate,
                  startTime: startTime ?? a.startTime,
                  endTime: endTime ?? a.endTime,
                  assignedPractitionerId: payload.assignedPractitionerId ?? practitionerId ?? null,
                }
              : a
          )
        );
        this.isUpdatingAppointment.set(false);
        this.closeEditAppointmentModal();
        this.alertService.toastSuccess(res.message || 'Treatment appointment updated successfully!');
        void this.loadAppointments();
      } else {
        this.alertService.toastError(res?.message || 'Failed to update treatment appointment.');
      }
    } catch (err: any) {
      this.alertService.toastError(err?.error?.message || 'Unable to update treatment appointment. Please try again.');
    } finally {
      this.isUpdatingAppointment.set(false);
    }
  }

  async cancelAppointment(item: TodayAppointmentScheduleItem): Promise<void> {
    if (!this.canEditAppointmentList()) {
      this.alertService.toastError('You do not have permission to cancel treatments.');
      return;
    }
    const appointmentId = Number(item?.appointmentId ?? 0);
    if (appointmentId <= 0 || (item?.appointmentStatus || '').trim().toLowerCase() === 'cancelled') {
      return;
    }

    const confirmResult = await this.alertService.confirm(
      'Cancel Treatment?',
      `Are you sure you want to cancel treatment appointment for ${item.fullName || 'this patient'}?`,
      'Yes, Cancel',
      'Keep Booking'
    );
    if (!confirmResult?.isConfirmed) return;

    const routeBranchId = this.route.snapshot.queryParamMap.get('branchId');
    const explicitBranchId = parsePositiveId(item.clinicBranchId ?? null) ?? this.authService.getActiveClinicBranchId(routeBranchId);
    const payload = this.authService.buildWorkspaceFilterPayload(
      {
        id: appointmentId,
        appointmentId,
        status: 'Cancelled',
      },
      {
        explicitBranchId,
        explicitPractitionerId: parsePositiveId(item.assignedPractitionerId ?? null),
      }
    );

    this.cancellingAppointmentId.set(appointmentId);
    try {
      const res = await this.apiService.Post<any>(ApiEndPoints.DoctorUpdateAppointmentStatus, payload);
      if (res?.isSuccess) {
        this.appointments.update(list =>
          list.map(a =>
            a.appointmentId === appointmentId ? { ...a, appointmentStatus: 'Cancelled' } : a
          )
        );
        this.alertService.toastSuccess(res.message || 'Treatment appointment cancelled successfully!');
        void this.loadAppointments();
      } else {
        this.alertService.toastError(res?.message || 'Failed to cancel treatment appointment.');
      }
    } catch (err: any) {
      this.alertService.toastError(err?.error?.message || 'Unable to cancel treatment appointment. Please try again.');
    } finally {
      this.cancellingAppointmentId.set(null);
    }
  }

  closeEditAppointmentModal(): void {
    closeBootstrapModal('appointmentEditModal', isPlatformBrowser(this.platformId), this.editAppointmentModalCloseBtn?.nativeElement, () => {
      this.selectedEditAppointment.set(null);
      this.editAppointmentSlots.set([]);
      this.editAppointmentSlotId.set(null);
    });
  }
}
