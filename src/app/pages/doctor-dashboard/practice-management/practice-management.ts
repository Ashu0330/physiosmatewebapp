import { Component, HostListener, OnInit, computed, effect, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { BaseComponent } from '../../../helper/base-component';
import { ApiEndPoints } from '../../../helper/api-endpoints';
import { Availability, slots } from '../../../models/practitioner.model';
import { SharedModule } from '../../../shared/shared-module';
import { PlanBenefit, ProviderAddon, ProviderPlan } from '../../../models/mastermodel';
import { ClinicBranchDto } from '../../../models/clinic.model';
import { ClinicRelationshipService } from '../../../services/clinic-relationship.service';
import { ClinicPermissionService } from '../../../services/clinic-permission.service';

export interface AvailabilitySlot {
  id: number;
  providerType: string;
  providerId: number;
  dayOfWeekName: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  maxCapacity: number;
  isActive: boolean;
}

type PmDropdownId = 'branch' | 'availDay' | 'availStart' | 'availEnd' | 'apptDay' | 'apptStart' | 'apptEnd';

@Component({
  selector: 'app-practice-management',
  standalone: true,
  imports: [SharedModule],
  templateUrl: './practice-management.html',
  styleUrl: './practice-management.css',
})
export class PracticeManagement extends BaseComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private relationshipService = inject(ClinicRelationshipService);
  private permissionService = inject(ClinicPermissionService);

  readonly canAddPractice = computed(() => this.permissionService.canAdd('practice-management'));
  readonly canEditPractice = computed(() => this.permissionService.canEdit('practice-management'));
  readonly canDeletePractice = computed(() => this.permissionService.canDelete('practice-management'));
  private lastWorkspaceKey = '';
  private readonly workspaceReloadEffect = effect(() => {
    const key = this.authService.getWorkspaceKey();
    if (!this.lastWorkspaceKey) {
      this.lastWorkspaceKey = key;
      return;
    }
    if (this.lastWorkspaceKey === key) return;
    this.lastWorkspaceKey = key;
    void this.initBranchScopeAndLoad();
  });

  readonly activeTab = signal<string>('Availability');
  readonly openDropdown = signal<PmDropdownId | null>(null);
  clinicBranches = signal<ClinicBranchDto[]>([]);
  selectedBranchId = signal<number | null>(null);
  availabilitySlots = signal<Availability[]>([]);

  // ── Appointment Slots ──────────────────────────────────────────────
  appointmentSlots = signal<AvailabilitySlot[]>([]);
  readonly appointmentSlotsByDay = computed<{ dayName: string; dayOfWeek: number; slots: AvailabilitySlot[] }[]>(() => {
    const map = new Map<number, AvailabilitySlot[]>();
    for (const slot of this.appointmentSlots()) {
      const dayKey = this.normalizeDayOfWeek(slot.dayOfWeek);
      if (!map.has(dayKey)) map.set(dayKey, []);
      map.get(dayKey)!.push(slot);
    }
    const displayOrder = (day: number): number => (day === 0 ? 7 : day);
    return Array.from(map.entries())
      .sort((a, b) => displayOrder(a[0]) - displayOrder(b[0]))
      .map(([day, daySlots]) => ({
        dayOfWeek: day,
        dayName: daySlots[0]?.dayOfWeekName || this.getDayName(day),
        slots: daySlots
      }));
  });
  readonly editingAppointmentSlotId = signal<number>(0);
  readonly apptSlotDay = signal<number>(1);
  readonly apptSlotStartTime = signal<string>('09:00:00');
  readonly apptSlotEndTime = signal<string>('10:00:00');
  readonly apptSlotMaxCapacity = signal<number>(1);
  readonly apptSlotIsActive = signal<boolean>(true);
  readonly isLoadingAppointmentSlots = signal<boolean>(false);
  readonly isSavingAppointmentSlot = signal<boolean>(false);

  // ── Subscription Plans ─────────────────────────────────────────────
  readonly providerPlans = signal<ProviderPlan[]>([]);
  readonly editingPlanId = signal<number>(0);
  readonly planName = signal<string>('');
  readonly planTotalSessions = signal<number>(10);
  readonly planValidityDays = signal<number>(30);
  readonly planPrice = signal<number | null>(null);
  readonly planIsPopular = signal<boolean>(false);
  readonly planIsActive = signal<boolean>(true);
  readonly planBenefitsInput = signal<string>('');  // newline-separated input
  readonly isLoadingPlans = signal<boolean>(false);
  readonly isSavingPlan = signal<boolean>(false);

  // ── Add-on Services ────────────────────────────────────────────────
  readonly addons = signal<ProviderAddon[]>([]);
  readonly editingAddonId = signal<number>(0);
  readonly addonName = signal<string>('');
  readonly addonPrice = signal<number | null>(null);
  readonly isLoadingAddons = signal<boolean>(false);
  readonly isSavingAddon = signal<boolean>(false);

  tabs: string[] = [
    'Availability',
    'Treatment Slots',
    'Subscription Plans',
    'Add-on Services'
  ];

  daysList = [
    { id: 1, name: 'Monday' },
    { id: 2, name: 'Tuesday' },
    { id: 3, name: 'Wednesday' },
    { id: 4, name: 'Thursday' },
    { id: 5, name: 'Friday' },
    { id: 6, name: 'Saturday' },
    { id: 0, name: 'Sunday' },
  ];

  timeOptions = [
    { label: '08:00 AM', value: '08:00:00' },
    { label: '08:30 AM', value: '08:30:00' },
    { label: '09:00 AM', value: '09:00:00' },
    { label: '09:30 AM', value: '09:30:00' },
    { label: '10:00 AM', value: '10:00:00' },
    { label: '10:30 AM', value: '10:30:00' },
    { label: '11:00 AM', value: '11:00:00' },
    { label: '11:30 AM', value: '11:30:00' },
    { label: '12:00 PM', value: '12:00:00' },
    { label: '12:30 PM', value: '12:30:00' },
    { label: '01:00 PM', value: '13:00:00' },
    { label: '01:30 PM', value: '13:30:00' },
    { label: '02:00 PM', value: '14:00:00' },
    { label: '02:30 PM', value: '14:30:00' },
    { label: '03:00 PM', value: '15:00:00' },
    { label: '03:30 PM', value: '15:30:00' },
    { label: '04:00 PM', value: '16:00:00' },
    { label: '04:30 PM', value: '16:30:00' },
    { label: '05:00 PM', value: '17:00:00' },
    { label: '05:30 PM', value: '17:30:00' },
    { label: '06:00 PM', value: '18:00:00' },
    { label: '06:30 PM', value: '18:30:00' },
    { label: '07:00 PM', value: '19:00:00' },
    { label: '07:30 PM', value: '19:30:00' },
    { label: '08:00 PM', value: '20:00:00' },
    { label: '11:00 PM', value: '23:00:00' },
  ];

  readonly editingSlotId = signal<number>(0);
  readonly selectedDay = signal<number>(1);
  readonly startTime = signal<string>('09:30:00');
  readonly endTime = signal<string>('10:00:00');
  readonly isActive = signal<boolean>(true);

  readonly isLoading = signal<boolean>(false);
  readonly isSaving = signal<boolean>(false);
  readonly deletingSlotId = signal<number | null>(null);

  readonly selectedBranchLabel = computed<string>(() => {
    const currentId = this.clinicBranchId;
    if (currentId && currentId > 0) {
      const match = this.clinicBranches().find(b => b.id === currentId);
      if (match?.branchName) {
        return match.branchName;
      }
    }
    if (this.hasMainClinicOption) {
      return 'Main Clinic';
    }
    return this.clinicBranches()[0]?.branchName || 'Select Branch';
  });

  get roleId(): number | null {
    return this.authService.getRoleId() ?? this.currentUser?.roleId ?? null;
  }

  get isClinic(): boolean {
    const ws = this.authService.activeWorkspace();
    if (ws) {
      return ws.workspaceType === 'Clinic' && !this.authService.isClinicPractitionerWorkspace();
    }
    return this.roleId === 3 || (!this.currentUser?.practitionerId && !!(this.currentUser?.clinicId || this.authService.getClinicId()));
  }

  get clinicId(): number {
    const ws = this.authService.activeWorkspace();
    if (ws && ws.workspaceType !== 'Clinic') {
      return 0;
    }
    const profId = this.authService.getCurrentProfessionalId();
    const id = ws?.clinicId || this.authService.getClinicId() || this.currentUser?.clinicId || this.currentUser?.ClinicId || (this.isClinic ? profId : null);
    return Number(id || 0);
  }

  get canChooseBranch(): boolean {
    return this.isClinic && this.authService.canSelectClinicBranch() && this.clinicBranches().length > 0;
  }

  get hasMainClinicOption(): boolean {
    return this.authService.hasMainClinicAccess();
  }

  get clinicBranchId(): number | null {
    if (this.isClinic && this.authService.canSelectClinicBranch()) {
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
    return this.authService.getActiveClinicBranchId(this.route.snapshot.queryParamMap.get('branchId'));
  }

  get practitionerId(): number {
    const profId = this.authService.getCurrentProfessionalId();
    const id = this.authService.getPractitionerId() || this.currentUser?.practitionerId || this.currentUser?.PractitionerId || (!this.isClinic ? profId : null);
    return Number(id || 0);
  }

  ngOnInit(): void {
    void this.initBranchScopeAndLoad();
    this.loadProviderPlans();
    this.loadAddons();
  }

  private syncBranchSelectionFromWorkspace(): void {
    const initial = this.authService.getActiveClinicBranchId(this.route.snapshot.queryParamMap.get('branchId'));
    this.selectedBranchId.set(initial && initial > 0 ? initial : null);
  }

  async loadClinicBranches(): Promise<void> {
    if (!this.isClinic || !this.authService.canSelectClinicBranch()) {
      this.clinicBranches.set([]);
      return;
    }
    const cid = this.clinicId || await this.relationshipService.resolveCurrentClinicId();
    if (cid <= 0) {
      this.clinicBranches.set([]);
      return;
    }
    try {
      const res = await this.relationshipService.getClinicBranches(cid);
      if (res?.isSuccess && Array.isArray(res.data)) {
        const hasMainAccess = this.hasMainClinicOption;
        const assignedIds = this.authService.getAssignedBranchIdsForActiveClinic();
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

  private async initBranchScopeAndLoad(): Promise<void> {
    this.syncBranchSelectionFromWorkspace();
    await this.loadClinicBranches();
    await Promise.all([
      this.loadAvailability(),
      this.loadAppointmentSlots()
    ]);
  }

  onBranchChange(branchId: number | null): void {
    const normalized = branchId && Number(branchId) > 0 ? Number(branchId) : null;
    this.selectedBranchId.set(normalized);
    void this.loadAvailability();
    void this.loadAppointmentSlots();
  }

  toggleDropdown(id: PmDropdownId, event?: Event): void {
    event?.stopPropagation();
    this.openDropdown.update(current => (current === id ? null : id));
  }

  closeDropdown(): void {
    this.openDropdown.set(null);
  }

  selectBranch(branchId: number | null, event?: Event): void {
    event?.stopPropagation();
    this.closeDropdown();
    this.onBranchChange(branchId);
  }

  getTimeLabel(value: string): string {
    return this.timeOptions.find(t => t.value === value)?.label || this.formatTime(value) || value;
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (!this.openDropdown()) return;
    const target = event.target as HTMLElement | null;
    if (target && !target.closest('.pm-dropdown')) {
      this.openDropdown.set(null);
    }
  }

  @HostListener('document:keydown.escape')
  onEscapeKey(): void {
    if (this.openDropdown()) {
      this.openDropdown.set(null);
    }
  }

  // ─── Availability ──────────────────────────────────────────────────

  toNullableNumberValue(value: unknown): number | null {
    if (value === null || value === undefined || value === '') {
      return null;
    }
    const num = Number(value);
    return Number.isFinite(num) ? num : null;
  }

  toNumberValue(value: unknown, fallback: number = 0): number {
    return this.toNullableNumberValue(value) ?? fallback;
  }

  private hasMissingAssignedBranch(branchId: number | null): boolean {
    return (
      this.isClinic &&
      this.authService.isReceptionistWorkspace() &&
      !this.authService.hasClinicWideReceptionistAccess() &&
      !branchId
    );
  }

  private extractErrorMessage(error: any, fallback: string): string {
    const apiMessage =
      error?.error?.message ||
      error?.error?.title ||
      (typeof error?.error === 'string' && error.error.trim() ? error.error.trim() : '') ||
      error?.message;
    return typeof apiMessage === 'string' && apiMessage.trim() ? apiMessage : fallback;
  }

  async loadAvailability(): Promise<void> {
    const branchId = this.clinicBranchId;
    if (this.hasMissingAssignedBranch(branchId)) {
      this.availabilitySlots.set([]);
      this.isLoading.set(false);
      return;
    }

    this.isLoading.set(true);
    try {
      const branchQuery = branchId && branchId > 0 ? `&branchId=${branchId}` : '';
      const queryParam = this.isClinic
        ? `clinicId=${this.clinicId}${branchQuery}`
        : `practitionerId=${this.practitionerId}`;

      const res = await this.apiService.Get<any>(
        `${ApiEndPoints.GetAvailability}?${queryParam}`,
        { skipLoader: true }
      );
      if (res && res.isSuccess) {
        const raw = res.data;
        if (Array.isArray(raw)) {
          this.availabilitySlots.set(raw);
        } else if (raw && Array.isArray(raw.slots)) {
          this.availabilitySlots.set(raw.slots);
        } else {
          this.availabilitySlots.set([]);
        }
      } else {
        this.availabilitySlots.set([]);
      }
    } catch (e) {
      console.error('Error loading availability', e);
      this.availabilitySlots.set([]);
    } finally {
      this.isLoading.set(false);
    }
  }

  resetForm(): void {
    this.editingSlotId.set(0);
    // this.selectedDay.set(1);
    this.startTime.set('09:30:00');
    this.endTime.set('10:00:00');
    this.isActive.set(true);
  }

  async onSaveSlot(): Promise<void> {
    const allowed = this.editingSlotId() > 0 ? this.canEditPractice() : this.canAddPractice();
    if (!allowed) {
      this.showError('You do not have permission to save availability slots.');
      return;
    }
    const day = this.toNullableNumberValue(this.selectedDay());
    if (day === null || day < 0 || day > 6 || !this.startTime() || !this.endTime()) {
      this.showError('Please select day, start time and end time.');
      return;
    }
    if (this.startTime() >= this.endTime()) {
      this.showError('End time must be after start time.');
      return;
    }
    const branchId = this.isClinic ? this.clinicBranchId : null;
    if (this.hasMissingAssignedBranch(branchId)) {
      this.showError('No active branch is assigned to your Receptionist profile.');
      return;
    }
    this.isSaving.set(true);
    try {
      const payload: any = {
        id: Number(this.editingSlotId() || 0),
        dayOfWeek: this.normalizeDayOfWeek(day),
        startTime: this.startTime(),
        endTime: this.endTime(),
        isActive: this.isActive(),
        providerType: this.isClinic ? 'Clinic' : 'Practitioner',
        providerId: this.isClinic ? this.clinicId : this.practitionerId,
        ...(this.isClinic
          ? { clinicId: this.clinicId, ...(branchId && branchId > 0 ? { clinicBranchId: branchId } : {}) }
          : { practitionerId: this.practitionerId })
      };
      const res = await this.apiService.Post<any>(ApiEndPoints.AddAvailability, payload, { showLoader: true });
      if (res && (res.isSuccess || (res.isSuccess === undefined && !!res.data))) {
        this.showSuccess('Availability slot saved successfully!');
        await this.loadAvailability();
        this.resetForm();
      } else {
        this.showError(res?.message || 'Failed to save availability slot.');
      }
    } catch (e: any) {
      console.error('Save slot error', e);
      this.showError(this.extractErrorMessage(e, 'Error saving slot. Please try again.'));
    } finally {
      this.isSaving.set(false);
    }
  }

  onEditSlot(day: Availability, slot: slots): void {
    this.editingSlotId.set(slot.id || 0);
    this.selectedDay.set(this.normalizeDayOfWeek(day.dayOfWeek));
    this.startTime.set(this.normalizeTime(slot.startTime));
    this.endTime.set(this.normalizeTime(slot.endTime));
    this.isActive.set(slot.isActive !== false);
  }

  /** Confirms and deletes a consultancy availability slot by ID. */
  async onDeleteSlot(day: Availability, slot: slots): Promise<void> {
    if (!this.canDeletePractice()) {
      this.showError('You do not have permission to delete availability slots.');
      return;
    }
    const slotId = Number(slot?.id || 0);
    if (slotId <= 0) {
      this.showError('Invalid consultancy slot selected.');
      return;
    }
    if (this.deletingSlotId() === slotId) {
      return;
    }

    const slotLabel = `${this.getDayName(day.dayOfWeek)} (${this.formatTime(slot.startTime)} – ${this.formatTime(slot.endTime)})`;
    const confirmation = await this.alert.confirmDelete(
      'Delete Consultancy Slot?',
      `Are you sure you want to delete ${slotLabel}?`
    );
    if (!confirmation?.isConfirmed) {
      return;
    }

    this.deletingSlotId.set(slotId);
    try {
      const res = await this.apiService.Get<boolean>(
        `${ApiEndPoints.DeleteAvailability}?slotId=${slotId}`,
        { showLoader: true }
      );
      if (res && (res.isSuccess || res.data === true)) {
        this.showSuccess(res.message || 'Consultancy slot deleted successfully!');
        if (this.editingSlotId() === slotId) {
          this.resetForm();
        }
        await this.loadAvailability();
      } else {
        this.showError(res?.message || 'Failed to delete consultancy slot.');
      }
    } catch (e: any) {
      console.error('Delete slot error', e);
      this.showError(this.extractErrorMessage(e, 'Error deleting slot. Please try again.'));
    } finally {
      this.deletingSlotId.set(null);
    }
  }

  private normalizeDayOfWeek(dayNumber: unknown): number {
    const n = Number(dayNumber);
    if (!Number.isFinite(n) || n < 0) return 1;
    if (n === 7) return 0;
    return Math.min(6, Math.trunc(n));
  }

  getDayName(dayNumber: number): string {
    const normalized = this.normalizeDayOfWeek(dayNumber);
    const day = this.daysList.find(d => d.id === normalized);
    if (day) return day.name;
    return normalized === 0 ? 'Sunday' : 'Monday';
  }

  formatTime(timeStr: string): string {
    if (!timeStr) return '';
    const parts = timeStr.split(':');
    let hours = parseInt(parts[0], 10);
    const minutes = parts[1] || '00';
    if (isNaN(hours)) return timeStr;
    const ampm = hours >= 12 ? 'PM' : 'AM';
    hours = hours % 12;
    hours = hours ? hours : 12;
    const hrsStr = hours < 10 ? '0' + hours : '' + hours;
    return `${hrsStr}:${minutes} ${ampm}`;
  }

  calculateDuration(startTime: string, endTime: string): string {
    if (!startTime || !endTime) return '30 min';
    const s = startTime.split(':').map(Number);
    const e = endTime.split(':').map(Number);
    let startMin = (s[0] || 0) * 60 + (s[1] || 0);
    let endMin = (e[0] || 0) * 60 + (e[1] || 0);
    let diff = endMin - startMin;
    if (diff <= 0) return '30 min';
    if (diff < 60) return `${diff} min`;
    const hrs = Math.floor(diff / 60);
    const mins = diff % 60;
    return mins > 0 ? `${hrs} hr ${mins} min` : `${hrs} hr`;
  }

  private normalizeTime(t: string): string {
    if (!t) return '09:30:00';
    const parts = t.split(':');
    const hh = (parts[0] || '00').padStart(2, '0');
    const mm = (parts[1] || '00').padStart(2, '0');
    const ss = (parts[2] || '00').padStart(2, '0');
    return `${hh}:${mm}:${ss}`;
  }

  // ─── Appointment Slots ─────────────────────────────────────────────

  async loadAppointmentSlots(): Promise<void> {
    const branchId = this.clinicBranchId;
    if (this.hasMissingAssignedBranch(branchId)) {
      this.appointmentSlots.set([]);
      this.isLoadingAppointmentSlots.set(false);
      return;
    }

    this.isLoadingAppointmentSlots.set(true);
    try {
      const pid = this.isClinic ? this.clinicId : this.practitionerId;
      const pType = this.isClinic ? 'Clinic' : 'Practitioner';
      const branchQuery = branchId && branchId > 0 ? `&branchId=${branchId}` : '';
      const queryParam = this.isClinic
        ? `clinicId=${this.clinicId}&providerId=${pid}&providerType=${pType}${branchQuery}`
        : `practitionerId=${this.practitionerId}&providerId=${pid}&providerType=${pType}`;
      const res = await this.apiService.Get<any>(
        `${ApiEndPoints.GetAppointmentSlots}?${queryParam}`,
        { skipLoader: true }
      );
      if (res && res.isSuccess && Array.isArray(res.data)) {
        this.appointmentSlots.set(res.data);
      } else {
        this.appointmentSlots.set([]);
      }
    } catch (e) {
      console.error('Error loading appointment slots', e);
      this.appointmentSlots.set([]);
    } finally {
      this.isLoadingAppointmentSlots.set(false);
    }
  }

  async createAppointmentSlot(): Promise<void> {
    const allowed = this.editingAppointmentSlotId() > 0 ? this.canEditPractice() : this.canAddPractice();
    if (!allowed) {
      this.showError('You do not have permission to save treatment slots.');
      return;
    }
    const day = this.toNullableNumberValue(this.apptSlotDay());
    if (day === null || day < 0 || day > 6 || !this.apptSlotStartTime() || !this.apptSlotEndTime()) {
      this.showError('Please select day, start time and end time.');
      return;
    }
    if (this.apptSlotStartTime() >= this.apptSlotEndTime()) {
      this.showError('End time must be after start time.');
      return;
    }
    if (this.apptSlotMaxCapacity() < 1) {
      this.showError('Max capacity must be at least 1.');
      return;
    }
    if (this.apptSlotMaxCapacity() > 100) {
      this.showError('Max capacity cannot exceed 100.');
      return;
    }
    const branchId = this.isClinic ? this.clinicBranchId : null;
    if (this.hasMissingAssignedBranch(branchId)) {
      this.showError('No active branch is assigned to your Receptionist profile.');
      return;
    }
    this.isSavingAppointmentSlot.set(true);
    try {
      const now = new Date().toISOString();
      const payload: any = {
        id: this.editingAppointmentSlotId(),
        dayOfWeek: this.normalizeDayOfWeek(day),
        startTime: this.apptSlotStartTime(),
        endTime: this.apptSlotEndTime(),
        maxCapacity: Number(this.apptSlotMaxCapacity()),
        isActive: this.apptSlotIsActive(),
        createdAt: now,
        updatedAt: now,
        providerType: this.isClinic ? 'Clinic' : 'Practitioner',
        providerId: this.isClinic ? this.clinicId : this.practitionerId,
        ...(this.isClinic
          ? { clinicId: this.clinicId, ...(branchId && branchId > 0 ? { clinicBranchId: branchId } : {}) }
          : { practitionerId: this.practitionerId })
      };
      const res = await this.apiService.Post<any>(ApiEndPoints.CreateAppointmentSlot, payload, { showLoader: true });
      if (res && res.isSuccess) {
        this.showSuccess(res.message || (this.editingAppointmentSlotId() ? 'Slot updated.' : 'Slot created.'));
        await this.loadAppointmentSlots();
        this.resetAppointmentSlotForm();
      } else {
        this.showError(res?.message || 'Failed to save treatment slot.');
      }
    } catch (e: any) {
      console.error('Create appointment slot error', e);
      this.showError(this.extractErrorMessage(e, 'Error saving slot. Please try again.'));
    } finally {
      this.isSavingAppointmentSlot.set(false);
    }
  }

  resetAppointmentSlotForm(): void {
    this.editingAppointmentSlotId.set(0);
    // this.apptSlotDay.set(1);
    this.apptSlotStartTime.set('09:00:00');
    this.apptSlotEndTime.set('10:00:00');
    this.apptSlotMaxCapacity.set(1);
    this.apptSlotIsActive.set(true);
  }

  onEditAppointmentSlot(slot: AvailabilitySlot): void {
    this.editingAppointmentSlotId.set(slot.id);
    this.apptSlotDay.set(this.normalizeDayOfWeek(slot.dayOfWeek));
    this.apptSlotStartTime.set(this.normalizeTime(slot.startTime));
    this.apptSlotEndTime.set(this.normalizeTime(slot.endTime));
    this.apptSlotMaxCapacity.set(slot.maxCapacity);
    this.apptSlotIsActive.set(slot.isActive);
  }

  // ─── Subscription Plans ────────────────────────────────────────────

  async loadProviderPlans(): Promise<void> {
    this.isLoadingPlans.set(true);
    try {
      const res = await this.apiService.Get<any>(
        `${ApiEndPoints.GetProviderPlans}`,
        { skipLoader: true }
      );
      if (res && res.isSuccess) {
        this.providerPlans.set(Array.isArray(res.data) ? res.data : []);
      } else {
        this.providerPlans.set([]);
      }
    } catch (e) {
      console.error('Error loading provider plans', e);
      this.providerPlans.set([]);
    } finally {
      this.isLoadingPlans.set(false);
    }
  }

  async addProviderPlan(): Promise<void> {
    const allowed = this.editingPlanId() > 0 ? this.canEditPractice() : this.canAddPractice();
    if (!allowed) {
      this.showError('You do not have permission to save subscription plans.');
      return;
    }
    if (!this.planName().trim()) {
      this.showError('Please enter a plan name.');
      return;
    }
    const price = this.planPrice();
    if (price === null) {
      this.showError('Please enter a price.');
      return;
    }
    if (price < 0) {
      this.showError('Price cannot be negative.');
      return;
    }
    if (this.planTotalSessions() < 1) {
      this.showError('Total sessions must be at least 1.');
      return;
    }
    this.isSavingPlan.set(true);
    try {
      const benefits: string[] = this.planBenefitsInput()
        .split('\n')
        .map((b: string) => b.trim())
        .filter((b: string) => b.length > 0);

      const payload = {
        id: this.editingPlanId(),
        planName: this.planName().trim(),
        totalSessions: Number(this.planTotalSessions()),
        validityDays: Number(this.planValidityDays()),
        price,
        isPopular: this.planIsPopular(),
        isActive: this.planIsActive(),
        benefits
      };
      const res = await this.apiService.Post<any>(ApiEndPoints.AddProviderPlans, payload, { showLoader: true });
      if (res && res.isSuccess) {
        this.showSuccess(res.message || (this.editingPlanId() ? 'Plan updated.' : 'Plan created.'));
        await this.loadProviderPlans();
        this.resetPlanForm();
      } else {
        this.showError(res?.message || 'Failed to save plan.');
      }
    } catch (e: any) {
      console.error('Add provider plan error', e);
      this.showError(this.extractErrorMessage(e, 'Error saving plan. Please try again.'));
    } finally {
      this.isSavingPlan.set(false);
    }
  }

  resetPlanForm(): void {
    this.editingPlanId.set(0);
    this.planName.set('');
    this.planTotalSessions.set(10);
    this.planValidityDays.set(30);
    this.planPrice.set(null);
    this.planIsPopular.set(false);
    this.planIsActive.set(true);
    this.planBenefitsInput.set('');
  }

  onEditPlan(plan: ProviderPlan): void {
    this.editingPlanId.set(plan.id);
    this.planName.set(plan.planName);
    this.planTotalSessions.set(plan.totalSessions);
    this.planValidityDays.set(plan.validityDays);
    this.planPrice.set(plan.price ?? null);
    this.planIsPopular.set(plan.isPopular);
    this.planIsActive.set(plan.isActive);
    this.planBenefitsInput.set((plan.benefits || []).map((b: PlanBenefit) => b.benefitName).join('\n'));
  }

  // ─── Add-on Services ────────────────────────────────────────────

  async loadAddons(): Promise<void> {
    this.isLoadingAddons.set(true);
    try {
      const res = await this.apiService.Get<any>(ApiEndPoints.GetAllAddOns, { skipLoader: true });
      if (res && res.isSuccess && res.data) {
        this.addons.set(Array.isArray(res.data) ? res.data : []);
      } else {
        this.addons.set([]);
      }
    } catch (e) {
      console.error('Error loading add-ons', e);
      this.addons.set([]);
    } finally {
      this.isLoadingAddons.set(false);
    }
  }

  async addAddon(): Promise<void> {
    const allowed = this.editingAddonId() > 0 ? this.canEditPractice() : this.canAddPractice();
    if (!allowed) {
      this.showError('You do not have permission to save add-on services.');
      return;
    }
    if (!this.addonName().trim()) {
      this.showError('Please enter an add-on name.');
      return;
    }
    const price = this.addonPrice();
    if (price === null) {
      this.showError('Please enter a price.');
      return;
    }
    if (price < 0) {
      this.showError('Price cannot be negative.');
      return;
    }
    this.isSavingAddon.set(true);
    try {
      const payload = {
        id: this.editingAddonId(),
        addOnName: this.addonName().trim(),
        price,
      };
      const res = await this.apiService.Post<any>(ApiEndPoints.AddAddons, payload, { showLoader: true });
      if (res && res.isSuccess) {
        this.showSuccess(res.message || (this.editingAddonId() ? 'Add-on updated.' : 'Add-on created.'));
        await this.loadAddons();
        this.resetAddonForm();
      } else {
        this.showError(res?.message || 'Failed to save add-on.');
      }
    } catch (e: any) {
      console.error('Add addon error', e);
      this.showError(this.extractErrorMessage(e, 'Error saving add-on. Please try again.'));
    } finally {
      this.isSavingAddon.set(false);
    }
  }

  resetAddonForm(): void {
    this.editingAddonId.set(0);
    this.addonName.set('');
    this.addonPrice.set(null);
  }

  onEditAddon(addon: ProviderAddon): void {
    this.editingAddonId.set(addon.id);
    this.addonName.set(addon.addOnName);
    this.addonPrice.set(addon.price ?? null);
  }
}
