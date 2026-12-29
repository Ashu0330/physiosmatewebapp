import { Component, Input, Output, EventEmitter, OnInit, OnChanges, OnDestroy, SimpleChanges, PLATFORM_ID, effect, signal, computed, inject } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import {
  DoctorPatient,
  DoctorConsultationRecord,
  PatientSearchItem,
  PatientConsultancyBooking,
  FinalizeConsultancyRequest
} from '../../../models/doctor-dashboard.model';
import { SweetAlertService } from '../../../services/sweet-alert.service';
import { ApiService } from '../../../services/api.service';
import { Authservice } from '../../../services/authservice';
import { ClinicPermissionService } from '../../../services/clinic-permission.service';
import { ApiEndPoints } from '../../../helper/api-endpoints';

@Component({
  selector: 'app-consultations',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './consultations.html',
  styleUrl: './consultations.css',
})
export class Consultations implements OnInit, OnChanges, OnDestroy {
  private alertService = inject(SweetAlertService);
  private apiService = inject(ApiService);
  private auth = inject(Authservice);
  private permissionService = inject(ClinicPermissionService);
  private route = inject(ActivatedRoute);
  private platformId = inject(PLATFORM_ID);

  readonly canAddConsultation = computed(() => this.permissionService.canAdd('consultations'));
  readonly canEditConsultation = computed(() => this.permissionService.canEdit('consultations'));
  readonly canWriteConsultation = computed(() => this.canAddConsultation() || this.canEditConsultation());
  private searchDebounceTimer: ReturnType<typeof setTimeout> | null = null;
  private searchRequestSeq = 0;
  private todayPatientsSeq = 0;

  private lastWorkspaceKey = '';
  private readonly workspaceReloadEffect = effect(() => {
    const key = this.auth.getWorkspaceKey();
    if (!this.lastWorkspaceKey) {
      this.lastWorkspaceKey = key;
      return;
    }
    if (this.lastWorkspaceKey === key) return;
    this.lastWorkspaceKey = key;
    this.patientSearchResults.set([]);
    if (isPlatformBrowser(this.platformId)) {
      void this.loadTodayScheduledPatients();
    }
    const q = this.patientSearchQuery().trim();
    if (q) {
      void this.onPatientSearchChange(q);
    }
  });

  @Input() patients: DoctorPatient[] = [];
  @Input() preSelectedPatientId: string | null = null;
  @Output() consultationAdded = new EventEmitter<DoctorConsultationRecord>();
  @Output() viewPatientProfile = new EventEmitter<DoctorPatient>();

  // ─── Top Filter & Search State ──────────────────────────────────────────────
  patientSearchQuery = signal<string>('');
  selectedPatientId = signal<string | null>(null);
  selectedPatient = signal<DoctorPatient | null>(null);
  isSearchDropdownOpen = signal<boolean>(false);

  // ─── API-driven patient search ─────────────────────────────────────────────
  patientSearchResults = signal<PatientSearchItem[]>([]);
  isSearchingPatients = signal<boolean>(false);
  selectedPatientItem = signal<PatientSearchItem | null>(null);
  todayPatients = signal<PatientSearchItem[]>([]);
  isLoadingTodayPatients = signal<boolean>(false);
  readonly displayedPatientList = computed<PatientSearchItem[]>(() =>
    this.patientSearchQuery().trim() ? this.patientSearchResults() : this.todayPatients()
  );

  // ─── Patient Booking History ───────────────────────────────────────────────
  patientBookingHistory = signal<PatientConsultancyBooking[]>([]);
  isLoadingHistory = signal<boolean>(false);
  selectedBooking = signal<PatientConsultancyBooking | null>(null);

  // ─── Submission State ──────────────────────────────────────────────────────
  isSubmitting = signal<boolean>(false);

