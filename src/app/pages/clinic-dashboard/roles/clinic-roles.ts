import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { ClinicRelationshipService } from '../../../services/clinic-relationship.service';
import { ClinicPermissionService } from '../../../services/clinic-permission.service';
import { SweetAlertService } from '../../../services/sweet-alert.service';
import {
  ClinicRoleDto,
  ClinicRolePermissionItem,
  ClinicSidebarMenuDto,
  SaveClinicRoleViewModel,
} from '../../../models/clinic.model';
import { SkeletonLoaderComponent } from '../../../shared/components/skeleton-loader/skeleton-loader.component';
import { PaginationComponent } from '../../../shared/components/pagination/pagination.component';

@Component({
  selector: 'app-clinic-roles',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, SkeletonLoaderComponent, PaginationComponent],
  templateUrl: './clinic-roles.html',
  styleUrl: './clinic-roles.css',
})
export class ClinicRoles implements OnInit {
  private readonly relationshipService = inject(ClinicRelationshipService);
  private readonly permissionService = inject(ClinicPermissionService);
  private readonly alert = inject(SweetAlertService);

  readonly canAddRole = computed(() => this.permissionService.canAdd('roles'));
  readonly canEditRole = computed(() => this.permissionService.canEdit('roles'));
  readonly canViewStaff = computed(() => this.permissionService.canView('staff'));

  readonly clinicId = signal<number>(0);
  readonly roles = signal<ClinicRoleDto[]>([]);
  readonly availableMenus = signal<ClinicSidebarMenuDto[]>([]);

  readonly isLoading = signal<boolean>(false);
  readonly isMenusLoading = signal<boolean>(false);
  readonly isSaving = signal<boolean>(false);
  readonly togglingId = signal<number | null>(null);

  readonly searchTerm = signal<string>('');
  readonly activeStatusFilter = signal<'all' | 'active' | 'inactive'>('all');
  readonly currentPage = signal<number>(1);
  readonly pageSize = signal<number>(10);

  // Create / Update form state
  readonly isEditorOpen = signal<boolean>(false);
  readonly editingRoleId = signal<number>(0);
  readonly roleName = signal<string>('');
  readonly roleIsPractitioner = signal<boolean>(false);
  readonly roleIsActive = signal<boolean>(true);
  readonly permissionMap = signal<Record<number, ClinicRolePermissionItem>>({});
  readonly menuSearchTerm = signal<string>('');

  readonly isEditMode = computed(() => this.editingRoleId() > 0);
  readonly totalCount = computed(() => this.roles().length);
  readonly activeCount = computed(() => this.roles().filter((r) => r.isActive).length);
  readonly inactiveCount = computed(() => this.roles().filter((r) => !r.isActive).length);

  readonly selectedMenuCount = computed(() =>
    Object.values(this.permissionMap()).filter((p) => p.canView).length,
  );

  readonly filteredRoles = computed(() => {
    let list = this.roles();
    const status = this.activeStatusFilter();
    const term = this.searchTerm().trim().toLowerCase();

    if (status === 'active') {
      list = list.filter((r) => r.isActive);
    } else if (status === 'inactive') {
      list = list.filter((r) => !r.isActive);
    }

    if (term) {
      list = list.filter(
        (r) =>
          r.roleName.toLowerCase().includes(term) ||
          (r.menus ?? []).some((m) => (m.menuName || '').toLowerCase().includes(term)),
      );
    }

    return list;
  });

  readonly paginatedRoles = computed(() => {
    const start = (this.currentPage() - 1) * this.pageSize();
    return this.filteredRoles().slice(start, start + this.pageSize());
  });

  onSearchTermChange(term: string): void {
    this.searchTerm.set(term);
    this.currentPage.set(1);
  }

  setStatusFilter(status: 'all' | 'active' | 'inactive'): void {
    this.activeStatusFilter.set(status);
    this.currentPage.set(1);
  }

