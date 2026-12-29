import { Component, OnInit, computed, effect, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { Authservice } from '../../../services/authservice';
import { ClinicRelationshipService } from '../../../services/clinic-relationship.service';
import { ClinicPermissionService } from '../../../services/clinic-permission.service';
import { SweetAlertService } from '../../../services/sweet-alert.service';
import {
  AddClinicUserViewModel,
  ClinicBranchDto,
  ClinicPractitionerDto,
  ClinicRoleDto,
  ClinicUserDto,
  ClinicUserRoles,
  RemoveClinicUserViewModel
} from '../../../models/clinic.model';
import { SkeletonLoaderComponent } from '../../../shared/components/skeleton-loader/skeleton-loader.component';
import { PaginationComponent } from '../../../shared/components/pagination/pagination.component';

const LEFT_PRACTITIONERS_FILTER = 'left-practitioners';

@Component({
  selector: 'app-clinic-staff',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, SkeletonLoaderComponent, PaginationComponent],
  templateUrl: './clinic-staff.html',
  styleUrl: './clinic-staff.css'
})
export class ClinicStaff implements OnInit {
  private authService = inject(Authservice);
  private route = inject(ActivatedRoute);
  private relationshipService = inject(ClinicRelationshipService);
  private permissionService = inject(ClinicPermissionService);
  private alert = inject(SweetAlertService);
  private router = inject(Router);

  private lastWorkspaceKey = '';
  private readonly workspaceReloadEffect = effect(() => {
    const key = this.authService.getWorkspaceKey();
    if (!this.lastWorkspaceKey) {
      this.lastWorkspaceKey = key;
      return;
    }
    if (this.lastWorkspaceKey === key) return;
    this.lastWorkspaceKey = key;
    void this.initScopeAndLoad();
  });

  readonly canAddStaff = computed(() => this.permissionService.canAdd('staff'));
  readonly canEditStaff = computed(() => this.permissionService.canEdit('staff'));
  readonly canDeleteStaff = computed(() => this.permissionService.canDelete('staff'));
  readonly canViewRoles = computed(() => this.permissionService.canView('roles'));

  readonly clinicId = signal<number>(0);
  readonly clinicName = signal<string>('');
  readonly staffList = signal<ClinicUserDto[]>([]);
  readonly leftPractitioners = signal<ClinicPractitionerDto[]>([]);
  readonly branches = signal<ClinicBranchDto[]>([]);
  readonly clinicRoles = signal<ClinicRoleDto[]>([]);
  readonly isLoading = signal<boolean>(false);
  readonly removingId = signal<number | null>(null);
  readonly rejoiningId = signal<number | null>(null);
  readonly failedAvatarKeys = signal<Set<string>>(new Set());

  readonly searchTerm = signal<string>('');
  readonly activeRoleFilter = signal<string>('all');
  readonly selectedBranchId = signal<number | null>(null);
  readonly currentPage = signal<number>(1);
  readonly pageSize = signal<number>(10);

  readonly isLeftPractitionersTab = computed(() => this.activeRoleFilter() === LEFT_PRACTITIONERS_FILTER);
  readonly totalCount = computed(() => this.branchScopedStaff().length);
  readonly leftPractitionerCount = computed(() => this.branchScopedLeftPractitioners().length);

  readonly roleFilterOptions = computed(() => {
    const staff = this.branchScopedStaff();
    const baseOptions: { value: string; label: string; count: number }[] = [
      { value: 'all', label: 'All Team', count: this.totalCount() },
    ];
    const seen = new Set<string>(['all', 'owner']);

    for (const cr of this.clinicRoles()) {
      const roleName = (cr.roleName || '').trim();
      const lower = roleName.toLowerCase();
      if (!roleName || seen.has(lower)) continue;
      seen.add(lower);
      baseOptions.push({
        value: roleName,
        label: roleName,
        count: staff.filter(u => (u.role || '').trim().toLowerCase() === lower).length,
      });
    }

    for (const member of staff) {
      const roleName = (member.role || '').trim();
      const lower = roleName.toLowerCase();
      if (!roleName || seen.has(lower)) {
        continue;
      }
      seen.add(lower);
      baseOptions.push({
        value: roleName,
        label: roleName,
        count: staff.filter(u => (u.role || '').trim().toLowerCase() === lower).length,
      });
    }

    baseOptions.push({
      value: LEFT_PRACTITIONERS_FILTER,
      label: 'Left Practitioners',
      count: this.leftPractitionerCount(),
    });
    return baseOptions;
  });

  private readonly branchScopedStaff = computed(() => this.staffList());