  // ─── Right Panel: Conditions (Clinical Quick Select) ──────────────────────
  conditionSearch = signal<string>('');
  conditionsList = signal<string[]>([
    'Low Back Pain',
    'Cervical Spondylosis',
    'ACL Post-Op',
    'Shoulder Impingement',
    'Frozen Shoulder',
    'Lumbar Disc Herniation',
    'Plantar Fasciitis',
    'Tennis Elbow (Lateral Epicondylitis)'
  ]);

  selectedCondition = signal<string>('');
  showAddCondition = false;
  newConditionInput = '';

  filteredConditions = computed(() => {
    const query = this.conditionSearch().toLowerCase().trim();
    if (!query) return this.conditionsList();
    return this.conditionsList().filter(c => c.toLowerCase().includes(query));
  });

  selectCondition(condition: string): void {
    if (!this.canWriteConsultation()) return;
    this.selectedCondition.set(condition);
    this.formData.provisionalDiagnosis = condition;
  }

  addCustomCondition(): void {
    if (!this.canWriteConsultation()) return;
    const trimmed = this.newConditionInput.trim();
    if (trimmed) {
      if (!this.conditionsList().includes(trimmed)) {
        this.conditionsList.update(list => [trimmed, ...list]);
      }
      this.selectCondition(trimmed);
      this.newConditionInput = '';
      this.showAddCondition = false;
    }
  }

  removeSelectedCondition(): void {
    if (!this.canWriteConsultation()) return;
    this.selectedCondition.set('');
    this.formData.provisionalDiagnosis = '';
  }

  // ─── Right Panel: Precaution Notes ────────────────────────────────────────
  precautionSearch = signal<string>('');
  precautionsList = signal<string[]>([
    'Avoid loaded deep squats',
    'No high-impact activity',
    'Avoid overhead loading',
    'Monitor pain > 6/10',
    'No end-range lumbar flexion',
    'Limit weight-bearing to 50%',
    'Avoid rapid rotational twisting'
  ]);

  selectedPrecautions = signal<string[]>([]);
  showAddPrecaution = false;
  newPrecautionInput = '';

  filteredPrecautions = computed(() => {
    const query = this.precautionSearch().toLowerCase().trim();
    if (!query) return this.precautionsList();
    return this.precautionsList().filter(p => p.toLowerCase().includes(query));
  });

  isPrecautionSelected(precaution: string): boolean {
    return this.selectedPrecautions().includes(precaution);
  }

  togglePrecaution(precaution: string): void {
    if (!this.canWriteConsultation()) return;
    if (this.isPrecautionSelected(precaution)) {
      this.selectedPrecautions.update(list => list.filter(p => p !== precaution));
    } else {
      this.selectedPrecautions.update(list => [...list, precaution]);
    }
    this.syncPrecautionsToAdvice();
  }

  addCustomPrecaution(): void {
    if (!this.canWriteConsultation()) return;
    const trimmed = this.newPrecautionInput.trim();
    if (trimmed) {
      if (!this.precautionsList().includes(trimmed)) {
        this.precautionsList.update(list => [trimmed, ...list]);
      }
      if (!this.isPrecautionSelected(trimmed)) {
        this.selectedPrecautions.update(list => [...list, trimmed]);
        this.syncPrecautionsToAdvice();
      }
      this.newPrecautionInput = '';
      this.showAddPrecaution = false;
    }
  }

  removeSelectedPrecaution(precaution: string): void {
    if (!this.canWriteConsultation()) return;
    this.selectedPrecautions.update(list => list.filter(p => p !== precaution));
    this.syncPrecautionsToAdvice();
  }

  // ─── Slip Printing & Modal State ──────────────────────────────────────────
  recentConsultations: DoctorConsultationRecord[] = [];
  selectedConsultationForSlip: DoctorConsultationRecord | null = null;
  showSlipModal = false;

  syncPrecautionsToAdvice(): void {
    const precautions = this.selectedPrecautions();
    if (precautions.length > 0) {
      this.formData.clinicalAdvice = `Precautions: ${precautions.join('; ')}.`;
    }
  }

