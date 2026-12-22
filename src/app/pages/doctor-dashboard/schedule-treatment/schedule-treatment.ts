import { Component, OnInit, OnDestroy, ElementRef, HostListener, PLATFORM_ID, signal, computed, inject, effect } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule, ActivatedRoute } from '@angular/router';
import {
  DoctorPatient,
  DoctorTreatmentPlan,
  PatientSearchItem,
  BookAppointmentRequest,
  BookConsultancyByProviderRequest,
  AppointmentBookedResponse,
  UserSubscriptionViewModel,
  ProviderSubscriptionPlanItem,
  WeeklyAppointmentSelectionViewModel,
  CreateWeeklyAppointmentsViewModel,
  WeeklyAppointmentsBookedViewModel,
  SubscriptionSummaryDto,
  SlotTemplateDto,
  PatientAppointmentDetailsDto,
  TreatmentSlot,
  PractitionerOption,
  ScheduledBooking,
  WeeklyDraftSession
} from '../../../models/doctor-dashboard.model';
import { SweetAlertService } from '../../../services/sweet-alert.service';
import { ApiService } from '../../../services/api.service';
import { Authservice } from '../../../services/authservice';
import { ClinicRelationshipService } from '../../../services/clinic-relationship.service';
import { ClinicPermissionService } from '../../../services/clinic-permission.service';
import { ClinicBranchDto } from '../../../models/clinic.model';
import { ApiEndPoints } from '../../../helper/api-endpoints';
import { ConsultancySlotOption, DateHelper, DefaultFee } from '../../../helper/utilities';
import { SharedModule } from '../../../shared/shared-module';

@Component({
  selector: 'app-schedule-treatment',
  standalone: true,
  imports: [SharedModule],
  templateUrl: './schedule-treatment.html',
  styleUrl: './schedule-treatment.css',
})
export class ScheduleTreatment implements OnInit, OnDestroy {
  private alertService = inject(SweetAlertService);
  private apiService = inject(ApiService);
  private auth = inject(Authservice);
  private relationshipService = inject(ClinicRelationshipService);
  private route = inject(ActivatedRoute);
  private elRef = inject(ElementRef);
  private platformId = inject(PLATFORM_ID);

  private lastWorkspaceKey = '';
  private readonly workspaceReloadEffect = effect(() => {
    const key = this.auth.getWorkspaceKey();
    if (!this.lastWorkspaceKey) {
      this.lastWorkspaceKey = key;
      return;
    }
    if (this.lastWorkspaceKey === key) return;
    this.lastWorkspaceKey = key;
    this.selectedPractitionerId.set(null);
    this.availableSlots.set([]);
    this.selectedSlot.set(null);
    this.selectedConsultancyPractitionerId.set(null);
    this.consultancyAvailableSlots.set([]);
    this.selectedConsultancySlot.set(null);
    void this.initBranchScopeAndData();
  });

  // ─── Active Tab ────────────────────────────────────────────────────────────
  activeTab = signal<'daily' | 'consultancy' | 'weekly' | 'assign-plan' | 'list'>('daily');
  clinicBranches = signal<ClinicBranchDto[]>([]);
  selectedBranchId = signal<number | null>(null);

  // ─── Patient Search & Directory ────────────────────────────────────────────
  patientSearchQuery = signal<string>('');
  selectedPatientId = signal<string | null>(null);
  selectedPatient = signal<DoctorPatient | null>(null);
  isSearchDropdownOpen = signal<boolean>(false);
  patientSearchResults = signal<PatientSearchItem[]>([]);
  isSearchingPatients = signal<boolean>(false);
  selectedPatientItem = signal<PatientSearchItem | null>(null);
  private searchDebounceTimer: ReturnType<typeof setTimeout> | null = null;
  private searchRequestSeq = 0;

  // ─── Daily Treatment Form (Booking Details Only) ───────────────────────────
  practitioners = signal<PractitionerOption[]>([]);
  selectedPractitionerId = signal<number | null>(null);
  isLoadingPractitioners = signal<boolean>(false);

  treatmentDate = signal<string>(this.getTodayDateString());
  availableSlots = signal<TreatmentSlot[]>([]);
  isLoadingSlots = signal<boolean>(false);
  selectedSlot = signal<TreatmentSlot | null>(null);

  visitType = signal<'Clinic' | 'Home'>('Clinic');
  homeVisitAddress = signal<string>('');

  treatmentFee = signal<number | null>(null);
  treatmentPaymentStatus = signal<'Paid' | 'Due'>('Paid');
  paymentMode = signal<'UPI' | 'Cash' | 'Card' | 'NetBanking'>('UPI');
  isBookingTreatment = signal<boolean>(false);

  private slotsRequestSeq = 0;

  // ─── Consultation Form (BookConsultancyByProvider) ─────────────────────────
  consultancyDate = signal<string>(this.getTodayDateString());
  selectedConsultancyPractitionerId = signal<number | null>(null);
  consultancyAvailableSlots = signal<ConsultancySlotOption[]>([]);
  isLoadingConsultancySlots = signal<boolean>(false);
  selectedConsultancySlot = signal<ConsultancySlotOption | null>(null);
  consultancyVisitType = signal<'Clinic' | 'Home'>('Clinic');
  consultancyHomeVisitAddress = signal<string>('');
  consultancyFee = signal<number>(DefaultFee);
  consultancyPaymentMode = signal<'UPI' | 'Cash' | 'Card' | 'NetBanking'>('UPI');
  consultancyPaymentStatus = signal<'Paid' | 'Due'>('Paid');
  consultancyChiefComplaint = signal<string>('');
  isBookingConsultancy = signal<boolean>(false);
  private consultancySlotsRequestSeq = 0;

  // ─── Weekly Plan Scheduler (Accordion) ─────────────────────────────────────
  expandedPlanId = signal<string | null>(null);
  weeklyDraftSessions = signal<WeeklyDraftSession[]>([]);
  isSavingWeeklySchedule = signal<boolean>(false);
  slotTemplates = signal<SlotTemplateDto[]>([]);
  isLoadingSlotTemplates = signal<boolean>(false);
  activeSubscriptionSummary = signal<SubscriptionSummaryDto | null>(null);
  isLoadingPatientData = signal<boolean>(false);

  // ─── Assign Plan Form ──────────────────────────────────────────────────────
  availablePlans = signal<ProviderSubscriptionPlanItem[]>([]);
  isLoadingPlans = signal<boolean>(false);
  selectedPlanId = signal<number | null>(null);
  isAssigningPlan = signal<boolean>(false);
  selectedPlan = computed(() => this.availablePlans().find(p => p.id === this.selectedPlanId()) || null);

  newPlanTitle = signal<string>('');
  newPlanSessions = signal<number>(1);
  newPlanWeeks = signal<number>(4);
  newPlanPrice = signal<number>(0);
  newPlanPaymentType = signal<'full' | 'advance' | 'due'>('full');
  newPlanAdvance = signal<number>(0);
  newPlanPaymentMode = signal<'UPI' | 'Cash' | 'Card' | 'NetBanking'>('UPI');

  // ─── Patients Data ─────────────────────────────────────────────────────────
  patients = signal<DoctorPatient[]>([]);

  // ─── Treatment Plans Data ──────────────────────────────────────────────────
  treatmentPlans = signal<DoctorTreatmentPlan[]>([]);

  // ─── Scheduled Bookings Ledger ─────────────────────────────────────────────
  scheduledBookings = signal<ScheduledBooking[]>([]);

  // ─── Computed Properties ───────────────────────────────────────────────────

  patientBookings = computed<ScheduledBooking[]>(() => {
    const p = this.selectedPatient();
    if (!p) return [];
    return this.scheduledBookings().filter(b => b.patientId === p.id);
  });

  patientPendingAmount = computed<number>(() => {
    return this.patientBookings().reduce((sum, b) => sum + (b.balanceDue || 0), 0);
  });

  patientActivePlan = computed<DoctorTreatmentPlan | null>(() => {
    const p = this.selectedPatient();
    if (!p) return null;
    return this.treatmentPlans().find(plan => plan.patientId === p.id && plan.status === 'In Progress') || null;
  });

  patientAllPlans = computed<DoctorTreatmentPlan[]>(() => {
    const p = this.selectedPatient();
    if (!p) return [];
    return this.treatmentPlans().filter(plan => plan.patientId === p.id);
  });

