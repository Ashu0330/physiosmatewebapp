import { ChangeDetectorRef, Component, ElementRef, OnInit, ViewChild, computed, effect, inject, output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { NewPatientFormData, DoctorPatient } from '../../../models/doctor-dashboard.model';
import { ApiService } from '../../../services/api.service';
import { SweetAlertService } from '../../../services/sweet-alert.service';
import { ApiEndPoints } from '../../../helper/api-endpoints';
import { isValidEmailAddress, strictEmailValidator } from '../../../helper/utilities';
import { SharedModule } from '../../../shared/shared-module';
import { Authservice } from '../../../services/authservice';
import { ClinicRelationshipService } from '../../../services/clinic-relationship.service';
import { ClinicPermissionService } from '../../../services/clinic-permission.service';
import { ClinicBranchDto } from '../../../models/clinic.model';

// ─── Slot Models ──────────────────────────────────────────────────────────────
interface ConsultancySlot {
  id: number;
  startTime: string;
  endTime: string;
  isActive: boolean;
}

interface TreatmentSlot {
  slotId: number;
  slotDate: string;
  startTime: string;
  endTime: string;
  maxCapacity: number;
  currentBookings: number;
  remainingSpots: number;
  isOpen: boolean;
}

@Component({
  selector: 'app-addpatient',
  standalone: true,
  imports: [SharedModule],
  templateUrl: './addpatient.html',
  styleUrl: './addpatient.css',
})
export class Addpatient implements OnInit {
  private apiService = inject(ApiService);
  private alert = inject(SweetAlertService);
  private fb = inject(FormBuilder);
  private auth = inject(Authservice);
  private relationshipService = inject(ClinicRelationshipService);
  private permissionService = inject(ClinicPermissionService);

  readonly canAddPatientRecord = computed<boolean>(() => {
    const addMenu = this.permissionService.findMenuByRoute('add-patient');
    if (addMenu) return this.permissionService.canAdd('add-patient');
    return this.permissionService.canAdd('patients');
  });

  private readonly readOnlyFormEffect = effect(() => {
    const canAdd = this.canAddPatientRecord();
    if (!this.form) return;
    if (!canAdd) {
      this.form.disable({ emitEvent: false });
    } else {
      this.form.enable({ emitEvent: false });
      if (!this.canAssignPractitioner) {
        const currentPid = this.currentPractitionerId;
        if (currentPid > 0) {
          this.form.patchValue({ assignedPractitionerId: currentPid }, { emitEvent: false });
        }
      }
    }
    this.cdr.markForCheck();
  });
  private route = inject(ActivatedRoute);
  private cdr = inject(ChangeDetectorRef);

  form!: FormGroup;
  @ViewChild('photoInput') photoInputRef?: ElementRef<HTMLInputElement>;

  patientAdded = output<NewPatientFormData>();
  cancel = output<void>();
  startConsultationWith = output<DoctorPatient>();

  isSavingPatient = false;
  readonly stateList = signal<any[]>([]);
  readonly cityList = signal<any[]>([]);
  isLoadingCities = false;
  private fallbackStateName = '';
  private fallbackCityName = '';
  private latestCityLoadSeq = 0;
  practitioners: { id: number; name: string }[] = [];
  isLoadingPractitioners = false;
  clinicBranches = signal<ClinicBranchDto[]>([]);
  selectedBranchId = signal<number | null>(null);
  private resolvedClinicId = 0;

  // ─── Dynamic slot state (replaces static list) ────────────────────────────
  consultancySlots = signal<ConsultancySlot[]>([]);
  treatmentSlots = signal<TreatmentSlot[]>([]);
  get appointmentSlots() {
    return this.treatmentSlots;
  }
  isLoadingSlots = false;

  // Keep for backward-compat on onSlotSelected (not used for display now)
  slots: { label: string; startTime: string; endTime: string }[] = [];

  isLoadingSlots_legacy = false;
  selectedSlot: string | undefined = undefined;

  photoPreview: string | null = null;
  registeredPatient = signal<DoctorPatient | null>(null);

  private lastWorkspaceKey = '';
  private readonly workspaceReloadEffect = effect(() => {
    const key = this.auth.getWorkspaceKey();
    if (!this.lastWorkspaceKey) {
      this.lastWorkspaceKey = key;
      return;
    }
    if (this.lastWorkspaceKey === key) return;
    this.lastWorkspaceKey = key;
    this.resolvedClinicId = 0;
    this.consultancySlots.set([]);
    this.treatmentSlots.set([]);
    this.form?.patchValue(
      { assignedPractitionerId: null, slotTime: '', startTime: '', endTime: '', appointmentSlotId: null },
      { emitEvent: false }
    );
    void this.initBranchAndPractitioners();
    this.cdr.markForCheck();
  });

  constructor() {
    this.createform();
  }

  ngOnInit(): void {
    this.setupFormSubscriptions();

    if (!this.canAssignPractitioner) {
      const currentPid = this.currentPractitionerId;
      if (currentPid > 0) {
        this.form.patchValue({ assignedPractitionerId: currentPid }, { emitEvent: false });
      }
    }
    void this.initBranchAndPractitioners();
    void this.loadStates();
  }

  get canAssignPractitioner(): boolean {
    return this.auth.canAssignPractitioner();
  }

  get currentClinicId(): number {
    const ws = this.auth.activeWorkspace();
    if (ws && ws.workspaceType !== 'Clinic') {
      return 0;
    }
    const id = Number(
      ws?.clinicId ||
      this.auth.getClinicId() ||
      this.resolvedClinicId ||
      this.auth.getCurrentUser()?.clinicId ||
      this.auth.getCurrentUser()?.ClinicId ||
      0
    );
    return id > 0 ? id : 0;
  }

  get isClinicWorkspace(): boolean {
    return this.auth.activeWorkspace()?.workspaceType === 'Clinic';
  }

  get canChooseBranch(): boolean {
    return this.isClinicWorkspace && this.auth.canSelectClinicBranch() && this.clinicBranches().length > 0;
  }

  get hasMainClinicOption(): boolean {
    return this.auth.hasMainClinicAccess();
  }

  get activeLocationLabel(): string {
    const ws = this.auth.activeWorkspace();
    if (!ws || ws.workspaceType !== 'Clinic') {
      return '';
    }
    const branchId = this.currentBranchId;
    if (
      this.auth.isReceptionistWorkspace() &&
      !this.auth.hasClinicWideReceptionistAccess() &&
      !branchId
    ) {
      return 'No Branch Assigned';
    }
    if (branchId != null && branchId > 0) {
      const match = this.clinicBranches().find(b => b.id === branchId);
      return match?.branchName?.trim() || ws.branchName?.trim() || `Branch #${branchId}`;
    }
    return 'Main Clinic';
  }

  get useClinicSlots(): boolean {
    return (this.auth.isReceptionistWorkspace() || this.canAssignPractitioner) && this.currentClinicId > 0;
  }

  get currentBranchId(): number | null {
    if (this.isClinicWorkspace && this.auth.canSelectClinicBranch()) {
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
    if (!this.isClinicWorkspace || !this.auth.canSelectClinicBranch()) {
      this.clinicBranches.set([]);
      return;
    }
    let cid = this.currentClinicId;
    if (cid <= 0) {
      cid = await this.relationshipService.resolveCurrentClinicId();
      if (cid > 0) {
        this.resolvedClinicId = cid;
      }
    }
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

  private async initBranchAndPractitioners(): Promise<void> {
    this.syncBranchSelectionFromWorkspace();
    await this.loadClinicBranches();
    await this.loadPractitioners();
    this.cdr.markForCheck();
  }

  onBranchChange(branchId: number | null): void {
    const normalized = branchId && Number(branchId) > 0 ? Number(branchId) : null;
    this.selectedBranchId.set(normalized);
    this.consultancySlots.set([]);
    this.treatmentSlots.set([]);
    this.form?.patchValue(
      { assignedPractitionerId: null, slotTime: '', startTime: '', endTime: '', appointmentSlotId: null },
      { emitEvent: false }
    );
    void this.loadPractitioners();
    this.cdr.markForCheck();
  }

  get currentPractitionerId(): number {
    const user = this.auth.getCurrentUser();
    const directPid = Number(this.auth.getPractitionerId() || user?.practitionerId || 0);
    if (directPid > 0) {
      return directPid;
    }
    if (!this.canAssignPractitioner) {
      const profId = Number(this.auth.getCurrentProfessionalId() || 0);
      return profId > 0 ? profId : Number(user?.id || 0);
    }
    return 0;
  }

  setupFormSubscriptions(): void {
    this.form.get('visitType')?.valueChanges.subscribe(() => {
      this.onVisitTypeChange();
    });
    this.form.get('assignedPractitionerId')?.valueChanges.subscribe(() => {
      this.onPractitionerChange();
    });
    this.form.get('consultationDate')?.valueChanges.subscribe(() => {
      this.onDateChange();
    });
  }

  createform(): void {
    this.form = this.fb.group({
      file: [null],
      photoPreview: [''],
      fullName: ['', [Validators.required]],
      mobile: ['', [Validators.required, Validators.pattern('^[0-9]{10}$')]],
      email: ['', [strictEmailValidator()]],
      gender: ['Male'],
      dob: [''],
      age: [null],
      address: [''],
      city: [null],
      state: [null],
      fees: [0],
      visitType: [null],
      visitFor: [null],
      visitMode: [null],
      assignedPractitionerId: [null],
      consultationDate: [''],
      startTime: [''],
      endTime: [''],
      slotTime: [null],
      appointmentSlotId: [null],   // ← for Appointment visit type
      amount: [null, [Validators.min(0), Validators.max(10000)]],
      paymentMode: [null],
      paymentStatus: [null],
      userId: [1],
      roleId: [3],
      phone: [''],
      height: [''],
      weight: [''],
      // primaryCondition: ['General Assessment']
    });
    this.syncPaymentValidators();
  }



  get isConsultancyOrTreatment(): boolean {
    const vt = this.form?.get('visitType')?.value;
    return vt === 'Consultancy' || vt === 'Treatment';
  }

  get isTreatmentVisit(): boolean {
    return this.form?.get('visitType')?.value === 'Treatment';
  }

  get isAppointmentVisit(): boolean {
    return this.isTreatmentVisit;
  }

  get isConsultancyVisit(): boolean {
    return this.form?.get('visitType')?.value === 'Consultancy';
  }

  get isPaymentDoneInAddPatient(): boolean {
    const status = this.form?.get('paymentStatus')?.value;
    return status === 'Paid' || status === 'PartiallyPaid';
  }

  private syncPaymentValidators(): void {
    const statusCtrl = this.form?.get('paymentStatus');
    const modeCtrl = this.form?.get('paymentMode');
    if (!statusCtrl || !modeCtrl) return;

    if (this.isConsultancyOrTreatment) {
      statusCtrl.setValidators([Validators.required]);
      if (this.isPaymentDoneInAddPatient) {
        modeCtrl.setValidators([Validators.required]);
      } else {
        modeCtrl.clearValidators();
      }
    } else {
      statusCtrl.clearValidators();
      modeCtrl.clearValidators();
    }

    statusCtrl.updateValueAndValidity({ emitEvent: false });
    modeCtrl.updateValueAndValidity({ emitEvent: false });
  }

  // ─── Slot Loading & Dropdown Handlers ─────────────────────────────────────
  onVisitTypeChange(): void {
    this.consultancySlots.set([]);
    this.treatmentSlots.set([]);
    this.form.patchValue({ slotTime: null, startTime: '', endTime: '', appointmentSlotId: null });
    this.syncPaymentValidators();
    this.triggerSlotLoad();
  }

  onPaymentStatusChange(): void {
    this.syncPaymentValidators();
  }

  onPractitionerChange(): void {
    if (this.useClinicSlots || this.auth.isReceptionistWorkspace() || this.canAssignPractitioner) {
      return;
    }
    this.consultancySlots.set([]);
    this.treatmentSlots.set([]);
    this.form.patchValue({ slotTime: null, startTime: '', endTime: '', appointmentSlotId: null });
    this.triggerSlotLoad();
  }

  onDateChange(): void {
    const visitType = this.form.get('visitType')?.value;
    if (visitType === 'Treatment') {
      this.treatmentSlots.set([]);
      this.form.patchValue({ slotTime: null, appointmentSlotId: null, startTime: '', endTime: '' });
      this.triggerSlotLoad();
    } else if (visitType === 'Consultancy') {
      this.triggerSlotLoad();
    }
  }

  async loadPractitioners(): Promise<void> {
    const branchId = this.currentBranchId;
    if (
      this.auth.isReceptionistWorkspace() &&
      !this.auth.hasClinicWideReceptionistAccess() &&
      !branchId
    ) {
      this.practitioners = [];
      this.consultancySlots.set([]);
      this.treatmentSlots.set([]);
      this.isLoadingPractitioners = false;
      this.cdr.markForCheck();
      return;
    }

    const currentPid = this.currentPractitionerId;
    if (!this.canAssignPractitioner) {
      this.practitioners = currentPid > 0
        ? [{ id: currentPid, name: this.auth.getUserName() || 'Assigned Doctor' }]
        : [];
      if (currentPid > 0 && !this.form.get('assignedPractitionerId')?.value) {
        this.form.patchValue({ assignedPractitionerId: currentPid }, { emitEvent: false });
      }
      this.isLoadingPractitioners = false;
      this.cdr.markForCheck();
      this.triggerSlotLoad();
      return;
    }

    this.isLoadingPractitioners = true;
    try {
      const clinicId = await this.relationshipService.resolveCurrentClinicId();
      if (clinicId > 0) {
        this.resolvedClinicId = clinicId;
      }
      if (clinicId > 0) {
        const res = await this.relationshipService.getClinicPractitioners(clinicId, 'Active', branchId);
        if (res?.isSuccess && Array.isArray(res.data)) {
          this.practitioners = res.data
            .map((p: any) => ({
              id: Number(p.practitionerId ?? p.id ?? 0),
              name: String(p.practitionerName ?? p.fullName ?? `Practitioner #${p.practitionerId ?? p.id}`).trim()
            }))
            .filter((p: { id: number; name: string }) => p.id > 0);
        } else {
          this.practitioners = [];
        }
      } else {
        this.practitioners = [];
      }
    } catch (e) {
      console.error('Error loading clinic practitioners', e);
      this.practitioners = [];
    } finally {
      if (!this.form.get('assignedPractitionerId')?.value && this.practitioners.length > 0) {
        this.form.patchValue({ assignedPractitionerId: this.practitioners[0].id }, { emitEvent: false });
      }

      this.isLoadingPractitioners = false;
      this.cdr.markForCheck();
      this.triggerSlotLoad();
    }
  }

  async triggerSlotLoad(): Promise<void> {
    const visitType = this.form.get('visitType')?.value;
    if (!visitType || (visitType !== 'Consultancy' && visitType !== 'Treatment')) {
      return;
    }

    const date = this.form.get('consultationDate')?.value;
    const branchId = this.currentBranchId;

    if (
      this.auth.isReceptionistWorkspace() &&
      !this.auth.hasClinicWideReceptionistAccess() &&
      !branchId
    ) {
      this.consultancySlots.set([]);
      this.treatmentSlots.set([]);
      return;
    }

    if (this.auth.isReceptionistWorkspace() || this.canAssignPractitioner) {
      let clinicId = this.currentClinicId;
      if (clinicId <= 0) {
        clinicId = await this.relationshipService.resolveCurrentClinicId();
        if (clinicId > 0) {
          this.resolvedClinicId = clinicId;
        }
      }
      if (clinicId > 0) {
        if (visitType === 'Consultancy') {
          await this.loadConsultancySlots(0, date, clinicId, branchId);
        } else if (visitType === 'Treatment') {
          if (date) {
            await this.loadTreatmentSlots(0, date, clinicId, branchId);
          } else {
            this.treatmentSlots.set([]);
          }
        }
        return;
      }
    }

    let practitionerId = this.form.get('assignedPractitionerId')?.value;

    if (!practitionerId && !this.canAssignPractitioner && this.currentPractitionerId > 0) {
      practitionerId = this.currentPractitionerId;
      this.form.patchValue({ assignedPractitionerId: practitionerId }, { emitEvent: false });
    }

    if (!practitionerId) {
      return;
    }

    if (visitType === 'Consultancy') {
      await this.loadConsultancySlots(Number(practitionerId), date);
    } else if (visitType === 'Treatment') {
      if (date) {
        await this.loadTreatmentSlots(Number(practitionerId), date);
      } else {
        this.treatmentSlots.set([]);
      }
    }
  }

  async loadConsultancySlots(
    practitionerId: number,
    date?: string,
    clinicId?: number,
    branchId?: number | null
  ): Promise<void> {
    this.isLoadingSlots = true;
    this.cdr.markForCheck();
    try {
      const branchQuery = branchId && branchId > 0 ? `&branchId=${branchId}` : '';
      const query = clinicId && clinicId > 0
        ? `ClinicId=${clinicId}${branchQuery}`
        : `practitionerId=${practitionerId}`;
      const res = await this.apiService.Get<any>(
        `${ApiEndPoints.GetAvailability}?${query}`
      );
      if (res?.isSuccess && res.data) {
        const rawGroups = Array.isArray(res.data) ? res.data : [res.data];
        let targetDayOfWeek: number | null = null;
        if (date) {
          const d = new Date(date);
          if (!isNaN(d.getTime())) {
            targetDayOfWeek = d.getDay(); // 0 = Sunday, 1 = Monday, ..., 6 = Saturday
          }
        }

        const allSlots: ConsultancySlot[] = [];
        for (const group of rawGroups) {
          const groupDay = group.dayOfWeek ?? group.DayOfWeek;
          if (targetDayOfWeek !== null && groupDay !== undefined && groupDay !== targetDayOfWeek) {
            continue;
          }
          const slots = group.slots ?? group.Slots ?? [];
          for (const s of slots) {
            allSlots.push({
              id: s.id ?? s.Id,
              startTime: s.startTime ?? s.StartTime,
              endTime: s.endTime ?? s.EndTime,
              isActive: s.isActive ?? s.IsActive ?? true,
            });
          }
        }

        if (allSlots.length === 0) {
          for (const group of rawGroups) {
            const slots = group.slots ?? group.Slots ?? [];
            for (const s of slots) {
              allSlots.push({
                id: s.id ?? s.Id,
                startTime: s.startTime ?? s.StartTime,
                endTime: s.endTime ?? s.EndTime,
                isActive: s.isActive ?? s.IsActive ?? true,
              });
            }
          }
        }

        this.consultancySlots.set(allSlots.filter(s => s.isActive));
      } else {
        this.consultancySlots.set([]);
      }
    } catch (e) {
      console.error('Error loading consultancy slots', e);
      this.consultancySlots.set([]);
    } finally {
      this.isLoadingSlots = false;
      this.cdr.markForCheck();
    }
  }

  async loadTreatmentSlots(
    practitionerId: number,
    date: string,
    clinicId?: number,
    branchId?: number | null
  ): Promise<void> {
    this.isLoadingSlots = true;
    this.cdr.markForCheck();
    try {
      const branchQuery = branchId && branchId > 0 ? `&branchId=${branchId}` : '';
      const query = clinicId && clinicId > 0
        ? `clinicId=${clinicId}${branchQuery}&date=${encodeURIComponent(date)}`
        : `practitionerId=${practitionerId}&date=${encodeURIComponent(date)}`;
      const res = await this.apiService.Get<any>(
        `${ApiEndPoints.GetAvailableAppointmentSlots}?${query}`
      );
      if (res?.isSuccess && res.data) {
        const raw = Array.isArray(res.data) ? res.data : [res.data];
        const data: TreatmentSlot[] = raw.map((s: any) => ({
          slotId: s.slotId ?? s.SlotId,
          slotDate: s.slotDate ?? s.SlotDate,
          startTime: s.startTime ?? s.StartTime,
          endTime: s.endTime ?? s.EndTime,
          maxCapacity: s.maxCapacity ?? s.MaxCapacity,
          currentBookings: s.currentBookings ?? s.CurrentBookings,
          remainingSpots: s.remainingSpots ?? s.RemainingSpots,
          isOpen: s.isOpen ?? s.IsOpen ?? true,
        }));
        this.treatmentSlots.set(data.filter(s => s.isOpen && s.remainingSpots > 0));
      } else {
        this.treatmentSlots.set([]);
      }
    } catch (e) {
      console.error('Error loading treatment slots', e);
      this.treatmentSlots.set([]);
    } finally {
      this.isLoadingSlots = false;
      this.cdr.markForCheck();
    }
  }

  loadAppointmentSlots(practitionerId: number, date: string): Promise<void> {
    return this.loadTreatmentSlots(practitionerId, date);
  }

  formatSlotTime(t: string): string {
    if (!t) return '';
    const parts = t.split(':');
    let h = parseInt(parts[0], 10);
    const m = parts[1] || '00';
    const ampm = h >= 12 ? 'PM' : 'AM';
    h = h % 12 || 12;
    return `${h}:${m} ${ampm}`;
  }

  onSlotSelected(): void {
    const visitType = this.form.get('visitType')?.value;
    const slotVal = this.form.get('slotTime')?.value;

    if (visitType === 'Treatment') {
      const slot = this.treatmentSlots().find(s => s.slotId == slotVal);
      if (slot) {
        this.form.patchValue({
          appointmentSlotId: slot.slotId,
          startTime: slot.startTime,
          endTime: slot.endTime,
        });
      }
    } else {
      const slot = this.consultancySlots().find(s => s.id == slotVal);
      if (slot) {
        this.selectedSlot = `${slot.startTime}–${slot.endTime}`;
        this.form.patchValue({
          startTime: slot.startTime,
          endTime: slot.endTime,
        });
      } else {
        this.selectedSlot = undefined;
        this.form.patchValue({ startTime: '', endTime: '' });
      }
    }
  }

  // ─── Photo File Upload Handling ──────────────────────────────────────────
  onFileSelected(event: Event): void {
    if (!this.canAddPatientRecord()) return;
    const input = event.target as HTMLInputElement;
    if (input.files && input.files[0]) {
      const selectedFile = input.files[0];
      this.form.patchValue({ file: selectedFile });

      const reader = new FileReader();
      reader.onload = () => {
        this.photoPreview = reader.result as string;
        this.form.patchValue({ photoPreview: this.photoPreview });
      };
      reader.readAsDataURL(selectedFile);
    }
  }

  removePhoto(fileInput?: HTMLInputElement): void {
    if (!this.canAddPatientRecord()) return;
    this.form.patchValue({ file: null, photoPreview: '' });
    this.photoPreview = null;
    const input = fileInput || this.photoInputRef?.nativeElement;
    if (input) {
      input.value = '';
    }
  }

  // ─── State & City Dropdowns ──────────────────────────────────────────────
  async loadStates(): Promise<void> {
    try {
      const res = await this.apiService.Get<any[]>(ApiEndPoints.GetAllState);
      this.stateList.set(res.isSuccess && Array.isArray(res.data) ? res.data : []);
    } catch {
      this.stateList.set([]);
    } finally {
      this.cdr.markForCheck();
    }
  }

  async onStateChange(): Promise<void> {
    const stateId = Number(this.form.get('state')?.value || 0);
    this.fallbackStateName = '';
    this.fallbackCityName = '';
    this.cityList.set([]);
    this.form.patchValue({ city: null }, { emitEvent: false });
    if (stateId > 0) {
      await this.loadCitiesForState(stateId);
    }
  }

  onCityChange(): void {
    this.fallbackCityName = '';
  }

  async loadCitiesForState(stateId: number, cityIdToSet?: number | null): Promise<void> {
    const seq = ++this.latestCityLoadSeq;
    if (!stateId || stateId <= 0) {
      this.isLoadingCities = false;
      this.cityList.set([]);
      this.cdr.markForCheck();
      return;
    }

    this.isLoadingCities = true;
    this.cdr.markForCheck();
    try {
      const res = await this.apiService.Get<any[]>(`${ApiEndPoints.GetAllCity}?stateId=${stateId}`);
      if (seq !== this.latestCityLoadSeq) return;
      this.cityList.set(res.isSuccess && Array.isArray(res.data) ? res.data : []);
      if (cityIdToSet != null) {
        this.form.patchValue({ city: cityIdToSet }, { emitEvent: false });
      }
    } catch {
      if (seq === this.latestCityLoadSeq) {
        this.cityList.set([]);
      }
    } finally {
      if (seq === this.latestCityLoadSeq) {
        this.isLoadingCities = false;
        this.cdr.markForCheck();
      }
    }
  }

  private resolveLocationName(rawValue: unknown, list: any[], fallback: string): string {
    const id = Number(rawValue || 0);
    if (id > 0) {
      const matched = list.find(item => Number(item?.id) === id);
      if (matched?.name) return String(matched.name).trim();
    }
    if (typeof rawValue === 'string' && rawValue.trim() && isNaN(Number(rawValue))) {
      return rawValue.trim();
    }
    return fallback.trim();
  }

  private findLocationOption(list: any[], rawValue: string): any {
    const normalized = rawValue.trim().toLowerCase();
    if (!normalized) return null;
    const numericId = Number(normalized);
    return list.find(item => {
      const name = String(item?.name ?? '').trim().toLowerCase();
      if (name && name === normalized) return true;
      return !isNaN(numericId) && numericId > 0 && Number(item?.id) === numericId;
    }) ?? null;
  }

  private async applyStateAndCityFromPatient(rawState: string, rawCity: string): Promise<void> {
    this.fallbackStateName = rawState;
    this.fallbackCityName = rawCity;
    this.cityList.set([]);

    if (!rawState) {
      this.cdr.markForCheck();
      return;
    }
    if (this.stateList().length === 0) {
      await this.loadStates();
    }

    const matchedState = this.findLocationOption(this.stateList(), rawState);
    if (!matchedState) {
      this.cdr.markForCheck();
      return;
    }

    this.form.patchValue({ state: matchedState.id }, { emitEvent: false });
    await this.loadCitiesForState(Number(matchedState.id));

    if (rawCity) {
      const matchedCity = this.findLocationOption(this.cityList(), rawCity);
      if (matchedCity) {
        this.form.patchValue({ city: matchedCity.id }, { emitEvent: false });
      }
    }
    this.cdr.markForCheck();
  }

  // ─── DOB & Age Calculation ───────────────────────────────────────────────
  onDobChange(): void {
    const dob = this.form.get('dob')?.value;
    if (dob) {
      const birth = new Date(dob);
      const now = new Date();
      let age = now.getFullYear() - birth.getFullYear();
      const m = now.getMonth() - birth.getMonth();
      if (m < 0 || (m === 0 && now.getDate() < birth.getDate())) {
        age--;
      }
      this.form.patchValue({ age: age >= 0 ? age : null });
    } else {
      this.form.patchValue({ age: null });
    }
  }

  // ─── Submit Registration Form ────────────────────────────────────────────
  onSubmit(): void {
    if (!this.canAddPatientRecord()) {
      this.alert.toastError('You have read-only permission. You do not have permission to register patients.');
      return;
    }
    this.addPatient();
  }

  async addPatient(): Promise<void> {
    if (!this.canAddPatientRecord()) {
      this.alert.toastError('You have read-only permission. You do not have permission to register patients.');
      return;
    }
    this.form.markAllAsTouched();
    const formVal = this.form.getRawValue();

    if (!formVal.fullName?.trim()) {
      this.alert.error('Please enter patient full name.');
      return;
    }
    const mobile = String(formVal.mobile || '').trim();
    if (!mobile) {
      this.alert.error('Please enter mobile number.');
      return;
    }
    if (!/^[0-9]{10}$/.test(mobile)) {
      this.alert.error('Please enter a valid 10-digit mobile number.');
      return;
    }
    const email = String(formVal.email || '').trim();
    if (email && !isValidEmailAddress(email)) {
      this.alert.error('Please enter a valid email address (e.g. name@gmail.com).');
      return;
    }
    if (
      this.isConsultancyOrTreatment &&
      formVal.amount !== null &&
      formVal.amount !== undefined &&
      String(formVal.amount).trim() !== ''
    ) {
      const amountVal = Number(formVal.amount);
      if (isNaN(amountVal) || amountVal < 0 || amountVal > 10000) {
        this.alert.error('Consultation / treatment amount must be between ₹0 and ₹10,000.');
        return;
      }
    }
    if (this.isConsultancyOrTreatment) {
      if (!formVal.paymentStatus) {
        this.alert.error('Please select payment status.');
        return;
      }
      if ((formVal.paymentStatus === 'Paid' || formVal.paymentStatus === 'PartiallyPaid') && !formVal.paymentMode) {
        this.alert.error('Please select payment mode.');
        return;
      }
    }

    const branchId = this.currentBranchId;
    if (
      this.auth.isReceptionistWorkspace() &&
      !this.auth.hasClinicWideReceptionistAccess() &&
      !branchId
    ) {
      this.alert.error('No active branch is assigned to your Receptionist profile.');
      return;
    }

    this.isSavingPatient = true;

    try {
      const visitTypeValue = formVal.visitType ?? (
        formVal.visitFor === 'Consultation' ? 'Consultancy' : formVal.visitFor
      );
      const stateName = this.resolveLocationName(formVal.state, this.stateList(), this.fallbackStateName);
      const cityName = this.resolveLocationName(formVal.city, this.cityList(), this.fallbackCityName);
      const params = new URLSearchParams({
        FullName: formVal.fullName.trim(),
        Mobile: formVal.mobile.trim(),
        ...(formVal.email?.trim() ? { Email: formVal.email.trim() } : {}),
        ...(formVal.gender ? { Gender: formVal.gender as string } : {}),
        ...(formVal.dob ? { DOB: formVal.dob } : {}),
        ...(formVal.address?.trim() ? { Address: formVal.address.trim() } : {}),
        ...(cityName ? { City: cityName } : {}),
        ...(stateName ? { State: stateName } : {}),
        ...(visitTypeValue ? { VisitType: visitTypeValue } : {}),
        ...(formVal.visitMode ? { VisitMode: formVal.visitMode } : {}),
        ...(formVal.assignedPractitionerId != null
          ? { AssignedPractitionerId: String(formVal.assignedPractitionerId) } : {}),
        ...(branchId != null && branchId > 0
          ? { ClinicBranchId: String(branchId) } : {}),
        ...(formVal.consultationDate ? {
          ConsultationDate: formVal.consultationDate,
          AppointmentDate: formVal.consultationDate
        } : {}),
        ...(formVal.startTime ? { StartTime: formVal.startTime } : {}),
        ...(formVal.endTime ? { EndTime: formVal.endTime } : {}),
        ...(visitTypeValue === 'Treatment' && formVal.appointmentSlotId != null
          ? { AppointmentSlotId: String(formVal.appointmentSlotId) } : {}),
        ...(formVal.amount != null ? { Amount: String(formVal.amount) } : {}),
        ...(formVal.paymentMode ? { PaymentMode: formVal.paymentMode } : {}),
        ...(formVal.paymentStatus ? { PaymentStatus: formVal.paymentStatus } : {}),
      });

      // Build multipart/form-data body for the profile photo
      const body = new FormData();
      if (formVal.file) {
        body.append('file', formVal.file);
      }

      const endpoint = `${ApiEndPoints.AddPatient}?${params.toString()}`;
      const res: any = await this.apiService.PostForm<any>(endpoint, body);

      if (res && res.isSuccess) {
        const emittedPatientData: NewPatientFormData = {
          ...formVal,
          phone: formVal.mobile.trim(),
          city: cityName,
          state: stateName,
        };
        this.alert.success(res.message || 'Patient added successfully.');
        this.resetForm();
        this.patientAdded.emit(emittedPatientData);
      } else {
        this.alert.error(res?.message || 'Failed to add patient.');
      }
    } catch (e: any) {
      console.error('Add patient error', e);
      this.alert.error('Error adding patient. Please try again.');
    } finally {
      this.isSavingPatient = false;
    }
  }

  // ─── Form Reset & Navigation ─────────────────────────────────────────────
  resetForm(): void {
    this.createform();
    this.setupFormSubscriptions();
    this.syncBranchSelectionFromWorkspace();
    if (!this.canAssignPractitioner) {
      const currentPid = this.currentPractitionerId;
      if (currentPid > 0) {
        this.form.patchValue({ assignedPractitionerId: currentPid }, { emitEvent: false });
      }
    }
    this.photoPreview = null;
    if (this.photoInputRef?.nativeElement) {
      this.photoInputRef.nativeElement.value = '';
    }
    this.selectedSlot = undefined;
    this.fallbackStateName = '';
    this.fallbackCityName = '';
    this.latestCityLoadSeq++;
    this.isLoadingCities = false;
    this.cityList.set([]);
    this.consultancySlots.set([]);
    this.treatmentSlots.set([]);
    this.registeredPatient.set(null);
    this.form.markAsPristine();
    this.form.markAsUntouched();
    void this.loadPractitioners();
    this.cdr.markForCheck();
  }

  onCancel(): void {
    this.cancel.emit();
  }

  onStartConsultation(): void {
    if (!this.permissionService.canWrite('consultations')) {
      this.alert.toastError('You do not have permission to start consultations.');
      return;
    }
    if (this.registeredPatient()) {
      this.startConsultationWith.emit(this.registeredPatient()!);
    }
  }

  getInitials(name: string): string {
    return name
      ? name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)
      : 'PT';
  }

  onMobileInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const digitsOnly = (input.value || '').replace(/\D/g, '').slice(0, 10);
    if (input.value !== digitsOnly) {
      input.value = digitsOnly;
    }
    const mobileCtrl = this.form.get('mobile');
    if (mobileCtrl && mobileCtrl.value !== digitsOnly) {
      mobileCtrl.setValue(digitsOnly, { emitEvent: false });
    }
    mobileCtrl?.markAsDirty();
    mobileCtrl?.updateValueAndValidity();
    if (digitsOnly.length === 10) {
      void this.Getpatient(digitsOnly);
    }
  }

  async Getpatient(e: any): Promise<void> {
    const val = typeof e === 'string' ? e : this.form.get('mobile')?.value;
    const mobile = String(val || '').replace(/\D/g, '').slice(0, 10);
    if (mobile.length !== 10) {
      return;
    }
    const routeBranchId = this.route.snapshot.queryParamMap.get('branchId');
    if (this.auth.hasUnauthorizedBranchlessReceptionistScope(routeBranchId)) {
      return;
    }
    try {
      const request = this.auth.buildWorkspaceFilterPayload(
        { search: mobile },
        { routeBranchId, explicitBranchId: this.currentBranchId }
      );

      const response = await this.apiService.Post<any>(
        ApiEndPoints.GetMyPatients,
        request
      );

      if (response && response.isSuccess && response.data?.items?.length > 0) {
        const patient = response.data.items[0];
        const rawState = String(patient.state ?? patient.stateName ?? '').trim();
        const rawCity = String(patient.city ?? '').trim();
        const normalizedMobile = String(patient.mobile ?? mobile).replace(/\D/g, '').slice(-10) || mobile;
        this.form.patchValue({
          fullName: patient.fullName ?? '',
          mobile: normalizedMobile,
          email: patient.email ?? '',
          gender: patient.gender ?? 'Male',
          dob: patient.dob ?? '',
          address: patient.address ?? '',
          city: null,
          state: null,
          userId: patient.userId,
          roleId: patient.roleId,
          phone: patient.phone ?? patient.mobile ?? mobile,
          // primaryCondition: patient.primaryCondition ?? 'General Assessment'
        });
        await this.applyStateAndCityFromPatient(rawState, rawCity);

        if (patient.dob) {
          this.onDobChange();
        }

      }
    } catch (error) {
      this.alert.error('Error fetching patient details. Please try again.');
    }
  }
}
