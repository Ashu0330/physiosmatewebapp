import { Component, OnInit, inject, signal, computed, effect, ElementRef, HostListener, ViewChild, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { CommonModule } from '@angular/common';
import { RouterModule, ActivatedRoute, Router } from '@angular/router';

// Service & Models
import { DoctorDashboardService } from '../../../services/doctor-dashboard.service';
import {
  DoctorPatient,
  DoctorAppointment,
  DoctorStats,
  DoctorStatsFilter,
  PractitionerOverviewDto,
  NewPatientFormData,
  DoctorConsultationRecord,
  DoctorInquiryOrAppointment,
  PatientConsultancyDetails,
  TodayAppointmentScheduleItem,
  ActivePaymentModalItem,
  AppointmentAddOnItem,
  TreatmentSlot,
  PaymentSelectableItem,
  PaymentModel,
  PaymentAddOnModel
} from '../../../models/doctor-dashboard.model';

// Child components
import { Addpatient } from '../addpatient/addpatient';
import { Patients } from '../patients/patients';
import { Consultations } from '../consultations/consultations';
import { DoctorAppointments } from '../appointments/doctor-appointments';
import { ConsultancyList } from '../consultancy-list/consultancy-list';
import { Sidebar } from '../../layout/sidebar/sidebar';
import { Authservice } from '../../../services/authservice';
import { ClinicRelationshipService } from '../../../services/clinic-relationship.service';
import { ClinicPermissionService } from '../../../services/clinic-permission.service';
import { AssignPatientViewModel } from '../../../models/clinic.model';
import { SharedModule } from '../../../shared/shared-module';
import { ApiService } from '../../../services/api.service';
import { ApiEndPoints } from '../../../helper/api-endpoints';
import { SweetAlertService } from '../../../services/sweet-alert.service';
import {
  ConsultancySlotOption,
  DateHelper,
  applyAppointmentRescheduleUpdate,
  closeBootstrapModal,
  findMatchingSlotId,
  parsePositiveId,
  validateAppointmentRescheduleInput,
  validateConsultancyUpdateInput
} from '../../../helper/utilities';

export type DoctorDashboardTab = 'dashboard' | 'add-patient' | 'patients' | 'Consultations' | 'Appointments' | 'consultancy-list';

@Component({
  selector: 'app-doctordashboard',
  standalone: true,
  imports: [
    SharedModule,
    Addpatient,
    Patients,
    Consultations,
    DoctorAppointments,
    // ConsultancyList
  ],
  templateUrl: './doctordashboard.html',
  styleUrl: './doctordashboard.css',
})
export class Doctordashboard implements OnInit {
  private doctorService = inject(DoctorDashboardService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private auth = inject(Authservice);
  private relationshipService = inject(ClinicRelationshipService);
  private permissionService = inject(ClinicPermissionService);
  private elementRef = inject(ElementRef);
  private alertService = inject(SweetAlertService);

  activeTab: DoctorDashboardTab = 'dashboard';
  doctorName = this.auth.getUserName();
  preSelectedPatientId = signal<string | null>(null);
  protected apiService = inject(ApiService);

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
    this.loadDashboardOverviewData();
  });

  // ─── Payment Modal ─────────────────────────────────────────────────────────
  @ViewChild('paymentModalCloseBtn') paymentModalCloseBtn?: ElementRef<HTMLButtonElement>;

  selectedPaymentRow = signal<ActivePaymentModalItem | null>(null);
  selectedAppointmentItem = signal<TodayAppointmentScheduleItem | null>(null);
  paymentItems = signal<PaymentSelectableItem[]>([]);
  isPaymentDropdownOpen = signal<boolean>(false);
  paymentMethod = signal<string>('Cash');
  paymentStatus = signal<string>('Due');
  paymentAmount = signal<number>(0);
  isUpdatingPayment = signal<boolean>(false);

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
    // { value: 'PartiallyPaid', label: 'Partially Paid' },
  ];

  Consultancy = signal<PatientConsultancyDetails[]>([]);
  todayAppointmentsSchedule = signal<TodayAppointmentScheduleItem[]>([]);
  isLoadingTodayAppointments = signal<boolean>(false);
  patients: DoctorPatient[] = [];

  // ─── Assign Patient Modal (Clinic only) ────────────────────────────────────
  @ViewChild('assignModalCloseBtn') assignModalCloseBtn?: ElementRef<HTMLButtonElement>;
  selectedAssignRow = signal<{
    referenceType: 'Consultancy' | 'Appointment';
    referenceId: number;
    patientId: number;
    patientName: string;
    mobile?: string;
    visitDate?: string;
    clinicBranchId?: number | null;
  } | null>(null);
  assignPractitioners = signal<{ id: number; name: string }[]>([]);
  isLoadingAssignPractitioners = signal<boolean>(false);
  selectedAssignPractitionerId = signal<number | null>(null);
  isAssigningPatient = signal<boolean>(false);

  // ─── Edit Consultancy Modal (Consultancy/BookConsultancy with Id) ──────────
  @ViewChild('editConsultancyModalCloseBtn') editConsultancyModalCloseBtn?: ElementRef<HTMLButtonElement>;
  selectedEditConsultancy = signal<PatientConsultancyDetails | null>(null);
  editConsultancyDate = signal<string>('');
  editConsultancyStartTime = signal<string>('');
  editConsultancyEndTime = signal<string>('');
  editConsultancyPractitionerId = signal<number | null>(null);
  editConsultancySlots = signal<ConsultancySlotOption[]>([]);
  editConsultancySlotId = signal<number | null>(null);
  isLoadingEditSlots = signal<boolean>(false);
  isUpdatingConsultancy = signal<boolean>(false);
  cancellingConsultancyId = signal<number | null>(null);

  // ─── Edit Appointment Modal ───────────────────────────────────────────────
  @ViewChild('editAppointmentModalCloseBtn') editAppointmentModalCloseBtn?: ElementRef<HTMLButtonElement>;
  selectedEditAppointment = signal<TodayAppointmentScheduleItem | null>(null);
  editAppointmentDate = signal<string>('');
  editAppointmentStartTime = signal<string>('');
  editAppointmentEndTime = signal<string>('');
  editAppointmentPractitionerId = signal<number | null>(null);
  editAppointmentSlots = signal<TreatmentSlot[]>([]);
  editAppointmentSlotId = signal<number | null>(null);
  isLoadingEditAppointmentSlots = signal<boolean>(false);
  isUpdatingAppointment = signal<boolean>(false);

  get canAssignPractitioner(): boolean {
    return this.auth.canAssignPractitioner();
  }

  readonly canAddScheduleTreatment = computed(() =>
    this.permissionService.canAdd('schedule-treatment')
  );

  readonly canAddPatientTab = computed(() => {
    const addMenu = this.permissionService.findMenuByRoute('add-patient');
    if (addMenu) return this.permissionService.canAdd('add-patient');
    return this.permissionService.canAdd('patients');
  });

  readonly canEditDashboardActions = computed(() =>
    this.permissionService.canEdit('dashboard')
  );

  todayAppointments: DoctorAppointment[] = [
    {
      id: 'APT-901',
      bookingCode: 'BKG-7721',
      patientId: 'PT-1041',
      patientName: 'Ananya Iyer',
      timeSlot: '09:30 AM - 10:15 AM',
      date: 'Today, 05 Sep 2026',
      visitType: 'In-Clinic',
      condition: 'Lumbar Disc Herniation',
      sessionNumber: 6,
      totalSessions: 12,
      status: 'Completed',
      phone: '+91 98234 56789'
    },
    {
      id: 'APT-902',
      bookingCode: 'BKG-7722',
      patientId: 'PT-1042',
      patientName: 'Vikramaditya Rao',
      timeSlot: '11:15 AM - 12:00 PM',
      date: 'Today, 05 Sep 2026',
      visitType: 'In-Clinic',
      condition: 'Right Knee ACL Post-Op',
      sessionNumber: 10,
      totalSessions: 16,
      status: 'In-Progress',
      phone: '+91 98450 12345'
    },
    {
      id: 'APT-903',
      bookingCode: 'BKG-7723',
      patientId: 'PT-1043',
      patientName: 'Meera Nambiar',
      timeSlot: '02:00 PM - 02:45 PM',
      date: 'Today, 05 Sep 2026',
      visitType: 'Video Call',
      condition: 'Frozen Shoulder (Adhesive Capsulitis)',
      sessionNumber: 4,
      totalSessions: 10,
      status: 'Scheduled',
      phone: '+91 97112 34567'
    },
    {
      id: 'APT-904',
      bookingCode: 'BKG-7724',
      patientId: 'PT-1044',
      patientName: 'Rohan Deshmukh',
      timeSlot: '04:30 PM - 05:15 PM',
      date: 'Today, 05 Sep 2026',
      visitType: 'In-Clinic',
      condition: 'Cervical Spondylosis',
      sessionNumber: 2,
      totalSessions: 8,
      status: 'Scheduled',
      phone: '+91 99201 87654'
    }
  ];

  // ─── Filter State & Dynamic KPI Statistics ──────────────────────────────
  readonly selectedPeriod = signal<DoctorStatsFilter>('day');
  readonly isPeriodDropdownOpen = signal<boolean>(false);
  readonly isLoadingStats = signal<boolean>(false);

  periodFilters: { id: DoctorStatsFilter; label: string }[] = [
    { id: 'day', label: 'Day' },
    { id: 'week', label: 'This Week' },
    { id: 'month', label: 'Month' },
    { id: 'lifetime', label: 'Lifetime' }
  ];

  private createEmptyStats(): DoctorStats {
    return {
      totalTreatment: 0,
      completedTreatment: 0,
      pendingTreatment: 0,
      totalConsultancy: 0,
      completedConsultancy: 0,
      pendingConsultancy: 0,
      totalAppointments: 0,
      completedAppointments: 0,
      pendingAppointments: 0,
      cancelledAppointments: 0,
      activePatients: 0,
      newPatients: 0,
      revenue: 0,
      cashRevenue: 0,
      onlineRevenue: 0,
      pendingPayments: 0,
      pendingPaymentCount: 0,
      completionRate: 0,
      averageRating: 0,
      totalReviews: 0,
    };
  }

  private createEmptyStatsByPeriod(): Record<DoctorStatsFilter, DoctorStats> {
    return {
      day: this.createEmptyStats(),
      week: this.createEmptyStats(),
      month: this.createEmptyStats(),
      lifetime: this.createEmptyStats(),
    };
  }

  readonly statsByPeriod = signal<Record<DoctorStatsFilter, DoctorStats>>(this.createEmptyStatsByPeriod());

  readonly stats = computed<DoctorStats>(() => this.statsByPeriod()[this.selectedPeriod()]);

  readonly selectedPeriodLabel = computed<string>(() => {
    const current = this.selectedPeriod();
    return this.periodFilters.find(f => f.id === current)?.label ?? current;
  });

  setPeriodFilter(period: DoctorStatsFilter): void {
    this.selectedPeriod.set(period);
    void this.fetchStats(period);
  }

  togglePeriodDropdown(event?: MouseEvent): void {
    if (event) {
      event.stopPropagation();
    }
    this.isPeriodDropdownOpen.update(open => !open);
  }

  selectPeriodOption(period: DoctorStatsFilter, event?: MouseEvent): void {
    if (event) {
      event.stopPropagation();
    }
    this.setPeriodFilter(period);
    this.isPeriodDropdownOpen.set(false);
  }

  closePeriodDropdown(): void {
    this.isPeriodDropdownOpen.set(false);
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (this.isPeriodDropdownOpen()) {
      const target = event.target as HTMLElement;
      if (target && !this.elementRef.nativeElement.querySelector('.cpd-wrap')?.contains(target)) {
        this.isPeriodDropdownOpen.set(false);
      }
    }
    if (this.isPaymentDropdownOpen()) {
      const target = event.target as HTMLElement;
      if (target && !target.closest('.payment-select-container')) {
        this.isPaymentDropdownOpen.set(false);
      }
    }
  }

  // ─── Lifecycle & Routing Synchronization ─────────────────────────────────
  ngOnInit(): void {
    this.resolveTabFromRoute();
    this.loadDashboardOverviewData();
  }

  private loadDashboardOverviewData(): void {
    if (this.activeTab !== 'dashboard') {
      return;
    }
    this.statsByPeriod.set(this.createEmptyStatsByPeriod());
    this.fetchData();
    this.GetConsultancy();
    this.GetTodayAppointments();
  }

  /** Map each URL path segment → the tab that should be active */
  private readonly pathToTab: Record<string, DoctorDashboardTab> = {
    '': 'dashboard',
    'dashboard': 'dashboard',
    'add-patient': 'add-patient',
    'patients': 'patients',
    'consultations': 'Consultations',
    'Consultations': 'Consultations',
    'appointments': 'Appointments',
    'Appointments': 'Appointments',
    'consultancy-list': 'consultancy-list',
    'Consultancy-List': 'consultancy-list',
  };

  /** Map each tab → the URL path segment */
  private readonly tabToPath: Record<DoctorDashboardTab, string> = {
    'dashboard': 'dashboard',
    'add-patient': 'add-patient',
    'patients': 'patients',
    'Consultations': 'Consultations',
    'Appointments': 'Appointments',
    'consultancy-list': 'consultancy-list',
  };

  resolveTabFromRoute(): void {
    this.route.url.subscribe(segments => {
      const lastSegment = segments[segments.length - 1]?.path || '';
      const matched = this.pathToTab[lastSegment];
      if (matched) {
        this.activeTab = matched;
      } else {
        this.activeTab = 'dashboard';
      }
    });
  }

  selectTab(tab: DoctorDashboardTab): void {
    const path = this.tabToPath[tab] || 'dashboard';
    const ws = this.auth.activeWorkspace();
    const isClinicRole = ws?.workspaceType === 'Clinic' && !this.auth.isOwnerWorkspace();
    const targetPrefix = this.auth.getRoleId() === 3 ? '/clinic-dashboard' : '/doctor-dashboard';
    if (isClinicRole && this.permissionService.isLoaded() && !this.permissionService.canView(`${targetPrefix}/${path}`)) {
      const allowedRoute = this.permissionService.getFirstAllowedRoute(targetPrefix);
      if (allowedRoute) {
        this.router.navigateByUrl(allowedRoute);
        window.scrollTo(0, 0);
      }
      return;
    }
    this.activeTab = tab;
    this.router.navigate([targetPrefix, path]);
    window.scrollTo(0, 0);
  }

  // ─── Data Fetching (Uses Pure API Service with graceful fallback) ──────────
  fetchData(): void {
    this.fetchStats(this.selectedPeriod());
    this.doctorService.GetPatients().subscribe({
      next: (res) => {
        if (res?.data && res.data.length > 0) {
          this.patients = res.data;
        }
      },
      error: () => {
      }
    });

    this.doctorService.GetAppointments().subscribe({
      next: (res) => {
        if (res?.data && res.data.length > 0) {
          this.todayAppointments = res.data;
        }
      },
      error: () => {
      }
    });
  }

  private getOverviewDateRange(period: DoctorStatsFilter): { fromDate: string; toDate: string } | null {
    const now = new Date();
    if (period === 'day') {
      return {
        fromDate: new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0).toISOString(),
        toDate: new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999).toISOString(),
      };
    }
    if (period === 'week') {
      const day = now.getDay();
      const diffToMonday = (day === 0 ? -6 : 1) - day;
      const monday = new Date(now);
      monday.setDate(now.getDate() + diffToMonday);
      monday.setHours(0, 0, 0, 0);
      const sunday = new Date(monday);
      sunday.setDate(monday.getDate() + 6);
      sunday.setHours(23, 59, 59, 999);
      return {
        fromDate: monday.toISOString(),
        toDate: sunday.toISOString(),
      };
    }
    if (period === 'month') {
      return {
        fromDate: new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0).toISOString(),
        toDate: new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999).toISOString(),
      };
    }
    return null;
  }

  async fetchStats(period: DoctorStatsFilter = this.selectedPeriod()): Promise<void> {
    const routeBranchId = this.route.snapshot.queryParamMap.get('branchId');
    if (this.auth.hasUnauthorizedBranchlessReceptionistScope(routeBranchId)) {
      this.statsByPeriod.update(current => ({
        ...current,
        [period]: this.createEmptyStats(),
      }));
      return;
    }

    const requestWorkspaceKey = this.auth.getWorkspaceKey();
    const branchId = this.auth.getActiveClinicBranchId(routeBranchId);
    const dateRange = this.getOverviewDateRange(period);
    const filter: { fromDate?: string; toDate?: string; branchId?: number } = {};
    if (dateRange) {
      filter.fromDate = dateRange.fromDate;
      filter.toDate = dateRange.toDate;
    }
    if (branchId && branchId > 0) {
      filter.branchId = branchId;
    }

    this.isLoadingStats.set(true);
    try {
      const res = await this.apiService.Post<PractitionerOverviewDto>(
        ApiEndPoints.GetProviderOverview,
        filter,
        { showLoader: true }
      );

      if (requestWorkspaceKey !== this.auth.getWorkspaceKey()) {
        return;
      }

      if (res?.isSuccess && res.data) {
        const d = res.data as PractitionerOverviewDto & Record<string, any>;
        const totalTreatment = Number(d.totalTreatment ?? d['TotalTreatment'] ?? 0);
        const completedTreatment = Number(d.completedTreatment ?? d['CompletedTreatment'] ?? 0);
        const pendingTreatment = Number(d.pendingTreatment ?? d['PendingTreatment'] ?? 0);
        const totalConsultancy = Number(d.totalConsultancy ?? d['TotalConsultancy'] ?? 0);
        const completedConsultancy = Number(d.completedConsultancy ?? d['CompletedConsultancy'] ?? 0);
        const pendingConsultancy = Number(d.pendingConsultancy ?? d['PendingConsultancy'] ?? 0);
        const pendingPayments = Number(d.pendingPayments ?? d['PendingPayments'] ?? 0);
        const activePatients = Number(d.activePatients ?? d['ActivePatients'] ?? 0);
        const newPatients = Number(d.newPatients ?? d['NewPatients'] ?? 0);
        const cashRevenue = Number(d.cashRevenue ?? d['CashRevenue'] ?? 0);
        const onlineRevenue = Number(d.onlineRevenue ?? d['OnlineRevenue'] ?? 0);
        const totalAppointments = totalTreatment + totalConsultancy;
        const completedAppointments = completedTreatment + completedConsultancy;
        const pendingAppointments = pendingTreatment + pendingConsultancy;

        this.statsByPeriod.update(current => ({
          ...current,
          [period]: {
            ...current[period],
            totalTreatment,
            completedTreatment,
            pendingTreatment,
            totalConsultancy,
            completedConsultancy,
            pendingConsultancy,
            totalAppointments,
            completedAppointments,
            pendingAppointments,
            activePatients,
            newPatients,
            cashRevenue,
            onlineRevenue,
            revenue: cashRevenue + onlineRevenue,
            pendingPayments,
            completionRate: totalAppointments > 0 ? (completedAppointments / totalAppointments) * 100 : 0,
          },
        }));
      }
    } finally {
      this.isLoadingStats.set(false);
    }
  }

  // ─── Business Logic (Residing in Component as requested) ──────────────────
  onPatientAdded(formData: NewPatientFormData): void {
    const newIdNum = 1040 + this.patients.length + 1;
    const patientCode = `PT-${newIdNum}`;

    const phoneVal = formData.mobile || formData.phone || '';
    const condition = formData.primaryCondition || 'General Physiotherapy';

    const newPatient: DoctorPatient = {
      id: patientCode,
      patientCode: patientCode,
      fullName: formData.fullName,
      age: formData.age || 30,
      gender: formData.gender as 'Male' | 'Female' | 'Other',
      dob: formData.dob,
      phone: phoneVal,
      mobile: formData.mobile || phoneVal,
      email: formData.email || `${formData.fullName.toLowerCase().replace(/\s+/g, '.')}@example.com`,
      address: formData.address,
      city: formData.city,
      state: formData.state,
      photoUrl: formData.photoPreview,
      userId: formData.userId || 1,
      roleId: formData.roleId || 3,
      primaryCondition: condition,
      status: 'Active',
      currentPlan: `${condition} Rehabilitation Plan`,
      sessionsCompleted: 0,
      totalSessions: 10,
      lastVisit: 'Just Registered',
      nextAppointment: 'Pending Schedule',
      emergencyContact: formData.emergencyContact,
      redFlags: formData.redFlags,
      relevantMedicalHistory: formData.relevantMedicalHistory,
      allergies: formData.allergies,
      existingConditions: formData.existingConditions,
      initialComplaint: formData.initialComplaint,
      initialNotes: formData.initialNotes,
      precautionNotes: formData.precautionNotes,
      notes: formData.initialComplaint ? `Initial Complaint: ${formData.initialComplaint}. ${formData.notes || ''}` : formData.notes
    };

    // Add to patient state
    this.patients = [newPatient, ...this.patients];

    // Fire API call via Pure Service
    this.doctorService.AddPatient(newPatient).subscribe({
      next: () => { },
      error: () => { }
    });

    // Navigate to patients directory tab to view the added patient
    this.selectTab('patients');
  }

  onStartConsultationWith(patient: DoctorPatient): void {
    // If patient is not yet in patients list, add them
    if (!this.patients.some(p => p.id === patient.id || p.patientCode === patient.patientCode)) {
      this.patients = [patient, ...this.patients];
      this.doctorService.AddPatient(patient).subscribe({
        next: () => { },
        error: () => { }
      });
    }

    // Pre-select patient in consultations tab
    this.preSelectedPatientId.set(patient.id);
    this.selectTab('Consultations');
  }

  onViewPatientProfile(patient: DoctorPatient): void {
    this.selectTab('patients');
  }

  updateAppointmentStatus(appointmentId: string, status: 'Scheduled' | 'In-Progress' | 'Completed'): void {
    const apt = this.todayAppointments.find(a => a.id === appointmentId);
    if (apt) {
      apt.status = status;
      if (status === 'Completed') {
        // Increment sessions completed for patient
        const pt = this.patients.find(p => p.id === apt.patientId || p.patientCode === apt.patientId);
        if (pt && pt.sessionsCompleted < pt.totalSessions) {
          pt.sessionsCompleted++;
          pt.lastVisit = 'Today';
        }
      }

      // API call via Pure Service
      this.doctorService.UpdateAppointmentStatus({ appointmentId, status }).subscribe({
        next: () => { },
        error: () => { }
      });
    }
  }

  startConsultancy(item: PatientConsultancyDetails): void {
    if (item?.patientId) {
      this.preSelectedPatientId.set(item.patientId.toString());
    }
    this.selectTab('Consultations');
  }

  getInitials(name: string): string {
    if (!name) return 'PT';
    const parts = name.trim().split(' ');
    if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    return name.slice(0, 2).toUpperCase();
  }

  onConsultationAdded(consultation: DoctorConsultationRecord): void {
    const exists = this.patients.some(p => p.id === consultation.patientId || p.patientCode === consultation.patientCode);
    if (!exists && consultation.patientName) {
      const newPt: DoctorPatient = {
        id: consultation.patientCode,
        patientCode: consultation.patientCode,
        fullName: consultation.patientName,
        age: consultation.age || 30,
        gender: consultation.gender,
        phone: consultation.phone,
        email: consultation.email || '',
        primaryCondition: consultation.primaryCondition,
        status: 'Active',
        currentPlan: consultation.recommendedPlan || 'Custom Care Plan',
        sessionsCompleted: 1,
        totalSessions: 10,
        lastVisit: 'Today',
        notes: consultation.chiefComplaint
      };
      this.patients = [newPt, ...this.patients];
    }
  }

  onAppointmentAdded(item: DoctorInquiryOrAppointment): void {
    if (item.entryType === 'appointment') {
      const newApt: DoctorAppointment = {
        id: item.id,
        bookingCode: item.bookingCode,
        patientId: item.patientId || item.patientCode || 'PT-NEW',
        patientName: item.patientName,
        timeSlot: item.timeSlot || '09:30 AM - 10:15 AM',
        date: item.date,
        visitType: (item.visitType as any) || 'In-Clinic',
        condition: item.conditionOrInterest,
        sessionNumber: 1,
        totalSessions: 10,
        status: (item.status as any) || 'Scheduled',
        phone: item.phone
      };
      this.todayAppointments = [newApt, ...this.todayAppointments];
    }
  }
  async GetConsultancy(): Promise<void> {
    const today = new Date();
    const fromDate = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 0, 0, 0, 0).toISOString();
    const toDate = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 23, 59, 59, 999).toISOString();
    const routeBranchId = this.route.snapshot.queryParamMap.get('branchId');
    if (this.auth.hasUnauthorizedBranchlessReceptionistScope(routeBranchId)) {
      this.Consultancy.set([]);
      return;
    }

    const model = this.auth.buildWorkspaceFilterPayload(
      {
        page: 1,
        pageSize: 101,
        fromDate,
        toDate,
      },
      { routeBranchId }
    );

    const res = await this.apiService.Post<PatientConsultancyDetails[]>(
      ApiEndPoints.ConsultancyPatient,
      model,
      { showLoader: true }
    );

    if (res.isSuccess && res.data) {
      const merged = res.data.map(row => ({
        ...row,
        paymentMethod: row.paymentMethod ?? (row.paymentId ? this.savedPaymentMethods.get(row.paymentId) : undefined),
      }));
      this.Consultancy.set(merged);
    }
  }

  // ─── Payment Modal Methods ─────────────────────────────────────────────────
  async GetTodayAppointments(): Promise<void> {
    this.isLoadingTodayAppointments.set(true);
    try {
      const today = new Date();
      const fromDate = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 0, 0, 0, 0).toISOString();
      const toDate = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 23, 59, 59, 999).toISOString();
      const routeBranchId = this.route.snapshot.queryParamMap.get('branchId');
      if (this.auth.hasUnauthorizedBranchlessReceptionistScope(routeBranchId)) {
        this.todayAppointmentsSchedule.set([]);
        this.isLoadingTodayAppointments.set(false);
        return;
      }
      const model = this.auth.buildWorkspaceFilterPayload(
        {
          page: 1,
          pageSize: 100,
          fromDate,
          toDate,
        },
        { routeBranchId }
      );

      const res = await this.apiService.Post<TodayAppointmentScheduleItem[]>(
        ApiEndPoints.GetPractitionerAppointments,
        model,
        { showLoader: true }
      );

      if (res?.isSuccess && res.data) {
        this.todayAppointmentsSchedule.set(res.data);
      } else {
        this.todayAppointmentsSchedule.set([]);
      }
    } catch (err) {
      console.error('Failed to fetch today appointments schedule:', err);
      this.todayAppointmentsSchedule.set([]);
    } finally {
      this.isLoadingTodayAppointments.set(false);
    }
  }

  isMainDue(item: TodayAppointmentScheduleItem): boolean {
    const s = item.paymentStatus?.trim().toLowerCase();
    return !s || s === 'due' || s === 'partiallypaid';
  }

  isIndividualAddOnDue(addon: AppointmentAddOnItem): boolean {
    const s = (addon.paymentStatus || '').trim().toLowerCase();
    return !s || s === 'due' || s === 'partiallypaid';
  }

  getDueAddOns(item: TodayAppointmentScheduleItem): AppointmentAddOnItem[] {
    if (!item.addOns || item.addOns.length === 0) return [];
    return item.addOns.filter(a => this.isIndividualAddOnDue(a));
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

  openPaymentModal(item: PatientConsultancyDetails): void {
    if (!this.canEditDashboardActions()) {
      this.alertService.toastError('You do not have permission to edit payments.');
      return;
    }
    this.selectedAppointmentItem.set(null);
    this.paymentItems.set([]);
    this.isPaymentDropdownOpen.set(false);

    this.selectedPaymentRow.set({
      patientId: item.patientId,
      fullName: item.fullName,
      mobile: item.mobile,
      paymentId: item.paymentId,
      paymentStatus: item.paymentStatus,
      paymentMethod: item.paymentMethod,
      fees: item.fees ?? 0,
      serviceLabel: 'Consultancy'
    });
    const savedMethod = item.paymentId ? this.savedPaymentMethods.get(item.paymentId) : undefined;
    this.paymentMethod.set(savedMethod ?? this.normalizePaymentMethod(item.paymentMethod) ?? 'Cash');
    this.paymentStatus.set(this.normalizePaymentStatus(item.paymentStatus) ?? 'Paid');
    this.paymentAmount.set(item.fees ?? 0);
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

  openAppointmentPaymentModal(
    item: TodayAppointmentScheduleItem,
    target: 'main' | 'addon' | 'all' = 'main',
    specificAddon?: AppointmentAddOnItem
  ): void {
    if (!this.canEditDashboardActions()) {
      this.alertService.toastError('You do not have permission to edit payments.');
      return;
    }
    this.selectedAppointmentItem.set(item);
    this.isPaymentDropdownOpen.set(false);
    debugger;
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

    this.selectedPaymentRow.set({
      patientId: item.patientId,
      fullName: item.fullName,
      mobile: item.mobile,
      paymentId: paymentId,
      paymentStatus: currentStatus,
      fees: item.fees ?? 0,
      serviceLabel: serviceLabel
    });

    const savedMethod = specificAddon?.paymentMethod || (paymentId ? this.savedPaymentMethods.get(paymentId) : undefined);
    this.paymentMethod.set(savedMethod ?? this.normalizePaymentMethod(item.paymentMethod) ?? 'Cash');
    this.paymentStatus.set('Paid');

    this.recalculatePaymentAmount();
  }

  onPaymentAmountChange(val: string | number): void {
    const n = typeof val === 'string' ? parseFloat(val) : val;
    this.paymentAmount.set(Number.isFinite(n) ? n : 0);
  }

  async submitPaymentUpdate(): Promise<void> {
    debugger
    if (!this.canEditDashboardActions()) {
      this.alertService.toastError('You do not have permission to update payments.');
      return;
    }
    const item = this.selectedPaymentRow();
    const appt = this.selectedAppointmentItem();
    const pItems = this.paymentItems();

    const status = this.paymentStatus()?.trim();
    if (!status) {
      this.alertService.toastWarning('Please select a payment status.');
      return;
    }

    const enteredAmount = this.paymentAmount();
    if (!Number.isFinite(enteredAmount) || enteredAmount < 0 || enteredAmount > 10000) {
      this.alertService.toastWarning('Payment amount must be between ₹0 and ₹10,000.');
      return;
    }

    const method = this.paymentMethod()?.trim();
    if (!method) {
      this.alertService.toastWarning('Please select a payment method.');
      return;
    }
    let payload: PaymentModel;

    if (appt && pItems.length > 1) {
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
      if (!item?.paymentId) {
        this.alertService.toastError('No linked payment record found for this transaction.');
        return;
      }
      const amount = this.paymentAmount();
      payload = {
        paymentId: item.paymentId,
        amount: amount > 0 ? amount : item.fees,
        status: status,
        paymentMethod: method,
        addOns: []
      };
    }

    this.isUpdatingPayment.set(true);
    try {
      const res = await this.apiService.Post<any>(
        ApiEndPoints.UpdatePayment,
        payload,
        { showLoader: true }
      );

      if (res?.isSuccess) {
        const updatedIds = new Set<number>();
        if (payload.paymentId) updatedIds.add(payload.paymentId);
        if (payload.addOns) {
          payload.addOns.forEach(ao => { if (ao.paymentId) updatedIds.add(ao.paymentId); });
        }

        // Update consultancy row in-place
        this.Consultancy.update(list =>
          list.map(c =>
            c.paymentId === payload.paymentId
              ? { ...c, paymentStatus: status, fees: payload.amount, paymentMethod: method }
              : c
          )
        );

        // Update appointment row in-place
        this.todayAppointmentsSchedule.update(list =>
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

        if (method && payload.paymentId) {
          this.savedPaymentMethods.set(payload.paymentId, method);
        }

        this.isUpdatingPayment.set(false);
        this.closePaymentModal();
        this.alertService.toastSuccess('Payment updated successfully');
        this.GetConsultancy();
        this.GetTodayAppointments();
        this.fetchStats(this.selectedPeriod());
      } else {
        this.alertService.toastError(res?.message || 'Failed to update payment.');
      }
    } catch (_) {
      this.alertService.toastError('Unable to update payment. Please try again.');
    } finally {
      this.isUpdatingPayment.set(false);
    }
  }

  canAssignPatient(status?: string | null, bookingId?: number | null, assignedPractitionerId?: number | null): boolean {
    if (!this.canAssignPractitioner || Number(bookingId ?? 0) <= 0 || Number(assignedPractitionerId ?? 0) > 0) {
      return false;
    }
    const normalized = (status || '').trim().toLowerCase();
    return normalized !== 'completed' && normalized !== 'cancelled' && normalized !== 'rejected';
  }

  openAssignConsultancyModal(item: PatientConsultancyDetails): void {
    if (!this.canEditDashboardActions()) return;
    const consultancyId = Number(item?.consultancyId ?? 0);
    if (!this.canAssignPractitioner || consultancyId <= 0) return;
    void this.openAssignModal({
      referenceType: 'Consultancy',
      referenceId: consultancyId,
      patientId: Number(item.patientId || 0),
      patientName: item.fullName,
      mobile: item.mobile,
      visitDate: item.consultancyDate,
      clinicBranchId: item.clinicBranchId ?? null,
    });
  }

  openAssignAppointmentModal(item: TodayAppointmentScheduleItem): void {
    if (!this.canEditDashboardActions()) return;
    const appointmentId = Number(item?.appointmentId ?? 0);
    if (!this.canAssignPractitioner || appointmentId <= 0) return;
    void this.openAssignModal({
      referenceType: 'Appointment',
      referenceId: appointmentId,
      patientId: Number(item.patientId || 0),
      patientName: item.fullName,
      mobile: item.mobile,
      visitDate: item.appointmentDate,
      clinicBranchId: item.clinicBranchId ?? null,
    });
  }

  private async openAssignModal(target: {
    referenceType: 'Consultancy' | 'Appointment';
    referenceId: number;
    patientId: number;
    patientName: string;
    mobile?: string;
    visitDate?: string;
    clinicBranchId?: number | null;
  }): Promise<void> {
    this.selectedAssignRow.set(target);
    this.selectedAssignPractitionerId.set(null);
    await this.loadClinicPractitionerOptions(target.clinicBranchId ?? null);
  }

  private async loadClinicPractitionerOptions(preferredBranchId?: number | null): Promise<void> {
    this.isLoadingAssignPractitioners.set(true);
    try {
      const clinicId = await this.relationshipService.resolveCurrentClinicId();
      if (clinicId <= 0) {
        this.assignPractitioners.set([]);
        return;
      }

      const routeBranchId = this.route.snapshot.queryParamMap.get('branchId');
      const branchId = preferredBranchId && preferredBranchId > 0
        ? preferredBranchId
        : this.auth.getActiveClinicBranchId(routeBranchId);

      let res = await this.relationshipService.getClinicPractitioners(clinicId, 'Active', branchId);
      let list = this.mapClinicPractitioners(res?.isSuccess ? res.data : []);

      if (branchId && branchId > 0 && list.length === 0) {
        res = await this.relationshipService.getClinicPractitioners(clinicId, 'Active', null);
        list = this.mapClinicPractitioners(res?.isSuccess ? res.data : []);
      }

      this.assignPractitioners.set(list);
    } catch {
      this.assignPractitioners.set([]);
    } finally {
      this.isLoadingAssignPractitioners.set(false);
    }
  }

  private mapClinicPractitioners(rows?: any[] | null): { id: number; name: string }[] {
    if (!Array.isArray(rows)) return [];
    const seen = new Set<number>();
    const result: { id: number; name: string }[] = [];
    for (const p of rows) {
      const pid = Number(p?.practitionerId ?? 0);
      if (pid > 0 && !seen.has(pid)) {
        seen.add(pid);
        result.push({
          id: pid,
          name: String(p.practitionerName || `Practitioner #${pid}`).trim(),
        });
      }
    }
    return result;
  }

  onAssignPractitionerChange(val: number | string | null): void {
    this.selectedAssignPractitionerId.set(parsePositiveId(val));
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

  openEditConsultancyModal(item: PatientConsultancyDetails): void {
    if (!this.canEditDashboardActions()) {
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

    if (this.canAssignPractitioner) {
      void this.loadClinicPractitionerOptions(item.clinicBranchId ?? null);
    }
    void this.loadEditConsultancySlots(dateVal, practitionerId, item.clinicBranchId ?? null);
  }

  async submitConsultancyUpdate(): Promise<void> {
    if (!this.canEditDashboardActions()) {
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
    const explicitBranchId = target.clinicBranchId && target.clinicBranchId > 0
      ? target.clinicBranchId
      : this.auth.getActiveClinicBranchId(routeBranchId);
    const practitionerId = this.canAssignPractitioner
      ? this.editConsultancyPractitionerId()
      : (parsePositiveId(target.assignedPractitionerId ?? null) ?? parsePositiveId(this.auth.getEffectivePractitionerId() ?? null));

    const payload = this.auth.buildWorkspaceFilterPayload(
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
        this.Consultancy.update(list =>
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
        this.GetConsultancy();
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
    if (!this.canEditDashboardActions()) {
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
        this.Consultancy.update(list =>
          list.map(c =>
            c.consultancyId === consultancyId ? { ...c, consultancyStatus: 'Cancelled' } : c
          )
        );
        this.alertService.toastSuccess(res.message || 'Consultancy cancelled successfully!');
        this.GetConsultancy();
      } else {
        this.alertService.toastError(res?.message || 'Failed to cancel consultancy.');
      }
    } catch (err: any) {
      this.alertService.toastError(err?.error?.message || 'Unable to cancel consultancy. Please try again.');
    } finally {
      this.cancellingConsultancyId.set(null);
    }
  }

  async submitAssignPatient(): Promise<void> {
    if (!this.canEditDashboardActions()) {
      this.alertService.toastError('You do not have permission to assign practitioners.');
      return;
    }
    const target = this.selectedAssignRow();
    const practitionerId = Number(this.selectedAssignPractitionerId() || 0);
    if (!target || !this.canAssignPractitioner) return;

    if (practitionerId <= 0) {
      this.alertService.toastWarning('Please select a practitioner.');
      return;
    }

    const clinicId = await this.relationshipService.resolveCurrentClinicId();
    if (clinicId <= 0) {
      this.alertService.toastError('Unable to resolve active clinic.');
      return;
    }

    const routeBranchId = this.route.snapshot.queryParamMap.get('branchId');
    const rawBranch = target.clinicBranchId && target.clinicBranchId > 0
      ? target.clinicBranchId
      : this.auth.getActiveClinicBranchId(routeBranchId);

    const payload: AssignPatientViewModel = {
      clinicId,
      clinicBranchId: rawBranch && rawBranch > 0 ? rawBranch : null,
      patientId: target.patientId,
      practitionerId,
      consultancyId: target.referenceType === 'Consultancy' ? target.referenceId : null,
      appointmentId: target.referenceType === 'Appointment' ? target.referenceId : null,
      referenceType: target.referenceType,
      referenceId: target.referenceId,
    };

    this.isAssigningPatient.set(true);
    try {
      const res = await this.apiService.Post<number>(ApiEndPoints.AssignPatient, payload, { showLoader: true });
      if (res?.isSuccess) {
        if (target.referenceType === 'Consultancy') {
          this.Consultancy.update(list =>
            list.map(c => c.consultancyId === target.referenceId ? { ...c, assignedPractitionerId: practitionerId } : c)
          );
        } else {
          this.todayAppointmentsSchedule.update(list =>
            list.map(a => a.appointmentId === target.referenceId ? { ...a, assignedPractitionerId: practitionerId } : a)
          );
        }
        this.isAssigningPatient.set(false);
        this.closeAssignModal();
        this.alertService.toastSuccess(res.message || 'Practitioner assigned successfully.');
        this.GetConsultancy();
        this.GetTodayAppointments();
      } else {
        this.alertService.toastError(res?.message || 'Failed to assign practitioner.');
      }
    } catch (err: any) {
      this.alertService.toastError(err?.error?.message || 'Unable to assign practitioner. Please try again.');
    } finally {
      this.isAssigningPatient.set(false);
    }
  }

  closePaymentModal(): void {
    this.closeBootstrapModalById('paymentModal', this.paymentModalCloseBtn, () => {
      this.selectedPaymentRow.set(null);
    });
  }

  closeAssignModal(): void {
    this.closeBootstrapModalById('assignPatientModal', this.assignModalCloseBtn, () => {
      this.selectedAssignRow.set(null);
    });
  }

  closeEditConsultancyModal(): void {
    this.closeBootstrapModalById('editConsultancyModal', this.editConsultancyModalCloseBtn, () => {
      this.selectedEditConsultancy.set(null);
      this.editConsultancySlots.set([]);
      this.editConsultancySlotId.set(null);
    });
  }

  onEditAppointmentPractitionerChange(val: number | string | null): void {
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
    this.isLoadingEditAppointmentSlots.set(true);
    try {
      const slots = await this.relationshipService.loadAvailableAppointmentSlots({
        date,
        practitionerId,
        branchId,
        routeBranchId: this.route.snapshot.queryParamMap.get('branchId'),
      });
      this.editAppointmentSlots.set(slots);
      const matchedId = findMatchingSlotId(
        slots,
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
      this.isLoadingEditAppointmentSlots.set(false);
    }
  }

  openEditAppointmentModal(item: TodayAppointmentScheduleItem): void {
    if (!this.canEditDashboardActions()) {
      this.alertService.toastError('You do not have permission to edit appointments.');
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

    if (this.canAssignPractitioner) {
      void this.loadClinicPractitionerOptions(item.clinicBranchId ?? null);
    }
    void this.loadEditAppointmentSlots(dateVal, practitionerId, item.clinicBranchId ?? null);
  }

  async submitAppointmentUpdate(): Promise<void> {
    if (!this.canEditDashboardActions()) {
      this.alertService.toastError('You do not have permission to reschedule appointments.');
      return;
    }
    const target = this.selectedEditAppointment();
    const appointmentId = Number(target?.appointmentId ?? 0);
    if (!target || appointmentId <= 0) {
      this.alertService.toastError('No linked appointment record found.');
      return;
    }

    const validated = validateAppointmentRescheduleInput(
      this.editAppointmentDate(),
      this.editAppointmentSlotId()
    );
    if (validated.error) {
      this.alertService.toastWarning(validated.error);
      return;
    }
    const { newAppointmentDate, newAppointmentSlotId } = validated;

    const fallbackPractitionerId = !this.canAssignPractitioner
      ? (parsePositiveId(this.auth.getEffectivePractitionerId() ?? null) ?? 0)
      : 0;
    const assignedPractitionerId = Number(
      this.editAppointmentPractitionerId() ?? target.assignedPractitionerId ?? fallbackPractitionerId
    ) || 0;
    const patientId = Number(target.patientId ?? 0);

    const payload = {
      appointmentId,
      patientId,
      userId: patientId,
      newAppointmentSlotId,
      assignedPractitionerId,
      newAppointmentDate,
    };

    this.isUpdatingAppointment.set(true);
    try {
      const res = await this.relationshipService.rescheduleAppointment(payload);
      if (res?.isSuccess) {
        const matchedSlot = this.editAppointmentSlots().find(s => s.slotId === newAppointmentSlotId) ?? {
          startTime: this.editAppointmentStartTime(),
          endTime: this.editAppointmentEndTime(),
        };
        this.todayAppointmentsSchedule.update(list =>
          applyAppointmentRescheduleUpdate(
            list,
            appointmentId,
            newAppointmentDate,
            matchedSlot,
            assignedPractitionerId
          )
        );
        this.isUpdatingAppointment.set(false);
        this.closeEditAppointmentModal();
        this.alertService.toastSuccess(res.message || 'Appointment rescheduled successfully!');
        this.GetTodayAppointments();
      } else {
        this.alertService.toastError(res?.message || 'Failed to reschedule appointment.');
      }
    } catch (err: any) {
      this.alertService.toastError(err?.error?.message || 'Unable to reschedule appointment. Please try again.');
    } finally {
      this.isUpdatingAppointment.set(false);
    }
  }

  closeEditAppointmentModal(): void {
    this.closeBootstrapModalById('editAppointmentModal', this.editAppointmentModalCloseBtn, () => {
      this.selectedEditAppointment.set(null);
      this.editAppointmentSlots.set([]);
      this.editAppointmentSlotId.set(null);
    });
  }

  formatConsultancyTime(raw?: string | null): string {
    return DateHelper.formatDisplayTime(raw);
  }

  private closeBootstrapModalById(
    modalId: string,
    closeBtn?: ElementRef<HTMLButtonElement>,
    onHidden?: () => void
  ): void {
    closeBootstrapModal(modalId, isPlatformBrowser(this.platformId), closeBtn?.nativeElement, onHidden);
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

  private normalizePaymentStatus(raw?: string): 'Paid' | 'Due' | undefined {
    if (!raw) return undefined;
    const key = raw.trim().toLowerCase();
    if (key === 'paid') return 'Paid';
    // if (key === 'partiallypaid' || key === 'partially paid') return 'PartiallyPaid';
    return 'Due';
  }
}