  activePlanDetails = computed<{
    planName: string;
    totalSessions: number;
    completedSessions: number;
    remainingSessions: number;
    userSubscriptionId: number;
  } | null>(() => {
    const pt = this.selectedPatient();
    if (!pt) return null;

    const plan = this.patientActivePlan();
    const sub = this.activeSubscriptionSummary();

    if (plan) {
      const matchesSub = !!sub && (plan.userSubscriptionId === sub.id || plan.planCode === `PLN-${sub.planId}`);
      const total = Number(matchesSub ? sub.totalSessions : plan.totalSessions) || 0;
      const completed = Number(matchesSub ? sub.completedSessions : plan.completedSessions) || 0;
      const remaining = matchesSub && sub.remainingSessions !== undefined && sub.remainingSessions !== null
        ? Math.max(0, Number(sub.remainingSessions))
        : Math.max(0, total - completed);

      return {
        planName: (matchesSub ? sub.planName : plan.title) || plan.title || 'Treatment Plan',
        totalSessions: total,
        completedSessions: completed,
        remainingSessions: remaining,
        userSubscriptionId: Number(plan.userSubscriptionId ?? (matchesSub ? sub.id : 0)) || 0
      };
    }

    if (sub && this.isSubscriptionActiveStatus(sub.status)) {
      const total = Number(sub.totalSessions) || 0;
      const completed = Number(sub.completedSessions) || 0;
      const remaining = sub.remainingSessions !== undefined && sub.remainingSessions !== null
        ? Math.max(0, Number(sub.remainingSessions))
        : Math.max(0, total - completed);

      return {
        planName: sub.planName || 'Treatment Plan',
        totalSessions: total,
        completedSessions: completed,
        remainingSessions: remaining,
        userSubscriptionId: Number(sub.id) || 0
      };
    }

    return null;
  });

  remainingSessions = computed<number>(() => {
    return this.activePlanDetails()?.remainingSessions ?? 0;
  });

  assignBalanceDue = computed<number>(() => {
    if (this.newPlanPaymentType() === 'due') return this.newPlanPrice();
    if (this.newPlanPaymentType() === 'full') return 0;
    return Math.max(0, this.newPlanPrice() - this.newPlanAdvance());
  });

  // ─── Lifecycle ─────────────────────────────────────────────────────────────

  ngOnInit(): void {
    if (!isPlatformBrowser(this.platformId)) return;

    void this.initBranchScopeAndData();
    this.loadProviderPlans();

    const qp = this.route.snapshot.queryParams;
    if (qp['patientId']) {
      const pt = this.patients().find(p => p.id === qp['patientId'] || p.patientCode === qp['patientId']);
      if (pt) this.selectPatient(pt);
    }
  }

  ngOnDestroy(): void {
    if (this.searchDebounceTimer) {
      clearTimeout(this.searchDebounceTimer);
      this.searchDebounceTimer = null;
    }
    this.searchRequestSeq++;
    this.slotsRequestSeq++;
    this.consultancySlotsRequestSeq++;
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    const searchRow = this.elRef.nativeElement.querySelector('.top-search-row');
    if (searchRow && !searchRow.contains(event.target as Node)) {
      this.isSearchDropdownOpen.set(false);
    }
  }

  // ─── Live Patient Search via Backend API (GetMyPatients, no digit limit) ──

  onPatientSearchChange(query: string): void {
    this.patientSearchQuery.set(query);
    if (this.searchDebounceTimer) {
      clearTimeout(this.searchDebounceTimer);
      this.searchDebounceTimer = null;
    }
    const trimmed = query.trim();
    const currentSeq = ++this.searchRequestSeq;
    if (!trimmed) {
      this.patientSearchResults.set([]);
      this.isSearchingPatients.set(false);
      this.isSearchDropdownOpen.set(false);
      return;
    }
    this.isSearchingPatients.set(true);
    this.isSearchDropdownOpen.set(true);
    this.searchDebounceTimer = setTimeout(async () => {
      try {
        const routeBranchId = this.route.snapshot.queryParamMap.get('branchId');
        if (this.auth.hasUnauthorizedBranchlessReceptionistScope(routeBranchId)) {
          this.patientSearchResults.set([]);
          return;
        }
        const payload = this.auth.buildWorkspaceFilterPayload(
          { search: trimmed, page: 1, pageSize: 20 },
          { routeBranchId, explicitBranchId: this.clinicBranchId }
        );
        const res = await this.apiService.Post<any>(ApiEndPoints.GetMyPatients, payload);
        if (currentSeq !== this.searchRequestSeq) return;
        const items = Array.isArray(res?.data?.items) ? res.data.items : Array.isArray(res?.data) ? res.data : [];
        if (res?.isSuccess && items.length > 0) {
          this.patientSearchResults.set(items as PatientSearchItem[]);
        } else {
          this.patientSearchResults.set([]);
        }
      } catch (e) {
        if (currentSeq !== this.searchRequestSeq) return;
        console.error('Patient search error', e);
        this.patientSearchResults.set([]);
      } finally {
        if (currentSeq === this.searchRequestSeq) {
          this.isSearchingPatients.set(false);
        }
      }
    }, 2500);
  }

  selectPatientFromSearch(item: PatientSearchItem): void {
    debugger;
    const ptCode = `PT-${item.patientId}`;
    const existing = this.patients().find(p => p.id === ptCode || p.patientCode === ptCode);
    const age = item.age && item.age > 0 ? item.age : this.calculateAge(item.dob);
    const lastVisit =
      item.lastVisitDate &&
        !item.lastVisitDate.startsWith('0001-01-01') &&
        !isNaN(new Date(item.lastVisitDate).getTime())
        ? new Date(item.lastVisitDate).toLocaleDateString('en-GB', {
          day: '2-digit',
          month: 'short',
          year: 'numeric'
        })
        : 'N/A';

    const patient: DoctorPatient = {
      id: ptCode,
      patientCode: ptCode,
      fullName: item.fullName || '',
      age,
      gender: item.gender || '',
      phone: item.mobile || '',
      mobile: item.mobile || '',
      email: item.email || '',
      dob: item.dob || undefined,
      address: item.address || undefined,
      city: item.city || undefined,
      state: item.state || undefined,
      photoUrl: item.profileImage || undefined,
      primaryCondition: existing?.primaryCondition,
      currentPlan: existing?.currentPlan,
      status: existing?.status || 'Active',
      sessionsCompleted: existing?.sessionsCompleted ?? 0,
      totalSessions: existing?.totalSessions ?? 0,
      lastVisit,
      notes: (item as any).notes || existing?.notes || undefined
    };

    if (existing) {
      this.patients.update(list => list.map(p => (p.id === existing.id ? patient : p)));
    } else {
      this.patients.update(list => [patient, ...list]);
    }

    this.selectedPatientItem.set(item);
    this.selectPatient(patient);
  }

