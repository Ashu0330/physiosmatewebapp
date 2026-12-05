import { Component, PLATFORM_ID, input, output, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd } from '@angular/router';
import { filter, map } from 'rxjs/operators';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { BaseComponent } from '../../../helper/base-component';
import { ApiEndPoints } from '../../../helper/api-endpoints';
import { MenusModel } from '../../../models/mastermodel';
import { ClinicRelationshipService } from '../../../services/clinic-relationship.service';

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
  readonly dynamicClinicMenus = signal<MenusModel[] | null>(null);
  readonly dynamicClinicHasRoleConfig = signal<boolean>(false);
  readonly parentMenuId = input<number | null>(null);
  readonly offcanvasOpen = input<boolean>(false);
  readonly offcanvasClose = output<void>();
  readonly sidebarActiveChange = output<boolean>();

  private platformId = inject(PLATFORM_ID);
  private relationshipService = inject(ClinicRelationshipService);
  private previousParentMenuId: number | null = null;
  private previousMenuLoadKey = '';
  private latestMenuRequestToken = 0;
  private latestClinicSidebarToken = 0;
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

  private readonly clinicPractitionerAllowedPaths = new Set<string>([
    '/doctor-dashboard/consultations',
    '/doctor-dashboard/appointments',
    '/doctor-dashboard/consultancy-list',
    '/doctor-dashboard/appointment-list',
    '/clinic-dashboard/consultations',
    '/clinic-dashboard/appointments',
  ]);

  private readonly receptionistAllowedPaths = new Set<string>([
    '/doctor-dashboard/dashboard',
    '/doctor-dashboard/branches',
    '/doctor-dashboard/add-patient',
    '/doctor-dashboard/patients',
    '/doctor-dashboard/practice-management',
    '/doctor-dashboard/schedule-treatment',
    '/clinic-dashboard/dashboard',
    '/clinic-dashboard/branches',
    '/clinic-dashboard/add-patient',
    '/clinic-dashboard/patients',
    '/clinic-dashboard/practice-management',
    '/clinic-dashboard/schedule-treatment',
  ]);

  readonly isClinicPractitionerOnly = computed<boolean>(() => {
    this.activeWorkspace();
    return this.authService.isClinicPractitionerWorkspace();
  });

  readonly isReceptionist = computed<boolean>(() => {
    this.activeWorkspace();
    return this.authService.isReceptionistWorkspace();
  });

  readonly visibleMenulist = computed<MenusModel[]>(() => {
    const url = this.cleanRoutePath(this.currentUrl());
    if (!url.startsWith('/user-dashboard') && this.dynamicClinicHasRoleConfig()) {
      return this.dynamicClinicMenus() ?? [];
    }

    if (this.isReceptionist()) {
      const basePrefix = this.authService.getRoleId() === 3 ? '/clinic-dashboard' : '/doctor-dashboard';
      return [
        { menuId: 901, menuName: 'Dashboard', icon: 'layout-dashboard', path: `${basePrefix}/dashboard` },
        { menuId: 902, menuName: 'Assigned Branch', icon: 'building-2', path: `${basePrefix}/branches` },
        { menuId: 903, menuName: 'Add Patient', icon: 'user-plus', path: `${basePrefix}/add-patient` },
        { menuId: 904, menuName: 'Patients', icon: 'users', path: `${basePrefix}/patients` },
        { menuId: 905, menuName: 'Practice Management', icon: 'briefcase-medical', path: `${basePrefix}/practice-management` },
        { menuId: 906, menuName: 'Schedule Treatment', icon: 'calendar-check', path: `${basePrefix}/schedule-treatment` },
      ];
    }

    const list = this.menulist();
    const ws = this.activeWorkspace();
    if (ws?.workspaceType === 'Clinic' && (ws.accessLevel || '').toLowerCase() === 'owner') {
      if (list && list.length > 0) {
        return list;
      }
      return this.dynamicClinicMenus() ?? [];
    }

    if (!this.isClinicPractitionerOnly()) {
      return list ?? [];
    }

    const fromDb = (list ?? [])
      .filter(menu => this.clinicPractitionerAllowedPaths.has(this.cleanRoutePath(menu.path)))
      .map(menu => {
        const path = this.cleanRoutePath(menu.path);
        if (path.endsWith('/appointments') && (menu.menuName || '').toLowerCase() === 'treatment') {
          return { ...menu, menuName: 'Appointments' };
        }
        return menu;
      });

    if (fromDb.length > 0) {
      return fromDb;
    }

    // Fallback when user's base DB RoleId (e.g. RoleId = 1 Patient also assigned as Clinic Practitioner)
    // does not grant Doctor menu permissions from Master/GetSideMenu
    const basePrefix = this.authService.getRoleId() === 3 ? '/clinic-dashboard' : '/doctor-dashboard';
    return [
      {
        menuId: 7,
        menuName: 'Consultations',
        icon: 'stethoscope',
        path: `${basePrefix}/consultations`,
      },
      {
        menuId: 8,
        menuName: 'Appointments',
        icon: 'calendar-days',
        path: `${basePrefix}/appointments`,
      },
    ];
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
    if (this.dynamicClinicHasRoleConfig() && ws?.workspaceType === 'Clinic' && !url.startsWith('/user-dashboard')) {
      return ws.accessLevel ? `Clinic ${ws.accessLevel}` : 'Clinic Console';
    }
    if (this.isClinicPractitionerOnly() && !url.startsWith('/user-dashboard')) {
      return 'Clinic Practitioner';
    }
    if (this.isReceptionist() && !url.startsWith('/user-dashboard')) {
      return 'Clinic Receptionist';
    }
    if (parentId === 2 || url.startsWith('/user-dashboard')) {
      return 'Patient Dashboard';
    }
    if (parentId === 22 || url.startsWith('/clinic-dashboard')) {
      return 'Clinic Console';
    }
    if (ws?.workspaceType === 'Clinic') {
      return `Clinic ${ws.accessLevel || 'Practitioner'}`;
    }
    return 'Doctor Console';
  });

  private readonly sidebarHiddenPrefixes = [
    '/doctor-dashboard/consultancy-list',
    '/doctor-dashboard/appointment-list',
    '/doctor-dashboard/appointmentlist',
  ];

  readonly isSidebarActive = computed<boolean>(() => {
    if (!this.authService.isLoggedIn()) {
      return false;
    }
    const url = this.cleanRoutePath(this.currentUrl());
    if (this.sidebarHiddenPrefixes.some(prefix => url === prefix || url.startsWith(`${prefix}/`))) {
      return false;
    }
    if (this.isReceptionist() && !this.dynamicClinicHasRoleConfig() && !url.startsWith('/user-dashboard')) {
      return this.receptionistAllowedPaths.has(url);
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
    if (this.isClinicPractitionerOnly() && this.clinicPractitionerAllowedPaths.has(url)) {
      return true;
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
        this.dynamicClinicHasRoleConfig.set(false);
        this.dynamicClinicMenus.set(null);
        return;
      }

      const isOwner = (ws.accessLevel || '').toLowerCase() === 'owner';
      const key = `${ws.clinicId}|${ws.branchId ?? ''}|${ws.accessLevel ?? ''}`;
      if (key !== this.latestClinicWorkspaceKey) {
        this.latestClinicWorkspaceKey = key;
        if (isOwner) {
          this.dynamicClinicHasRoleConfig.set(false);
          if (this.authService.getRoleId() === 3) {
            this.dynamicClinicMenus.set(null);
          } else {
            void this.loadOwnerClinicSidebar(Number(ws.clinicId), ws.branchId ?? null);
          }
        } else {
          void this.loadDynamicClinicSidebar(Number(ws.clinicId), ws.branchId ?? null);
        }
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

  private async loadOwnerClinicSidebar(clinicId: number, branchId: number | null): Promise<void> {
    const token = ++this.latestClinicSidebarToken;
    try {
      const res = await this.relationshipService.getClinicUserSidebar(clinicId, branchId);
      if (token !== this.latestClinicSidebarToken) {
        return;
      }

      const allMenus = res.isSuccess ? (res.data ?? []).filter(m => m.canView !== false) : [];
      const sidebarOnly = allMenus.filter(m => (m.type || '').toLowerCase() !== 'profile');
      const clinicParentMenus = sidebarOnly.filter(m => m.parentMenuId === 22);
      const selected = clinicParentMenus.length > 0 ? clinicParentMenus : sidebarOnly;

      this.dynamicClinicHasRoleConfig.set(false);
      this.dynamicClinicMenus.set(
        selected.length > 0
          ? selected.map(m => ({
              menuId: m.menuId,
              menuName: m.menuName || '',
              icon: m.icon || '',
              path: m.routing || '',
            }))
          : null,
      );
    } catch {
      if (token === this.latestClinicSidebarToken) {
        this.dynamicClinicHasRoleConfig.set(false);
        this.dynamicClinicMenus.set(null);
      }
    }
  }

  private async loadDynamicClinicSidebar(clinicId: number, branchId: number | null): Promise<void> {
    const token = ++this.latestClinicSidebarToken;
    try {
      const res = await this.relationshipService.getClinicUserSidebar(clinicId, branchId, 'Sidebar');
      if (token !== this.latestClinicSidebarToken) {
        return;
      }

      const rawMenus = res.isSuccess ? (res.data ?? []).filter(m => m.canView !== false) : [];
      if (rawMenus.length > 0) {
        this.dynamicClinicHasRoleConfig.set(true);
        this.dynamicClinicMenus.set(
          rawMenus.map(m => ({
            menuId: m.menuId,
            menuName: m.menuName || '',
            icon: m.icon || '',
            path: m.routing || '',
          })),
        );
        return;
      }

      // Distinguish between "role exists with 0 menus" vs "legacy built-in role with no ClinicRole record yet"
      const accessRes = await this.relationshipService.checkClinicAccess({
        clinicId,
        branchId,
        clinicBranchId: branchId,
      });
      if (token !== this.latestClinicSidebarToken) {
        return;
      }

      if (accessRes.data?.clinicRoleId) {
        this.dynamicClinicHasRoleConfig.set(true);
        this.dynamicClinicMenus.set([]);
      } else {
        this.dynamicClinicHasRoleConfig.set(false);
        this.dynamicClinicMenus.set(null);
      }
    } catch {
      if (token === this.latestClinicSidebarToken) {
        this.dynamicClinicHasRoleConfig.set(false);
        this.dynamicClinicMenus.set(null);
      }
    }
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