  // ─── Active Clinical Consultation Form State ──────────────────────────────
  // Field names match FinalizeConsultancyRequest API contract
  formData: {
    consultationType: 'Initial Assessment' | 'Follow-up Visit' | 'Second Opinion' | 'Pre-Rehab Review';
    visitMode: 'In-Clinic' | 'Video Call' | 'Home Visit';
    fee: number;
    paymentStatus: 'Paid' | 'Due' | 'PartiallyPaid';
    paymentMethod: 'Cash' | 'UPI / QR' | 'Card' | 'Insurance';

    chiefComplaint: string;
    clinicalFindings: string;        // API: clinicalFindings
    provisionalDiagnosis: string;
    painSeverity: 'Mild' | 'Moderate' | 'Severe';
    bloodPressure: string;           // API: bloodPressure
    pulse: string;
    investigation: string;           // API: investigation

    treatmentGiven: string;
    recommendedPlan: string;
    clinicalAdvice: string;
    nextFollowUpDate: string;
  } = {
      consultationType: 'Initial Assessment',
      visitMode: 'In-Clinic',
      fee: 0,
      paymentStatus: 'Due',
      paymentMethod: 'Cash',

      chiefComplaint: '',
      clinicalFindings: '',
      provisionalDiagnosis: '',
      painSeverity: 'Moderate',
      bloodPressure: '',
      pulse: '',
      investigation: '',

      treatmentGiven: '',
      recommendedPlan: '',
      clinicalAdvice: '',
      nextFollowUpDate: ''
    };

  ngOnInit(): void {
    if (isPlatformBrowser(this.platformId)) {
      void this.loadTodayScheduledPatients();
    }
    if (this.preSelectedPatientId) {
      const match = this.patients.find(p => p.id === this.preSelectedPatientId || p.patientCode === this.preSelectedPatientId);
      if (match) {
        this.selectPatient(match);
      }
    }
  }

