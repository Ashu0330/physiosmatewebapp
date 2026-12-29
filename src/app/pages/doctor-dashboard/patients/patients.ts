import { Component, input, output, signal, computed, effect, inject, OnInit, OnDestroy, PLATFORM_ID } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { DoctorPatient, PatientConsultancyBooking, PatientAppointmentHistoryItem, Payment } from '../../../models/doctor-dashboard.model';
import { HealthReport } from '../../../models/usermode';
import { ApiService } from '../../../services/api.service';
import { Authservice } from '../../../services/authservice';
import { ClinicRelationshipService } from '../../../services/clinic-relationship.service';
import { ClinicPermissionService } from '../../../services/clinic-permission.service';
import { SweetAlertService } from '../../../services/sweet-alert.service';
import { ApiEndPoints } from '../../../helper/api-endpoints';
import { environment } from '../../../environment/environment';
import { PaginationComponent } from '../../../shared/components/pagination/pagination.component';

export interface EMRPatient {
  id: string;
  patientId?: number;
  userId?: number;
  patientCode: string;
  firstVisitDate: string;
  fullName: string;
  age: number;
  gender: 'Female' | 'Male';
  phone: string;
  email: string;
  bloodGroup: string;
  dob: string;
  address: string;
  emergencyContact: string;
  primaryCondition: string;
  status: 'Active' | 'Completed' | 'Pending';
  visitedCategory: 'recent-visited' | 'recent-added' | 'regular';
  clinicalGroup: string;
  notes: string;
  medicalHistory: string[];
  // groups: string[];
  memberships: string;
  counts: {
    appointments: number;
    clinicalNotes: number;
    treatmentPlans: number;
    completedProcedures: number;
    files: number;
    prescriptions: number;
    invoices: number;
    payments: number;
  };
}

@Component({
  selector: 'app-patients',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, PaginationComponent],
  templateUrl: './patients.html',
  styleUrl: './patients.css',
})
export class Patients implements OnInit, OnDestroy {
  private http = inject(HttpClient);
  private platformId = inject(PLATFORM_ID);
  private apiService = inject(ApiService);
  private authService = inject(Authservice);
  private relationshipService = inject(ClinicRelationshipService);
  private permissionService = inject(ClinicPermissionService);
  private alert = inject(SweetAlertService);