  private readonly branchScopedLeftPractitioners = computed(() => {
    const branchId = this.selectedBranchId();
    const list = this.leftPractitioners();
    if (!branchId || branchId <= 0) {
      return list;
    }
    return list.filter(p => p.clinicBranchId === branchId);
  });

  readonly filteredStaff = computed(() => {
    let list = this.branchScopedStaff();
    const roleFilter = this.activeRoleFilter();
    const term = this.searchTerm().trim().toLowerCase();

    if (roleFilter !== 'all' && roleFilter !== LEFT_PRACTITIONERS_FILTER) {
      list = list.filter(u => u.role.toLowerCase() === roleFilter.toLowerCase());
    }

    if (term) {
      list = list.filter(u =>
        (u.userName && u.userName.toLowerCase().includes(term)) ||
        (u.userPhone && u.userPhone.toLowerCase().includes(term)) ||
        (u.userEmail && u.userEmail.toLowerCase().includes(term)) ||
        (u.branchName && u.branchName.toLowerCase().includes(term)) ||
        (u.role && u.role.toLowerCase().includes(term))
      );
    }

    return list;
  });

  readonly filteredLeftPractitioners = computed(() => {
    let list = this.branchScopedLeftPractitioners();
    const term = this.searchTerm().trim().toLowerCase();
    if (term) {
      list = list.filter(p =>
        (p.practitionerName && p.practitionerName.toLowerCase().includes(term)) ||
        (p.userPhone && p.userPhone.toLowerCase().includes(term)) ||
        (p.userEmail && p.userEmail.toLowerCase().includes(term)) ||
        (p.specialization && p.specialization.toLowerCase().includes(term)) ||
        (p.branchName && p.branchName.toLowerCase().includes(term))
      );
    }
    return list;
  });

  readonly paginatedStaff = computed(() => {
    const start = (this.currentPage() - 1) * this.pageSize();
    return this.filteredStaff().slice(start, start + this.pageSize());
  });

  readonly paginatedLeftPractitioners = computed(() => {
    const start = (this.currentPage() - 1) * this.pageSize();
    return this.filteredLeftPractitioners().slice(start, start + this.pageSize());
  });

  onSearchTermChange(term: string): void {
    this.searchTerm.set(term);
    this.currentPage.set(1);
  }

  onPageChange(page: number): void {
    const total = this.isLeftPractitionersTab()
      ? this.filteredLeftPractitioners().length
      : this.filteredStaff().length;
    const maxPages = Math.max(1, Math.ceil(total / this.pageSize()));
    if (page >= 1 && page <= maxPages) {
      this.currentPage.set(page);
    }
  }

  async ngOnInit(): Promise<void> {
    await this.initScopeAndLoad();
  }

  private syncBranchSelectionFromWorkspace(): void {
    const branchId = this.authService.getActiveClinicBranchId(this.route.snapshot.queryParamMap.get('branchId'));
    this.selectedBranchId.set(branchId && branchId > 0 ? branchId : null);
  }

  private async initScopeAndLoad(): Promise<void> {
    this.syncBranchSelectionFromWorkspace();
    const id = await this.relationshipService.resolveCurrentClinicId();
    this.clinicId.set(id);

    if (id > 0) {
      await Promise.all([
        this.loadStaff(),
        this.loadLeftPractitioners(),
        this.loadBranches(),
        this.loadClinicRoles(id),
      ]);
      if (this.isLeftPractitionersTab()) {
        await this.fetchRemovedClinicUsers(id, this.selectedBranchId());
      }
    } else {
      this.staffList.set([]);
      this.leftPractitioners.set([]);
      this.branches.set([]);
      this.alert.toastWarning('No active clinic detected for this account.');
    }
  }

  private async loadClinicRoles(clinicId: number): Promise<void> {
    try {
      const res = await this.relationshipService.getClinicRoles(clinicId, null, false);
      if (res.isSuccess && Array.isArray(res.data)) {
        this.clinicRoles.set(
          res.data.filter(r => r.isActive !== false && (r.roleName || '').trim().toLowerCase() !== 'owner')
        );
      }
    } catch {
      this.clinicRoles.set([]);
    }
  }

  async loadStaff(manageLoading: boolean = true): Promise<void> {
    const id = this.clinicId();
    if (id <= 0) return;
debugger
    const branchId = this.selectedBranchId();
    if (manageLoading) {
      this.isLoading.set(true);
    }
    try {
      const res = await this.relationshipService.getClinicUsers(id, branchId, undefined, { skipLoader: true });
      if (this.selectedBranchId() !== branchId) {
        return;
      }
      if (res.isSuccess) {
        const users = res.data || [];
        this.staffList.set(users);
        if (users.length > 0 && users[0].clinicName) {
          this.clinicName.set(users[0].clinicName);
        }
      } else {
        this.staffList.set([]);
        this.alert.toastError(res.message || 'Failed to load clinic team & staff.');
      }
    } catch {
      if (this.selectedBranchId() === branchId) {
        this.alert.toastError('Failed to load clinic team & staff.');
      }
    } finally {
      if (manageLoading && this.selectedBranchId() === branchId) {
        this.isLoading.set(false);
      }
    }
  }