  onPageChange(page: number): void {
    const maxPages = Math.max(1, Math.ceil(this.filteredRoles().length / this.pageSize()));
    if (page >= 1 && page <= maxPages) {
      this.currentPage.set(page);
    }
  }

  readonly filteredMenus = computed(() => {
    const term = this.menuSearchTerm().trim().toLowerCase();
    const list = this.availableMenus();
    if (!term) {
      return list;
    }
    return list.filter(
      (m) =>
        (m.menuName || '').toLowerCase().includes(term) ||
        (m.routing || '').toLowerCase().includes(term),
    );
  });

  async ngOnInit(): Promise<void> {
    const resolvedClinicId = await this.relationshipService.resolveCurrentClinicId();
    this.clinicId.set(resolvedClinicId);

    if (resolvedClinicId <= 0) {
      this.alert.toastWarning('No active clinic detected for this account.');
      return;
    }

    await Promise.all([
      this.loadRoles(resolvedClinicId),
      this.loadAvailableMenus(resolvedClinicId),
    ]);
  }

  async loadRoles(clinicId = this.clinicId()): Promise<void> {
    if (clinicId <= 0) return;

    this.isLoading.set(true);
    try {
      const res = await this.relationshipService.getClinicRoles(clinicId, null, true, { skipLoader: true });
      if (res.isSuccess) {
        this.roles.set(res.data ?? []);
      } else {
        this.roles.set([]);
        this.alert.toastError(res.message || 'Failed to load clinic roles.');
      }
    } catch {
      this.roles.set([]);
      this.alert.toastError('Failed to load clinic roles.');
    } finally {
      this.isLoading.set(false);
    }
  }

  async loadAvailableMenus(clinicId = this.clinicId()): Promise<void> {
    if (clinicId <= 0) return;

    this.isMenusLoading.set(true);
    try {
      const res = await this.relationshipService.getClinicUserSidebar(
        clinicId,
        null,
        'Sidebar',
      );
      const rawMenus = res.isSuccess ? (res.data ?? []) : [];
      this.availableMenus.set(this.normalizeAssignableMenus(rawMenus));
    } catch {
      this.availableMenus.set([]);
    } finally {
      this.isMenusLoading.set(false);
    }
  }

  private normalizeAssignableMenus(menus: ClinicSidebarMenuDto[]): ClinicSidebarMenuDto[] {
    const unique = new Map<number, ClinicSidebarMenuDto>();
    for (const menu of menus) {
      if (!menu?.menuId || unique.has(menu.menuId)) continue;
      if ((menu.type || '').toLowerCase() === 'profile') continue;
      unique.set(menu.menuId, menu);
    }
    return Array.from(unique.values()).sort(
      (a, b) => (a.parentMenuId ?? 0) - (b.parentMenuId ?? 0) || a.menuId - b.menuId,
    );
  }

  private buildRolePermissionsMap(role: ClinicRoleDto): Record<number, ClinicRolePermissionItem> {
    const next: Record<number, ClinicRolePermissionItem> = {};
    for (const perm of role.permissions ?? []) {
      if (perm.menuId > 0 && (perm.canView || perm.canAdd || perm.canEdit || perm.canDelete)) {
        next[perm.menuId] = {
          menuId: perm.menuId,
          canView: Boolean(perm.canView || perm.canAdd || perm.canEdit || perm.canDelete),
          canAdd: Boolean(perm.canAdd),
          canEdit: Boolean(perm.canEdit),
          canDelete: Boolean(perm.canDelete),
        };
      }
    }
    for (const m of role.menus ?? []) {
      if (!m.menuId || m.menuId <= 0) continue;
      const canAdd = Boolean(m.canAdd);
      const canEdit = Boolean(m.canEdit);
      const canDelete = Boolean(m.canDelete);
      const canView = m.canView !== undefined ? Boolean(m.canView) : true;
      if (canView || canAdd || canEdit || canDelete) {
        next[m.menuId] = {
          menuId: m.menuId,
          canView: canView || canAdd || canEdit || canDelete,
          canAdd,
          canEdit,
          canDelete,
        };
      }
    }
    for (const id of role.menuIds ?? []) {
      if (id > 0 && !next[id]) {
        next[id] = { menuId: id, canView: true, canAdd: false, canEdit: false, canDelete: false };
      }
    }
    return next;
  }

