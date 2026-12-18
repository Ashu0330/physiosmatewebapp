import { inject, Injectable } from '@angular/core';
import { ApiRequestOptions, ApiService } from './api.service';
import { Authservice } from './authservice';
import { ApiEndPoints } from '../helper/api-endpoints';
import { ApiResponse } from '../models/apiresponse';
import {
  ConsultancySlotOption,
  DateHelper,
  extractAvailabilitySlotsForDate,
  parsePositiveId
} from '../helper/utilities';
import { RescheduleAppointmentViewModel, TreatmentSlot } from '../models/doctor-dashboard.model';
import {
  AddClinicUserViewModel,
  CheckClinicMenuAccessViewModel,
  ClinicBranchDto,
  ClinicBranchViewModel,
  ClinicMenuAccessCheckDto,
  ClinicPractitionerDto,
  ClinicRoleDto,
  ClinicSidebarMenuDto,
  ClinicUserDto,
  ClinicUserRoles,
  RemoveClinicUserViewModel,
  SaveClinicRoleViewModel,
  SetBranchStatusViewModel,
  UserWorkspaceItemDto,
  WorkspaceResolutionDto
} from '../models/clinic.model';

@Injectable({
  providedIn: 'root'
})
export class ClinicRelationshipService {
  private apiService = inject(ApiService);
  private authService = inject(Authservice);

  /**
   * Resolves the active clinic ID from stored session or backend workspace discovery.
   */
  async resolveCurrentClinicId(): Promise<number> {
    const activeWs = this.authService.activeWorkspace();
    if (activeWs) {
      if (activeWs.workspaceType !== 'Clinic') {
        return 0;
      }
      if (activeWs.clinicId && Number(activeWs.clinicId) > 0) {
        return Number(activeWs.clinicId);
      }
    }

    const directClinicId = Number(this.authService.getClinicId() || 0);
    if (directClinicId > 0) {
      return directClinicId;
    }

    const user = this.authService.getCurrentUser();
    const userClinicId = Number(user?.clinicId || user?.ClinicId || 0);
    if (userClinicId > 0) {
      return userClinicId;
    }

    const professionalId = Number(this.authService.getCurrentProfessionalId() || 0);
    if (this.authService.getRoleId() === 3 && professionalId > 0) {
      return professionalId;
    }

    try {
      const res = await this.resolveWorkspaces();
      if (res.isSuccess && res.data?.workspaces?.length) {
        const clinicWs = res.data.workspaces.find(w => w.workspaceType === 'Clinic' && w.clinicId && Number(w.clinicId) > 0);
        if (clinicWs?.clinicId) {
          const resolvedId = Number(clinicWs.clinicId);
          this.authService.setClinicId(resolvedId);
          return resolvedId;
        }
        return 0;
      }
    } catch {
      // Fall through to user ID check for clinic role
    }

    if (this.authService.getRoleId() === 3) {
      const userId = Number(this.authService.getuserid() || user?.id || user?.Id || 0);
      if (userId > 0) {
        return userId;
      }
    }

    return 0;
  }

  /**
   * Retrieves all branches for a given clinic with active practitioners & staff counts.
   */
  async getClinicBranches(clinicId: number, options?: ApiRequestOptions): Promise<ApiResponse<ClinicBranchDto[]>> {
    return await this.apiService.Get<ClinicBranchDto[]>(
      `${ApiEndPoints.ClinicBranches}?clinicId=${clinicId}`,
      options
    );
  }

  /**
   * Retrieves single branch details by ID.
   */
  async getBranchById(branchId: number): Promise<ApiResponse<ClinicBranchDto>> {
    return await this.apiService.Get<ClinicBranchDto>(
      `${ApiEndPoints.BranchById}?branchId=${branchId}`
    );
  }

