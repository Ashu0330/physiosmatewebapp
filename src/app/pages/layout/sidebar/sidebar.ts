import { Component, PLATFORM_ID, input, output, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd } from '@angular/router';
import { filter, map } from 'rxjs/operators';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { BaseComponent } from '../../../helper/base-component';
import { ApiEndPoints } from '../../../helper/api-endpoints';
import { MenusModel } from '../../../models/mastermodel';
import { ClinicRelationshipService } from '../../../services/clinic-relationship.service';
import { ClinicPermissionService } from '../../../services/clinic-permission.service';

@Component({
  selector: 'app-sidebar',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './sidebar.html',
  styleUrl: './sidebar.css',
})
export class Sidebar extends BaseComponent {
  readonly activeTab = signal<string>('');
  readonly tabChange = output<string>();
  readonly menulist = signal<MenusModel[]>([]);
  readonly parentMenuId = input<number | null>(null);
  readonly offcanvasOpen = input<boolean>(false);
  readonly offcanvasClose = output<void>();
  readonly sidebarActiveChange = output<boolean>();

  private platformId = inject(PLATFORM_ID);
  private relationshipService = inject(ClinicRelationshipService);
  private clinicPermissionService = inject(ClinicPermissionService);
  private previousParentMenuId: number | null = null;
  private previousMenuLoadKey = '';
  private latestMenuRequestToken = 0;
  private latestClinicWorkspaceKey = '';
  private latestClickToken = 0;
  private inFlightInitWorkspaceCheck: Promise<boolean> | null = null;
  private wasSidebarVisible = false;