  async loadLeftPractitioners(): Promise<void> {
    const id = this.clinicId();
    if (id <= 0) return;

    try {
      const res = await this.relationshipService.getClinicPractitioners(id, 'Left');
      if (res.isSuccess) {
        this.leftPractitioners.set(res.data || []);
      } else {
        this.leftPractitioners.set([]);
      }
    } catch {
      this.leftPractitioners.set([]);
    }
  }

  async loadBranches(): Promise<void> {
    const id = this.clinicId();
    if (id <= 0) return;

    try {
      const res = await this.relationshipService.getClinicBranches(id);
      if (res.isSuccess && res.data) {
        this.branches.set(res.data.filter(b => b.isActive));
      }
    } catch {
      // Branch list is optional filter metadata
    }
  }

  private async fetchRemovedClinicUsers(clinicId: number, branchId: number | null): Promise<void> {
    const res = await this.relationshipService.getClinicUsers(clinicId, branchId, 'Removed', { skipLoader: true });
    if (this.activeRoleFilter() !== LEFT_PRACTITIONERS_FILTER || this.selectedBranchId() !== branchId) {
      return;
    }
    if (res.isSuccess && Array.isArray(res.data)) {
      const mapped: ClinicPractitionerDto[] = res.data.map((u: any) => ({
        id: Number(u.id ?? 0),
        clinicId: Number(u.clinicId ?? clinicId),
        clinicName: u.clinicName ?? null,
        clinicBranchId: u.clinicBranchId ?? null,
        branchName: u.branchName ?? null,
        practitionerId: Number(u.practitionerId ?? 0),
        userId: u.userId ?? null,
        practitionerName: u.practitionerName ?? u.userName ?? null,
        userEmail: u.userEmail ?? null,
        userPhone: u.userPhone ?? null,
        profileImageUrl: u.profileImageUrl ?? null,
        profileImage: u.profileImage ?? null,
        specialization: u.specialization ?? null,
        experienceYears: u.experienceYears ?? null,
        consultationFee: u.consultationFee ?? null,
        avgRating: u.avgRating ?? null,
        status: u.status ?? 'Removed',
        requestedAt: u.requestedAt ?? u.createdAt ?? '',
        approvedAt: u.approvedAt ?? null,
        rejectedAt: u.rejectedAt ?? null,
        leftAt: u.leftAt ?? u.updatedAt ?? null,
      }));
      this.leftPractitioners.set(mapped);
    }
  }

  async setRoleFilter(role: string): Promise<void> {
    this.activeRoleFilter.set(role);
    this.currentPage.set(1);
    if (role !== LEFT_PRACTITIONERS_FILTER) {
      return;
    }

    const id = this.clinicId();
    if (id <= 0) return;

    const branchId = this.selectedBranchId();
    this.isLoading.set(true);
    try {
      await this.fetchRemovedClinicUsers(id, branchId);
    } catch {
      // Keep existing list on error
    } finally {
      if (this.selectedBranchId() === branchId && this.activeRoleFilter() === LEFT_PRACTITIONERS_FILTER) {
        this.isLoading.set(false);
      }
    }
  }

  async onBranchFilterChange(value: string | number | null): Promise<void> {
    const parsed = value ? Number(value) : null;
    const nextBranchId = parsed && parsed > 0 ? parsed : null;
    if (this.selectedBranchId() === nextBranchId) {
      return;
    }
    this.selectedBranchId.set(nextBranchId);
    this.currentPage.set(1);

    const id = this.clinicId();
    if (id <= 0) return;

    if (!this.isLeftPractitionersTab()) {
      await this.loadStaff();
      return;
    }

    this.isLoading.set(true);
    try {
      await Promise.all([
        this.loadStaff(false),
        this.fetchRemovedClinicUsers(id, nextBranchId),
      ]);
    } catch {
      // Keep existing list on error
    } finally {
      if (this.selectedBranchId() === nextBranchId) {
        this.isLoading.set(false);
      }
    }
  }

  editMember(member: ClinicUserDto): void {
    this.router.navigate(['/clinic-dashboard/staff/edit', member.id], {
      state: { staff: member }
    });
  }

