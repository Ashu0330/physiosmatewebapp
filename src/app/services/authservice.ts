import { HttpClient } from '@angular/common/http';
import { Injectable, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { authmodel } from '../models/authmodel';
import { UserWorkspaceItemDto } from '../models/clinic.model';
import { environment } from '../environment/environment';
import { ApiResponse } from '../models/apiresponse';
import { ApiEndPoints } from '../helper/api-endpoints';
import {
  decodeJwtPayload,
  getJwtUserId,
  getStoredToken,
  isJwtTokenValid,
  normalizeTokenString,
} from '../helper/jwt.helper';

const ACTIVE_WORKSPACE_KEY = 'activeWorkspace';
const AVAILABLE_WORKSPACES_KEY = 'availableWorkspaces';

@Injectable({
  providedIn: 'root',
})
export class Authservice {

  constructor(private http: HttpClient) {
    this.hydrateWorkspaceSignals();
  }

  // ── In-memory pending user ID (OTP verification step only) ────────────────
  private pendingUserId: number | string | null = null;
  private verifiedTokenCache: string | null = null;
  private inFlightVerifyPromise: Promise<boolean> | null = null;

  readonly currentUser = signal<any>(null);
  readonly activeWorkspace = signal<UserWorkspaceItemDto | null>(null);
  readonly availableWorkspaces = signal<UserWorkspaceItemDto[]>([]);
  readonly isSoloPracticeEnabled = signal<boolean>(false);
  readonly isProfileCompleted = signal<boolean>(false);

  private hydrateWorkspaceSignals(): void {
    if (typeof localStorage === 'undefined') return;
    if (!this.hasValidToken()) {
      this.currentUser.set(null);
      localStorage.removeItem('user');
      localStorage.removeItem('token');
      localStorage.removeItem('parentId');
      localStorage.removeItem(ACTIVE_WORKSPACE_KEY);
      localStorage.removeItem(AVAILABLE_WORKSPACES_KEY);
      return;
    }
    try {
      const activeRaw = localStorage.getItem(ACTIVE_WORKSPACE_KEY);
      if (activeRaw) {
        this.activeWorkspace.set(JSON.parse(activeRaw));
      }
      const listRaw = localStorage.getItem(AVAILABLE_WORKSPACES_KEY);
      if (listRaw) {
        const list = JSON.parse(listRaw) as UserWorkspaceItemDto[];
        this.availableWorkspaces.set(list);
        if (list.some(w => w.workspaceType === 'Solo')) {
          this.isSoloPracticeEnabled.set(true);
        }
      }
      const userRaw = localStorage.getItem('user');
      if (userRaw) {
        const user = JSON.parse(userRaw);
        this.currentUser.set(user);
        if (user?.isSoloPracticeEnabled !== undefined) {
          this.isSoloPracticeEnabled.set(Boolean(user.isSoloPracticeEnabled));
        }
        if (user?.isProfileCompleted !== undefined) {
          this.isProfileCompleted.set(Boolean(user.isProfileCompleted));
        }
      }
    } catch {
      this.currentUser.set(null);
      this.activeWorkspace.set(null);
      this.availableWorkspaces.set([]);
    }
  }

  setPendingUserId(id: number | string | null): void {
    this.pendingUserId = id;
  }

  getPendingUserId(): number | string | null {
    return this.pendingUserId;
  }

  clearPendingUserId(): void {
    this.pendingUserId = null;
  }

  login(model: any) {
    return this.http.post<ApiResponse<authmodel>>(environment.baseUrl + 'Auth/Login', model);
  }

  register(model: any) {
    return this.http.post<ApiResponse<authmodel>>(environment.baseUrl + 'Auth/Register', model);
  }


  sendRegistrationOtp(email: string) {
    const formData = new FormData();
    formData.append("Email", email);
    formData.append("IsLogin", "true");
    return this.http.post<ApiResponse<any>>(`${environment.baseUrl}Auth/Register`, formData);
  }


  verifyOtp(payload: any) {
    return this.http.post<ApiResponse<any>>(environment.baseUrl + 'Auth/VerifyOtp', payload);
  }

  resendOtp(payload: any) {
    return this.http.post<ApiResponse<any>>(environment.baseUrl + 'Auth/ResendOtp', payload);
  }

  addPractitioner(model: any) {
    return this.http.post<ApiResponse<any>>(environment.baseUrl + 'Practitioner/AddPractitioner', model);
  }

  addClinic(formData: FormData, params?: any) {
    return this.http.post<ApiResponse<any>>(environment.baseUrl + 'Clinic/AddClinic', formData, { params });
  }

  getuserid() {
    const user = typeof localStorage !== 'undefined' ? localStorage.getItem('user') : null;
    if (user) {
      return JSON.parse(user).id;
    }
    return null;
  }

  getPatientId(): number | null {
    const user = this.currentUser() ?? this.getCurrentUser();
    const raw = user?.patientId ?? user?.PatientId ?? null;
    const parsed = raw !== null && raw !== undefined ? Number(raw) : 0;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  }

  setPendingVerification(model: any) {
    const data = model;
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('pendingVerification', JSON.stringify(data));
    }
  }

  getPendingVerification() {
    const saved = typeof localStorage !== 'undefined' ? localStorage.getItem('pendingVerification') : null;
    return saved ? JSON.parse(saved) : null;
  }

  clearPendingVerification() {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem('pendingVerification');
    }
  }
  getUserName() {
    const user = typeof localStorage !== 'undefined' ? localStorage.getItem('user') : null;
    if (user) {
      return JSON.parse(user).fullName;
    }
    return null;
  }
  getRoleId() {
    const user = typeof localStorage !== 'undefined' ? localStorage.getItem('user') : null;
    if (user) {
      return JSON.parse(user).roleId;
    }
    return null;
  }
  getUserProfilePic(): string | null {
    const user = this.currentUser() ?? this.getCurrentUser();
    return user?.profilePictureUrl || user?.profileImage || user?.profileImageUrl || null;
  }



  hasValidToken(): boolean {
    if (typeof localStorage === 'undefined') return false;
    const token = this.getToken();
    if (!isJwtTokenValid(token)) return false;

    const payload = decodeJwtPayload(token);
    const tokenUserId = getJwtUserId(payload);
    const user = this.getCurrentUser();
    if (user) {
      const storedId = user.id ?? user.Id;
      if (storedId !== undefined && storedId !== null && String(storedId) !== tokenUserId) {
        return false;
      }
    }
    return true;
  }

  isLoggedIn(): boolean {
    return this.hasValidToken();
  }

  getToken(): string | null {
    return getStoredToken();
  }

  async verifyAuthorizedToken(): Promise<boolean> {
    if (!this.hasValidToken()) {
      return false;
    }

    const token = this.getToken()!;
    if (this.verifiedTokenCache === token) {
      return true;
    }

    if (this.inFlightVerifyPromise) {
      return this.inFlightVerifyPromise;
    }

    const verifyPromise = firstValueFrom(
      this.http.get<ApiResponse<any>>(`${environment.baseUrl}${ApiEndPoints.GetUserProfile}`)
    )
      .then(res => {
        if (res?.isSuccess && res.data) {
          this.verifiedTokenCache = token;
          this.syncUserProfileFromDto(res.data);
          return true;
        }
        this.logout();
        return false;
      })
      .catch((err: any) => {
        const status = Number(err?.status ?? 0);
        if (status === 401 || status === 403 || status === 404) {
          this.logout();
        }
        return false;
      });

    this.inFlightVerifyPromise = verifyPromise;
    return verifyPromise.finally(() => {
      if (this.inFlightVerifyPromise === verifyPromise) {
        this.inFlightVerifyPromise = null;
      }
    });
  }

  private persistUser(user: any): void {
    const next = user ? { ...user } : null;
    this.currentUser.set(next);
    if (typeof localStorage === 'undefined') return;
    if (next) {
      localStorage.setItem('user', JSON.stringify(next));
    } else {
      localStorage.removeItem('user');
    }
  }

  updateCurrentUser(patch: Record<string, any>): void {
    if (!patch || typeof patch !== 'object') return;
    const base = this.currentUser() ?? this.getCurrentUser();
    if (!base && typeof localStorage === 'undefined') return;
    const merged: Record<string, any> = { ...(base ?? {}) };
    for (const [key, value] of Object.entries(patch)) {
      if (value !== undefined) {
        merged[key] = value;
      }
    }
    const imageUrl = patch['profileImageUrl'] ?? patch['profilePictureUrl'] ?? patch['profileImage'];
    if (typeof imageUrl === 'string' && imageUrl.trim()) {
      merged['profileImage'] = imageUrl;
      merged['profilePictureUrl'] = imageUrl;
    }
    this.persistUser(merged);
  }

  syncUserProfileFromDto(profile: any): void {
    if (!profile || typeof profile !== 'object') return;
    const patch: Record<string, any> = {};
    if (profile.fullName) patch['fullName'] = profile.fullName;
    if (profile.email) patch['email'] = profile.email;
    if (profile.mobile) patch['mobile'] = profile.mobile;
    if (profile.gender !== undefined && profile.gender !== null) patch['gender'] = profile.gender;
    if (profile.dob) patch['dob'] = profile.dob;
    if (profile.city !== undefined && profile.city !== null) patch['city'] = profile.city;
    if (profile.state !== undefined && profile.state !== null) patch['state'] = profile.state;
    const patientId = Number(profile.patientId ?? profile.PatientId ?? 0);
    if (patientId > 0) patch['patientId'] = patientId;

    const imageUrl = profile.profileImageUrl || profile.profilePictureUrl || profile.profileImage;
    if (typeof imageUrl === 'string' && imageUrl.trim()) {
      patch['profileImage'] = imageUrl;
      patch['profilePictureUrl'] = imageUrl;
    }

    if (Object.keys(patch).length > 0 && (this.currentUser() ?? this.getCurrentUser())) {
      this.updateCurrentUser(patch);
    }
  }

  getCurrentUser(): any {
    if (typeof localStorage === 'undefined') return null;
    const userStr = localStorage.getItem('user');
    if (!userStr) return null;
    try {
      return JSON.parse(userStr);
    } catch {
      return null;
    }
  }

  getCurrentProfessionalId(): any {
    const roleid = this.getRoleId();
    const user = typeof localStorage !== 'undefined' ? localStorage.getItem('user') : null;
    if (user) {
      const parsedUser = JSON.parse(user);
      if (roleid === 1) {
        return parsedUser.Id || parsedUser.id;
      }
      else if (roleid === 2) {
        return parsedUser.practitionerId ?? parsedUser.PractitionerId ?? null;
      }
      else if (roleid === 3) {
        return parsedUser.clinicId ?? parsedUser.ClinicId ?? null;
      }
    }
    else {
      return null;
    }
  }

  getClinicId(): number | null {
    const ws = this.activeWorkspace();
    if (ws) {
      if (ws.workspaceType !== 'Clinic') {
        return null;
      }
      return ws.clinicId ? Number(ws.clinicId) : null;
    }
    const user = this.getCurrentUser();
    return user ? (user.clinicId ?? user.ClinicId ?? null) : null;
  }

  setClinicId(clinicId: number): void {
    if (typeof localStorage === 'undefined') return;
    const user = this.getCurrentUser();
    if (user) {
      user.clinicId = clinicId;
      this.persistUser(user);
    }
  }

  getPractitionerId(): number | null {
    const user = this.getCurrentUser();
    return user ? (user.practitionerId ?? user.PractitionerId ?? null) : null;
  }

  setPractitionerId(practitionerId: number): void {
    if (typeof localStorage === 'undefined') return;
    const user = this.getCurrentUser();
    if (user) {
      user.practitionerId = practitionerId;
      this.persistUser(user);
    }
  }

  getBranchId(): number | null {
    const ws = this.activeWorkspace();
    if (ws) {
      if (ws.workspaceType !== 'Clinic') {
        return null;
      }
      return ws.branchId && Number(ws.branchId) > 0 ? Number(ws.branchId) : null;
    }
    const user = this.getCurrentUser();
    return user ? (user.branchId ?? user.clinicBranchId ?? null) : null;
  }

  getActiveClinicBranchId(routeBranchId?: unknown): number | null {
    const ws = this.activeWorkspace();
    if (ws && ws.workspaceType !== 'Clinic') {
      return null;
    }
    const user = this.getCurrentUser();
    if (!ws && !this.canAssignPractitioner() && !this.isReceptionistWorkspace() && user?.workspaceType !== 'Clinic') {
      return null;
    }
    const queryId = Number(routeBranchId || 0);
    if (queryId > 0) {
      if (this.isReceptionistWorkspace() && !this.hasClinicWideReceptionistAccess()) {
        const assigned = this.getAssignedBranchIdsForActiveClinic();
        return assigned.includes(queryId) ? queryId : (assigned[0] ?? null);
      }
      return queryId;
    }
    if (ws?.workspaceType === 'Clinic') {
      return ws.branchId && Number(ws.branchId) > 0 ? Number(ws.branchId) : null;
    }
    const direct = Number(this.getBranchId() || 0);
    if (direct > 0) {
      if (this.isReceptionistWorkspace() && !this.hasClinicWideReceptionistAccess()) {
        const assigned = this.getAssignedBranchIdsForActiveClinic();
        return assigned.includes(direct) ? direct : (assigned[0] ?? null);
      }
      return direct;
    }
    if (this.isReceptionistWorkspace() && !this.hasClinicWideReceptionistAccess()) {
      const assigned = this.getAssignedBranchIdsForActiveClinic();
      if (assigned.length > 0 && assigned[0] > 0) {
        return assigned[0];
      }
    }
    return null;
  }

  getActiveWorkspace(): UserWorkspaceItemDto | null {
    return this.activeWorkspace();
  }

  getAvailableWorkspaces(): UserWorkspaceItemDto[] {
    return this.availableWorkspaces();
  }

  buildProfileOptions(resolution: { roleId?: number | null; practitionerId?: number | null; isProfileCompleted?: boolean; isSoloPracticeEnabled?: boolean; workspaces?: UserWorkspaceItemDto[] }, userData: any): UserWorkspaceItemDto[] {
    const rawOptions: UserWorkspaceItemDto[] = [...(resolution?.workspaces ?? [])];
    const options: UserWorkspaceItemDto[] = [];
    const seen = new Set<string>();

    for (const item of rawOptions) {
      const branchKey = item.branchId && Number(item.branchId) > 0 ? Number(item.branchId) : 0;
      const key = `${item.workspaceType}|${(item.accessLevel || '').toLowerCase()}|${Number(item.clinicId || 0)}|${branchKey}|${Number(item.clinicRoleId || 0)}`;
      if (!seen.has(key)) {
        seen.add(key);
        options.push(
          item.workspaceType === 'Clinic' && branchKey === 0 && !item.branchName?.trim()
            ? { ...item, branchName: 'Main Clinic' }
            : item
        );
      }
    }

    // Ensure Clinic Owners with branches always also have a Main Clinic (branchId = null) workspace option
    const ownerClinics = new Map<number, UserWorkspaceItemDto>();
    for (const opt of options) {
      if (
        opt.workspaceType === 'Clinic' &&
        (opt.accessLevel || '').toLowerCase() === 'owner' &&
        Number(opt.clinicId || 0) > 0 &&
        !ownerClinics.has(Number(opt.clinicId))
      ) {
        ownerClinics.set(Number(opt.clinicId), opt);
      }
    }
    for (const [clinicId, ownerOpt] of ownerClinics.entries()) {
      const hasMainClinic = options.some(o =>
        o.workspaceType === 'Clinic' &&
        (o.accessLevel || '').toLowerCase() === 'owner' &&
        Number(o.clinicId || 0) === clinicId &&
        (!o.branchId || Number(o.branchId) <= 0)
      );
      if (!hasMainClinic) {
        const hasAnyPrimary = options.some(o =>
          o.workspaceType === 'Clinic' && Number(o.clinicId || 0) === clinicId && o.isPrimary
        );
        options.unshift({
          workspaceType: 'Clinic',
          accessLevel: ownerOpt.accessLevel || 'Owner',
          clinicId: ownerOpt.clinicId,
          clinicName: ownerOpt.clinicName,
          branchId: null,
          branchName: 'Main Clinic',
          branchCode: null,
          city: null,
          clinicRoleId: ownerOpt.clinicRoleId ?? null,
          isPractitioner: false,
          isPrimary: !hasAnyPrimary,
        });
      }
    }

    if (
      (resolution?.roleId === 1 || userData?.roleId === 1) &&
      options.length > 0 &&
      (userData?.isProfileCompleted || (userData?.patientId ?? 0) > 0)
    ) {
      const hasPatient = options.some(w => w.workspaceType === 'Patient');
      if (!hasPatient) {
        options.unshift({
          workspaceType: 'Patient',
          accessLevel: 'Patient',
          roleId: 1,
          clinicId: null,
          clinicName: null,
          branchId: null,
          branchName: null,
          branchCode: null,
          city: null,
          isPrimary: false,
        });
      }
    }
    this.syncResolutionState(resolution, userData);
    this.setAvailableWorkspaces(options, resolution?.practitionerId);
    return options;
  }

  syncResolutionState(resolution?: { practitionerId?: number | null; isProfileCompleted?: boolean; isSoloPracticeEnabled?: boolean } | null, userData?: any): void {
    const soloEnabled = Boolean(resolution?.isSoloPracticeEnabled ?? userData?.isSoloPracticeEnabled);
    const profileDone = Boolean(resolution?.isProfileCompleted ?? userData?.isProfileCompleted);
    this.isSoloPracticeEnabled.set(soloEnabled);
    this.isProfileCompleted.set(profileDone);

    if (typeof localStorage === 'undefined') return;
    const stored = this.getCurrentUser() ?? (userData ? { ...userData } : null);
    if (stored) {
      stored.isSoloPracticeEnabled = soloEnabled;
      stored.isProfileCompleted = profileDone;
      if (resolution?.practitionerId && resolution.practitionerId > 0) {
        stored.practitionerId = resolution.practitionerId;
      }
      this.persistUser(stored);
    }
    if (userData && userData !== stored) {
      userData.isSoloPracticeEnabled = soloEnabled;
      userData.isProfileCompleted = profileDone;
      if (resolution?.practitionerId && resolution.practitionerId > 0) {
        userData.practitionerId = resolution.practitionerId;
      }
    }
  }

  hasSoloWorkspace(): boolean {
    return this.availableWorkspaces().some(w => w.workspaceType === 'Solo');
  }

  canSetupSoloProfile(): boolean {
    if (!this.isLoggedIn()) return false;
    const roleId = this.getRoleId();
    const pracId = Number(this.getPractitionerId() ?? 0);
    return (roleId === 2 || pracId > 0) && !this.hasSoloWorkspace();
  }

  setAvailableWorkspaces(workspaces: UserWorkspaceItemDto[], practitionerId?: number | null): void {
    const list = workspaces ?? [];
    this.availableWorkspaces.set(list);
    if (list.some(w => w.workspaceType === 'Solo')) {
      this.isSoloPracticeEnabled.set(true);
    }
    if (practitionerId && practitionerId > 0) {
      this.setPractitionerId(practitionerId);
    }
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(AVAILABLE_WORKSPACES_KEY, JSON.stringify(list));
    }
  }

  setActiveWorkspace(workspace: UserWorkspaceItemDto | null, baseUser?: any): void {
    this.activeWorkspace.set(workspace);
    if (typeof localStorage === 'undefined') return;

    localStorage.removeItem('parentId');

    if (workspace) {
      localStorage.setItem(ACTIVE_WORKSPACE_KEY, JSON.stringify(workspace));
    } else {
      localStorage.removeItem(ACTIVE_WORKSPACE_KEY);
    }

    const user = baseUser ? { ...baseUser } : (this.getCurrentUser() ?? {});
    if (workspace?.workspaceType === 'Clinic') {
      user.clinicId = workspace.clinicId ?? 0;
      user.branchId = workspace.branchId ?? null;
      user.clinicName = workspace.clinicName ?? null;
      user.branchName = workspace.branchName ?? null;
      user.workspaceType = 'Clinic';
      user.workspaceAccessLevel = workspace.accessLevel;
      user.clinicRoleId = workspace.clinicRoleId ?? null;
      user.workspaceIsPractitioner = this.resolveWorkspacePractitionerFlag(workspace);
    } else if (workspace?.workspaceType === 'Solo') {
      user.clinicId = 0;
      user.branchId = null;
      user.clinicName = null;
      user.branchName = null;
      user.workspaceType = 'Solo';
      user.workspaceAccessLevel = 'Solo';
      user.clinicRoleId = null;
      user.workspaceIsPractitioner = false;
    } else if (workspace?.workspaceType === 'Patient') {
      user.clinicId = 0;
      user.branchId = null;
      user.clinicName = null;
      user.branchName = null;
      user.workspaceType = 'Patient';
      user.workspaceAccessLevel = 'Patient';
      user.clinicRoleId = null;
      user.workspaceIsPractitioner = false;
    } else {
      user.clinicId = 0;
      user.branchId = null;
      user.clinicName = null;
      user.branchName = null;
      user.workspaceType = null;
      user.workspaceAccessLevel = null;
      user.clinicRoleId = null;
      user.workspaceIsPractitioner = false;
    }
    this.persistUser(user);
  }

  private resolveWorkspacePractitionerFlag(ws?: UserWorkspaceItemDto | null): boolean {
    if (!ws || ws.workspaceType !== 'Clinic') {
      return false;
    }
    if (typeof ws.isPractitioner === 'boolean') {
      return ws.isPractitioner;
    }
    return (ws.accessLevel || '').trim().toLowerCase() === 'practitioner';
  }

  isSameWorkspace(a?: UserWorkspaceItemDto | null, b?: UserWorkspaceItemDto | null): boolean {
    if (!a || !b) return false;
    return (
      a.workspaceType === b.workspaceType &&
      a.accessLevel === b.accessLevel &&
      (a.clinicId ?? null) === (b.clinicId ?? null) &&
      (a.branchId ?? null) === (b.branchId ?? null) &&
      (a.clinicRoleId ?? null) === (b.clinicRoleId ?? null)
    );
  }

  isOwnerWorkspace(): boolean {
    const ws = this.activeWorkspace();
    if (ws) {
      return ws.workspaceType === 'Clinic' && (ws.accessLevel || '').trim().toLowerCase() === 'owner';
    }
    const user = this.getCurrentUser();
    return user?.workspaceType === 'Clinic' && (user?.workspaceAccessLevel || '').trim().toLowerCase() === 'owner';
  }

  formatWorkspaceLabel(ws?: UserWorkspaceItemDto | null): string {
    if (!ws) return '';
    if (ws.workspaceType === 'Solo') return 'Solo Practitioner';
    if (ws.workspaceType === 'Patient') return 'Patient Account';
    const branchLabel = ws.branchId && Number(ws.branchId) > 0
      ? (ws.branchName?.trim() || `Branch #${ws.branchId}`)
      : (ws.branchName?.trim() || 'Main Clinic');
    return `${ws.clinicName || 'Clinic'} · ${branchLabel} (${ws.accessLevel})`;
  }

  isClinicPractitionerWorkspace(): boolean {
    const ws = this.activeWorkspace();
    if (ws) {
      return this.resolveWorkspacePractitionerFlag(ws);
    }
    const user = this.getCurrentUser();
    if (user?.workspaceType !== 'Clinic') {
      return false;
    }
    if (typeof user?.workspaceIsPractitioner === 'boolean') {
      return user.workspaceIsPractitioner;
    }
    return (user?.workspaceAccessLevel || '').trim().toLowerCase() === 'practitioner';
  }

  isReceptionistWorkspace(): boolean {
    const ws = this.activeWorkspace();
    if (ws) {
      return (
        ws.workspaceType === 'Clinic' &&
        (ws.accessLevel || '').toLowerCase() === 'receptionist'
      );
    }
    const user = this.getCurrentUser();
    return (
      user?.workspaceType === 'Clinic' &&
      (user?.workspaceAccessLevel || '').toLowerCase() === 'receptionist'
    );
  }

  getAssignedBranchIdsForActiveClinic(): number[] {
    const active = this.activeWorkspace();
    const targetClinicId = Number(active?.clinicId ?? this.getClinicId() ?? 0);
    const ids = new Set<number>();

    if (active?.branchId && Number(active.branchId) > 0) {
      ids.add(Number(active.branchId));
    }

    for (const ws of this.availableWorkspaces()) {
      if (
        ws.workspaceType === 'Clinic' &&
        (ws.accessLevel || '').toLowerCase() === 'receptionist' &&
        (targetClinicId <= 0 || Number(ws.clinicId || 0) === targetClinicId) &&
        ws.branchId &&
        Number(ws.branchId) > 0
      ) {
        ids.add(Number(ws.branchId));
      }
    }

    return Array.from(ids);
  }

  hasClinicWideReceptionistAccess(): boolean {
    const active = this.activeWorkspace();
    const targetClinicId = Number(active?.clinicId ?? this.getClinicId() ?? 0);
    const available = this.availableWorkspaces();
    if (available.length > 0) {
      return available.some(ws =>
        ws.workspaceType === 'Clinic' &&
        (ws.accessLevel || '').toLowerCase() === 'receptionist' &&
        (targetClinicId <= 0 || Number(ws.clinicId || 0) === targetClinicId) &&
        (!ws.branchId || Number(ws.branchId) <= 0)
      );
    }
    return Boolean(
      active &&
      active.workspaceType === 'Clinic' &&
      (active.accessLevel || '').toLowerCase() === 'receptionist' &&
      (!active.branchId || Number(active.branchId) <= 0)
    );
  }

  getWorkspaceRoleId(workspace: UserWorkspaceItemDto | null = this.activeWorkspace()): number | null {
    if (!workspace) {
      return this.getRoleId();
    }
    if (workspace.roleId && Number(workspace.roleId) > 0) {
      return Number(workspace.roleId);
    }
    if (workspace.workspaceType === 'Solo') {
      return 2;
    }
    if (workspace.workspaceType === 'Patient') {
      return 1;
    }
    if (workspace.workspaceType === 'Clinic') {
      return 3;
    }
    return this.getRoleId();
  }

  getWorkspaceKey(ws: UserWorkspaceItemDto | null = this.activeWorkspace()): string {
    return ws
      ? `${ws.workspaceType}|${ws.roleId ?? ''}|${ws.clinicId ?? ''}|${ws.branchId ?? ''}|${ws.clinicRoleId ?? ''}|${ws.isPractitioner ?? ''}|${ws.accessLevel ?? ''}`
      : 'none';
  }

  getActiveClinicId(): number | null {
    const ws = this.activeWorkspace();
    if (ws) {
      if (ws.workspaceType !== 'Clinic') {
        return null;
      }
      const cid = Number(ws.clinicId || 0);
      return cid > 0 ? cid : null;
    }
    const user = this.getCurrentUser();
    if (user?.workspaceType && user.workspaceType !== 'Clinic') {
      return null;
    }
    const fallbackCid = Number(this.getClinicId() || 0);
    return fallbackCid > 0 && (this.canAssignPractitioner() || this.isReceptionistWorkspace() || user?.workspaceType === 'Clinic')
      ? fallbackCid
      : null;
  }

  getEffectivePractitionerId(): number | null {
    const direct = Number(this.getPractitionerId() || 0);
    if (direct > 0) {
      return direct;
    }
    if (this.getRoleId() === 2) {
      const profId = Number(this.getCurrentProfessionalId() || 0);
      return profId > 0 ? profId : null;
    }
    return null;
  }

  hasUnauthorizedBranchlessReceptionistScope(routeBranchId?: unknown): boolean {
    return (
      this.isReceptionistWorkspace() &&
      !this.hasClinicWideReceptionistAccess() &&
      !this.getActiveClinicBranchId(routeBranchId)
    );
  }

  hasMainClinicAccess(): boolean {
    if (!this.getActiveClinicId()) {
      return false;
    }
    if (this.isClinicPractitionerWorkspace()) {
      return false;
    }
    if (this.isReceptionistWorkspace()) {
      return this.hasClinicWideReceptionistAccess();
    }
    const ws = this.activeWorkspace();
    if (!this.isOwnerWorkspace() && ws?.branchId && Number(ws.branchId) > 0) {
      return false;
    }
    return true;
  }

  canSelectClinicBranch(): boolean {
    if (!this.getActiveClinicId()) {
      return false;
    }
    if (this.isClinicPractitionerWorkspace()) {
      return false;
    }
    if (this.isOwnerWorkspace()) {
      return true;
    }
    if (this.isReceptionistWorkspace()) {
      return this.hasClinicWideReceptionistAccess() || this.getAssignedBranchIdsForActiveClinic().length > 1;
    }
    const ws = this.activeWorkspace();
    if (ws?.workspaceType === 'Clinic') {
      return !ws.branchId || Number(ws.branchId) <= 0;
    }
    return this.getRoleId() === 3 && !this.isClinicPractitionerWorkspace();
  }

  buildWorkspaceFilterPayload<T extends Record<string, any>>(
    extra: T = {} as T,
    options?: { routeBranchId?: unknown; explicitBranchId?: number | null; explicitPractitionerId?: number | null }
  ): T & {
    clinicId: number | null;
    branchId: number | null;
    clinicBranchId: number | null;
    assignedPractitionerId?: number;
    practitionerId?: number;
  } {
    debugger
    const clinicId = this.getActiveClinicId();
    if (clinicId && clinicId > 0) {
      let branchId: number | null;
      if (options && 'explicitBranchId' in options) {
        const exp = options.explicitBranchId && Number(options.explicitBranchId) > 0
          ? Number(options.explicitBranchId)
          : null;
        if (this.isReceptionistWorkspace() && !this.hasClinicWideReceptionistAccess()) {
          const assigned = this.getAssignedBranchIdsForActiveClinic();
          branchId = exp && assigned.includes(exp) ? exp : (assigned[0] ?? null);
        } else {
          branchId = exp;
        }
      } else {
        const resolved = this.getActiveClinicBranchId(options?.routeBranchId);
        branchId = resolved && resolved > 0 ? resolved : null;
      }

      const isPractitionerScoped = this.isClinicPractitionerWorkspace() || !this.canAssignPractitioner();
      const explicitPid = options?.explicitPractitionerId && Number(options.explicitPractitionerId) > 0
        ? Number(options.explicitPractitionerId)
        : 0;
      const practitionerId = isPractitionerScoped
        ? Number(this.getEffectivePractitionerId() || 0)
        : explicitPid;

      return {
        ...extra,
        clinicId,
        branchId,
        clinicBranchId: branchId,
        ...(practitionerId > 0
          ? { assignedPractitionerId: practitionerId, practitionerId }
          : {}),
      };
    }

    const soloPractitionerId = Number(this.getEffectivePractitionerId() || 0);
    return {
      ...extra,
      clinicId: null,
      branchId: null,
      clinicBranchId: null,
      ...(soloPractitionerId > 0
        ? { practitionerId: soloPractitionerId, assignedPractitionerId: soloPractitionerId }
        : {}),
    };
  }

  /**
   * Returns true only when operating in a Clinic front-desk/management
   * context (isPractitioner === false) where assigning or filtering by a
   * treating practitioner applies. Returns false for Solo and Clinic Practitioners.
   */
  canAssignPractitioner(): boolean {
    const ws = this.activeWorkspace();
    if (ws) {
      return ws.workspaceType === 'Clinic' && !this.isClinicPractitionerWorkspace();
    }

    const user = this.getCurrentUser();
    const wsType = user?.workspaceType;
    if (wsType) {
      return wsType === 'Clinic' && !this.isClinicPractitionerWorkspace();
    }

    const roleId = Number(this.getRoleId() ?? user?.roleId ?? 0);
    if (roleId === 3) {
      return true;
    }

    return Number(user?.clinicId ?? 0) > 0 && !Number(user?.practitionerId ?? 0);
  }

  getWorkspaceNavigationRoute(workspace?: UserWorkspaceItemDto | null, roleId?: number | null): string {
    const effectiveRole = roleId ?? this.getRoleId();
    if (workspace?.workspaceType === 'Solo') {
      return '/doctor-dashboard/dashboard';
    }
    if (workspace?.workspaceType === 'Patient') {
      return '/user-dashboard/medical-records';
    }
    if (workspace?.workspaceType === 'Clinic') {
      if (this.resolveWorkspacePractitionerFlag(workspace)) {
        return effectiveRole === 3 ? '/clinic-dashboard/consultations' : '/doctor-dashboard/consultations';
      }
      return effectiveRole === 3 ? '/clinic-dashboard/dashboard' : '/doctor-dashboard/dashboard';
    }
    if (effectiveRole === 2) {
      return '/doctor-dashboard/dashboard';
    }
    if (effectiveRole === 3) {
      return '/clinic-dashboard/dashboard';
    }
    return '/user-dashboard/medical-records';
  }

  saveUserSession(userData: any, token?: string): void {
    if (typeof localStorage === 'undefined') return;
    this.clearPendingUserId();
    this.verifiedTokenCache = null;
    this.inFlightVerifyPromise = null;
    localStorage.removeItem('parentId');
    localStorage.removeItem(ACTIVE_WORKSPACE_KEY);
    localStorage.removeItem(AVAILABLE_WORKSPACES_KEY);
    this.currentUser.set(null);
    this.activeWorkspace.set(null);
    this.availableWorkspaces.set([]);
    this.isSoloPracticeEnabled.set(Boolean(userData?.isSoloPracticeEnabled));
    this.isProfileCompleted.set(Boolean(userData?.isProfileCompleted));
    if (userData) {
      this.persistUser(userData);
    }
    const resolvedToken = normalizeTokenString(token) ?? normalizeTokenString(userData?.token);
    if (resolvedToken) {
      localStorage.setItem('token', resolvedToken);
      if (isJwtTokenValid(resolvedToken)) {
        this.verifiedTokenCache = resolvedToken;
      }
    } else {
      localStorage.removeItem('token');
    }
  }

  logout(): void {
    this.clearPendingUserId();
    this.verifiedTokenCache = null;
    this.inFlightVerifyPromise = null;
    this.currentUser.set(null);
    this.activeWorkspace.set(null);
    this.availableWorkspaces.set([]);
    this.isSoloPracticeEnabled.set(false);
    this.isProfileCompleted.set(false);
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem('user');
      localStorage.removeItem('token');
      localStorage.removeItem('pendingVerification');
      localStorage.removeItem('parentId');
      localStorage.removeItem(ACTIVE_WORKSPACE_KEY);
      localStorage.removeItem(AVAILABLE_WORKSPACES_KEY);
    }
  }
}