  private currentUrl = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map(e => e.urlAfterRedirects)
    ),
    { initialValue: this.router.url }
  );

  readonly activeWorkspace = this.authService.activeWorkspace;

  readonly isClinicPractitionerOnly = computed<boolean>(() => {
    this.activeWorkspace();
    return this.authService.isClinicPractitionerWorkspace();
  });

  readonly isClinicWorkspaceRoute = computed<boolean>(() => {
    const ws = this.activeWorkspace();
    const url = this.cleanRoutePath(this.currentUrl());
    return ws?.workspaceType === 'Clinic' && !url.startsWith('/user-dashboard');
  });

  readonly visibleMenulist = computed<MenusModel[]>(() => {
    if (this.isClinicWorkspaceRoute()) {
      return this.clinicPermissionService.menus()
        .filter(m => m.canView !== false)
        .map(m => ({
          menuId: m.menuId,
          menuName: m.menuName || '',
          icon: m.icon || '',
          path: m.routing || '',
        }));
    }

    return this.menulist() ?? [];
  });

  readonly activeWorkspaceLabel = computed<string>(() => {
    return this.authService.formatWorkspaceLabel(this.activeWorkspace());
  });

  readonly showSoloSetupCta = computed<boolean>(() => {
    this.activeWorkspace();
    this.authService.availableWorkspaces();
    const url = this.cleanRoutePath(this.currentUrl());
    return (
      this.isClinicPractitionerOnly() &&
      this.authService.canSetupSoloProfile() &&
      !url.startsWith('/user-dashboard')
    );
  });

  readonly soloCtaLabel = computed<string>(() => {
    return this.authService.isProfileCompleted()
      ? 'Enable Solo Profile'
      : '+ Create Solo Profile';
  });

  readonly consoleTitle = computed<string>(() => {
    const url = this.cleanRoutePath(this.currentUrl());
    const parentId = this.parentMenuId() || this.getStoredParentId();
    const ws = this.activeWorkspace();
    if (ws?.workspaceType === 'Clinic' && !url.startsWith('/user-dashboard')) {
      return ws.accessLevel ? `Clinic ${ws.accessLevel}` : 'Clinic Console';
    }
    if (parentId === 2 || url.startsWith('/user-dashboard')) {
      return 'Patient Dashboard';
    }
    if (parentId === 22 || url.startsWith('/clinic-dashboard')) {
      return 'Clinic Console';
    }
    return 'Doctor Console';
  });

  private readonly sidebarHiddenPrefixes = [
    '/doctor-dashboard/consultancy-list',
    '/doctor-dashboard/appointment-list',
    '/doctor-dashboard/appointmentlist',
    '/clinic-dashboard/consultancy-list',
    '/clinic-dashboard/appointment-list',
  ];

  readonly isSidebarActive = computed<boolean>(() => {
    if (!this.authService.isLoggedIn()) {
      return false;
    }
    const url = this.cleanRoutePath(this.currentUrl());
    if (this.sidebarHiddenPrefixes.some(prefix => url === prefix || url.startsWith(`${prefix}/`))) {
      return false;
    }
    const list = this.visibleMenulist();
    if (!list || list.length === 0 || !url) {
      return false;
    }
    const matchesMenu = list.some(menu => {
      const menuPath = this.cleanRoutePath(menu.path);
      return !!menuPath && (url === menuPath || url.startsWith(menuPath + '/'));
    });
    if (matchesMenu) {
      return true;
    }
    if (this.isClinicWorkspaceRoute()) {
      return Boolean(this.clinicPermissionService.findMenuByRoute(url));
    }
    const parentId = this.parentMenuId() ?? this.getStoredParentId();
    return parentId === 22 && url.startsWith('/doctor-dashboard/') && url !== '/doctor-dashboard/settings';
  });

  constructor() {
    super();
    effect(() => {
      if (!this.authService.isLoggedIn()) {
        this.previousParentMenuId = null;
        this.previousMenuLoadKey = '';
        this.wasSidebarVisible = false;
        this.menulist.set([]);
        return;
      }
      const ws = this.activeWorkspace();
      const url = this.cleanRoutePath(this.currentUrl());

      // Clinic workspaces render strictly from ClinicUserSidebar (ClinicPermissionService),
      // while Solo & Patient workspaces keep using Master/GetSideMenu.
      if (ws?.workspaceType === 'Clinic' && !url.startsWith('/user-dashboard')) {
        return;
      }

      const targetRoleId = this.authService.getWorkspaceRoleId(ws);
      const wsKey = this.authService.getWorkspaceKey(ws);
      const parentId = this.parentMenuId();
      const effectiveId = parentId !== null && parentId !== undefined ? parentId : this.getStoredParentId();

      if (effectiveId !== null && effectiveId !== undefined) {
        if (parentId !== null && parentId !== undefined) {
          this.setStoredParentId(parentId);
        }
        const loadKey = `${effectiveId}|${targetRoleId ?? ''}|${wsKey}`;
        if (loadKey !== this.previousMenuLoadKey || (effectiveId !== this.previousParentMenuId && this.menulist().length === 0)) {
          this.previousParentMenuId = effectiveId;
          this.previousMenuLoadKey = loadKey;
          this.menulist.set([]);
          this.GetAllMenu(effectiveId, targetRoleId);
        }
      } else if (this.previousParentMenuId !== null || this.previousMenuLoadKey) {
        this.previousParentMenuId = null;
        this.previousMenuLoadKey = '';
        this.menulist.set([]);
      }
    });

    effect(() => {
      const loggedIn = this.authService.isLoggedIn();
      const ws = this.activeWorkspace();
      const url = this.cleanRoutePath(this.currentUrl());

      if (
        !loggedIn ||
        !isPlatformBrowser(this.platformId) ||
        url.startsWith('/user-dashboard') ||
        ws?.workspaceType !== 'Clinic' ||
        !ws.clinicId ||
        Number(ws.clinicId) <= 0
      ) {
        this.latestClinicWorkspaceKey = '';
        return;
      }

      const key = `${this.authService.getWorkspaceKey(ws)}|${ws.clinicId}|${ws.branchId ?? ''}`;
      if (key !== this.latestClinicWorkspaceKey) {
        this.latestClinicWorkspaceKey = key;
        void this.clinicPermissionService.loadSidebarPermissions(
          Number(ws.clinicId),
          ws.branchId && Number(ws.branchId) > 0 ? Number(ws.branchId) : null
        );
      }
    });

    effect(() => {
      const isVisible = this.isSidebarActive();
      queueMicrotask(() => this.sidebarActiveChange.emit(isVisible));
      if (isVisible && !this.wasSidebarVisible && isPlatformBrowser(this.platformId)) {
        this.wasSidebarVisible = true;
        void this.verifyActiveWorkspace(false);
      } else if (!isVisible) {
        this.wasSidebarVisible = false;
      }
    });
  }

  private verifyActiveWorkspace(forceFresh = true): Promise<boolean> {
    if (!isPlatformBrowser(this.platformId) || !this.authService.isLoggedIn()) {
      return Promise.resolve(true);
    }

    if (!forceFresh && this.inFlightInitWorkspaceCheck) {
      return this.inFlightInitWorkspaceCheck;
    }

    const request = this.runWorkspaceCheck();
    if (!forceFresh) {
      this.inFlightInitWorkspaceCheck = request;
      request.finally(() => {
        if (this.inFlightInitWorkspaceCheck === request) {
          this.inFlightInitWorkspaceCheck = null;
        }
      });
    }
    return request;
  }

  private async runWorkspaceCheck(): Promise<boolean> {
    try {
      const res = await this.relationshipService.resolveWorkspaces();
      if (!res?.isSuccess || !res.data) {
        return true;
      }

      const currentActive = this.authService.activeWorkspace();
      const options = this.authService.buildProfileOptions(res.data, this.currentUser);

      if (currentActive?.workspaceType === 'Clinic') {
        const matched = options.find(opt =>
          this.authService.isSameWorkspace(opt, currentActive)
        );
        if (matched) {
          this.authService.setActiveWorkspace(matched, this.currentUser);
          return true;
        }

        const nextWorkspace = options.find(opt => opt.isPrimary) ?? options[0] ?? null;
        this.authService.setActiveWorkspace(nextWorkspace, this.currentUser);
        this.alert.error(
          'Removed by owner',
          'Your access to this clinic or branch has been removed by the owner.'
        );
        const nextRoute = nextWorkspace
          ? this.authService.getWorkspaceNavigationRoute(nextWorkspace, this.authService.getRoleId())
          : '/';
        await this.router.navigateByUrl(nextRoute);
        return false;
      }

      if (currentActive) {
        const matched = options.find(opt =>
          this.authService.isSameWorkspace(opt, currentActive)
        );
        if (matched) {
          this.authService.setActiveWorkspace(matched, this.currentUser);
        }
      }
      return true;
    } catch {
      return true;
    }
  }

  private getStoredParentId(): number | null {
    if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
      const stored = localStorage.getItem('parentId');
      return stored ? Number(stored) : null;
    }
    return null;
  }

  private setStoredParentId(id: number): void {
    if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
      localStorage.setItem('parentId', String(id));
    }
  }

  async GetAllMenu(parentId?: number | null, roleIdOverride?: number | null): Promise<void> {
    const id = parentId !== undefined ? parentId : this.parentMenuId();
    if (id === null || id === undefined) {
      this.menulist.set([]);
      return;
    }
    const targetRoleId = roleIdOverride ?? this.authService.getWorkspaceRoleId();
    const roleParam = targetRoleId && targetRoleId > 0 ? `&roleId=${targetRoleId}` : '';
    const token = ++this.latestMenuRequestToken;
    const res = await this.apiService.Get<MenusModel[]>(
      `${ApiEndPoints.GetAllMenu}?Type=Sidebar&parentMenuId=${id}${roleParam}`
    );
    if (token !== this.latestMenuRequestToken) {
      return;
    }

    this.menulist.set(res.isSuccess ? (res.data ?? []) : []);
  }

  async selectTab(itemOrTab: MenusModel | string): Promise<void> {
    const clickToken = ++this.latestClickToken;
    const canProceed = await this.verifyActiveWorkspace(true);
    if (!canProceed || clickToken !== this.latestClickToken) {
      this.closeOffcanvas();
      return;
    }
    if (typeof itemOrTab === 'string') {
      this.activeTab.set(itemOrTab);
      this.tabChange.emit(itemOrTab);
      this.closeOffcanvas();
      return;
    }
    const targetPath = this.normalizeRoutePath(itemOrTab.path);
    const tab = targetPath || itemOrTab.menuName || '';
    this.activeTab.set(tab);
    this.tabChange.emit(tab);
    this.closeOffcanvas();
    if (targetPath) {
      this.router.navigateByUrl(targetPath);
    }
  }

  isTabActive(item: MenusModel): boolean {
    const url = this.cleanRoutePath(this.currentUrl());
    const itemPath = this.cleanRoutePath(item.path);
    if (!itemPath) {
      return this.activeTab() === item.menuName;
    }
    if (url === itemPath) {
      return true;
    }
    if (url && url.startsWith(itemPath + '/')) {
      const hasMoreSpecificMatch = this.visibleMenulist().some(other => {
        const otherPath = this.cleanRoutePath(other.path);
        return (
          otherPath.length > itemPath.length &&
          (url === otherPath || url.startsWith(otherPath + '/'))
        );
      });
      return !hasMoreSpecificMatch;
    }
    return false;
  }

  closeOffcanvas(): void {
    if (this.offcanvasOpen()) {
      this.offcanvasClose.emit();
    }
  }

  async openOrEnableSoloProfile(): Promise<void> {
    this.closeOffcanvas();
    const user = this.authService.getCurrentUser();
    if (this.authService.isProfileCompleted()) {
      const soloWs = await this.relationshipService.activateExistingSoloWorkspace(user);
      if (soloWs) {
        this.alert.toastSuccess('Switched to Solo Practitioner profile!');
        this.router.navigate(['/doctor-dashboard/dashboard']);
        return;
      }
    }
    this.relationshipService.prepareSoloProfileSetup(user);
    this.router.navigate(['/complete-solo-profile']);
  }
}