  /**
   * Creates or updates a physical clinic branch (upsert via multipart FormData or JSON).
   */
  async saveClinicBranch(model: ClinicBranchViewModel | FormData): Promise<ApiResponse<number>> {
    if (model instanceof FormData) {
      return await this.apiService.PostForm<number>(
        ApiEndPoints.SaveClinicBranch,
        model
      );
    }
    return await this.apiService.Post<number>(
      ApiEndPoints.SaveClinicBranch,
      model,
      { showLoader: true }
    );
  }

  /**
   * Sets active/inactive status of a branch.
   */
  async setBranchStatus(branchId: number, isActive: boolean): Promise<ApiResponse<boolean>> {
    const payload: SetBranchStatusViewModel = { branchId, isActive };
    return await this.apiService.Post<boolean>(
      ApiEndPoints.SetBranchStatus,
      payload,
      { showLoader: true }
    );
  }

  /**
   * Resolves authorized workspaces (solo practice & clinics/branches).
   */
  async resolveWorkspaces(): Promise<ApiResponse<WorkspaceResolutionDto>> {
    return await this.apiService.Get<WorkspaceResolutionDto>(
      ApiEndPoints.ResolveWorkspaces
    );
  }

  /**
   * Lists all authorized managers, receptionists, staff, and practitioners for a clinic, optionally filtered by branch and status.
   */
  async getClinicUsers(
    clinicId: number,
    branchId?: number | null,
    status?: string | null,
    options?: ApiRequestOptions
  ): Promise<ApiResponse<ClinicUserDto[]>> {
    debugger
    const branchQuery = branchId && branchId > 0 ? `&branchId=${branchId}` : '';
    const statusQuery = status ? `&status=${encodeURIComponent(status)}` : '';
    return await this.apiService.Get<ClinicUserDto[]>(
      `${ApiEndPoints.ClinicUsers}?clinicId=${clinicId}${branchQuery}${statusQuery}`,
      options
    );
  }

  /**
   * Builds multipart FormData matching C# [FromForm] AddClinicUserViewModel.
   */
  private buildClinicUserFormData(model: AddClinicUserViewModel, profileImageFile?: File | null): FormData {
    const formData = new FormData();
    formData.append('ClinicId', String(model.clinicId || 0));
    if (model.clinicBranchId && model.clinicBranchId > 0) {
      formData.append('ClinicBranchId', String(model.clinicBranchId));
    }
    if (model.clinicRoleId && model.clinicRoleId > 0) {
      formData.append('ClinicRoleId', String(model.clinicRoleId));
    }
    formData.append('UserId', String(model.userId || 0));
    if (model.practitionerId && model.practitionerId > 0) {
      formData.append('PractitionerId', String(model.practitionerId));
    }
    if (model.fullName?.trim()) formData.append('FullName', model.fullName.trim());
    if (model.email?.trim()) formData.append('Email', model.email.trim());
    if (model.mobile?.trim()) formData.append('Mobile', model.mobile.trim());
    formData.append('Role', model.role || ClinicUserRoles.Staff);
    const existingUrl = (model.profileImageUrl || model.profileImage || '').trim();
    if (existingUrl) {
      formData.append('ProfileImageUrl', existingUrl);
    }
    if (profileImageFile) {
      formData.append('ProfileImageFile', profileImageFile);
    }
    return formData;
  }

  /**
   * Assigns or updates a manager, staff, receptionist, or practitioner within a clinic (and optional branch).
   */
  async addClinicUser(model: AddClinicUserViewModel | FormData, profileImageFile?: File | null): Promise<ApiResponse<number>> {
    const formData = model instanceof FormData
      ? model
      : this.buildClinicUserFormData(model, profileImageFile);
    return await this.apiService.PostForm<number>(
      ApiEndPoints.AddClinicUser,
      formData
    );
  }

  /**
   * Deactivates a clinic user or removes a specific branch assignment.
   */
  async removeClinicUser(model: RemoveClinicUserViewModel): Promise<ApiResponse<boolean>> {
    return await this.apiService.Post<boolean>(
      ApiEndPoints.RemoveClinicUser,
      model,
      { showLoader: true }
    );
  }