  async removeMember(member: ClinicUserDto): Promise<void> {
    if (!this.canDeleteStaff()) {
      this.alert.toastError('You do not have permission to remove staff members.');
      return;
    }
    const displayName = member.userName || member.userPhone || 'this staff member';
    const confirm = await this.alert.confirmDelete(
      'Remove Staff Member?',
      `This will deactivate ${displayName}'s access (${member.role}) from the clinic.`
    );
    if (!confirm?.isConfirmed) {
      return;
    }

    this.removingId.set(member.id);
    try {
      const payload = new RemoveClinicUserViewModel({
        clinicUserId: member.id,
        clinicBranchId: null
      });
      const res = await this.relationshipService.removeClinicUser(payload);
      if (res.isSuccess) {
        this.staffList.update(list => list.filter(u => u.id !== member.id));
        const isPracRole =
          Boolean(member.isPractitioner) ||
          member.role === ClinicUserRoles.Doctor ||
          (member.role || '').trim().toLowerCase() === 'practitioner' ||
          this.clinicRoles().some(r =>
            Boolean(r.isPractitioner) &&
            (r.roleName || '').trim().toLowerCase() === (member.role || '').trim().toLowerCase()
          );
        if (isPracRole) {
          await this.loadLeftPractitioners();
        }
        this.alert.toastSuccess(`${displayName} removed from clinic team.`);
      } else {
        this.alert.toastError(res.message || 'Failed to remove staff member.');
      }
    } catch {
      this.alert.toastError('Failed to remove staff member.');
    } finally {
      this.removingId.set(null);
    }
  }

  async rejoinPractitioner(prac: ClinicPractitionerDto): Promise<void> {
    if (!this.canAddStaff()) {
      this.alert.toastError('You do not have permission to add or reactivate staff.');
      return;
    }
    const displayName = prac.practitionerName || prac.userEmail || prac.userPhone || 'this practitioner';
    const confirm = await this.alert.confirm(
      'Rejoin Clinic Team?',
      `Reactivate ${displayName} as an active Practitioner in your clinic${prac.branchName ? ` (${prac.branchName})` : ''}?`,
      'Yes, Reactivate',
      'Cancel'
    );
    if (!confirm?.isConfirmed) {
      return;
    }

    this.rejoiningId.set(prac.practitionerId);
    try {
      const activeRoles = this.clinicRoles();
      const practitionerRole =
        activeRoles.find(r => Boolean(r.isPractitioner)) ??
        activeRoles.find(r => {
          const lower = (r.roleName || '').trim().toLowerCase();
          return lower === 'doctor' || lower === 'practitioner';
        });

      const payload = new AddClinicUserViewModel({
        clinicId: this.clinicId(),
        clinicBranchId: prac.clinicBranchId ?? null,
        clinicRoleId: practitionerRole?.id ?? null,
        userId: prac.userId ?? 0,
        practitionerId: prac.practitionerId,
        fullName: prac.practitionerName || '',
        email: prac.userEmail || '',
        mobile: prac.userPhone || '',
        role: practitionerRole?.roleName || ClinicUserRoles.Doctor,
        profileImageUrl: prac.profileImageUrl || prac.profileImage || null
      });
      const res = await this.relationshipService.addClinicUser(payload);
      if (res.isSuccess) {
        this.alert.toastSuccess(`${displayName} is now active in your clinic again.`);
        await Promise.all([this.loadStaff(), this.loadLeftPractitioners()]);
      } else {
        this.alert.toastError(res.message || 'Failed to reactivate practitioner.');
      }
    } catch {
      this.alert.toastError('Failed to reactivate practitioner.');
    } finally {
      this.rejoiningId.set(null);
    }
  }

  getAvatarUrl(key: string, profileImageUrl?: string | null, profileImage?: string | null): string | null {
    if (this.failedAvatarKeys().has(key)) return null;
    const url = (profileImageUrl || profileImage || '').trim();
    return url || null;
  }

  onAvatarError(key: string): void {
    this.failedAvatarKeys.update(prev => {
      const next = new Set(prev);
      next.add(key);
      return next;
    });
  }

  getInitials(name?: string | null): string {
    const clean = (name || '').trim();
    if (!clean) return 'ST';
    const parts = clean.split(/\s+/);
    return parts.length >= 2
      ? (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
      : clean.slice(0, 2).toUpperCase();
  }

  getRoleBadgeClass(role?: string | null): string {
    const lower = (role || '').trim().toLowerCase();
    const matched = this.clinicRoles().find(r => (r.roleName || '').trim().toLowerCase() === lower);
    if (matched?.isPractitioner || lower === 'practitioner' || lower === 'doctor') {
      return 'role-badge-practitioner';
    }
    switch (lower) {
      case 'manager':
        return 'role-badge-manager';
      case 'receptionist':
        return 'role-badge-receptionist';
      default:
        return 'role-badge-staff';
    }
  }
}
