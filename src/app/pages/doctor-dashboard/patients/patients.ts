import { Component, input, output, signal, computed, effect, inject, OnInit, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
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
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './patients.html',
  styleUrl: './patients.css',
})
export class Patients implements OnInit {
  private http = inject(HttpClient);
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

  // ─── Patient Appointments State ──────────────────────────────────────────
  patientAppointments = signal<PatientAppointmentHistoryItem[]>([]);
  isLoadingAppointments = signal<boolean>(false);
  selectedAppointment = signal<PatientAppointmentHistoryItem | null>(null);
  appointmentViewMode = signal<'cards' | 'table'>('cards');

  // ─── Infinite Scroll / API State ─────────────────────────────────────────
  private readonly PAGE_SIZE = 20;
  private currentPage = 1;
  isLoadingPatients = signal<boolean>(false);
  hasMorePatients = signal<boolean>(true);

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
    this.loadPatients();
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
    void this.loadPatients(1);
  }

  // ─── Window Scroll for Infinite Scrolling ─────────────────────────────────
  @HostListener('window:scroll')
  onWindowScroll(): void {
    if (this.viewMode() !== 'cards') return;
    const windowHeight = window.innerHeight;
    const scrollY = window.scrollY || window.pageYOffset || document.documentElement.scrollTop;
    const documentHeight = document.documentElement.scrollHeight || document.body.scrollHeight;

    // Load next page when user scrolls near bottom (300px threshold)
    if (windowHeight + scrollY >= documentHeight - 300) {
      if (this.hasMorePatients() && !this.isLoadingPatients()) {
        this.loadMorePatients();
      }
    }
  }

  // ─── API: Load patients with pagination ──────────────────────────────────
  async loadPatients(page: number = 1): Promise<void> {
    if (this.isLoadingPatients()) return;
    const routeBranchId = this.route.snapshot.queryParamMap.get('branchId');
    if (this.authService.hasUnauthorizedBranchlessReceptionistScope(routeBranchId)) {
      this.allEMRPatients.set([]);
      this.hasMorePatients.set(false);
      return;
    }
    this.isLoadingPatients.set(true);
    try {
      const query = this.cardSearchQuery()?.trim();
      const request = this.authService.buildWorkspaceFilterPayload(
        {
          page,
          pageSize: this.PAGE_SIZE,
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
        { showLoader: page === 1 && !query }
      );
      if (response?.isSuccess && response.data?.items?.length > 0) {
        const items: EMRPatient[] = response.data.items.map((p: any) => this.mapToEMRPatient(p));
        if (page === 1) {
          this.allEMRPatients.set(items);
        } else {
          this.allEMRPatients.update(existing => [...existing, ...items]);
        }
        this.currentPage = page;
        // If fewer items returned than page size, no more pages
        this.hasMorePatients.set(items.length === this.PAGE_SIZE);
      } else {
        if (page === 1) {
          this.allEMRPatients.set([]);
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

  async loadMorePatients(): Promise<void> {
    if (!this.hasMorePatients() || this.isLoadingPatients()) return;
    await this.loadPatients(this.currentPage + 1);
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

  // Dummy Appointments for selected patient
  dummyAppointments = [
    { date: '28 Oct 2026', time: '10:00 AM - 10:45 AM', type: 'In-Clinic Consultation', therapist: 'Dr. Himanshu Suman', status: 'Scheduled', room: 'Rehab Suite 2' },
    { date: '25 Oct 2026', time: '11:30 AM - 12:15 PM', type: 'Cervical Traction & IFT', therapist: 'Dr. Himanshu Suman', status: 'Completed', room: 'Therapy Room 1' },
    { date: '22 Oct 2026', time: '11:00 AM - 11:45 AM', type: 'Manual Mobilization & ROM', therapist: 'Dr. Himanshu Suman', status: 'Completed', room: 'Therapy Room 1' },
    { date: '18 Oct 2026', time: '04:00 PM - 04:45 PM', type: 'Ultrasound & Heat Therapy', therapist: 'Dr. Preeti Sharma', status: 'Completed', room: 'Electrotherapy Bay' },
    { date: '15 Oct 2026', time: '10:30 AM - 11:15 AM', type: 'Initial Clinical Evaluation', therapist: 'Dr. Himanshu Suman', status: 'Completed', room: 'Consultation Suite' }
  ];




  // Dummy Completed Procedures
  // dummyProcedures = [
  //   { name: 'Motorized Intermittent Cervical Traction', date: '25 Oct 2026', duration: '20 mins', therapist: 'Dr. Himanshu Suman' },
  //   { name: 'Interferential Therapy (IFT) Cervical Spine', date: '25 Oct 2026', duration: '15 mins', therapist: 'Dr. Himanshu Suman' },
  //   { name: 'Grade II Maitland Joint Mobilization (C5-C6)', date: '22 Oct 2026', duration: '15 mins', therapist: 'Dr. Himanshu Suman' },
  //   { name: 'Myofascial Trigger Point Release (Levator Scapulae)', date: '22 Oct 2026', duration: '15 mins', therapist: 'Dr. Preeti Sharma' },
  //   { name: 'Therapeutic Ultrasound (1 MHz, 1.2 W/cm²)', date: '18 Oct 2026', duration: '10 mins', therapist: 'Dr. Preeti Sharma' },
  //   { name: 'Moist Heat Pack Application', date: '18 Oct 2026', duration: '15 mins', therapist: 'Dr. Preeti Sharma' },
  //   { name: 'Scapular Retraction & Chin Tucks Instruction', date: '15 Oct 2026', duration: '20 mins', therapist: 'Dr. Himanshu Suman' },
  //   { name: 'Comprehensive Functional Movement Assessment', date: '15 Oct 2026', duration: '30 mins', therapist: 'Dr. Himanshu Suman' }
  // ];

  // Dummy Prescriptions
  dummyPrescriptions = [
    { type: 'Medication', title: 'Thiocolchicoside (4mg)', dosage: '1 tablet twice daily after meals', duration: '5 days', instructions: 'Muscle relaxant for cervical spasms' },
    { type: 'Medication', title: 'Paracetamol (650mg)', dosage: '1 tablet SOS for acute pain', duration: 'As needed', instructions: 'Take only if pain exceeds 5/10' },
    { type: 'Rehab Exercise', title: 'Cervical Isometric Flexion & Extension', dosage: '10 reps x 3 sets', duration: 'Daily morning & evening', instructions: 'Hold for 5 seconds against palm resistance' },
    { type: 'Rehab Exercise', title: 'Chin Tucks with Scapular Squeeze', dosage: '15 reps x 2 sets', duration: 'Twice daily', instructions: 'Maintain neutral spine, do not look down' },
    { type: 'Support / Ergonomic', title: 'Contoured Orthopedic Cervical Pillow', dosage: 'Nightly sleep', duration: 'Permanent', instructions: 'Sleep in supine or side-lying position only' }
  ];

  // Dummy Invoices
  dummyInvoices = [
    { invNo: 'INV-2026-904', date: '25 Oct 2026', service: 'Physiotherapy Session (Traction + IFT)', amount: '₹1,200', status: 'Paid', mode: 'UPI' },
    { invNo: 'INV-2026-872', date: '22 Oct 2026', service: 'Physiotherapy Session (Mobilization)', amount: '₹1,200', status: 'Paid', mode: 'Credit Card' },
    { invNo: 'INV-2026-831', date: '18 Oct 2026', service: 'Physiotherapy Session (Ultrasound)', amount: '₹1,200', status: 'Paid', mode: 'Cash' },
    { invNo: 'INV-2026-789', date: '15 Oct 2026', service: 'Initial Specialist Doctor Consultation', amount: '₹1,500', status: 'Paid', mode: 'UPI' }
  ];

  /*
  // Dummy Files
  dummyFiles = [
    { title: 'Cervical Spine X-Ray (AP & Lateral View).pdf', size: '2.4 MB', date: '15 Oct 2026', doctor: 'Dr. Himanshu Suman' },
    { title: 'MRI Cervical Spine Scan Report.pdf', size: '5.1 MB', date: '14 Oct 2026', doctor: 'Radiology Lab' },
    { title: 'Postural Spine Alignment Analysis.pdf', size: '1.2 MB', date: '15 Oct 2026', doctor: 'PhysiosMate Clinical' },
    { title: 'Discharge Summary & Home Rehab Guidelines.pdf', size: '850 KB', date: '25 Oct 2026', doctor: 'Dr. Himanshu Suman' }
  ];
  */


  // User Actions
  openPatientEMR(patient: EMRPatient): void {
    this.selectedPatient.set(patient);
    this.activeSubTab.set('profile');
    this.viewMode.set('emr');
    this.patientHealthReports.set([]);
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

}