  /**
   * Retrieves practitioners linked to a clinic, optionally filtered by status and branch.
   */
  async getClinicPractitioners(
    clinicId: number,
    status: string = 'Active',
    branchId?: number | null
  ): Promise<ApiResponse<ClinicPractitionerDto[]>> {
    const params = new URLSearchParams({ clinicId: String(clinicId) });
    if (status) {
      params.set('status', status);
    }
    if (branchId && branchId > 0) {
      params.set('branchId', String(branchId));
    }
    return await this.apiService.Get<ClinicPractitionerDto[]>(
      `${ApiEndPoints.ClinicPractitioners}?${params.toString()}`
    );
  }

  /**
   * Loads active practitioner filter/assignment options for the current clinic workspace,
   * falling back to clinic-wide practitioners when a branch filter yields none.
   */
  async loadActivePractitionerOptions(
    branchId?: number | null
  ): Promise<{ id: number; name: string }[]> {
    const clinicId = await this.resolveCurrentClinicId();
    if (clinicId <= 0) {
      return [];
    }

    let res = await this.getClinicPractitioners(clinicId, 'Active', branchId);
    let options = this.mapPractitionerOptions(res?.isSuccess ? res.data : []);

    if (branchId && branchId > 0 && options.length === 0) {
      res = await this.getClinicPractitioners(clinicId, 'Active', null);
      options = this.mapPractitionerOptions(res?.isSuccess ? res.data : []);
    }

    return options;
  }

  private mapPractitionerOptions(
    rows?: ClinicPractitionerDto[] | null
  ): { id: number; name: string }[] {
    if (!Array.isArray(rows)) {
      return [];
    }

    const seen = new Set<number>();
    const result: { id: number; name: string }[] = [];
    for (const row of rows as any[]) {
      const id = Number(row?.practitionerId ?? row?.id ?? 0);
      if (id <= 0 || seen.has(id)) {
        continue;
      }
      seen.add(id);
      const name = String(
        row?.practitionerName ?? row?.fullName ?? `Practitioner #${id}`
      ).trim();
      result.push({ id, name });
    }
    return result;
  }

  /**
   * Toggles independent Solo Practice mode for the logged-in practitioner.
   */
  async toggleSoloPractice(isEnabled: boolean): Promise<ApiResponse<boolean>> {
    return await this.apiService.Post<boolean>(
      ApiEndPoints.ToggleSoloPractice,
      { isEnabled },
      { showLoader: true }
    );
  }

  /**
   * Enables solo practice for an already-completed practitioner profile, refreshes workspaces,
   * and activates the Solo workspace locally.
   */
  async activateExistingSoloWorkspace(userData?: any): Promise<UserWorkspaceItemDto | null> {
    const toggleRes = await this.toggleSoloPractice(true);
    if (!toggleRes.isSuccess) {
      return null;
    }

    const wsRes = await this.resolveWorkspaces();
    if (!wsRes.isSuccess || !wsRes.data) {
      return null;
    }

    const options = this.authService.buildProfileOptions(wsRes.data, userData ?? this.authService.getCurrentUser());
    const soloWs = options.find(w => w.workspaceType === 'Solo') ?? {
      workspaceType: 'Solo',
      accessLevel: 'Solo',
      clinicId: null,
      clinicName: null,
      branchId: null,
      branchName: null,
      branchCode: null,
      city: null,
      isPrimary: false,
    };
    this.authService.setActiveWorkspace(soloWs, userData ?? this.authService.getCurrentUser());
    return soloWs;
  }

  /**
   * Prepares client auth state to enter the Solo Professional Profile setup flow
   * without losing the user's authenticated token.
   */
  prepareSoloProfileSetup(userData?: any, emailOverride?: string): void {
    const user = userData ?? this.authService.getCurrentUser();
    const email = emailOverride || user?.email || '';
    this.authService.setActiveWorkspace(null, user);
    this.authService.setPendingVerification({
      email,
      isOtpVerified: true,
      isProfileCompleted: false,
      user,
      soloSetupMode: true,
    });
  }

  // ─── Clinic Roles & Sidebar Permissions ────────────────────────────────────

