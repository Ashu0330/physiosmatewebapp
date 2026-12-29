import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { ClinicRelationshipService } from '../../../services/clinic-relationship.service';
import { Authservice } from '../../../services/authservice';
import { ClinicPermissionService } from '../../../services/clinic-permission.service';
import { SweetAlertService } from '../../../services/sweet-alert.service';
import { ClinicBranchDto } from '../../../models/clinic.model';
import { SkeletonLoaderComponent } from '../../../shared/components/skeleton-loader/skeleton-loader.component';
import { PaginationComponent } from '../../../shared/components/pagination/pagination.component';

@Component({
  selector: 'app-clinic-branches',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, SkeletonLoaderComponent, PaginationComponent],
  templateUrl: './clinic-branches.html',
  styleUrl: './clinic-branches.css'
})
export class ClinicBranches implements OnInit {
  private relationshipService = inject(ClinicRelationshipService);
  private authService = inject(Authservice);
  private permissionService = inject(ClinicPermissionService);
  private alert = inject(SweetAlertService);
  private router = inject(Router);

  clinicId = signal<number>(0);
  clinicName = signal<string>('');
  branches = signal<ClinicBranchDto[]>([]);
  isLoading = signal<boolean>(false);
  searchTerm = signal<string>('');
  activeStatusFilter = signal<'all' | 'active' | 'inactive'>('all');
  readonly currentPage = signal<number>(1);
  readonly pageSize = signal<number>(10);

  readonly isReceptionist = computed(() => this.authService.isReceptionistWorkspace());
  readonly canAddBranch = computed(() => this.permissionService.canAdd('branches'));
  readonly canEditBranch = computed(() => this.permissionService.canEdit('branches'));

  totalCount = computed(() => this.branches().length);
  activeCount = computed(() => this.branches().filter(b => b.isActive).length);
  inactiveCount = computed(() => this.branches().filter(b => !b.isActive).length);

  filteredBranches = computed(() => {
    let list = this.branches();
    const filter = this.activeStatusFilter();
    const term = this.searchTerm().trim().toLowerCase();

    if (filter === 'active') {
      list = list.filter(b => b.isActive);
    } else if (filter === 'inactive') {
      list = list.filter(b => !b.isActive);
    }

    if (term) {
      list = list.filter(b =>
        (b.branchName && b.branchName.toLowerCase().includes(term)) ||
        (b.city && b.city.toLowerCase().includes(term)) ||
        (b.phone && b.phone.toLowerCase().includes(term)) ||
        (b.branchCode && b.branchCode.toLowerCase().includes(term)) ||
        (b.address && b.address.toLowerCase().includes(term))
      );
    }

    return list;
  });

  readonly paginatedBranches = computed(() => {
    const start = (this.currentPage() - 1) * this.pageSize();
    return this.filteredBranches().slice(start, start + this.pageSize());
  });

  onSearchTermChange(term: string): void {
    this.searchTerm.set(term);
    this.currentPage.set(1);
  }

  onPageChange(page: number): void {
    const maxPages = Math.max(1, Math.ceil(this.filteredBranches().length / this.pageSize()));
    if (page >= 1 && page <= maxPages) {
      this.currentPage.set(page);
    }
  }

  async ngOnInit(): Promise<void> {
    await this.resolveClinicInfo();
    if (this.clinicId() > 0) {
      await this.loadBranches();
    } else {
      this.alert.toastWarning('No active clinic detected for this account.');
    }
  }