  openCreateForm(): void {
    this.editingRoleId.set(0);
    this.roleName.set('');
    this.roleIsPractitioner.set(false);
    this.roleIsActive.set(true);
    this.permissionMap.set({});
    this.menuSearchTerm.set('');
    this.isEditorOpen.set(true);
  }

  openEditForm(role: ClinicRoleDto): void {
    this.editingRoleId.set(role.id);
    this.roleName.set(role.roleName);
    this.roleIsPractitioner.set(Boolean(role.isPractitioner));
    this.roleIsActive.set(role.isActive);
    this.permissionMap.set(this.buildRolePermissionsMap(role));
    this.menuSearchTerm.set('');
    this.isEditorOpen.set(true);
  }

  closeForm(): void {
    this.isEditorOpen.set(false);
    this.editingRoleId.set(0);
    this.roleName.set('');
    this.roleIsPractitioner.set(false);
    this.roleIsActive.set(true);
    this.permissionMap.set({});
    this.menuSearchTerm.set('');
  }

  getMenuPermission(menuId: number): ClinicRolePermissionItem {
    return (
      this.permissionMap()[menuId] ?? {
        menuId,
        canView: false,
        canAdd: false,
        canEdit: false,
        canDelete: false,
      }
    );
  }

  hasAllCrudForMenu(menuId: number): boolean {
    const p = this.getMenuPermission(menuId);
    return p.canView && p.canAdd && p.canEdit && p.canDelete;
  }

  setMenuPermissionFlag(
    menuId: number,
    flag: 'canView' | 'canAdd' | 'canEdit' | 'canDelete',
    checked: boolean,
  ): void {
    this.permissionMap.update((prev) => {
      const next = { ...prev };
      if (flag === 'canView' && !checked) {
        delete next[menuId];
        return next;
      }
      const existing = next[menuId] ?? {
        menuId,
        canView: false,
        canAdd: false,
        canEdit: false,
        canDelete: false,
      };
      const updated: ClinicRolePermissionItem = {
        ...existing,
        [flag]: checked,
        canView: flag === 'canView' ? checked : existing.canView || checked,
      };
      if (!updated.canView && !updated.canAdd && !updated.canEdit && !updated.canDelete) {
        delete next[menuId];
      } else {
        next[menuId] = updated;
      }
      return next;
    });
  }

  toggleAllCrudForMenu(menuId: number, enable: boolean): void {
    this.permissionMap.update((prev) => {
      const next = { ...prev };
      if (!enable) {
        delete next[menuId];
      } else {
        next[menuId] = {
          menuId,
          canView: true,
          canAdd: true,
          canEdit: true,
          canDelete: true,
        };
      }
      return next;
    });
  }

  selectAllMenus(): void {
    this.permissionMap.update((prev) => {
      const next = { ...prev };
      for (const m of this.filteredMenus()) {
        next[m.menuId] = {
          menuId: m.menuId,
          canView: true,
          canAdd: true,
          canEdit: true,
          canDelete: true,
        };
      }
      return next;
    });
  }

  selectViewOnlyMenus(): void {
    this.permissionMap.update((prev) => {
      const next = { ...prev };
      for (const m of this.filteredMenus()) {
        const cur = next[m.menuId];
        next[m.menuId] = cur
          ? { ...cur, canView: true }
          : { menuId: m.menuId, canView: true, canAdd: false, canEdit: false, canDelete: false };
      }
      return next;
    });
  }