  readonly canAddPatient = computed(() => this.permissionService.canAdd('patients'));
  readonly canEditPatient = computed(() => this.permissionService.canEdit('patients'));
  readonly canStartConsultation = computed(() =>
    this.permissionService.canAdd('consultations') || this.permissionService.canEdit('consultations')
  );
  readonly canScheduleTreatment = computed(() => this.permissionService.canAdd('schedule-treatment'));
  readonly canFilterByPractitioner = computed(() => this.authService.canAssignPractitioner());
  practitioners = signal<{ id: number; name: string }[]>([]);
  selectedPractitionerId = signal<number | null>(null);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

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
    this.allEMRPatients.set([]);
    this.currentPage.set(1);
    this.totalPatients.set(null);
    this.loadPatients(1);
  });

  // Inputs & Outputs for parent component
  patients = input<DoctorPatient[]>([]);
  navigateToAdd = output<void>();

  // View mode: starts on 'cards' (the patient directory cards screen from screenshot), switches to 'emr' on card click
  viewMode = signal<'cards' | 'emr'>('cards');

  // Currently selected patient for the EMR view
  selectedPatient = signal<EMRPatient | null>(null);

  // Active subtab inside EMR view
  activeSubTab = signal<string>('profile');

  // Search query & filter inside cards view
  cardSearchQuery = signal<string>('');
  selectedGroupFilter = signal<string>('all');

  // Sidebar toggle & modal states
  isSidebarCollapsed = signal<boolean>(false);
  newNoteText = signal<string>('');
  showEditModal = signal<boolean>(false);
  showPhotoModal = signal<boolean>(false);

  // ─── Patient Health Reports (Medical History & Files) ─────────────────────
  patientHealthReports = signal<HealthReport[]>([]);
  isLoadingHealthReports = signal<boolean>(false);
  showHealthReportModal = signal<boolean>(false);
  isUploadingHealthReport = signal<boolean>(false);
  healthReportTitle = signal<string>('');
  selectedHealthReportFile = signal<File | null>(null);
  downloadingReportId = signal<number | null>(null);
  private latestHealthReportSeq = 0;

  // ─── Patient Consultations State (Matches pattern from Consultations component) ─
  patientConsultations = signal<PatientConsultancyBooking[]>([]);
  isLoadingConsultations = signal<boolean>(false);
  selectedConsultation = signal<PatientConsultancyBooking | null>(null);
  consultationDetailModal = signal<PatientConsultancyBooking | null>(null);
  PatientPayments = signal<Payment[]>([]);

  // ─── Patient Subscriptions State ─────────────────────────────────────────
  patientSubscriptions = signal<any[]>([]);
  isLoadingSubscriptions = signal<boolean>(false);
  private latestSubscriptionsSeq = 0;

  // ─── Patient Appointments State ──────────────────────────────────────────
  patientAppointments = signal<PatientAppointmentHistoryItem[]>([]);
  isLoadingAppointments = signal<boolean>(false);
  selectedAppointment = signal<PatientAppointmentHistoryItem | null>(null);
  appointmentViewMode = signal<'cards' | 'table'>('cards');
  edit = signal<boolean>(false);
  isSavingConsultation = signal<boolean>(false);
  isSavingAppointment = signal<boolean>(false);
  // ─── Pagination / API State ──────────────────────────────────────────────
  readonly pageSize = signal<number>(10);
  readonly currentPage = signal<number>(1);
  readonly totalPatients = signal<number | null>(null);
  isLoadingPatients = signal<boolean>(false);
  hasMorePatients = signal<boolean>(false);
  private searchDebounceTimer: ReturnType<typeof setTimeout> | null = null;

  formData: any = {
    fullName: '',
    mobile: '',
    email: '',
    gender: 'Male',
    dob: '',
    address: '',
    city: '',
    state: '',
    userId: 1,
    roleId: 3,
    phone: '',
    // primaryCondition: 'General Assessment'
  };

  private showError(msg: string): void { this.alert.toastError(msg); }
  private showSuccess(msg: string): void { this.alert.toastSuccess(msg); }

  allEMRPatients = signal<EMRPatient[]>([]);

  // Filtered patient cards computed based on search query and left filter selection
  filteredPatientCards = computed<EMRPatient[]>(() => {
    const list = this.allEMRPatients();
    const query = this.cardSearchQuery().toLowerCase().trim();
    const filter = this.selectedGroupFilter();

    return list.filter(p => {
      // Group filter logic
      let matchesGroup = true;
      if (filter === 'recent-visited') matchesGroup = p.visitedCategory === 'recent-visited';
      else if (filter === 'recent-added') matchesGroup = p.visitedCategory === 'recent-added';
      // Smart & Clinical Group filters (commented out with sidebar)
      // else if (filter === 'male') matchesGroup = p.gender === 'Male';
      // else if (filter === 'female') matchesGroup = p.gender === 'Female';
      // else if (filter === 'active') matchesGroup = p.status === 'Active';
      // else if (filter === 'completed') matchesGroup = p.status === 'Completed';
      // else if (filter === 'spine') matchesGroup = p.clinicalGroup === 'Spine Care';
      // else if (filter === 'sports') matchesGroup = p.clinicalGroup === 'Sports Rehab';
      // else if (filter === 'shoulder') matchesGroup = p.clinicalGroup === 'Shoulder Rehab';

      // Search match
      const matchesSearch = !query ||
        p.fullName.toLowerCase().includes(query) ||
        p.patientCode.toLowerCase().includes(query) ||
        p.phone.includes(query) ||
        p.primaryCondition.toLowerCase().includes(query);

      return matchesGroup && matchesSearch;
    });
  });

  // ─── Lifecycle ───────────────────────────────────────────────────────────
  ngOnInit(): void {
    void this.loadPractitionerFilterOptions();
    this.loadPatients(1);
  }

  ngOnDestroy(): void {
    if (this.searchDebounceTimer) {
      clearTimeout(this.searchDebounceTimer);
      this.searchDebounceTimer = null;
    }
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
    this.allEMRPatients.set([]);
    this.currentPage.set(1);
    this.totalPatients.set(null);
    void this.loadPatients(1);
  }

  onCardSearchChange(value: string): void {
    this.cardSearchQuery.set(value);
    if (this.searchDebounceTimer) {
      clearTimeout(this.searchDebounceTimer);
    }
    this.searchDebounceTimer = setTimeout(() => {
      this.currentPage.set(1);
      this.totalPatients.set(null);
      void this.loadPatients(1);
    }, 350);
  }

  clearCardFilters(): void {
    if (this.searchDebounceTimer) {
      clearTimeout(this.searchDebounceTimer);
      this.searchDebounceTimer = null;
    }
    const hadSearch = !!this.cardSearchQuery().trim();
    this.selectedGroupFilter.set('all');
    this.cardSearchQuery.set('');
    this.currentPage.set(1);
    if (hadSearch) {
      this.totalPatients.set(null);
      void this.loadPatients(1);
    }
  }

  onPatientPageChange(page: number): void {
    if (this.isLoadingPatients() || page < 1 || page === this.currentPage()) return;
    const total = this.totalPatients();
    if (total !== null) {
      const maxPages = Math.max(1, Math.ceil(total / this.pageSize()));
      if (page > maxPages) return;
    } else if (page > this.currentPage() && !this.hasMorePatients()) {
      return;
    }

    void this.loadPatients(page).then(() => {
      if (isPlatformBrowser(this.platformId)) {
        const panel = document.querySelector('.cards-view-panel');
        panel?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
  }

  // ─── API: Load patients with pagination ──────────────────────────────────
  async loadPatients(page: number = 1): Promise<void> {
    if (this.isLoadingPatients()) return;
    const routeBranchId = this.route.snapshot.queryParamMap.get('branchId');
    if (this.authService.hasUnauthorizedBranchlessReceptionistScope(routeBranchId)) {
      this.allEMRPatients.set([]);
      this.totalPatients.set(0);
      this.hasMorePatients.set(false);
      return;
    }
    this.isLoadingPatients.set(true);
    try {
      const query = this.cardSearchQuery()?.trim();
      const size = this.pageSize();
      const request = this.authService.buildWorkspaceFilterPayload(
        {
          page,
          pageSize: size,
          ...(query ? { search: query } : {})
        },
        {
          routeBranchId,
          explicitPractitionerId: this.selectedPractitionerId()
        }
      );
      const response = await this.apiService.Post<any>(
        ApiEndPoints.GetMyPatients,
        request,
        { showLoader: !query }
      );
      const rawData = response?.data;
      const rawItems = Array.isArray(rawData?.items)
        ? rawData.items
        : Array.isArray(rawData)
          ? rawData
          : [];

      if (response?.isSuccess && rawItems.length > 0) {
        const items: EMRPatient[] = rawItems.map((p: any) => this.mapToEMRPatient(p));
        this.allEMRPatients.set(items);
        this.currentPage.set(page);

        const apiTotalRaw =
          rawData?.totalCount ??
          rawData?.TotalCount ??
          rawData?.totalItems ??
          rawData?.TotalItems ??
          rawData?.totalRecords ??
          rawData?.TotalRecords ??
          rawData?.total ??
          rawData?.Total ??
          rawData?.count ??
          rawData?.Count;
        const apiTotal = Number(apiTotalRaw);

        if (apiTotalRaw !== undefined && apiTotalRaw !== null && Number.isFinite(apiTotal) && apiTotal >= 0) {
          this.totalPatients.set(apiTotal);
          this.hasMorePatients.set(page * size < apiTotal);
        } else if (items.length < size) {
          const computedTotal = (page - 1) * size + items.length;
          this.totalPatients.set(computedTotal);
          this.hasMorePatients.set(false);
        } else {
          this.totalPatients.set(null);
          this.hasMorePatients.set(true);
        }
      } else {
        this.allEMRPatients.set([]);
        this.currentPage.set(page);
        if (page === 1) {
          this.totalPatients.set(0);
        }
        this.hasMorePatients.set(false);
      }
    } catch (error) {
      console.error('Load patients error:', error);
      this.showError('Error loading patients. Please try again.');
    } finally {
      this.isLoadingPatients.set(false);
    }
  }

  // ─── Map API patient object to EMRPatient ─────────────────────────────────
  private mapToEMRPatient(p: any): EMRPatient {
    const gender: 'Male' | 'Female' =
      (p.gender === 'Female' || p.gender === 'female') ? 'Female' : 'Male';

    let age = p.age ?? 0;
    if (!age && p.dob) {
      const birth = new Date(p.dob);
      const now = new Date();
      let calc = now.getFullYear() - birth.getFullYear();
      const m = now.getMonth() - birth.getMonth();
      if (m < 0 || (m === 0 && now.getDate() < birth.getDate())) calc--;
      age = calc >= 0 ? calc : 0;
    }

    const patientId = p.patientId ?? p.id ?? p.userId ?? (parseInt(String(p.patientCode || p.id).replace(/\D/g, ''), 10) || 1);
    const rawUserId = Number(p.userId ?? p.UserId ?? 0);

    return {
      id: p.patientCode ?? `PT-${p.userId ?? p.id ?? ''}`,
      firstVisitDate: p.firstVisitDate,
      patientId: Number(patientId),
      userId: rawUserId > 0 ? rawUserId : undefined,
      patientCode: p.patientCode ?? `PT-${p.userId ?? p.id ?? ''}`,
      fullName: p.fullName ?? '',
      age,
      gender,
      phone: p.mobile ?? p.phone ?? '',
      email: p.email ?? '',
      bloodGroup: p.bloodGroup ?? '',
      dob: p.dob ?? '',
      address: p.address ?? '',
      emergencyContact: p.emergencyContact ?? '',
      // primaryCondition: p.primaryCondition ?? 'General Assessment',
      primaryCondition: p.primaryCondition ?? '',
      status: (p.status === 'Completed' || p.status === 'Pending') ? p.status : 'Active',
      visitedCategory: p.visitedCategory ?? 'regular',
      clinicalGroup: p.clinicalGroup ?? 'General',
      notes: p.notes ?? '',
      medicalHistory: Array.isArray(p.medicalHistory) ? p.medicalHistory : [],
      // groups: Array.isArray(p.groups) ? p.groups : [],
      memberships: p.memberships ?? '',
      counts: {
        appointments: p.counts?.appointments ?? p.appointmentCount ?? 0,
        clinicalNotes: p.counts?.clinicalNotes ?? 0,
        treatmentPlans: p.counts?.treatmentPlans ?? 0,
        completedProcedures: p.counts?.completedProcedures ?? 0,
        files: p.counts?.files ?? 0,
        prescriptions: p.counts?.prescriptions ?? 0,
        invoices: p.counts?.invoices ?? 0,
        payments: p.counts?.payments ?? 0
      }
    };
  }

  // User Actions
  openPatientEMR(patient: EMRPatient): void {
    this.selectedPatient.set(patient);
    this.activeSubTab.set('profile');
    this.viewMode.set('emr');
    this.patientHealthReports.set([]);
    this.patientSubscriptions.set([]);
    const pid = patient.patientId ?? (Number(String(patient.id).replace(/\D/g, '')) || 1);
    this.loadPatientBookingHistory(pid);
    this.loadPatientAppointmentHistory(pid);
    void this.loadPatientHealthReports(this.getPatientReportPatientId(patient));
  }

  backToCards(): void {
    this.viewMode.set('cards');
  }

  setGroupFilter(group: string): void {
    this.selectedGroupFilter.set(group);
  }

  setSubTab(tab: string): void {
    this.activeSubTab.set(tab);
    const p = this.selectedPatient();
    if (p) {
      const pid = p.patientId ?? (Number(String(p.id).replace(/\D/g, '')) || 1);
      if (tab === 'consultations') {
        this.loadPatientBookingHistory(pid);
      } else if (tab === 'appointments') {
        this.loadPatientAppointmentHistory(pid);
      } else if (tab === 'files') {
        void this.loadPatientHealthReports(this.getPatientReportPatientId(p));
      } else if (tab === 'subscription') {
        void this.loadPatientSubscriptions(pid);
      }
    }
  }

  // ─── Patient Health Reports (GetHealthReport / AddHealthReport / DownloadHealthReport) ─
  getPatientReportPatientId(patient: EMRPatient | null = this.selectedPatient()): number {
    return Number(patient?.patientId || 0);
  }

  async loadPatientHealthReports(explicitPatientId?: number): Promise<void> {
    const pid = Number(explicitPatientId ?? this.getPatientReportPatientId());
    const seq = ++this.latestHealthReportSeq;
    if (!pid || pid <= 0) {
      this.patientHealthReports.set([]);
      this.isLoadingHealthReports.set(false);
      return;
    }

    this.isLoadingHealthReports.set(true);
    try {
      const res = await this.apiService.Post<HealthReport[]>(
        `${ApiEndPoints.GetHealthReport}?patientId=${pid}`,
        undefined,
        { showLoader: true }
      );
      if (seq !== this.latestHealthReportSeq) return;
      const list = res?.isSuccess && Array.isArray(res.data) ? res.data : [];
      this.patientHealthReports.set(list);
    } catch {
      if (seq === this.latestHealthReportSeq) {
        this.patientHealthReports.set([]);
      }
    } finally {
      if (seq === this.latestHealthReportSeq) {
        this.isLoadingHealthReports.set(false);
      }
    }
  }

  openHealthReportUploadModal(): void {
    if (!this.canAddPatient() && !this.canEditPatient()) {
      this.showError('You do not have permission to upload health reports.');
      return;
    }
    this.healthReportTitle.set('');
    this.selectedHealthReportFile.set(null);
    this.showHealthReportModal.set(true);
  }

  closeHealthReportUploadModal(): void {
    this.showHealthReportModal.set(false);
    this.selectedHealthReportFile.set(null);
  }

  onHealthReportFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files.length > 0) {
      const file = input.files[0];
      this.selectedHealthReportFile.set(file);
      if (!this.healthReportTitle().trim()) {
        this.healthReportTitle.set(file.name.replace(/\.[^/.]+$/, ''));
      }
    }
  }

  async uploadPatientHealthReport(): Promise<void> {
    const file = this.selectedHealthReportFile();
    const title = this.healthReportTitle().trim();
    const pid = this.getPatientReportPatientId();

    if (!file) {
      this.showError('Please select a report file to upload.');
      return;
    }
    if (!title) {
      this.showError('Please enter a report title.');
      return;
    }
    if (!pid || pid <= 0) {
      this.showError('Missing patient ID for uploading health report.');
      return;
    }

    const formData = new FormData();
    formData.append('PatientId', String(pid));
    formData.append('ReportName', title);
    formData.append('File', file, file.name);

    this.isUploadingHealthReport.set(true);
    try {
      const res = await this.apiService.PostForm<boolean>(ApiEndPoints.AddHealthReport, formData);
      if (res?.isSuccess) {
        this.showSuccess(res.message || 'Health report uploaded successfully.');
        this.closeHealthReportUploadModal();
        await this.loadPatientHealthReports(pid);
      } else {
        this.showError(res?.message || 'Failed to upload health report.');
      }
    } catch {
      this.showError('Unable to upload health report. Please try again.');
    } finally {
      this.isUploadingHealthReport.set(false);
    }
  }

  viewHealthReport(report: HealthReport): void {
    if (report.filePath) {
      window.open(report.filePath, '_blank', 'noopener,noreferrer');
    }
  }

  async downloadHealthReport(report: HealthReport): Promise<void> {
    const reportId = Number(report.id || 0);
    const pid = Number(report.patientId || this.getPatientReportPatientId() || 0);
    if (!reportId || reportId <= 0 || !pid || pid <= 0) {
      this.showError('Missing report or patient information.');
      return;
    }
    if (this.downloadingReportId() === reportId) return;

    this.downloadingReportId.set(reportId);
    try {
      const url = `${environment.baseUrl}${ApiEndPoints.DownloadHealthReport}?reportId=${reportId}&patientId=${pid}`;
      const response = await firstValueFrom(
        this.http.get(url, { responseType: 'blob', observe: 'response' })
      );
      const blob = response.body;
      if (!blob || blob.size === 0) {
        this.showError('Empty file received from server.');
        return;
      }
      const fileName = this.resolveReportFilename(
        response.headers.get('content-disposition'),
        report.reportName || 'medical-report',
        report.filePath || '',
        blob.type
      );
      this.triggerBlobDownload(blob, fileName);
    } catch {
      this.showError('Failed to download health report.');
    } finally {
      this.downloadingReportId.set(null);
    }
  }

  private resolveReportFilename(
    contentDisposition: string | null,
    title: string,
    filePath: string,
    mimeType: string
  ): string {
    if (contentDisposition) {
      const utf8Match = contentDisposition.match(/filename\*\s*=\s*(?:UTF-8'')?([^;\r\n]+)/i);
      if (utf8Match?.[1]) {
        try {
          return decodeURIComponent(utf8Match[1].trim().replace(/^["']|["']$/g, ''));
        } catch {
          // fall through
        }
      }
      const basicMatch = contentDisposition.match(/filename\s*=\s*"?([^";\r\n]+)"?/i);
      if (basicMatch?.[1]?.trim()) return basicMatch[1].trim();
    }
    const baseName = title.replace(/[\\/:*?"<>|]+/g, '-').trim() || 'medical-report';
    const cleanUrl = filePath.split('?')[0].split('#')[0];
    const urlExt = cleanUrl.match(/\.([a-z0-9]{2,5})$/i)?.[1]?.toLowerCase() || '';
    const mimeMap: Record<string, string> = {
      'application/pdf': 'pdf',
      'image/jpeg': 'jpg',
      'image/jpg': 'jpg',
      'image/png': 'png',
      'image/webp': 'webp',
    };
    const ext = urlExt || mimeMap[mimeType.toLowerCase()] || '';
    return ext && !baseName.toLowerCase().endsWith(`.${ext}`) ? `${baseName}.${ext}` : baseName;
  }

  private triggerBlobDownload(blob: Blob, fileName: string): void {
    if (typeof document === 'undefined') return;
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = fileName;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  }

  formatReportDate(dateStr?: string): string {
    if (!dateStr) return 'N/A';
    const d = new Date(dateStr);
    return isNaN(d.getTime())
      ? dateStr
      : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  getReportTypeLabel(filePath?: string): string {
    const ext = (filePath || '').split('?')[0].split('#')[0].split('.').pop()?.toLowerCase() || '';
    return ['jpg', 'jpeg', 'png', 'webp'].includes(ext) ? 'Image' : 'PDF Document';
  }

  // ─── Patient Appointment History ─────────────────────────────────────────
  async loadPatientAppointmentHistory(patientId: number): Promise<void> {
    this.isLoadingAppointments.set(true);
    this.patientAppointments.set([]);
    this.selectedAppointment.set(null);

    try {
      const res = await this.apiService.Get<PatientAppointmentHistoryItem[]>(
        `${ApiEndPoints.PatientAppointmentDetails}?patientId=${patientId}`,
        { showLoader: true }
      );

      if (res && res.isSuccess && Array.isArray(res.data) && res.data.length > 0) {
        this.patientAppointments.set(res.data);
      }
    } catch (e) {
      console.error('Patient appointment history error', e);
      this.showError('Error loading appointment history.');
    } finally {
      this.isLoadingAppointments.set(false);
    }
  }

  isAddOnDue(item: PatientAppointmentHistoryItem): boolean {
    if (item.addOns && item.addOns.length > 0) {
      return item.addOns.some(a => {
        const s = (a.paymentStatus || '').trim().toLowerCase();
        return !s || s === 'due' || s === 'partiallypaid';
      });
    }
    if (!item.hasAddOnTreatment) return false;
    const s = item.addOnPaymentStatus?.trim().toLowerCase();
    return !s || s === 'due' || s === 'partiallypaid';
  }

  isBothPaid(item: PatientAppointmentHistoryItem): boolean {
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

  // ─── Patient Consultation Booking History (Same pattern as in Consultations) ─
  async loadPatientBookingHistory(patientId: number): Promise<void> {
    this.isLoadingConsultations.set(true);
    this.patientConsultations.set([]);
    this.selectedConsultation.set(null);

    try {
      const res = await this.apiService.Get<PatientConsultancyBooking[]>(
        `${ApiEndPoints.PatientConsultancyBookingDetails}?patientId=${patientId}`,
        { showLoader: true }
      );

      if (res && res.isSuccess && Array.isArray(res.data) && res.data.length > 0) {
        this.patientConsultations.set(res.data);
      }
    } catch (e) {
      console.error('Patient booking history error', e);
      this.showError('Error loading consultation history.');
    } finally {
      this.isLoadingConsultations.set(false);
    }
  }

  selectBooking(booking: PatientConsultancyBooking): void {
    this.selectedConsultation.set(booking);
    this.consultationDetailModal.set(booking);
  }

  closeBookingModal(): void {
    this.consultationDetailModal.set(null);
  }

  async saveConsultation(c: PatientConsultancyBooking): Promise<void> {
    if (this.isSavingConsultation()) return;

    const id = Number(c.consultancyBookingId || c.bookingId || 0);
    if (!id) {
      this.showError('Missing consultation booking ID.');
      return;
    }

    const payload = this.authService.buildWorkspaceFilterPayload({
      ...c,
      id,
      amount: c.amount != null ? Math.round(Number(c.amount)) : null,
    });
    debugger
    this.isSavingConsultation.set(true);
    try {
      const res = await this.apiService.Post<number>(
        ApiEndPoints.BookConsultancy,
        payload,
        { showLoader: true }
      );
      if (res?.isSuccess) {
        this.edit.set(false);
        this.showSuccess(res.message || 'Consultation updated successfully.');
        const pid = Number(c.patientId || this.selectedPatient()?.patientId || 0);
        if (pid > 0) {
          await this.loadPatientBookingHistory(pid);
        }
      } else {
        this.showError(res?.message || 'Failed to update consultation.');
      }
    } catch (err: any) {
      this.showError(err?.error?.message || 'Unable to update consultation. Please try again.');
    } finally {
      this.isSavingConsultation.set(false);
    }
  }

  async saveAppointment(apt: PatientAppointmentHistoryItem): Promise<void> {
    if (this.isSavingAppointment()) return;

    const appointmentId = Number(apt.id || 0);
    if (!appointmentId) {
      this.showError('Missing appointment ID.');
      return;
    }
    if (apt.startTime) {
      apt.startTime = apt.startTime.length === 5
        ? `${apt.startTime}:00`
        : apt.startTime;
    }

    if (apt.endTime) {
      apt.endTime = apt.endTime.length === 5
        ? `${apt.endTime}:00`
        : apt.endTime;
    }

    const payload = this.authService.buildWorkspaceFilterPayload({
      ...apt,
      appointmentId,
    });

    this.isSavingAppointment.set(true);
    try {
      const res = await this.apiService.Post<any>(
        ApiEndPoints.UpdateAppointment,
        payload,
        { showLoader: true }
      );
      if (res?.isSuccess) {
        this.edit.set(false);
        this.showSuccess(res.message || 'Appointment updated successfully.');
        const pid = Number(apt.patientId || this.selectedPatient()?.patientId || 0);
        if (pid > 0) {
          await this.loadPatientAppointmentHistory(pid);
        }
      } else {
        this.showError(res?.message || 'Failed to update appointment.');
      }
    } catch (err: any) {
      this.showError(err?.error?.message || 'Unable to update appointment. Please try again.');
    } finally {
      this.isSavingAppointment.set(false);
    }
  }



  toggleSidebar(): void {
    this.isSidebarCollapsed.update(val => !val);
  }

  onAddPatientClick(): void {
    if (!this.canAddPatient()) {
      this.alert.toastError('You do not have permission to add patients.');
      return;
    }
    this.navigateToAdd.emit();
  }

  onScheduleTreatment(): void {
    if (!this.canScheduleTreatment()) {
      this.alert.toastError('You do not have permission to schedule treatments.');
      return;
    }
    this.router.navigate(['/doctor-dashboard/schedule-treatment']);
  }

  onNewConsultation(): void {
    if (!this.canStartConsultation()) {
      this.alert.toastError('You do not have permission to add or edit consultations.');
      return;
    }
    this.setSubTab('consultations');
  }

  addNote(): void {
    if (!this.canEditPatient()) return;
    const note = this.newNoteText().trim();
    const current = this.selectedPatient();
    if (note && current) {
      const updatedNotes = current.notes ? `${current.notes}\n• ${note}` : note;
      this.selectedPatient.set({
        ...current,
        notes: updatedNotes
      });
      this.newNoteText.set('');
    }
  }

  getInitials(name: string): string {
    const parts = name.trim().split(' ');
    if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    return name.slice(0, 2).toUpperCase();
  }
  async Getpatient(e?: any): Promise<void> {
    if (typeof e === 'string' && e.trim().length === 10) {
      const mobile = e.trim();
      const routeBranchId = this.route.snapshot.queryParamMap.get('branchId');
      if (this.authService.hasUnauthorizedBranchlessReceptionistScope(routeBranchId)) {
        return;
      }
      try {
        const request = this.authService.buildWorkspaceFilterPayload(
          { search: mobile },
          { routeBranchId }
        );
        const response = await this.apiService.Post<any>(ApiEndPoints.GetMyPatients, request
        );

        if (response?.isSuccess && response.data?.items?.length > 0) {
          const patient = response.data.items[0];
          this.formData = {
            ...this.formData,
            fullName: patient.fullName ?? '',
            mobile: patient.mobile ?? mobile,
            email: patient.email ?? '',
            gender: patient.gender ?? 'Male',
            dob: patient.dob ?? '',
            address: patient.address ?? '',
            city: patient.city ?? '',
            state: patient.state ?? '',
            userId: patient.userId ?? 1,
            roleId: patient.roleId ?? 3,
            phone: patient.phone ?? patient.mobile ?? mobile,
            // primaryCondition: patient.primaryCondition ?? 'General Assessment'
          };

          this.showSuccess('Patient details fetched successfully.');
        } else {
          this.showError(response?.message || 'Patient not found.');
        }
      } catch (error) {
        console.error('Get patient error:', error);
        this.showError('Error fetching patient details. Please try again.');
      }
      return;
    }
    await this.loadPatients(1);
  }

  async GetPayment(patientid: any): Promise<void> {
    try {
      const response = await this.apiService.Get<any>(
        `${ApiEndPoints.GetAllPayment}?patientId=${patientid}`,
        { showLoader: true }
      );
      if (response?.isSuccess) {
        debugger
        this.PatientPayments.set(response.data);
      }
      else {
        this.alert.error(response.message)
      }
    }
    catch (error) {
      console.error('Get patient error:', error);
      this.showError('Error fetching patient details. Please try again.');
    }
    return;
  }


  async loadPatientSubscriptions(patientId?: number | null): Promise<void> {
    const pid = Number(patientId ?? this.selectedPatient()?.patientId ?? 0);
    const seq = ++this.latestSubscriptionsSeq;
    if (!pid || pid <= 0) {
      this.patientSubscriptions.set([]);
      this.isLoadingSubscriptions.set(false);
      return;
    }

    this.isLoadingSubscriptions.set(true);
    try {
      const res = await this.apiService.Get<any>(
        `${ApiEndPoints.GetSubscriptions}?userId=${pid}`,
        { showLoader: true }
      );
      if (seq !== this.latestSubscriptionsSeq) return;
      const raw = res?.isSuccess ? res.data : null;
      const list = Array.isArray(raw) ? raw : (raw ? [raw] : []);
      this.patientSubscriptions.set(list);
    } catch {
      if (seq === this.latestSubscriptionsSeq) {
        this.patientSubscriptions.set([]);
        this.showError('Error loading subscriptions.');
      }
    } finally {
      if (seq === this.latestSubscriptionsSeq) {
        this.isLoadingSubscriptions.set(false);
      }
    }
  }

  getPlanRemainingSessions(plan: any): number {
    const total = Number(plan?.totalSessions ?? 0);
    const completed = Number(plan?.completedSessions ?? 0);
    return plan?.remainingSessions !== undefined && plan?.remainingSessions !== null
      ? Math.max(0, Number(plan.remainingSessions))
      : Math.max(0, total - completed);
  }

  getPlanProgress(plan: any): number {
    const total = Number(plan?.totalSessions ?? 0);
    if (total <= 0) return 0;
    return Math.min(100, Math.round((Number(plan?.completedSessions ?? 0) / total) * 100));
  }

  isPlanActive(status?: string | null): boolean {
    const s = String(status ?? '').trim().toLowerCase();
    return s === 'active' || s === 'in progress' || s === 'inprogress' || s === 'current';
  }

  enableEdit() {
    this.edit.set(!this.edit());
  }
}