  /** Creates or updates a clinic role and its permitted sidebar menu IDs. */
  async saveClinicRole(model: SaveClinicRoleViewModel): Promise<ApiResponse<number>> {
    return await this.apiService.Post<number>(ApiEndPoints.SaveClinicRole, model, { showLoader: true });
  }

  /** Retrieves clinic roles along with their assigned sidebar menu permissions. */
  async getClinicRoles(
    clinicId: number,
    clinicRoleId?: number | null,
    includeInactive = false,
    options?: ApiRequestOptions
  ): Promise<ApiResponse<ClinicRoleDto[]>> {
    const params = new URLSearchParams({
      clinicId: String(clinicId),
      includeInactive: String(includeInactive),
    });
    if (clinicRoleId && clinicRoleId > 0) {
      params.set('clinicRoleId', String(clinicRoleId));
    }
    return await this.apiService.Get<ClinicRoleDto[]>(
      `${ApiEndPoints.ClinicRoles}?${params.toString()}`,
      options
    );
  }

  /** Retrieves authorized sidebar menus for the logged-in user in a clinic or branch workspace. */
  async getClinicUserSidebar(
    clinicId: number,
    branchId?: number | null,
    type?: string | null
  ): Promise<ApiResponse<ClinicSidebarMenuDto[]>> {
    const params = new URLSearchParams({ clinicId: String(clinicId) });
    if (branchId && branchId > 0) {
      params.set('branchId', String(branchId));
    }
    if (type?.trim()) {
      params.set('type', type.trim());
    }
    return await this.apiService.Get<ClinicSidebarMenuDto[]>(
      `${ApiEndPoints.ClinicUserSidebar}?${params.toString()}`
    );
  }

  /** Validates whether the logged-in clinic user is authorized for a menu/route in the clinic or branch. */
  async checkClinicAccess(model: CheckClinicMenuAccessViewModel): Promise<ApiResponse<ClinicMenuAccessCheckDto>> {
    return await this.apiService.Post<ClinicMenuAccessCheckDto>(
      ApiEndPoints.CheckClinicAccess,
      model
    );
  }

  private async resolveProviderSlotScopeQuery(
    options: {
      practitionerId?: number | null;
      branchId?: number | null;
      routeBranchId?: unknown;
    } = {},
    clinicParamName: string = 'clinicId'
  ): Promise<string> {
    const resolvedBranch =
      parsePositiveId(options.branchId) ?? this.authService.getActiveClinicBranchId(options.routeBranchId);

    if (
      this.authService.isReceptionistWorkspace() &&
      !this.authService.hasClinicWideReceptionistAccess() &&
      !resolvedBranch
    ) {
      return '';
    }

    const buildClinicQuery = (clinicId: number): string => {
      const branchQuery = resolvedBranch && resolvedBranch > 0 ? `&branchId=${resolvedBranch}` : '';
      return `${clinicParamName}=${clinicId}${branchQuery}`;
    };

    const isClinicSlotScope = this.authService.isReceptionistWorkspace() || this.authService.canAssignPractitioner();
    if (isClinicSlotScope) {
      const clinicId = await this.resolveCurrentClinicId();
      if (clinicId > 0) {
        return buildClinicQuery(clinicId);
      }
    }

    const pid =
      parsePositiveId(options.practitionerId) ??
      parsePositiveId(this.authService.getEffectivePractitionerId() ?? null);
    if (pid && pid > 0) {
      return `practitionerId=${pid}`;
    }

    const clinicId = await this.resolveCurrentClinicId();
    return clinicId > 0 ? buildClinicQuery(clinicId) : '';
  }

