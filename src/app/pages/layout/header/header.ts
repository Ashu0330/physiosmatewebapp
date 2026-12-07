import { Component, OnInit, HostListener, inject, PLATFORM_ID, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { NavigationEnd } from '@angular/router';
import { filter } from 'rxjs/operators';
import { SharedModule } from '../../../shared/shared-module';
import { environment } from '../../../environment/environment';
import { Sidebar } from '../sidebar/sidebar';
import { BaseComponent } from '../../../helper/base-component';
import { MenusModel } from '../../../models/mastermodel';
import { UserWorkspaceItemDto } from '../../../models/clinic.model';
import { ApiEndPoints } from '../../../helper/api-endpoints';
import { ClinicRelationshipService } from '../../../services/clinic-relationship.service';
import { ClinicPermissionService } from '../../../services/clinic-permission.service';

@Component({
  selector: 'app-header',
  imports: [SharedModule, Sidebar],
  templateUrl: './header.html',
  styleUrl: './header.css',
})
export class Header extends BaseComponent implements OnInit {
  readonly menulist = signal<MenusModel[]>([]);
  readonly selectedParentMenuId = signal<number | null>(null);
  readonly sidebarActive = signal<boolean>(false);
  readonly sidebarOffcanvasOpen = signal<boolean>(false);
  profileDropdownOpen = false;
  mobileMenuOpen = false;
  mobileProvidersOpen = false;
  mobileHelpOpen = false;
  mobileProfileOpen = false;
  baseImageUrl = environment.baseImageUrl;

  private sanitizer = inject(DomSanitizer);
  private platformId = inject(PLATFORM_ID);
  private relationshipService = inject(ClinicRelationshipService);
  private clinicPermissionService = inject(ClinicPermissionService);

  readonly activeWorkspace = this.authService.activeWorkspace;
  readonly availableWorkspaces = this.authService.availableWorkspaces;
  readonly isProfileCompleted = this.authService.isProfileCompleted;

  get canSetupSoloProfile(): boolean {
    return this.authService.canSetupSoloProfile();
  }

  get soloSetupActionLabel(): string {
    return this.isProfileCompleted()
      ? 'Enable Solo Practitioner Profile'
      : 'Create Solo Professional Profile';
  }

  async ngOnInit(): Promise<void> {
    this.destroyRef.onDestroy(() => {
      this.unlockBodyScroll();
    });

    if (this.isLoggedIn) {
      await this.GetAllMenu();
      this.setParentMenuFromRoute();
      const activeWs = this.activeWorkspace();
      if (activeWs?.workspaceType === 'Clinic' && Number(activeWs.clinicId) > 0) {
        void this.clinicPermissionService.ensureLoadedForActiveWorkspace();
      }
      const wsList = this.availableWorkspaces();
      const needsRefresh =
        wsList.length === 0 ||
        wsList.some(ws => ws.workspaceType === 'Clinic' && !ws.branchName?.trim());
      if (needsRefresh) {
        this.loadAvailableWorkspaces();
      }
    }
    this.router.events
      .pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd))
      .subscribe(() => {
        this.closeMobileMenu();
        this.closeSidebarOffcanvas();
        if (!this.isLoggedIn) {
          return;
        }
        this.setParentMenuFromRoute();
      });
  }

  onSidebarActiveChange(active: boolean): void {
    this.sidebarActive.set(active);
    if (!active) {
      this.closeSidebarOffcanvas();
    }
  }

  toggleSidebarOffcanvas(): void {
    const next = !this.sidebarOffcanvasOpen();
    this.sidebarOffcanvasOpen.set(next);
    if (next) {
      this.profileDropdownOpen = false;
      this.mobileMenuOpen = false;
      this.mobileProfileOpen = false;
    }
    this.syncBodyScrollLock();
  }

  closeSidebarOffcanvas(): void {
    if (this.sidebarOffcanvasOpen()) {
      this.sidebarOffcanvasOpen.set(false);
      this.syncBodyScrollLock();
    }
  }

  toggleMobileMenu(): void {
    this.mobileMenuOpen = !this.mobileMenuOpen;
    if (this.mobileMenuOpen) {
      this.profileDropdownOpen = false;
      this.sidebarOffcanvasOpen.set(false);
    }
    this.syncBodyScrollLock();
  }

  closeMobileMenu(): void {
    if (this.mobileMenuOpen) {
      this.mobileMenuOpen = false;
      this.mobileProfileOpen = false;
      this.syncBodyScrollLock();
    }
  }

  toggleMobileProfile(event?: Event): void {
    if (event) {
      event.stopPropagation();
    }
    this.mobileProfileOpen = !this.mobileProfileOpen;
  }

  toggleMobileProviders(event?: Event): void {
    if (event) {
      event.stopPropagation();
    }
    this.mobileProvidersOpen = !this.mobileProvidersOpen;
  }

  toggleMobileHelp(event?: Event): void {
    if (event) {
      event.stopPropagation();
    }
    this.mobileHelpOpen = !this.mobileHelpOpen;
  }

  private syncBodyScrollLock(): void {
    if (this.mobileMenuOpen || this.sidebarOffcanvasOpen()) {
      this.lockBodyScroll();
    } else {
      this.unlockBodyScroll();
    }
  }

  private lockBodyScroll(): void {
    if (isPlatformBrowser(this.platformId)) {
      document.body.classList.add('overflow-hidden');
    }
  }

  private unlockBodyScroll(): void {
    if (isPlatformBrowser(this.platformId)) {
      document.body.classList.remove('overflow-hidden');
    }
  }

  private setParentMenuFromRoute(): void {
    const currentUrl = this.cleanRoutePath(this.router.url);
    const menus = this.menulist();
    const ws = this.activeWorkspace();

    if (ws?.workspaceType === 'Patient' || currentUrl.startsWith('/user-dashboard')) {
      const patientMenu = menus.find(
        m => m.menuId === 2 || this.cleanRoutePath(m.path).startsWith('/user-dashboard')
      );
      this.selectedParentMenuId.set(patientMenu?.menuId ?? 2);
      return;
    }

    if (ws?.workspaceType === 'Solo' && (currentUrl === '/doctor-dashboard' || currentUrl.startsWith('/doctor-dashboard/'))) {
      const soloMenu = menus.find(
        m => m.menuId === 12 || (m.menuId !== 22 && this.cleanRoutePath(m.path).startsWith('/doctor-dashboard'))
      );
      this.selectedParentMenuId.set(soloMenu?.menuId ?? 12);
      return;
    }

    if (
      ws?.workspaceType === 'Clinic' &&
      (currentUrl.startsWith('/clinic-dashboard') || currentUrl === '/doctor-dashboard' || currentUrl.startsWith('/doctor-dashboard/'))
    ) {
      const clinicMenu = menus.find(
        m => m.menuId === 22 || this.cleanRoutePath(m.path).startsWith('/clinic-dashboard')
      );
      this.selectedParentMenuId.set(clinicMenu?.menuId ?? 22);
      return;
    }

    if (!menus.length || !currentUrl) {
      return;
    }

    const normalizedMenus = menus.map(menu => ({
      menu,
      path: this.cleanRoutePath(menu.path),
    }));

    // 1. Exact or child-prefix match (e.g. /doctor-dashboard/settings or /user-dashboard/appointments)
    let currentMenu = normalizedMenus.find(
      ({ path }) => !!path && (currentUrl === path || currentUrl.startsWith(path + '/'))
    )?.menu;

    // 2. Root-segment match only against dashboard entries (never let /doctor-dashboard/settings hijack shared /doctor-dashboard/* routes)
    if (!currentMenu) {
      const currentRoot = currentUrl.split('/').filter(Boolean)[0];
      if (currentRoot) {
        currentMenu = normalizedMenus.find(({ menu, path }) => {
          if (!path || path.endsWith('/settings') || (menu.menuName || '').toLowerCase().includes('setting')) {
            return false;
          }
          const menuRoot = path.split('/').filter(Boolean)[0];
          return !!menuRoot && menuRoot === currentRoot;
        })?.menu;
      }
    }

    // 3. Shared /doctor-dashboard/* routes accessed by Clinic role (RoleId = 3) keep/resolve Clinic Dashboard
    if (!currentMenu && currentUrl.startsWith('/doctor-dashboard/') && this.authService.getRoleId() === 3) {
      const currentSelected = this.selectedParentMenuId();
      if (currentSelected && currentSelected !== 12) {
        return;
      }
      currentMenu = normalizedMenus.find(
        ({ menu, path }) => menu.menuId === 22 || path.startsWith('/clinic-dashboard')
      )?.menu;
    }

    if (currentMenu) {
      this.selectedParentMenuId.set(currentMenu.menuId ?? null);
    }
  }

  get userInitials(): string {
    if (!this.currentUser?.fullName) return '?';
    const parts = this.currentUser.fullName.trim().split(' ');
    return parts.length >= 2
      ? (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
      : parts[0][0].toUpperCase();
  }

  get profilePhotoUrl(): string | null {
    const pic =
      this.currentUser?.profilePictureUrl || this.currentUser?.profileImage;
    if (!pic) return null;
    if (pic.startsWith('http')) return pic;
    return this.baseImageUrl + pic;
  }

  getMenuRoutePath(item: MenusModel): string | null {
    const normalized = this.normalizeRoutePath(item.path);
    if (!normalized) {
      return null;
    }
    const ws = this.activeWorkspace();
    if (
      ws?.workspaceType === 'Clinic' &&
      this.cleanRoutePath(normalized) === '/clinic-dashboard/dashboard' &&
      this.clinicPermissionService.isLoaded() &&
      !this.clinicPermissionService.canView('/clinic-dashboard/dashboard')
    ) {
      return this.clinicPermissionService.getFirstAllowedRoute('/clinic-dashboard') || normalized;
    }
    if (
      this.authService.isClinicPractitionerWorkspace() &&
      this.cleanRoutePath(normalized) === '/doctor-dashboard/dashboard'
    ) {
      return this.clinicPermissionService.getFirstAllowedRoute() || '/doctor-dashboard/consultations';
    }
    return normalized;
  }

  get profileRoute(): string {
    const ws = this.authService.getActiveWorkspace();
    if (ws?.workspaceType === 'Clinic') {
      return (
        this.clinicPermissionService.getFirstAllowedRoute() ||
        this.authService.getWorkspaceNavigationRoute(ws, this.currentUser?.roleId)
      );
    }
    if (this.authService.isClinicPractitionerWorkspace()) {
      return '/doctor-dashboard/consultations';
    }
    if (this.currentUser?.roleId === 3 || this.currentUser?.clinicId) {
      return '/clinic-dashboard/dashboard';
    }
    if (this.currentUser?.practitionerId || this.currentUser?.roleId === 2) {
      return '/doctor-dashboard';
    }
    return '/user-dashboard/medical-records';
  }

  async toggleProfileDropdown(event: Event): Promise<void> {
    event.stopPropagation();
    this.profileDropdownOpen = !this.profileDropdownOpen;
    if (this.profileDropdownOpen) {
      this.closeMobileMenu();
      if (this.isLoggedIn) {
        void this.loadAvailableWorkspaces();
      }
    }
    if (
      this.profileDropdownOpen &&
      this.isLoggedIn &&
      this.menulist().length === 0
    ) {
      await this.GetAllMenu();
    }
  }

  @HostListener('document:click')
  closeProfileDropdown(): void {
    this.profileDropdownOpen = false;
  }

  @HostListener('document:keydown.escape')
  onEscapeKey(): void {
    this.closeMobileMenu();
    this.closeSidebarOffcanvas();
    this.profileDropdownOpen = false;
  }

  @HostListener('window:resize')
  onWindowResize(): void {
    if (isPlatformBrowser(this.platformId) && window.innerWidth > 1024) {
      this.closeSidebarOffcanvas();
    }
  }

  selectMenuItem(item: MenusModel): void {
    if (item.menuName == 'Logout') {
      this.logout();
      return;
    }
    this.selectedParentMenuId.set(item.menuId ?? null);
    this.profileDropdownOpen = false;
    this.closeMobileMenu();
  }

  navigateTo(path: string): void {
    this.profileDropdownOpen = false;
    this.closeMobileMenu();
  }

  logout(): void {
    this.authService.logout();
    this.clinicPermissionService.clear();
    this.menulist.set([]);
    this.selectedParentMenuId.set(null);
    this.profileDropdownOpen = false;
    this.closeMobileMenu();
    this.closeSidebarOffcanvas();
    this.router.navigate(['/']);
  }

  async GetAllMenu(roleIdOverride?: number | null): Promise<void> {
    if (!this.isLoggedIn) {
      return;
    }
    const wsRoleId = roleIdOverride ?? this.authService.getWorkspaceRoleId();
    const roleParam = wsRoleId && wsRoleId > 0 ? `&roleId=${wsRoleId}` : '';
    const res = await this.apiService.Get<MenusModel[]>(
      `${ApiEndPoints.GetAllMenu}?Type=Profile${roleParam}`,
    );

    this.menulist.set(res.isSuccess ? (res.data ?? []) : []);

    this.setParentMenuFromRoute();
  }

  private async loadAvailableWorkspaces(): Promise<void> {
    try {
      const res = await this.relationshipService.resolveWorkspaces();
      if (res.isSuccess && res.data) {
        const rawList = res.data.workspaces ?? [];
        const clinicsMissingNames = Array.from(
          new Set(
            rawList
              .filter(ws => ws.workspaceType === 'Clinic' && Number(ws.branchId || 0) > 0 && !ws.branchName?.trim() && Number(ws.clinicId || 0) > 0)
              .map(ws => Number(ws.clinicId))
          )
        );
        if (clinicsMissingNames.length > 0) {
          const branchNameMap = new Map<number, string>();
          await Promise.all(
            clinicsMissingNames.map(async cid => {
              try {
                const brRes = await this.relationshipService.getClinicBranches(cid);
                if (brRes.isSuccess && Array.isArray(brRes.data)) {
                  for (const b of brRes.data) {
                    if (b?.id && b?.branchName) {
                      branchNameMap.set(Number(b.id), b.branchName);
                    }
                  }
                }
              } catch {
                // Keep fallback label if branch lookup fails
              }
            })
          );
          res.data.workspaces = rawList.map(ws => {
            const bid = Number(ws.branchId || 0);
            if (ws.workspaceType === 'Clinic' && bid > 0 && !ws.branchName?.trim() && branchNameMap.has(bid)) {
              return { ...ws, branchName: branchNameMap.get(bid) ?? ws.branchName };
            }
            return ws;
          });
        }

        const options = this.authService.buildProfileOptions(res.data, this.currentUser);
        const currentActive = this.authService.activeWorkspace();
        if (currentActive) {
          const matched = options.find(opt => this.authService.isSameWorkspace(opt, currentActive));
          if (matched) {
            this.authService.setActiveWorkspace(matched, this.authService.getCurrentUser());
          }
        } else if (options.length > 0 && (this.currentUser?.workspaceType === 'Clinic' || res.data.workspaces?.length)) {
          const fallback = options.find(opt => opt.isPrimary) ?? options[0];
          this.authService.setActiveWorkspace(fallback, this.authService.getCurrentUser());
        }
        void this.GetAllMenu();
      }
    } catch {
      // Silently keep existing state if workspace discovery fails
    }
  }

  switchWorkspace(ws: UserWorkspaceItemDto): void {
    this.clinicPermissionService.clear();
    this.authService.setActiveWorkspace(ws);
    this.selectedParentMenuId.set(null);
    this.profileDropdownOpen = false;
    this.closeMobileMenu();
    const branchId = ws.workspaceType === 'Clinic' ? Number(ws.branchId || 0) : 0;
    const navExtras = branchId > 0 ? { queryParams: { branchId } } : undefined;
    void this.GetAllMenu(this.authService.getWorkspaceRoleId(ws));
    if (ws.workspaceType === 'Clinic' && Number(ws.clinicId) > 0) {
      void this.clinicPermissionService.loadSidebarPermissions(
        Number(ws.clinicId),
        branchId > 0 ? branchId : null,
        true
      );
    }
    const targetRoute = this.authService.getWorkspaceNavigationRoute(ws);
    this.router.navigate([targetRoute], navExtras).then(() => {
      this.setParentMenuFromRoute();
    });
  }

  async openOrEnableSoloProfile(): Promise<void> {
    this.profileDropdownOpen = false;
    this.closeMobileMenu();
    const user = this.authService.getCurrentUser();

    if (this.isProfileCompleted()) {
      const soloWs = await this.relationshipService.activateExistingSoloWorkspace(user);
      if (soloWs) {
        this.selectedParentMenuId.set(null);
        this.alert.toastSuccess('Switched to Solo Practitioner profile!');
        void this.GetAllMenu(this.authService.getWorkspaceRoleId(soloWs));
        this.router.navigate(['/doctor-dashboard/dashboard']).then(() => {
          this.setParentMenuFromRoute();
        });
        return;
      }
    }

    this.relationshipService.prepareSoloProfileSetup(user);
    this.router.navigate(['/complete-solo-profile']);
  }

  isActiveWorkspace(ws: UserWorkspaceItemDto): boolean {
    return this.authService.isSameWorkspace(this.activeWorkspace(), ws);
  }

  getWorkspaceLabel(ws: UserWorkspaceItemDto): string {
    return this.authService.formatWorkspaceLabel(ws);
  }

  isSvgIcon(icon?: string): boolean {
    return !!icon && icon.trim().startsWith('<svg');
  }

  getSafeIcon(icon: string): SafeHtml {
    return this.sanitizer.bypassSecurityTrustHtml(icon);
  }
}