  clearAllMenus(): void {
    if (!this.menuSearchTerm().trim()) {
      this.permissionMap.set({});
      return;
    }
    const visibleSet = new Set(this.filteredMenus().map((m) => m.menuId));
    this.permissionMap.update((prev) => {
      const next: Record<number, ClinicRolePermissionItem> = {};
      for (const [idStr, perm] of Object.entries(prev)) {
        const id = Number(idStr);
        if (!visibleSet.has(id)) {
          next[id] = perm;
        }
      }
      return next;
    });
  }

  getPermissionBadges(menu: ClinicSidebarMenuDto): string {
    const flags: string[] = [];
    if (menu.canView !== false) flags.push('V');
    if (menu.canAdd) flags.push('A');
    if (menu.canEdit) flags.push('E');
    if (menu.canDelete) flags.push('D');
    return flags.join(' · ');
  }

  async saveRole(): Promise<void> {
    const allowed = this.isEditMode() ? this.canEditRole() : this.canAddRole();
    if (!allowed) {
      this.alert.toastError('You do not have permission to save clinic roles.');
      return;
    }
    const clinicId = this.clinicId();
    if (clinicId <= 0) {
      this.alert.toastWarning('No active clinic detected for this account.');
      return;
    }

    const trimmedName = this.roleName().trim();
    if (!trimmedName) {
      this.alert.toastError('Role name is required.');
      return;
    }
    if (trimmedName.length > 100) {
      this.alert.toastError('Role name cannot exceed 100 characters.');
      return;
    }
    if (trimmedName.toLowerCase() === 'owner') {
      this.alert.toastError('Owner role has full clinic access and cannot be customized.');
      return;
    }

    const permissions = Object.values(this.permissionMap()).filter((p) => p.canView);
    const payload: SaveClinicRoleViewModel = {
      id: this.editingRoleId(),
      clinicId,
      roleName: trimmedName,
      isPractitioner: this.roleIsPractitioner(),
      isActive: this.roleIsActive(),
      permissions,
    };

    this.isSaving.set(true);
    try {
      const res = await this.relationshipService.saveClinicRole(payload);
      if (!res.isSuccess) {
        this.alert.toastError(res.message || 'Failed to save clinic role.');
        return;
      }

      this.alert.toastSuccess(
        this.isEditMode()
          ? 'Clinic role and permissions updated successfully.'
          : 'Clinic role created successfully.',
      );
      this.closeForm();
      await this.loadRoles(clinicId);
    } catch {
      this.alert.toastError('An error occurred while saving the clinic role.');
    } finally {
      this.isSaving.set(false);
    }
  }

  async toggleRoleStatus(role: ClinicRoleDto): Promise<void> {
    if (!this.canEditRole()) {
      this.alert.toastError('You do not have permission to update clinic roles.');
      return;
    }
    const nextActive = !role.isActive;
    if (!nextActive) {
      const confirm = await this.alert.confirm(
        'Deactivate Role?',
        `Deactivating "${role.roleName}" will suspend sidebar access for users assigned to it.`,
        'Yes, Deactivate',
        'Cancel',
      );
      if (!confirm?.isConfirmed) {
        return;
      }
    }

    this.togglingId.set(role.id);
    try {
      const permissions = Object.values(this.buildRolePermissionsMap(role)).filter((p) => p.canView);
      const res = await this.relationshipService.saveClinicRole({
        id: role.id,
        clinicId: role.clinicId || this.clinicId(),
        roleName: role.roleName,
        isPractitioner: Boolean(role.isPractitioner),
        isActive: nextActive,
        permissions,
      });

      if (!res.isSuccess) {
        this.alert.toastError(res.message || 'Failed to update role status.');
        return;
      }

      this.alert.toastSuccess(
        nextActive ? `"${role.roleName}" activated.` : `"${role.roleName}" deactivated.`,
      );
      await this.loadRoles(this.clinicId());
    } catch {
      this.alert.toastError('Failed to update role status.');
    } finally {
      this.togglingId.set(null);
    }
  }
}