  private getTodayDateRange(): { fromDate: string; toDate: string } {
    const now = new Date();
    return {
      fromDate: new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0).toISOString(),
      toDate: new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999).toISOString(),
    };
  }

  async loadTodayScheduledPatients(): Promise<void> {
    const currentSeq = ++this.todayPatientsSeq;
    const routeBranchId = this.route.snapshot.queryParamMap.get('branchId');
    if (this.auth.hasUnauthorizedBranchlessReceptionistScope(routeBranchId)) {
      this.todayPatients.set([]);
      this.isLoadingTodayPatients.set(false);
      return;
    }

    this.isLoadingTodayPatients.set(true);
    try {
      const { fromDate, toDate } = this.getTodayDateRange();
      const payload = this.auth.buildWorkspaceFilterPayload(
        {
          status: 'Scheduled',
          fromDate,
          toDate
        },
        { routeBranchId }
      );
      const res = await this.apiService.Post<any>(ApiEndPoints.ConsultancyPatient, payload, { skipLoader: true });
      if (currentSeq !== this.todayPatientsSeq) return;
      if (res?.isSuccess && Array.isArray(res.data) && res.data.length > 0) {
        this.todayPatients.set(res.data as PatientSearchItem[]);
      } else {
        this.todayPatients.set([]);
      }
    } catch (e) {
      if (currentSeq !== this.todayPatientsSeq) return;
      console.error('Today scheduled consultations load error', e);
      this.todayPatients.set([]);
    } finally {
      if (currentSeq === this.todayPatientsSeq) {
        this.isLoadingTodayPatients.set(false);
      }
    }
  }

  ngOnDestroy(): void {
    if (this.searchDebounceTimer) {
      clearTimeout(this.searchDebounceTimer);
      this.searchDebounceTimer = null;
    }
    this.searchRequestSeq++;
    this.todayPatientsSeq++;
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['preSelectedPatientId'] && this.preSelectedPatientId) {
      const match = this.patients.find(p => p.id === this.preSelectedPatientId || p.patientCode === this.preSelectedPatientId);
      if (match) {
        this.selectPatient(match);
      }
    }
  }

  // ─── Filtered Patients for Top Search Bar (local fallback) ─────────────────
  filteredPatients = computed(() => {
    const query = this.patientSearchQuery().toLowerCase().trim();
    if (!query) return this.patients;

    return this.patients.filter(p =>
      p.fullName.toLowerCase().includes(query) ||
      (p.mobile && p.mobile.toLowerCase().includes(query)) ||
      (p.phone && p.phone.toLowerCase().includes(query)) ||
      p.patientCode.toLowerCase().includes(query) ||
      (p.city && p.city.toLowerCase().includes(query)) ||
      (p.primaryCondition && p.primaryCondition.toLowerCase().includes(query))
    );
  });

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
          {
            search: trimmed,
            status: 'Scheduled'

          },

          { routeBranchId }
        );
        const res = await this.apiService.Post<any>(ApiEndPoints.ConsultancyPatient, payload);
        if (currentSeq !== this.searchRequestSeq) return;
        if (res?.isSuccess && res.data?.length > 0) {
          this.patientSearchResults.set(res.data as PatientSearchItem[]);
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

  async selectPatientFromSearch(item: PatientSearchItem): Promise<void> {
    const ptCode = `PT-${item.patientId}`;
    const patient: DoctorPatient = {
      id: ptCode,
      patientCode: ptCode,
      fullName: item.fullName,
      age: item.age,
      gender: item.gender,
      phone: item.mobile,
      mobile: item.mobile,
      email: item.email,
      address: item.address,
      city: item.city,
      state: item.state,
      photoUrl: item.profileImage || undefined,
      status: 'Active',
      sessionsCompleted: 0,
      totalSessions: 0,
      lastVisit: item.lastVisitDate
        ? new Date(item.lastVisitDate).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
        : 'N/A',
    };

    this.selectedPatientItem.set(item);
    this.selectPatient(patient);

    // Load booking history
    await this.loadPatientBookingHistory(item.patientId);
  }

  async loadPatientBookingHistory(patientId: number): Promise<void> {
    this.isLoadingHistory.set(true);
    this.patientBookingHistory.set([]);
    this.selectedBooking.set(null);

    try {
      const res = await this.apiService.Get<PatientConsultancyBooking[]>(
        `${ApiEndPoints.PatientConsultancyBookingDetails}?patientId=${patientId}`
      );

      if (res?.isSuccess && Array.isArray(res.data) && res.data.length > 0) {
        this.patientBookingHistory.set(res.data);
      }
    } catch (e) {
      console.error('Booking history error', e);
    } finally {
      this.isLoadingHistory.set(false);
    }
  }

  // ─── Pre-fill Form from Booking History ───────────────────────────────────
  preFillFromBooking(booking: PatientConsultancyBooking): void {
    if (booking.chiefComplaint) this.formData.chiefComplaint = booking.chiefComplaint;
    if (booking.clinicalFindings) this.formData.clinicalFindings = booking.clinicalFindings;
    if (booking.provisionalDiagnosis) {
      this.formData.provisionalDiagnosis = booking.provisionalDiagnosis;
      this.selectedCondition.set(booking.provisionalDiagnosis);
    }
    if (booking.painSeverity) {
      const sev = booking.painSeverity as 'Mild' | 'Moderate' | 'Severe';
      if (['Mild', 'Moderate', 'Severe'].includes(sev)) {
        this.formData.painSeverity = sev;
      }
    }
    if (booking.bloodPressure) this.formData.bloodPressure = booking.bloodPressure;
    if (booking.pulse) this.formData.pulse = booking.pulse;
    if (booking.treatmentGiven) this.formData.treatmentGiven = booking.treatmentGiven;
    if (booking.clinicalAdvice) this.formData.clinicalAdvice = booking.clinicalAdvice;
    if (booking.investigation) this.formData.investigation = booking.investigation;
    if (booking.amount) this.formData.fee = booking.amount;
    if (booking.visitType) {
      const mode = booking.visitType as 'In-Clinic' | 'Video Call' | 'Home Visit';
      if (['In-Clinic', 'Video Call', 'Home Visit'].includes(mode)) {
        this.formData.visitMode = mode;
      }
    }
  }

  // ─── Select Booking from History — show detail modal ─────────────────────
  bookingDetailModal = signal<PatientConsultancyBooking | null>(null);

  selectBooking(booking: PatientConsultancyBooking): void {
    this.selectedBooking.set(booking);
    this.bookingDetailModal.set(booking);
  }

  closeBookingModal(): void {
    this.bookingDetailModal.set(null);
  }

  selectPatient(patient: DoctorPatient): void {
    this.selectedPatient.set(patient);
    this.selectedPatientId.set(patient.id);
    this.isSearchDropdownOpen.set(false);
    this.patientSearchQuery.set('');
    this.patientSearchResults.set([]);

    this.formData.chiefComplaint = patient.initialComplaint || patient.notes || '';
    this.formData.provisionalDiagnosis = patient.primaryCondition || '';
    this.formData.treatmentGiven = '';
    this.formData.fee = 0;

    if (patient.primaryCondition) {
      this.selectedCondition.set(patient.primaryCondition);
    } else {
      this.selectedCondition.set('');
    }

    if (patient.currentPlan) {
      this.formData.recommendedPlan = patient.currentPlan;
    }
  }

  // ─── Clear Consultation Selection ─────────────────────────────────────────
  clearConsultation(): void {
    this.selectedPatient.set(null);
    this.selectedPatientId.set(null);
    this.selectedPatientItem.set(null);
    this.selectedCondition.set('');
    this.selectedPrecautions.set([]);
    this.patientBookingHistory.set([]);
    this.selectedBooking.set(null);
    this.patientSearchResults.set([]);
    this.patientSearchQuery.set('');
    this.isSearchDropdownOpen.set(false);
    this.conditionSearch.set('');
    this.precautionSearch.set('');
    this.newConditionInput = '';
    this.newPrecautionInput = '';
    this.showAddCondition = false;
    this.showAddPrecaution = false;

    this.formData = {
      consultationType: 'Initial Assessment',
      visitMode: 'In-Clinic',
      fee: 0,
      paymentStatus: 'Due',
      paymentMethod: 'Cash',

      chiefComplaint: '',
      clinicalFindings: '',
      provisionalDiagnosis: '',
      painSeverity: 'Moderate',
      bloodPressure: '',
      pulse: '',
      investigation: '',

      treatmentGiven: '',
      recommendedPlan: '',
      clinicalAdvice: '',
      nextFollowUpDate: ''
    };
  }

  setPainSeverity(severity: 'Mild' | 'Moderate' | 'Severe'): void {
    if (!this.canWriteConsultation()) return;
    this.formData.painSeverity = severity;
  }

  // ─── Form Submission → FinalizeConsultancy API ─────────────────────────────
  async onSaveConsultation(): Promise<void> {
    if (!this.canWriteConsultation()) {
      this.alertService.toastError('You have read-only permission. You cannot save consultations.');
      return;
    }
    const pt = this.selectedPatient();
    if (!pt) {
      this.alertService.error('No Patient Selected', 'Please select a patient from the top search bar before recording a consultation encounter.');
      return;
    }

    if (!this.formData.chiefComplaint?.trim()) {
      this.alertService.toastError('Chief Complaint is required.');
      return;
    }

    this.isSubmitting.set(true);

    const booking = this.selectedBooking();
    const ptItem = this.selectedPatientItem();
    const routeBranchId = this.route.snapshot.queryParamMap.get('branchId');

    const payload: FinalizeConsultancyRequest = this.auth.buildWorkspaceFilterPayload(
      {
        ...(booking?.consultancyBookingId ? { consultancyBookingId: booking.consultancyBookingId } : {}),
        ...(ptItem?.patientId ? { patientId: ptItem.patientId } : {}),
        chiefComplaint: this.formData.chiefComplaint,
        clinicalFindings: this.formData.clinicalFindings,
        provisionalDiagnosis: this.formData.provisionalDiagnosis,
        painSeverity: this.formData.painSeverity,
        bloodPressure: this.formData.bloodPressure,
        pulse: this.formData.pulse,
        treatmentGiven: this.formData.treatmentGiven,
        clinicalAdvice: this.formData.clinicalAdvice,
        investigation: this.formData.investigation,
      },
      { routeBranchId }
    );

    try {
      const res = await this.apiService.Post<any>(ApiEndPoints.FinalizeConsultancy, payload, { showLoader: true });

      if (res?.isSuccess) {
        // Build local record for the ledger
        const newCode = `CNS-${this.recentConsultations.length + 1}`;
        const now = new Date();
        const formattedDate = `Today, ${now.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}`;
        const formattedTime = now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });

        const record: DoctorConsultationRecord = {
          id: newCode,
          consultationCode: newCode,
          patientId: pt.id,
          patientCode: pt.patientCode,
          patientName: pt.fullName,
          age: pt.age,
          gender: (pt.gender as 'Male' | 'Female' | 'Other') || 'Male',
          phone: pt.mobile || pt.phone || '',
          email: pt.email,
          primaryCondition: this.formData.provisionalDiagnosis || pt.primaryCondition || '',
          chiefComplaint: this.formData.chiefComplaint || '',
          date: formattedDate,
          time: formattedTime,
          consultationType: this.formData.consultationType,
          visitMode: this.formData.visitMode,
          fee: this.formData.fee,
          paymentStatus: this.formData.paymentStatus,
          paymentMethod: this.formData.paymentMethod,
          symptomsNotes: this.formData.clinicalFindings || '',
          provisionalDiagnosis: this.formData.provisionalDiagnosis || pt.primaryCondition || '',
          painSeverity: this.formData.painSeverity,
          bp: this.formData.bloodPressure,
          pulse: this.formData.pulse,
          romNotes: this.formData.investigation,
          treatmentGiven: this.formData.treatmentGiven,
          recommendedPlan: this.formData.recommendedPlan,
          clinicalAdvice: this.formData.clinicalAdvice,
          nextFollowUpDate: this.formData.nextFollowUpDate
        };

        this.recentConsultations = [record, ...this.recentConsultations];
        this.consultationAdded.emit(record);
        this.clearConsultation();
        this.alertService.toastSuccess(res.message || `Consultation ${newCode} recorded for ${record.patientName}!`);
      } else {
        this.alertService.toastError(res?.message || 'Failed to finalize consultation.');
      }
    } catch (e: any) {
      console.error('FinalizeConsultancy error', e);
      this.alertService.toastError('Error saving consultation. Please try again.');
    } finally {
      this.isSubmitting.set(false);
    }
  }

  // ─── View Patient Profile Output ──────────────────────────────────────────
  onViewPatientProfile(): void {
    const pt = this.selectedPatient();
    if (pt) {
      this.viewPatientProfile.emit(pt);
    }
  }

  // ─── Slip View & Print Action ──────────────────────────────────────────────
  viewSlip(consultation: DoctorConsultationRecord): void {
    this.selectedConsultationForSlip = consultation;
    this.showSlipModal = true;
  }

  closeSlipModal(): void {
    this.showSlipModal = false;
    this.selectedConsultationForSlip = null;
  }

  printCurrentSlip(): void {
    if (typeof window !== 'undefined') {
      window.print();
    }
  }

  // ─── Format booking date for history display ───────────────────────────────
  formatBookingDate(dateStr: string): string {
    if (!dateStr) return 'N/A';
    try {
      return new Date(dateStr).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    } catch {
      return dateStr;
    }
  }

  getInitials(name: string): string {
    if (!name) return 'PT';
    const parts = name.trim().split(' ');
    if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    return name.slice(0, 2).toUpperCase();
  }
}
