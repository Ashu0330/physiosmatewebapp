import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { ClinicRelationshipService } from '../../../services/clinic-relationship.service';
import { SweetAlertService } from '../../../services/sweet-alert.service';
import {
  ClinicRoleDto,
  ClinicSidebarMenuDto,
  SaveClinicRoleViewModel,
} from '../../../models/clinic.model';

@Component({
  selector: 'app-clinic-roles',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './clinic-roles.html',
  styleUrl: './clinic-roles.css',
})
export class ClinicRoles implements OnInit {
  private readonly relationshipService = inject(ClinicRelationshipService);
  private readonly alert = inject(SweetAlertService);

  readonly clinicId = signal<number>(0);
  readonly roles = signal<ClinicRoleDto[]>([]);
  readonly availableMenus = signal<ClinicSidebarMenuDto[]>([]);

  readonly isLoading = signal<boolean>(false);
  readonly isMenusLoading = signal<boolean>(false);
  readonly isSaving = signal<boolean>(false);
  readonly togglingId = signal<number | null>(null);

  readonly searchTerm = signal<string>('');
  readonly activeStatusFilter = signal<'all' | 'active' | 'inactive'>('all');

  // Create / Update form state
  readonly isEditorOpen = signal<boolean>(false);
  readonly editingRoleId = signal<number>(0);
  readonly roleName = signal<string>('');
  readonly roleIsActive = signal<boolean>(true);
  readonly selectedMenuIds = signal<number[]>([]);
  readonly menuSearchTerm = signal<string>('');

  readonly isEditMode = computed(() => this.editingRoleId() > 0);
  readonly totalCount = computed(() => this.roles().length);
  readonly activeCount = computed(() => this.roles().filter((r) => r.isActive).length);
  readonly inactiveCount = computed(() => this.roles().filter((r) => !r.isActive).length);

  readonly selectedMenuSet = computed(() => new Set(this.selectedMenuIds()));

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
      const res = await this.relationshipService.getClinicRoles(clinicId, null, true);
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
      const res = await this.relationshipService.getClinicUserSidebar(clinicId);
      let menus = this.normalizeAssignableMenus(res.isSuccess ? (res.data ?? []) : []);

      if (menus.length === 0) {
        const sidebarRes = await this.relationshipService.getClinicUserSidebar(
          clinicId,
          null,
          'Sidebar',
        );
        const rawSidebar = sidebarRes.isSuccess ? (sidebarRes.data ?? []) : [];
        const clinicParentMenus = rawSidebar.filter((m) => m.parentMenuId === 22);
        menus = this.normalizeAssignableMenus(
          clinicParentMenus.length > 0 ? clinicParentMenus : rawSidebar,
        );
      }

      this.availableMenus.set(menus);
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

  openCreateForm(): void {
    this.editingRoleId.set(0);
    this.roleName.set('');
    this.roleIsActive.set(true);
    this.selectedMenuIds.set([]);
    this.menuSearchTerm.set('');
    this.isEditorOpen.set(true);
  }

  openEditForm(role: ClinicRoleDto): void {
    const mergedIds = Array.from(
      new Set([
        ...(role.menuIds ?? []),
        ...(role.menus ?? []).map((m) => m.menuId).filter((id) => id > 0),
      ]),
    );
    this.editingRoleId.set(role.id);
    this.roleName.set(role.roleName);
    this.roleIsActive.set(role.isActive);
    this.selectedMenuIds.set(mergedIds);
    this.menuSearchTerm.set('');
    this.isEditorOpen.set(true);
  }

  closeForm(): void {
    this.isEditorOpen.set(false);
    this.editingRoleId.set(0);
    this.roleName.set('');
    this.roleIsActive.set(true);
    this.selectedMenuIds.set([]);
    this.menuSearchTerm.set('');
  }

  isMenuSelected(menuId: number): boolean {
    return this.selectedMenuSet().has(menuId);
  }

  toggleMenu(menuId: number): void {
    this.selectedMenuIds.update((prev) =>
      prev.includes(menuId) ? prev.filter((id) => id !== menuId) : [...prev, menuId],
    );
  }

  selectAllMenus(): void {
    const visibleIds = this.filteredMenus().map((m) => m.menuId);
    this.selectedMenuIds.update((prev) => Array.from(new Set([...prev, ...visibleIds])));
  }

  clearAllMenus(): void {
    if (!this.menuSearchTerm().trim()) {
      this.selectedMenuIds.set([]);
      return;
    }
    const visibleSet = new Set(this.filteredMenus().map((m) => m.menuId));
    this.selectedMenuIds.update((prev) => prev.filter((id) => !visibleSet.has(id)));
  }

  async saveRole(): Promise<void> {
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

    const payload: SaveClinicRoleViewModel = {
      id: this.editingRoleId(),
      clinicId,
      roleName: trimmedName,
      isActive: this.roleIsActive(),
      menuIds: Array.from(new Set(this.selectedMenuIds())),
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
      const res = await this.relationshipService.saveClinicRole({
        id: role.id,
        clinicId: role.clinicId || this.clinicId(),
        roleName: role.roleName,
        isActive: nextActive,
        menuIds: role.menuIds ?? [],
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