  private calculateAge(dob?: string | null): number {
    if (!dob) return 0;
    const birth = new Date(dob);
    if (isNaN(birth.getTime())) return 0;
    const today = new Date();
    let age = today.getFullYear() - birth.getFullYear();
    const m = today.getMonth() - birth.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) {
      age--;
    }
    return age >= 0 ? age : 0;
  }

  // ─── Patient Selection ─────────────────────────────────────────────────────

  selectPatient(pt: DoctorPatient): void {
    this.selectedPatientId.set(pt.id);
    this.selectedPatient.set(pt);
    this.patientSearchQuery.set('');
    this.patientSearchResults.set([]);
    this.isSearchDropdownOpen.set(false);
    this.homeVisitAddress.set(this.selectedPatientItem()?.address || pt.address || '');
    this.consultancyHomeVisitAddress.set(this.selectedPatientItem()?.address || pt.address || '');
    this.activeSubscriptionSummary.set(null);
    this.expandedPlanId.set(null);
    this.weeklyDraftSessions.set([]);

    let rawPatientId = this.selectedPatientItem()?.patientId;
    if (!rawPatientId && pt.id) {
      const match = pt.id.match(/\d+/);
      if (match) rawPatientId = parseInt(match[0], 10);
    }

    if (rawPatientId && rawPatientId > 0) {
      this.loadPatientSubscription(rawPatientId);
      this.loadPatientAppointments(rawPatientId);
    } else {
      const plan = this.patientActivePlan();
      if (plan) {
        this.expandedPlanId.set(plan.id);
        this.initWeeklyDraft();
      }
    }
  }

  clearSearch(): void {
    if (this.searchDebounceTimer) {
      clearTimeout(this.searchDebounceTimer);
      this.searchDebounceTimer = null;
    }
    this.searchRequestSeq++;
    this.patientSearchQuery.set('');
    this.patientSearchResults.set([]);
    this.isSearchingPatients.set(false);
    this.isSearchDropdownOpen.set(false);
  }

  getInitials(name: string): string {
    if (!name) return 'PT';
    return name.split(' ').map(n => n[0]).filter(Boolean).slice(0, 2).join('').toUpperCase();
  }

  // ─── Daily Treatment Methods (Practitioners, Slots & Book API) ────────────

  async loadPractitioners(): Promise<void> {
    const branchId = this.clinicBranchId;
    if (
      this.auth.isReceptionistWorkspace() &&
      !this.auth.hasClinicWideReceptionistAccess() &&
      !branchId
    ) {
      this.practitioners.set([]);
      this.selectedPractitionerId.set(null);
      this.availableSlots.set([]);
      this.selectedSlot.set(null);
      this.isLoadingPractitioners.set(false);
      this.isLoadingSlots.set(false);
      this.selectedConsultancyPractitionerId.set(null);
      this.consultancyAvailableSlots.set([]);
      this.selectedConsultancySlot.set(null);
      this.isLoadingConsultancySlots.set(false);
      return;
    }

    if (!this.canAssignPractitioner) {
      const selfId = this.practitionerId;
      const selfName = this.auth.getUserName() || 'Assigned Doctor';
      this.practitioners.set(selfId > 0 ? [{ id: selfId, name: selfName }] : []);
      this.selectedPractitionerId.set(selfId > 0 ? selfId : null);
      this.selectedConsultancyPractitionerId.set(selfId > 0 ? selfId : null);
      this.backfillWeeklyDraftPractitioners();
      this.isLoadingPractitioners.set(false);
      await Promise.all([
        this.loadAvailableSlots(),
        this.loadConsultancySlots()
      ]);
      return;
    }

    this.isLoadingPractitioners.set(true);
    let loaded: PractitionerOption[] = [];
    try {
      const clinicId = await this.relationshipService.resolveCurrentClinicId();
      if (clinicId > 0) {
        const res = await this.relationshipService.getClinicPractitioners(clinicId, 'Active', branchId);
        if (res?.isSuccess && Array.isArray(res.data)) {
          loaded = res.data
            .map((p: any) => ({
              id: Number(p.practitionerId ?? p.id ?? 0),
              name: String(p.practitionerName ?? p.fullName ?? `Practitioner #${p.practitionerId ?? p.id}`).trim()
            }))
            .filter((p: PractitionerOption) => p.id > 0);
        }
      }
    } catch (e) {
      console.error('Error loading clinic practitioners', e);
    } finally {
      this.practitioners.set(loaded);

      if (!this.selectedPractitionerId() && loaded.length > 0) {
        this.selectedPractitionerId.set(loaded[0].id);
      }
      if (!this.selectedConsultancyPractitionerId() && loaded.length > 0) {
        this.selectedConsultancyPractitionerId.set(loaded[0].id);
      }
      this.backfillWeeklyDraftPractitioners();

      this.isLoadingPractitioners.set(false);
      await Promise.all([
        this.loadAvailableSlots(),
        this.loadConsultancySlots()
      ]);
    }
  }

  get roleId(): number | null {
    return this.auth.getRoleId() ?? this.auth.getCurrentUser()?.roleId ?? null;
  }

  private permissionService = inject(ClinicPermissionService);
  readonly canAddSchedule = computed(() => this.permissionService.canAdd('schedule-treatment'));
  readonly canEditSchedule = computed(() => this.permissionService.canEdit('schedule-treatment'));
  readonly canDeleteSchedule = computed(() => this.permissionService.canDelete('schedule-treatment'));
  readonly canWriteSchedule = computed(() => this.canAddSchedule() || this.canEditSchedule());

  get canAssignPractitioner(): boolean {
    return this.auth.canAssignPractitioner();
  }

  get isClinic(): boolean {
    return this.canAssignPractitioner;
  }

  get canChooseBranch(): boolean {
    return this.isClinic && this.auth.canSelectClinicBranch() && this.clinicBranches().length > 0;
  }

  get hasMainClinicOption(): boolean {
    return this.auth.hasMainClinicAccess();
  }

  get clinicId(): number {
    const ws = this.auth.activeWorkspace();
    if (ws && ws.workspaceType !== 'Clinic') {
      return 0;
    }
    const wsClinicId = ws?.clinicId;
    const profId = this.auth.getCurrentProfessionalId();
    const user = this.auth.getCurrentUser();
    const id = wsClinicId || this.auth.getClinicId() || user?.clinicId || user?.ClinicId || (this.isClinic ? profId : null);
    return Number(id || 0);
  }

  get clinicBranchId(): number | null {
    if (this.isClinic && this.auth.canSelectClinicBranch()) {
      const chosen = this.selectedBranchId();
      if (chosen && chosen > 0) {
        return chosen;
      }
      if (this.hasMainClinicOption) {
        return null;
      }
      const firstBranch = this.clinicBranches()[0]?.id;
      if (firstBranch && firstBranch > 0) {
        return firstBranch;
      }
    }
    return this.auth.getActiveClinicBranchId(this.route.snapshot.queryParamMap.get('branchId'));
  }

  private syncBranchSelectionFromWorkspace(): void {
    const initial = this.auth.getActiveClinicBranchId(this.route.snapshot.queryParamMap.get('branchId'));
    this.selectedBranchId.set(initial && initial > 0 ? initial : null);
  }

  async loadClinicBranches(): Promise<void> {
    if (!this.isClinic || !this.auth.canSelectClinicBranch()) {
      this.clinicBranches.set([]);
      return;
    }
    const cid = await this.relationshipService.resolveCurrentClinicId();
    if (cid <= 0) {
      this.clinicBranches.set([]);
      return;
    }
    try {
      const res = await this.relationshipService.getClinicBranches(cid);
      if (res?.isSuccess && Array.isArray(res.data)) {
        const hasMainAccess = this.hasMainClinicOption;
        const assignedIds = this.auth.getAssignedBranchIdsForActiveClinic();
        const activeBranches = res.data.filter(
          b => b.isActive && (hasMainAccess || assignedIds.includes(b.id))
        );
        this.clinicBranches.set(activeBranches);
        const cur = this.selectedBranchId();
        if (!hasMainAccess && (!cur || !activeBranches.some(b => b.id === cur)) && activeBranches.length > 0) {
          this.selectedBranchId.set(activeBranches[0].id);
        }
      } else {
        this.clinicBranches.set([]);
      }
    } catch {
      this.clinicBranches.set([]);
    }
  }

  private async initBranchScopeAndData(): Promise<void> {
    this.syncBranchSelectionFromWorkspace();
    await this.loadClinicBranches();
    await Promise.all([
      this.loadPractitioners(),
      this.loadSlotTemplates()
    ]);
  }

  onBranchChange(branchId: number | null): void {
    const normalized = branchId && Number(branchId) > 0 ? Number(branchId) : null;
    this.selectedBranchId.set(normalized);
    this.selectedPractitionerId.set(null);
    this.availableSlots.set([]);
    this.selectedSlot.set(null);
    this.selectedConsultancyPractitionerId.set(null);
    this.consultancyAvailableSlots.set([]);
    this.selectedConsultancySlot.set(null);
    void this.loadPractitioners();
    void this.loadSlotTemplates();
    for (const s of this.weeklyDraftSessions()) {
      if (s.date) {
        void this.loadDraftRowAvailableSlots(s.id, s.date);
      }
    }
  }

  get practitionerId(): number {
    const selected = this.selectedPractitionerId();
    if (selected && selected > 0) return selected;
    if (this.isClinic) return 0;
    const profId = this.auth.getCurrentProfessionalId();
    const user = this.auth.getCurrentUser();
    const id = this.auth.getPractitionerId() || user?.practitionerId || user?.PractitionerId || profId;
    return Number(id || 0);
  }

  async loadAvailableSlots(): Promise<void> {
    const seq = ++this.slotsRequestSeq;
    const date = this.treatmentDate();
    const today = this.getTodayDateString();

    if (!date || date < today) {
      this.availableSlots.set([]);
      this.selectedSlot.set(null);
      this.isLoadingSlots.set(false);
      return;
    }

    const branchId = this.clinicBranchId;
    if (
      this.auth.isReceptionistWorkspace() &&
      !this.auth.hasClinicWideReceptionistAccess() &&
      !branchId
    ) {
      this.availableSlots.set([]);
      this.selectedSlot.set(null);
      this.isLoadingSlots.set(false);
      return;
    }

    this.isLoadingSlots.set(true);
    try {
      const slots = await this.fetchSlotsByQuery(this.buildAvailableSlotsQuery(date));

      if (seq !== this.slotsRequestSeq) return;

      this.availableSlots.set(slots);

      const prevSlotId = this.selectedSlot()?.slotId;
      const retained = prevSlotId
        ? slots.find(s => s.slotId === prevSlotId && s.isOpen && s.remainingSpots > 0)
        : undefined;
      const firstOpen = retained ?? slots.find(s => s.isOpen && s.remainingSpots > 0) ?? null;
      this.selectedSlot.set(firstOpen);
    } catch (e) {
      if (seq !== this.slotsRequestSeq) return;
      console.error('Error loading treatment slots', e);
      this.availableSlots.set([]);
      this.selectedSlot.set(null);
    } finally {
      if (seq === this.slotsRequestSeq) {
        this.isLoadingSlots.set(false);
      }
    }
  }

  private buildAvailableSlotsQuery(date: string): string {
    const branchId = this.clinicBranchId;
    if (this.isClinic) {
      const cid = this.clinicId;
      const branchQuery = branchId && branchId > 0 ? `&branchId=${branchId}` : '';
      return `clinicId=${cid}${branchQuery}&date=${encodeURIComponent(date)}`;
    }
    const pid = this.selectedPractitionerId() || this.practitionerId;
    return pid && pid > 0
      ? `practitionerId=${pid}&date=${encodeURIComponent(date)}`
      : `date=${encodeURIComponent(date)}`;
  }

  private async fetchSlotsByQuery(query: string): Promise<TreatmentSlot[]> {
    const res = await this.apiService.Get<any>(
      `${ApiEndPoints.GetAvailableAppointmentSlots}?${query}`
    );
    if (res?.isSuccess && res.data) {
      const raw = Array.isArray(res.data) ? res.data : [res.data];
      return raw
        .map((s: any) => ({
          slotId: Number(s.slotId ?? s.SlotId ?? 0),
          slotDate: String(s.slotDate ?? s.SlotDate ?? ''),
          startTime: String(s.startTime ?? s.StartTime ?? ''),
          endTime: String(s.endTime ?? s.EndTime ?? ''),
          maxCapacity: Number(s.maxCapacity ?? s.MaxCapacity ?? 0),
          currentBookings: Number(s.currentBookings ?? s.CurrentBookings ?? 0),
          remainingSpots: Number(s.remainingSpots ?? s.RemainingSpots ?? 0),
          isOpen: Boolean(s.isOpen ?? s.IsOpen ?? true)
        }))
        .filter((s: TreatmentSlot) => s.slotId > 0);
    }
    return [];
  }

  onTreatmentDateChange(date: string): void {
    this.treatmentDate.set(date);
    this.selectedSlot.set(null);
    this.loadAvailableSlots();
  }

  onPractitionerChange(practitionerId: number | string | null): void {
    const numericId = practitionerId !== null && practitionerId !== '' ? Number(practitionerId) : null;
    this.selectedPractitionerId.set(numericId && !isNaN(numericId) ? numericId : null);
    this.selectedSlot.set(null);
    this.loadAvailableSlots();
  }

  onVisitTypeChange(type: 'Clinic' | 'Home'): void {
    this.visitType.set(type);
    if (type === 'Home' && !this.homeVisitAddress().trim()) {
      const addr = this.selectedPatientItem()?.address || this.selectedPatient()?.address || '';
      if (addr) {
        this.homeVisitAddress.set(addr);
      }
    }
  }

  formatSlotTime(t: string): string {
    if (!t) return '';
    const parts = t.split(':');
    let h = parseInt(parts[0], 10);
    if (isNaN(h)) return t;
    const m = parts[1] || '00';
    const ampm = h >= 12 ? 'PM' : 'AM';
    h = h % 12 || 12;
    return `${h}:${m} ${ampm}`;
  }

  getSelectedPractitionerName(): string {
    const pid = this.selectedPractitionerId();
    if (!pid) return this.auth.getUserName() || 'Assigned Doctor';
    return this.practitioners().find(p => p.id === pid)?.name || this.auth.getUserName() || 'Assigned Doctor';
  }

  parseNullableNumber(value: unknown): number | null {
    if (value === '' || value === null || value === undefined) return null;
    const num = Number(value);
    return Number.isFinite(num) ? num : null;
  }

  selectSlot(slot: TreatmentSlot): void {
    if (!this.canAddSchedule()) return;
    if (!slot.isOpen || slot.remainingSpots <= 0) return;
    this.selectedSlot.set(slot);
  }

  async submitDailyTreatment(): Promise<void> {
    if (!this.canAddSchedule()) {
      this.alertService.toastError('You have read-only permission. You cannot schedule treatments.');
      return;
    }
    if (this.isBookingTreatment()) return;

    const pt = this.selectedPatient();
    const ptItem = this.selectedPatientItem();
    const rawPatientId = ptItem?.patientId ?? Number(String(pt?.patientCode || pt?.id || '').replace(/\D/g, ''));
    if (!pt || !rawPatientId || isNaN(rawPatientId)) {
      this.alertService.toastError('Please select a patient.');
      return;
    }

    const date = this.treatmentDate();
    if (!date) {
      this.alertService.toastError('Please select a treatment date.');
      return;
    }
    if (date < this.getTodayDateString()) {
      this.alertService.toastError('Treatment date cannot be in the past.');
      return;
    }

    const slot = this.selectedSlot();
    if (!slot || !slot.isOpen || slot.remainingSpots <= 0) {
      this.alertService.toastError('Please select an available time slot.');
      return;
    }

    const practitionerId = this.selectedPractitionerId() || (!this.canAssignPractitioner ? this.practitionerId : null);
    if (this.canAssignPractitioner && !practitionerId && this.practitioners().length > 0) {
      this.alertService.toastError('Please select an assigned practitioner.');
      return;
    }

    const visitMode = this.visitType();
    const trimmedAddress = this.homeVisitAddress().trim();
    if (visitMode === 'Home' && !trimmedAddress) {
      this.alertService.toastError('Please enter home visit address.');
      return;
    }

    const activePlan = this.activePlanDetails();

    let fee = 0;
    let adv = 0;
    let due = 0;
    let apiPaymentStatus: 'Paid' | 'PartiallyPaid' | 'Due' = 'Paid';
    let uiPaymentStatus: 'Paid' | 'PartiallyPaid' | 'Due' = 'Paid';
    let payloadAmount = 0;
    let payloadPaymentMode: string | null = null;
    let userSubscriptionId = 0;

    if (activePlan) {
      if (activePlan.remainingSessions <= 0) {
        this.alertService.toastError('No remaining sessions left in this treatment plan.');
        return;
      }
      userSubscriptionId = activePlan.userSubscriptionId;
    } else {
      fee = this.treatmentFee() ?? 0;
      if (!Number.isFinite(fee) || fee < 0) {
        this.alertService.toastError('Treatment fee cannot be negative.');
        return;
      }

      const status = this.treatmentPaymentStatus();
      const mode = this.paymentMode()?.trim() || null;

      if (status === 'Paid' && !mode) {
        this.alertService.toastError('Please select a payment mode.');
        return;
      }

      apiPaymentStatus = status;
      uiPaymentStatus = status;
      payloadAmount = fee;
      adv = status === 'Paid' ? fee : 0;
      due = status === 'Paid' ? 0 : fee;
      payloadPaymentMode = status === 'Paid' ? mode : null;
    }

    const pid = practitionerId && practitionerId > 0 ? practitionerId : 0;
    const payload: BookAppointmentRequest = {
      patientId: rawPatientId,
      userId: 0,
      userSubscriptionId,
      appointmentSlotId: slot.slotId,
      appointmentDate: date,
      visitType: visitMode,
      homeVisitAddress: visitMode === 'Home' ? trimmedAddress : null,
      practitionerId: pid,
      clinicId: this.isClinic ? this.clinicId : 0,
      clinicBranchId: this.clinicBranchId,
      assignedPractitionerId: pid > 0 ? pid : null,
      bookingType: 'Treatment',
      amount: payloadAmount,
      PaymentMethod: payloadPaymentMode,
      paymentStatus: apiPaymentStatus
    };

    this.isBookingTreatment.set(true);
    try {
      const res = await this.apiService.Post<AppointmentBookedResponse>(
        ApiEndPoints.BookAppointment,
        payload,
        { showLoader: true }
      );

      if (res?.isSuccess) {
        const booked = res.data;
        const slotLabel =
          booked?.startTime && booked?.endTime
            ? `${this.formatSlotTime(booked.startTime)} - ${this.formatSlotTime(booked.endTime)}`
            : `${this.formatSlotTime(slot.startTime)} - ${this.formatSlotTime(slot.endTime)}`;

        const booking: ScheduledBooking = {
          id: `bk-${booked?.appointmentId || Date.now()}`,
          bookingCode: booked?.appointmentId
            ? `APT-${booked.appointmentId}`
            : `TRT-${Math.floor(1000 + Math.random() * 9000)}`,
          patientId: pt.id,
          patientName: pt.fullName,
          patientCode: pt.patientCode,
          phone: pt.phone || pt.mobile || '',
          date,
          timeSlot: slotLabel,
          treatmentName: activePlan ? activePlan.planName : `${visitMode} Visit`,
          therapist: booked?.doctorName || this.getSelectedPractitionerName(),
          visitType: visitMode,
          fee,
          advancePaid: adv,
          balanceDue: due,
          paymentStatus: uiPaymentStatus,
          paymentMode: this.paymentMode(),
          planName: activePlan?.planName,
          status: (booked?.status as 'Scheduled' | 'Completed' | 'Cancelled') || 'Scheduled'
        };

        this.scheduledBookings.update(list => [booking, ...list]);

        this.alertService.toastSuccess(res.message || `Treatment scheduled (${booking.bookingCode})`);
        await Promise.all([
          this.loadAvailableSlots(),
          ...(activePlan ? [this.loadPatientSubscription(rawPatientId, false)] : [])
        ]);
        this.activeTab.set('list');
      } else if (res?.responseCode !== 500) {
        this.alertService.toastError(res?.message || 'Failed to schedule treatment.');
      }
    } catch (e) {
      console.error('Book appointment error', e);
      this.alertService.toastError('Unable to book appointment. Please try again.');
    } finally {
      this.isBookingTreatment.set(false);
    }
  }

  // ─── Consultation Methods (GetAvailability & BookConsultancyByProvider) ─────

  async loadConsultancySlots(): Promise<void> {
    const seq = ++this.consultancySlotsRequestSeq;
    const date = this.consultancyDate();
    const today = this.getTodayDateString();

    if (!date || date < today) {
      this.consultancyAvailableSlots.set([]);
      this.selectedConsultancySlot.set(null);
      this.isLoadingConsultancySlots.set(false);
      return;
    }

    this.isLoadingConsultancySlots.set(true);
    try {
      const slots = await this.relationshipService.loadAvailableConsultancySlots({
        date,
        practitionerId: this.canAssignPractitioner ? this.selectedConsultancyPractitionerId() : this.practitionerId,
        branchId: this.clinicBranchId,
        routeBranchId: this.route.snapshot.queryParamMap.get('branchId')
      });

      if (seq !== this.consultancySlotsRequestSeq) return;

      this.consultancyAvailableSlots.set(slots);

      const prevSlotId = this.selectedConsultancySlot()?.id;
      const retained = prevSlotId ? slots.find(s => s.id === prevSlotId) : undefined;
      this.selectedConsultancySlot.set(retained ?? slots[0] ?? null);
    } catch (e) {
      if (seq !== this.consultancySlotsRequestSeq) return;
      console.error('Error loading consultancy slots', e);
      this.consultancyAvailableSlots.set([]);
      this.selectedConsultancySlot.set(null);
    } finally {
      if (seq === this.consultancySlotsRequestSeq) {
        this.isLoadingConsultancySlots.set(false);
      }
    }
  }

  onConsultancyDateChange(date: string): void {
    this.consultancyDate.set(date);
    this.selectedConsultancySlot.set(null);
    void this.loadConsultancySlots();
  }

  onConsultancyPractitionerChange(practitionerId: number | string | null): void {
    const numericId = practitionerId !== null && practitionerId !== '' ? Number(practitionerId) : null;
    this.selectedConsultancyPractitionerId.set(numericId && !isNaN(numericId) ? numericId : null);
    this.selectedConsultancySlot.set(null);
    void this.loadConsultancySlots();
  }

  onConsultancyVisitTypeChange(type: 'Clinic' | 'Home'): void {
    this.consultancyVisitType.set(type);
    if (type === 'Home' && !this.consultancyHomeVisitAddress().trim()) {
      const addr = this.selectedPatientItem()?.address || this.selectedPatient()?.address || '';
      if (addr) {
        this.consultancyHomeVisitAddress.set(addr);
      }
    }
  }

  selectConsultancySlot(slot: ConsultancySlotOption): void {
    if (!this.canAddSchedule()) return;
    this.selectedConsultancySlot.set(slot);
  }

  getSelectedConsultancyPractitionerName(): string {
    const pid = this.selectedConsultancyPractitionerId();
    if (!pid) return this.auth.getUserName() || 'Assigned Doctor';
    return this.practitioners().find(p => p.id === pid)?.name || this.auth.getUserName() || 'Assigned Doctor';
  }

  async submitConsultancy(): Promise<void> {
    if (!this.canAddSchedule()) {
      this.alertService.toastError('You have read-only permission. You cannot schedule consultations.');
      return;
    }
    if (this.isBookingConsultancy()) return;

    const pt = this.selectedPatient();
    const ptItem = this.selectedPatientItem();
    const rawPatientId = ptItem?.patientId ?? Number(String(pt?.patientCode || pt?.id || '').replace(/\D/g, ''));
    if (!pt || !rawPatientId || isNaN(rawPatientId)) {
      this.alertService.toastError('Please select a patient.');
      return;
    }

    const date = this.consultancyDate();
    if (!date) {
      this.alertService.toastError('Please select a consultation date.');
      return;
    }
    if (date < this.getTodayDateString()) {
      this.alertService.toastError('Consultation date cannot be in the past.');
      return;
    }

    const slot = this.selectedConsultancySlot();
    if (!slot || slot.id <= 0) {
      this.alertService.toastError('Please select an available consultation time slot.');
      return;
    }

    const practitionerId = this.selectedConsultancyPractitionerId() || (!this.canAssignPractitioner ? this.practitionerId : null);
    if (this.canAssignPractitioner && !practitionerId && this.practitioners().length > 0) {
      this.alertService.toastError('Please select an assigned practitioner.');
      return;
    }

    const visitMode = this.consultancyVisitType();
    const trimmedAddress = this.consultancyHomeVisitAddress().trim();
    if (visitMode === 'Home' && !trimmedAddress) {
      this.alertService.toastError('Please enter home visit address.');
      return;
    }

    const fee = Number(this.consultancyFee());
    if (!Number.isFinite(fee) || fee < 0 || fee > 10000) {
      this.alertService.toastError('Consultation fee must be between ₹0 and ₹10,000.');
      return;
    }
    const roundedFee = Math.round(fee);

    const pid = practitionerId && practitionerId > 0 ? practitionerId : 0;
    const providerId = this.isClinic ? this.clinicId : pid;
    const providerType = this.isClinic ? 'Clinic' : 'Practitioner';
    const userId = Number((ptItem as any)?.userId ?? 0) || 0;

    const payStatus = this.consultancyPaymentStatus();
    const payMode = this.consultancyPaymentMode();
    if (!payStatus?.trim()) {
      this.alertService.toastError('Please select a consultation payment status.');
      return;
    }
    if (payStatus === 'Paid' && !payMode?.trim()) {
      this.alertService.toastError('Please select a consultation payment mode.');
      return;
    }
    const payload: BookConsultancyByProviderRequest = {
      id: 0,
      slotId: slot.id,
      userId,
      status: 'Scheduled',
      consultancydate: date,
      providerId: providerId > 0 ? providerId : null,
      providerType,
      startTime: DateHelper.toApiTimeString(slot.startTime) || null,
      endTime: DateHelper.toApiTimeString(slot.endTime) || null,
      amount: roundedFee,
      patientId: rawPatientId,
      visitType: visitMode,
      homeVisitAddress: visitMode === 'Home' ? trimmedAddress : null,
      assignedPractitionerId: pid > 0 ? pid : null,
      chiefComplaint: this.consultancyChiefComplaint().trim() || null,
      clinicBranchId: this.clinicBranchId,
      PaymentMethod: payMode,
      paymentStatus: payStatus
    };

    this.isBookingConsultancy.set(true);
    try {
      const res = await this.apiService.Post<number>(
        ApiEndPoints.BookConsultancyByProvider,
        payload,
        { showLoader: true }
      );

      if (res?.isSuccess) {
        const bookingId = Number(res.data || 0);
        const bookingCode = bookingId > 0
          ? `CNS-${bookingId}`
          : `CNS-${Math.floor(1000 + Math.random() * 9000)}`;
        const slotLabel = `${this.formatSlotTime(slot.startTime)} - ${this.formatSlotTime(slot.endTime)}`;

        const booking: ScheduledBooking = {
          id: `cns-${bookingId || Date.now()}`,
          bookingCode,
          patientId: pt.id,
          patientName: pt.fullName,
          patientCode: pt.patientCode,
          phone: pt.phone || pt.mobile || '',
          date,
          timeSlot: slotLabel,
          treatmentName: `Consultation (${visitMode})`,
          therapist: this.getSelectedConsultancyPractitionerName(),
          visitType: visitMode,
          fee: roundedFee,
          advancePaid: payStatus === 'Paid' ? roundedFee : 0,
          balanceDue: payStatus === 'Paid' ? 0 : roundedFee,
          paymentStatus: payStatus,
          paymentMode: payMode,
          status: 'Scheduled'
        };

        this.scheduledBookings.update(list => [booking, ...list]);
        this.consultancyChiefComplaint.set('');
        this.consultancyPaymentStatus.set('Due');
        this.consultancyPaymentMode.set('UPI');
        this.alertService.toastSuccess(res.message || `Consultation scheduled (${booking.bookingCode})`);
        await this.loadConsultancySlots();
        this.activeTab.set('list');
      } else if (res?.responseCode !== 500) {
        this.alertService.toastError(res?.message || 'Failed to schedule consultation.');
      }
    } catch (e) {
      console.error('BookConsultancyByProvider error', e);
      this.alertService.toastError('Unable to book consultation. Please try again.');
    } finally {
      this.isBookingConsultancy.set(false);
    }
  }

  // ─── Weekly Protocol Methods ───────────────────────────────────────────────

  toggleAccordion(planId: string): void {
    if (this.expandedPlanId() === planId) {
      this.expandedPlanId.set(null);
    } else {
      this.expandedPlanId.set(planId);
      this.initWeeklyDraft();
    }
  }

  async loadSlotTemplates(): Promise<void> {
    this.isLoadingSlotTemplates.set(true);
    try {
      const branchId = this.clinicBranchId;
      let queryParam = '';
      if (this.isClinic && this.clinicId > 0) {
        const branchQuery = branchId && branchId > 0 ? `&branchId=${branchId}` : '';
        queryParam = `?clinicId=${this.clinicId}&providerId=${this.clinicId}&providerType=Clinic${branchQuery}`;
      } else {
        const pid = this.practitionerId;
        if (pid > 0) {
          queryParam = `?practitionerId=${pid}&providerId=${pid}&providerType=Practitioner`;
        }
      }
      const res = await this.apiService.Get<SlotTemplateDto[]>(
        `${ApiEndPoints.GetAppointmentSlots}${queryParam}`
      );
      if (res?.isSuccess && Array.isArray(res.data)) {
        this.slotTemplates.set(res.data.filter(s => s.isActive));
      } else {
        this.slotTemplates.set([]);
      }
    } catch (e) {
      console.error('Error loading slot templates', e);
    } finally {
      this.isLoadingSlotTemplates.set(false);
    }
  }

  private isSubscriptionActiveStatus(status?: string | null): boolean {
    const normalized = String(status ?? 'Active').trim().toLowerCase();
    return normalized === '' || normalized === 'active' || normalized === 'in progress' || normalized === 'inprogress' || normalized === 'current';
  }

  async loadPatientSubscription(patientId: number, clearOnEmpty = true): Promise<void> {
    try {
      const res = await this.apiService.Get<SubscriptionSummaryDto | SubscriptionSummaryDto[]>(
        `${ApiEndPoints.GetSubscriptionCurrent}?userId=${patientId}`
      );
      const rawData = res?.isSuccess ? res.data : null;
      const sub = Array.isArray(rawData) ? rawData[0] : rawData;

      if (sub && this.isSubscriptionActiveStatus(sub.status)) {
        const planCode = `PLN-${sub.planId || sub.id || patientId}`;
        const totalSessions = Number(sub.totalSessions ?? 0);
        const completedSessions = Number(sub.completedSessions ?? 0);
        const plan: DoctorTreatmentPlan = {
          id: planCode,
          planCode,
          title: sub.planName,
          patientId: `PT-${patientId}`,
          patientName: this.selectedPatient()?.fullName || '',
          diagnosis: this.selectedPatient()?.primaryCondition || 'Physiotherapy Treatment',
          totalSessions,
          completedSessions,
          frequency: `${Math.round(totalSessions / 4)}x weekly`,
          durationWeeks: 4,
          status: 'In Progress',
          statusType: 'in-progress',
          startDate: sub.startDate ? sub.startDate.split('T')[0] : this.getTodayDateString(),
          targetEndDate: sub.expiryDate ? sub.expiryDate.split('T')[0] : this.getTodayDateString(),
          progressPercent: totalSessions > 0 ? Math.round((completedSessions / totalSessions) * 100) : 0,
          clinicalNotes: '',
          phases: [],
          userSubscriptionId: sub.id
        };

        this.activeSubscriptionSummary.set({
          ...sub,
          totalSessions,
          completedSessions,
          remainingSessions: Number(sub.remainingSessions ?? Math.max(0, totalSessions - completedSessions))
        });
        this.treatmentPlans.update(list => {
          const filtered = list.filter(p => p.patientId !== `PT-${patientId}` && p.id !== planCode);
          return [plan, ...filtered];
        });

        this.expandedPlanId.set(planCode);
        this.initWeeklyDraft();
      } else if (clearOnEmpty) {
        this.activeSubscriptionSummary.set(null);
        this.treatmentPlans.update(list => list.filter(p => p.patientId !== `PT-${patientId}`));
        this.expandedPlanId.set(null);
        this.weeklyDraftSessions.set([]);
      }
    } catch (e) {
      if (clearOnEmpty) {
        this.activeSubscriptionSummary.set(null);
      }
      console.error('Error loading patient subscription', e);
    }
  }

  async loadPatientAppointments(patientId: number): Promise<void> {
    this.isLoadingPatientData.set(true);
    try {
      const res = await this.apiService.Get<PatientAppointmentDetailsDto[]>(
        `${ApiEndPoints.PatientAppointmentDetails}?patientId=${patientId}`
      );
      if (res?.isSuccess && Array.isArray(res.data)) {
        const pt = this.selectedPatient();
        const activePlan = this.patientActivePlan();
        const mapped: ScheduledBooking[] = res.data.map(a => {
          const datePart = a.appointmentDate ? a.appointmentDate.split('T')[0] : '';
          const slotLabel = a.timeSlot
            ? a.timeSlot
            : (a.startTime && a.endTime ? `${this.formatSlotTime(a.startTime)} - ${this.formatSlotTime(a.endTime)}` : a.appointmentTime || '');

          const isPlanSession = (a.userSubscriptionId && a.userSubscriptionId > 0) || (a.sessionNumber && a.sessionNumber > 0);
          const treatmentTitle = isPlanSession
            ? (activePlan?.title || 'Treatment Plan')
            : (a.visitType ? `${a.visitType} Visit` : 'Clinic Visit');

          const fee = a.amount ?? (isPlanSession ? 0 : 600);
          const isPaid = a.paymentStatus === 'Paid' || (isPlanSession && fee === 0);
          const resolvedStatus: 'Paid' | 'PartiallyPaid' | 'Due' = isPaid
            ? 'Paid'
            : (a.paymentStatus === 'PartiallyPaid' ? 'PartiallyPaid' : 'Due');
          const adv = isPaid ? fee : 0;
          const due = isPaid ? 0 : fee;

          return {
            id: `apt-${a.id}`,
            bookingCode: `TRT-${a.id}`,
            patientId: `PT-${a.patientId || patientId}`,
            patientName: a.patientName || pt?.fullName || 'Patient',
            patientCode: `PT-${a.patientId || patientId}`,
            phone: pt?.phone || pt?.mobile || '',
            date: datePart,
            timeSlot: slotLabel,
            treatmentName: treatmentTitle,
            therapist: a.assignedPractitionerName || a.practitionerName || this.getSelectedPractitionerName(),
            visitType: a.visitType,
            fee: fee,
            advancePaid: adv,
            balanceDue: due,
            paymentStatus: resolvedStatus,
            paymentMode: (a.paymentMethod as any) || 'Cash',
            status: (a.status as any) || 'Scheduled',
            planId: a.userSubscriptionId ? `PLN-${a.userSubscriptionId}` : undefined,
            planName: isPlanSession ? treatmentTitle : undefined
          };
        });

        this.scheduledBookings.update(currentList => {
          const otherBookings = currentList.filter(b => b.patientId !== `PT-${patientId}` && b.patientId !== String(patientId));
          return [...mapped, ...otherBookings];
        });
      }
    } catch (e) {
      console.error('Error loading patient appointments', e);
    } finally {
      this.isLoadingPatientData.set(false);
    }
  }

  private getDefaultWeeklyPractitionerId(): number | null {
    const selected = this.selectedPractitionerId();
    if (selected && selected > 0) return selected;
    if (!this.canAssignPractitioner) {
      return this.practitionerId > 0 ? this.practitionerId : null;
    }
    return this.practitioners()[0]?.id ?? null;
  }

  private backfillWeeklyDraftPractitioners(): void {
    const defaultPid = this.getDefaultWeeklyPractitionerId();
    if (!defaultPid) return;
    const available = this.practitioners();
    const defaultName = available.find(p => p.id === defaultPid)?.name || this.getSelectedPractitionerName();
    this.weeklyDraftSessions.update(list =>
      list.map(row => {
        const hasValidId = Boolean(
          row.practitionerId &&
          row.practitionerId > 0 &&
          (available.length === 0 || available.some(p => p.id === row.practitionerId))
        );
        return hasValidId
          ? row
          : { ...row, practitionerId: defaultPid, therapist: defaultName };
      })
    );
  }

  initWeeklyDraft(): void {
    const today = new Date();
    const draft: WeeklyDraftSession[] = [];
    const defaultPid = this.getDefaultWeeklyPractitionerId();
    const therapistName = defaultPid
      ? (this.practitioners().find(p => p.id === defaultPid)?.name || this.getSelectedPractitionerName())
      : this.getSelectedPractitionerName();
    const batchTs = Date.now();

    for (let i = 1; i <= 3; i++) {
      const d = new Date(today);
      d.setDate(today.getDate() + (i * 2 - 1));
      const dateStr = this.formatLocalDate(d);

      draft.push({
        id: `draft-${batchTs}-${i}`,
        date: dateStr,
        timeSlot: '',
        therapist: therapistName,
        practitionerId: defaultPid ?? undefined,
        slotId: undefined,
        availableSlots: [],
        isLoadingSlots: true
      });
    }
    this.weeklyDraftSessions.set(draft);
    for (const row of draft) {
      void this.loadDraftRowAvailableSlots(row.id, row.date);
    }
  }

  addWeeklySession(): void {
    if (!this.canWriteSchedule()) {
      this.alertService.toastError('You do not have permission to modify weekly treatment schedules.');
      return;
    }
    const current = this.weeklyDraftSessions();
    let nextDate = new Date();
    if (current.length > 0) {
      const last = current[current.length - 1];
      nextDate = new Date(last.date + 'T00:00:00');
      nextDate.setDate(nextDate.getDate() + 1);
    } else {
      nextDate.setDate(nextDate.getDate() + 1);
    }

    const dateStr = this.formatLocalDate(nextDate);
    const id = `draft-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const defaultPid = this.getDefaultWeeklyPractitionerId();
    const therapistName = defaultPid
      ? (this.practitioners().find(p => p.id === defaultPid)?.name || this.getSelectedPractitionerName())
      : this.getSelectedPractitionerName();

    this.weeklyDraftSessions.update(list => [
      ...list,
      {
        id,
        date: dateStr,
        timeSlot: '',
        therapist: therapistName,
        practitionerId: defaultPid ?? undefined,
        slotId: undefined,
        availableSlots: [],
        isLoadingSlots: true
      }
    ]);
    void this.loadDraftRowAvailableSlots(id, dateStr);
  }

  private async loadDraftRowAvailableSlots(sessId: string, date: string): Promise<void> {
    if (!date) {
      this.weeklyDraftSessions.update(list =>
        list.map(row => row.id === sessId
          ? { ...row, availableSlots: [], slotId: undefined, timeSlot: '', isLoadingSlots: false }
          : row)
      );
      return;
    }

    if (
      this.auth.isReceptionistWorkspace() &&
      !this.auth.hasClinicWideReceptionistAccess() &&
      !this.clinicBranchId
    ) {
      this.weeklyDraftSessions.update(list =>
        list.map(row => row.id === sessId
          ? { ...row, availableSlots: [], slotId: undefined, timeSlot: '', isLoadingSlots: false }
          : row)
      );
      return;
    }

    this.weeklyDraftSessions.update(list =>
      list.map(row => row.id === sessId
        ? { ...row, isLoadingSlots: true, availableSlots: [], slotId: undefined, timeSlot: '' }
        : row)
    );

    let slots: TreatmentSlot[] = [];
    try {
      slots = await this.fetchSlotsByQuery(this.buildAvailableSlotsQuery(date));
    } catch {
      slots = [];
    }

    this.weeklyDraftSessions.update(list =>
      list.map(row => {
        if (row.id !== sessId || row.date !== date) {
          return row;
        }
        const first = slots[0];
        return {
          ...row,
          availableSlots: slots,
          slotId: first?.slotId,
          timeSlot: first
            ? `${this.formatSlotTime(first.startTime)} - ${this.formatSlotTime(first.endTime)}`
            : '',
          isLoadingSlots: false
        };
      })
    );
  }

  removeWeeklySession(idx: number): void {
    if (!this.canDeleteSchedule() && !this.canEditSchedule()) {
      this.alertService.toastError('You do not have permission to remove scheduled sessions.');
      return;
    }
    this.weeklyDraftSessions.update(list => list.filter((_, i) => i !== idx));
  }

  onDraftDateChange(sess: WeeklyDraftSession, newDate: string): void {
    this.weeklyDraftSessions.update(list =>
      list.map(row => row.id === sess.id
        ? { ...row, date: newDate, availableSlots: [], slotId: undefined, timeSlot: '', isLoadingSlots: Boolean(newDate) }
        : row)
    );
    if (!newDate) return;
    const d = new Date(newDate + 'T00:00:00');
    if (isNaN(d.getTime())) return;
    void this.loadDraftRowAvailableSlots(sess.id, newDate);
  }

  onDraftSlotChange(sess: WeeklyDraftSession, slotIdOrTime: any): void {
    const numericId = Number(slotIdOrTime);
    const found = (sess.availableSlots || []).find(s => s.slotId === numericId);
    this.weeklyDraftSessions.update(list =>
      list.map(row => {
        if (row.id !== sess.id) return row;
        if (found) {
          return {
            ...row,
            slotId: found.slotId,
            timeSlot: `${this.formatSlotTime(found.startTime)} - ${this.formatSlotTime(found.endTime)}`
          };
        }
        return { ...row, slotId: undefined, timeSlot: '' };
      })
    );
  }

  onDraftPractitionerChange(sess: WeeklyDraftSession, practitionerId: number | string | null): void {
    const numericId = practitionerId !== null && practitionerId !== '' ? Number(practitionerId) : null;
    const validId = numericId && !isNaN(numericId) && numericId > 0 ? numericId : undefined;
    const docName = validId
      ? (this.practitioners().find(p => p.id === validId)?.name || '')
      : '';
    this.weeklyDraftSessions.update(list =>
      list.map(row => row.id === sess.id
        ? { ...row, practitionerId: validId, therapist: docName || row.therapist }
        : row)
    );
  }

  async submitWeeklySchedule(plan: DoctorTreatmentPlan): Promise<void> {
    if (!this.canWriteSchedule()) {
      this.alertService.toastError('You have read-only permission. You cannot save weekly schedules.');
      return;
    }
    if (this.isSavingWeeklySchedule()) return;

    const pt = this.selectedPatient();
    const patientItem = this.selectedPatientItem();
    let rawPatientId = patientItem?.patientId;
    if (!rawPatientId && pt?.id) {
      const match = pt.id.match(/\d+/);
      if (match) rawPatientId = parseInt(match[0], 10);
    }

    if (!rawPatientId || rawPatientId <= 0) {
      this.alertService.toastError('Please select a patient first.');
      return;
    }

    const draft = this.weeklyDraftSessions();
    if (draft.length === 0) {
      this.alertService.toastWarning('Add at least 1 session date.');
      return;
    }

    let userSubscriptionId = plan.userSubscriptionId || this.activeSubscriptionSummary()?.id;
    if (!userSubscriptionId) {
      await this.loadPatientSubscription(rawPatientId);
      userSubscriptionId = this.activeSubscriptionSummary()?.id || plan.userSubscriptionId;
    }

    if (!userSubscriptionId || userSubscriptionId <= 0) {
      this.alertService.toastError('No active subscription found for this patient. Please assign a plan first.');
      return;
    }

    const appointments: WeeklyAppointmentSelectionViewModel[] = [];
    for (let idx = 0; idx < draft.length; idx++) {
      const s = draft[idx];
      if (!s.date) {
        this.alertService.toastError(`Please select a valid date for Day ${idx + 1}.`);
        return;
      }
      const d = new Date(s.date + 'T00:00:00');
      if (isNaN(d.getTime())) {
        this.alertService.toastError(`Invalid date for Day ${idx + 1}.`);
        return;
      }
      const slotId = s.slotId ?? 0;

      if (!slotId || slotId <= 0) {
        this.alertService.toastError(`No available slot found for Day ${idx + 1} (${s.date}).`);
        return;
      }

      const rowPractitionerId = Number(s.practitionerId ?? 0) > 0
        ? Number(s.practitionerId)
        : (this.getDefaultWeeklyPractitionerId() ?? 0);

      appointments.push({
        appointmentSlotId: slotId,
        appointmentDate: `${s.date}T12:00:00`,
        AssignedPractitionerId: rowPractitionerId > 0 ? rowPractitionerId : null
      });
    }

    const payload: CreateWeeklyAppointmentsViewModel = {
      userSubscriptionId: userSubscriptionId,
      patientId: rawPatientId,
      clinicBranchId: this.clinicBranchId,
      appointments: appointments
    };

    this.isSavingWeeklySchedule.set(true);
    try {
      const res = await this.apiService.Post<WeeklyAppointmentsBookedViewModel>(
        ApiEndPoints.CreateWeeklyAppointments,
        payload,
        { showLoader: true }
      );

      if (res?.isSuccess) {
        this.alertService.toastSuccess(
          res.message || `${res.data?.totalBooked || draft.length} weekly sessions scheduled successfully!`
        );

        // Refresh appointments and subscription from backend
        await this.loadPatientAppointments(rawPatientId);
        await this.loadPatientSubscription(rawPatientId);

        // Switch to scheduled list tab
        this.activeTab.set('list');
      } else {
        this.alertService.toastError(res?.message || 'Failed to schedule weekly appointments.');
      }
    } catch (err: any) {
      console.error('Error in CreateWeeklyAppointments', err);
      this.alertService.toastError(err?.message || 'Failed to schedule weekly appointments. Please try again.');
    } finally {
      this.isSavingWeeklySchedule.set(false);
    }
  }

  // ─── Assign Plan Methods ───────────────────────────────────────────────────

  async loadProviderPlans(): Promise<void> {
    this.isLoadingPlans.set(true);
    try {
      const res = await this.apiService.Get<any>(ApiEndPoints.GetProviderPlans);
      if (res?.isSuccess && Array.isArray(res.data)) {
        this.availablePlans.set(res.data);
        if (res.data.length > 0 && !this.selectedPlanId()) {
          this.onPlanSelect(res.data[0].id);
        }
      } else {
        this.availablePlans.set([]);
      }
    } catch (e) {
      console.error('Error loading provider plans', e);
      this.availablePlans.set([]);
    } finally {
      this.isLoadingPlans.set(false);
    }
  }

  onPlanSelect(planId: number | string | null): void {
    if (planId === null || planId === undefined) {
      this.selectedPlanId.set(null);
      return;
    }
    const numericId = Number(planId);
    this.selectedPlanId.set(numericId);
    if (numericId === 0) {
      return;
    }
    const plan = this.availablePlans().find(p => p.id === numericId);
    if (plan) {
      this.newPlanTitle.set(plan.planName);
      this.newPlanSessions.set(plan.totalSessions || 1);
      this.newPlanWeeks.set(Math.ceil((plan.validityDays || 28) / 7) || 4);
      this.newPlanPrice.set(plan.price || 0);
      this.setNewPlanPaymentType('full');
    }
  }

  setNewPlanPaymentType(type: 'full' | 'advance' | 'due'): void {
    this.newPlanPaymentType.set(type);
    if (type === 'full') {
      this.newPlanAdvance.set(this.newPlanPrice());
    } else if (type === 'due') {
      this.newPlanAdvance.set(0);
    } else {
      this.newPlanAdvance.set(Math.round(this.newPlanPrice() / 2));
    }
  }

  async submitAssignPlan(): Promise<void> {
    if (!this.canAddSchedule()) {
      this.alertService.toastError('You have read-only permission. You cannot assign treatment plans.');
      return;
    }
    const pt = this.selectedPatient();
    const patientItem = this.selectedPatientItem();
    let patientId = patientItem?.patientId;
    if (!patientId && pt?.id) {
      const match = pt.id.match(/\d+/);
      if (match) patientId = parseInt(match[0], 10);
    }

    if (!patientId || patientId <= 0) {
      this.alertService.toastError('Please search and select a patient first.');
      return;
    }

    let planId = this.selectedPlanId();
    let plan = this.availablePlans().find(p => p.id === planId);

    // If custom/new plan entered without selecting existing one, create provider plan first
    if (!planId || planId <= 0) {
      const title = this.newPlanTitle()?.trim();
      if (!title) {
        this.alertService.toastError('Please enter a plan name.');
        return;
      }

      try {
        const createPlanPayload = {
          id: 0,
          planName: title,
          totalSessions: this.newPlanSessions() || 1,
          validityDays: (this.newPlanWeeks() || 4) * 7,
          price: this.newPlanPrice() || 0,
          isActive: true,
          isPopular: false
        };
        const createRes = await this.apiService.Post<any>(ApiEndPoints.AddProviderPlans, createPlanPayload, { showLoader: true });
        if (createRes?.isSuccess) {
          await this.loadProviderPlans();
          plan = this.availablePlans().find(p => p.planName.toLowerCase() === title.toLowerCase()) || this.availablePlans()[0];
          if (plan) planId = plan.id;
        }
      } catch (e) {
        console.error('Error creating new provider plan', e);
      }
    }

    if (!planId || planId <= 0) {
      this.alertService.toastError('Please select a valid treatment plan.');
      return;
    }

    const planPrice = plan?.price ?? this.newPlanPrice();
    const payType = this.newPlanPaymentType();
    const payMethod = this.newPlanPaymentMode()?.trim();
    const adv = this.newPlanAdvance();
    const due = this.assignBalanceDue();

    if ((payType === 'full' || payType === 'advance') && !payMethod) {
      this.alertService.toastError('Please select a payment mode.');
      return;
    }

    let paymentStatus = 'Due';
    let paidAmount = 0;
    if (payType === 'full') {
      paymentStatus = 'Paid';
      paidAmount = planPrice;
    } else if (payType === 'advance') {
      paymentStatus = due === 0 ? 'Paid' : 'PartiallyPaid';
      paidAmount = adv;
    } else {
      paymentStatus = 'Due';
      paidAmount = 0;
    }

    const payload: UserSubscriptionViewModel = {
      id: 0,
      userId: (patientItem as any)?.userId ?? 0,
      providerId: plan?.providerId ?? 0,
      clinicId: this.isClinic ? this.clinicId : 0,
      clinicBranchId: this.clinicBranchId,
      practitionerId: 0,
      providerType: plan?.providerType || 'Practitioner',
      planId: planId,
      planName: plan?.planName || this.newPlanTitle(),
      price: planPrice,
      validityDays: plan?.validityDays ?? ((this.newPlanWeeks() || 4) * 7),
      providerName: this.auth.getCurrentUser()?.fullName || '',
      totalSessions: plan?.totalSessions ?? this.newPlanSessions(),
      completedSessions: 0,
      remainingSessions: plan?.totalSessions ?? this.newPlanSessions(),
      isCurrent: true,
      status: 'Active',
      startDate: new Date().toISOString(),
      endDate: null,
      daysRemaining: plan?.validityDays ?? ((this.newPlanWeeks() || 4) * 7),
      patientId: patientId,
      paymentType: payType,
      paymentMethod: payMethod,
      paymentMode: payMethod,
      paymentStatus: paymentStatus,
      amount: paidAmount > 0 ? paidAmount : planPrice
    };

    this.isAssigningPlan.set(true);
    try {
      const res = await this.apiService.Post<any>(ApiEndPoints.AddUserSubscription, payload, { showLoader: true });
      if (res?.isSuccess) {
        this.alertService.toastSuccess('Subscription plan assigned to patient successfully.');

        const planCode = `PLN-${planId}`;
        const title = payload.planName || 'Treatment Plan';
        const totalSessions = payload.totalSessions || 1;
        const durationWeeks = Math.ceil((payload.validityDays || 28) / 7);

        const localPlan: DoctorTreatmentPlan = {
          id: planCode,
          planCode,
          title,
          patientId: pt ? pt.id : `PT-${patientId}`,
          patientName: pt?.fullName || patientItem?.fullName || '',
          diagnosis: pt?.primaryCondition || 'Physiotherapy Treatment',
          totalSessions,
          completedSessions: 0,
          frequency: `${Math.round(totalSessions / durationWeeks)}x weekly`,
          durationWeeks,
          status: 'In Progress',
          statusType: 'in-progress',
          startDate: this.getTodayDateString(),
          targetEndDate: this.getTodayDateString(),
          progressPercent: 0,
          clinicalNotes: '',
          phases: []
        };

        this.treatmentPlans.update(list => [localPlan, ...list]);
        if (pt) {
          this.patients.update(list =>
            list.map(p => p.id === pt.id ? { ...p, currentPlan: title, totalSessions, sessionsCompleted: 0 } : p)
          );
          this.selectedPatient.set({ ...pt, currentPlan: title, totalSessions, sessionsCompleted: 0 });
        }

        await this.loadPatientSubscription(patientId, false);
        await this.loadPatientAppointments(patientId);
        this.expandedPlanId.set(localPlan.id);
        this.initWeeklyDraft();
        this.activeTab.set('weekly');
      } else {
        this.alertService.toastError(res?.message || 'Failed to assign plan.');
      }
    } catch (err: any) {
      console.error('Error in AddUserSubscription', err);
      this.alertService.toastError(err?.message || 'Unable to assign subscription. Please try again.');
    } finally {
      this.isAssigningPlan.set(false);
    }
  }

  // ─── Helpers ───────────────────────────────────────────────────────────────

  getTodayDateString(): string {
    return this.formatLocalDate(new Date());
  }

  private formatLocalDate(d: Date): string {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  getVisitDay(dateStr: string): string {
    const d = this.parseLocalDate(dateStr);
    return d ? String(d.getDate()).padStart(2, '0') : '--';
  }

  getVisitMonth(dateStr: string): string {
    const d = this.parseLocalDate(dateStr);
    return d ? d.toLocaleDateString('en-US', { month: 'short' }) : '';
  }

  private parseLocalDate(dateStr?: string | null): Date | null {
    if (!dateStr) return null;
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr);
    if (match) {
      return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    }
    const parsed = new Date(dateStr);
    return isNaN(parsed.getTime()) ? null : parsed;
  }
}