  /**
   * Loads active consultancy availability slots using the same GetAvailability contract
   * as AddPatient (ClinicId + branchId in clinic admin/receptionist context, else practitionerId).
   */
  async loadAvailableConsultancySlots(options: {
    date?: string | null;
    practitionerId?: number | null;
    branchId?: number | null;
    routeBranchId?: unknown;
  } = {}): Promise<ConsultancySlotOption[]> {
    const query = await this.resolveProviderSlotScopeQuery(options, 'ClinicId');
    if (!query) return [];

    try {
      const res = await this.apiService.Get<any>(`${ApiEndPoints.GetAvailability}?${query}`);
      if (res?.isSuccess && res.data) {
        return extractAvailabilitySlotsForDate(res.data, options.date);
      }
    } catch {
      return [];
    }
    return [];
  }

  /**
   * Loads available treatment/appointment slots for a target date via Appointment/GetAvailableSlots.
   */
  async loadAvailableAppointmentSlots(options: {
    date?: string | null;
    practitionerId?: number | null;
    branchId?: number | null;
    routeBranchId?: unknown;
  } = {}): Promise<TreatmentSlot[]> {
    const dateVal = DateHelper.toDateInputValue(options.date);
    if (!dateVal) return [];

    const scopeQuery = await this.resolveProviderSlotScopeQuery(options, 'clinicId');
    if (!scopeQuery) return [];

    try {
      const res = await this.apiService.Get<any>(
        `${ApiEndPoints.GetAvailableAppointmentSlots}?${scopeQuery}&date=${encodeURIComponent(dateVal)}`
      );
      if (res?.isSuccess && res.data) {
        const raw = Array.isArray(res.data) ? res.data : [res.data];
        return raw
          .map((s: any): TreatmentSlot => ({
            slotId: Number(s?.slotId ?? s?.SlotId ?? 0),
            slotDate: String(s?.slotDate ?? s?.SlotDate ?? ''),
            startTime: String(s?.startTime ?? s?.StartTime ?? ''),
            endTime: String(s?.endTime ?? s?.EndTime ?? ''),
            maxCapacity: Number(s?.maxCapacity ?? s?.MaxCapacity ?? 0),
            currentBookings: Number(s?.currentBookings ?? s?.CurrentBookings ?? 0),
            remainingSpots: Number(s?.remainingSpots ?? s?.RemainingSpots ?? 0),
            isOpen: (s?.isOpen ?? s?.IsOpen ?? true) !== false,
          }))
          .filter((s: TreatmentSlot) => s.slotId > 0 && s.isOpen);
      }
    } catch {
      return [];
    }
    return [];
  }

  /**
   * Cancels a consultancy booking via Consultancy/CancelConsultancy.
   * Sends consultancyId + id along with:
   * - clinicId only (when acting in a Clinic workspace)
   * - practitionerId only (when acting as a Practitioner)
   * - no provider ID (when acting as a Patient; resolved from token on backend)
   */
  async cancelConsultancyBooking(
    consultancyId: number,
    options: { isPatient?: boolean } = {}
  ): Promise<ApiResponse<boolean>> {
    const payload: Record<string, any> = {
      id: consultancyId,
      consultancyId,
    };

    if (!options.isPatient) {
      if (this.authService.canAssignPractitioner()) {
        const clinicId =
          Number(this.authService.getActiveClinicId() || 0) ||
          (await this.resolveCurrentClinicId());
        if (clinicId > 0) {
          payload['clinicId'] = clinicId;
        }
      } else {
        const practitionerId = Number(this.authService.getEffectivePractitionerId() || 0);
        if (practitionerId > 0) {
          payload['practitionerId'] = practitionerId;
        } else {
          const clinicId =
            Number(this.authService.getActiveClinicId() || 0) ||
            (await this.resolveCurrentClinicId());
          if (clinicId > 0) {
            payload['clinicId'] = clinicId;
          }
        }
      }
    }

    return await this.apiService.Post<boolean>(ApiEndPoints.CancelConsultancy, payload, { showLoader: true });
  }

  /** Reschedules an existing appointment via Appointment/RescheduleAppointment. */
  async rescheduleAppointment(
    model: RescheduleAppointmentViewModel
  ): Promise<ApiResponse<boolean>> {
    return await this.apiService.Post<boolean>(
      ApiEndPoints.RescheduleAppointment,
      model,
      { showLoader: true }
    );
  }
}