  private async resolveClinicInfo(): Promise<void> {
    const ws = this.authService.activeWorkspace();
    if (ws) {
      if (ws.workspaceType !== 'Clinic') {
        this.clinicId.set(0);
        return;
      }
      if (ws.clinicId && Number(ws.clinicId) > 0) {
        this.clinicId.set(Number(ws.clinicId));
        this.clinicName.set(ws.clinicName || '');
        return;
      }
    }

    // 1. Direct from authService or user object (must be > 0)
    const directClinicId = Number(this.authService.getClinicId() || 0);
    if (directClinicId > 0) {
      this.clinicId.set(directClinicId);
      return;
    }

    const user = this.authService.getCurrentUser();
    const userClinicId = Number(user?.clinicId || user?.ClinicId || 0);
    if (userClinicId > 0) {
      this.clinicId.set(userClinicId);
      return;
    }

    const professionalId = Number(this.authService.getCurrentProfessionalId() || 0);
    if (this.authService.getRoleId() === 3 && professionalId > 0) {
      this.clinicId.set(professionalId);
      return;
    }

    // 2. Fallback: Try workspace resolution from backend
    try {
      const res = await this.relationshipService.resolveWorkspaces();
      if (res.isSuccess && res.data?.workspaces?.length) {
        this.authService.buildProfileOptions(res.data, user);
        const clinicWs = res.data.workspaces.find(w => w.workspaceType === 'Clinic' && w.clinicId && Number(w.clinicId) > 0);
        if (clinicWs?.clinicId) {
          const resolvedId = Number(clinicWs.clinicId);
          this.clinicId.set(resolvedId);
          this.clinicName.set(clinicWs.clinicName || '');
          this.authService.setClinicId(resolvedId);
          return;
        }
      }
    } catch (e) {
      console.warn('Workspace resolution error:', e);
    }
  }

  async loadBranches(): Promise<void> {
    const id = this.clinicId();
    if (id <= 0) return;

    this.isLoading.set(true);
    try {
      const res = await this.relationshipService.getClinicBranches(id, { skipLoader: true });
      if (res.isSuccess) {
        let branchList = res.data || [];
        if (this.isReceptionist()) {
          const hasClinicWide = this.authService.hasClinicWideReceptionistAccess();
          const assignedBranchIds = this.authService.getAssignedBranchIdsForActiveClinic();
          branchList = branchList.filter((b) =>
            b.isActive && (hasClinicWide || assignedBranchIds.includes(b.id))
          );
        }
        this.branches.set(branchList);
        if (branchList.length && branchList[0].clinicName) {
          this.clinicName.set(branchList[0].clinicName);
        }
      } else {
        this.alert.toastError(res.message || 'Failed to load clinic branches.');
        this.branches.set([]);
      }
    } catch {
      this.alert.toastError('Failed to load clinic branches.');
    } finally {
      this.isLoading.set(false);
    }
  }

  setFilter(filter: 'all' | 'active' | 'inactive'): void {
    this.activeStatusFilter.set(filter);
    this.currentPage.set(1);
  }

  async toggleStatus(branch: ClinicBranchDto, event: Event): Promise<void> {
    event.stopPropagation();
    if (!this.canEditBranch()) return;
    const newStatus = !branch.isActive;

    // Optimistically update signal
    this.branches.update(list =>
      list.map(b => b.id === branch.id ? { ...b, isActive: newStatus } : b)
    );

    try {
      const res = await this.relationshipService.setBranchStatus(branch.id, newStatus);
      if (res.isSuccess) {
        this.alert.toastSuccess(`Branch ${newStatus ? 'activated' : 'deactivated'} successfully.`);
      } else {
        // Rollback
        this.branches.update(list =>
          list.map(b => b.id === branch.id ? { ...b, isActive: !newStatus } : b)
        );
        this.alert.toastError(res.message || 'Failed to update branch status.');
      }
    } catch {
      this.branches.update(list =>
        list.map(b => b.id === branch.id ? { ...b, isActive: !newStatus } : b)
      );
      this.alert.toastError('Failed to update branch status.');
    }
  }

  editBranch(branchId: number): void {
    if (!this.canEditBranch()) return;
    this.router.navigate(['/clinic-dashboard/branches/edit', branchId]);
  }

  viewDashboard(branch: ClinicBranchDto): void {
    const dashboardPath = this.authService.getRoleId() === 3
      ? '/clinic-dashboard/dashboard'
      : '/doctor-dashboard/dashboard';
    this.router.navigate([dashboardPath], {
      queryParams: { branchId: branch.id }
    });
  }

  getFormattedAddress(branch: ClinicBranchDto): string {
    const parts = [branch.address, branch.city, branch.stateName].filter(Boolean);
    return parts.length > 0 ? parts.join(', ') : 'Address not specified';
  }
}
