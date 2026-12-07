import { Injectable, effect, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import {
  ClinicMenuAccessCheckDto,
  ClinicSidebarMenuDto,
} from '../models/clinic.model';
import { Authservice } from './authservice';
import { ClinicRelationshipService } from './clinic-relationship.service';

export type ClinicPermissionAction = 'View' | 'Add' | 'Edit' | 'Delete';

interface CachedRoutePermission {
  canView: boolean;
  canAdd: boolean;
  canEdit: boolean;
  canDelete: boolean;
}

@Injectable({
  providedIn: 'root',
})
export class ClinicPermissionService {
  private readonly relationshipService = inject(ClinicRelationshipService);
  private readonly authService = inject(Authservice);
  private readonly router = inject(Router);

  readonly menus = signal<ClinicSidebarMenuDto[]>([]);
  readonly isLoaded = signal<boolean>(false);
  readonly isLoading = signal<boolean>(false);
  readonly loadedScopeKey = signal<string>('');

  private readonly checkedRouteMap = signal<Record<string, CachedRoutePermission>>({});
  private inFlightScopeKey: string | null = null;
  private inFlightPromise: Promise<ClinicSidebarMenuDto[]> | null = null;
  private lastWorkspaceKey = '';

  private readonly routeAliasSuffixes: Record<string, string> = {
    services: 'practice-management',
    team: 'staff',
    gallery: 'settings',
    appointmentlist: 'appointment-list',
    consultancylist: 'consultancy-list',
    addpatient: 'add-patient',
    scheduletreatment: 'schedule-treatment',
    practicemanagement: 'practice-management',
  };

  constructor() {
    effect(() => {
      const key = this.authService.isLoggedIn()
        ? this.authService.getWorkspaceKey()
        : 'logged-out';
      if (key !== this.lastWorkspaceKey) {
        this.lastWorkspaceKey = key;
        this.clear();
      }
    });
  }

  clear(): void {
    this.menus.set([]);
    this.isLoaded.set(false);
    this.isLoading.set(false);
    this.loadedScopeKey.set('');
    this.checkedRouteMap.set({});
    this.inFlightScopeKey = null;
    this.inFlightPromise = null;
  }

  async ensureLoadedForActiveWorkspace(forceRefresh = false): Promise<ClinicSidebarMenuDto[]> {
    if (!this.authService.isLoggedIn()) {
      this.clear();
      return [];
    }
    const ws = this.authService.activeWorkspace();
    if (!ws || ws.workspaceType !== 'Clinic' || !ws.clinicId || Number(ws.clinicId) <= 0) {
      this.clear();
      return [];
    }
    return this.loadSidebarPermissions(
      Number(ws.clinicId),
      ws.branchId && Number(ws.branchId) > 0 ? Number(ws.branchId) : null,
      forceRefresh
    );
  }

  async loadSidebarPermissions(
    clinicId: number,
    branchId: number | null = null,
    forceRefresh = false
  ): Promise<ClinicSidebarMenuDto[]> {
    if (!clinicId || clinicId <= 0) {
      this.clear();
      return [];
    }

    const normalizedBranch = branchId && branchId > 0 ? branchId : null;
    const scopeKey = `${this.authService.getWorkspaceKey()}|${clinicId}|${normalizedBranch ?? ''}`;

    if (!forceRefresh && this.isLoaded() && this.loadedScopeKey() === scopeKey) {
      return this.menus();
    }

    if (!forceRefresh && this.inFlightPromise && this.inFlightScopeKey === scopeKey) {
      return this.inFlightPromise;
    }

    this.inFlightScopeKey = scopeKey;
    this.isLoading.set(true);

    const request = this.fetchSidebarMenus(clinicId, normalizedBranch, scopeKey);
    this.inFlightPromise = request;
    return request;
  }

  private async fetchSidebarMenus(
    clinicId: number,
    branchId: number | null,
    scopeKey: string
  ): Promise<ClinicSidebarMenuDto[]> {
    try {
      const res = await this.relationshipService.getClinicUserSidebar(clinicId, branchId, 'Sidebar');
      const filtered = res.isSuccess && Array.isArray(res.data)
        ? res.data
            .map(m => this.normalizeMenuItem(m))
            .filter(m => m.canView !== false)
        : [];

      // Guard against stale response if active workspace switched mid-flight
      if (this.inFlightScopeKey === scopeKey) {
        this.menus.set(filtered);
        this.loadedScopeKey.set(scopeKey);
        this.isLoaded.set(true);
      }
      return filtered;
    } catch {
      if (this.inFlightScopeKey === scopeKey) {
        this.menus.set([]);
        this.loadedScopeKey.set(scopeKey);
        this.isLoaded.set(true);
      }
      return [];
    } finally {
      if (this.inFlightScopeKey === scopeKey) {
        this.isLoading.set(false);
        this.inFlightPromise = null;
        this.inFlightScopeKey = null;
      }
    }
  }

  cacheRouteCheck(routePath: string, check?: ClinicMenuAccessCheckDto | null): void {
    const clean = this.cleanRoutePath(routePath);
    if (!clean || !check) return;
    const raw = check as any;
    const isAuthorized = Boolean(raw.isAuthorized ?? raw.IsAuthorized);
    const rawView = raw.canView ?? raw.CanView;
    const rawAdd = raw.canAdd ?? raw.CanAdd;
    const rawEdit = raw.canEdit ?? raw.CanEdit;
    const rawDelete = raw.canDelete ?? raw.CanDelete;
    this.checkedRouteMap.update(prev => ({
      ...prev,
      [clean]: {
        canView: Boolean(isAuthorized ? (rawView ?? true) : rawView),
        canAdd: Boolean(rawAdd),
        canEdit: Boolean(rawEdit),
        canDelete: Boolean(rawDelete),
      },
    }));
  }

  hasFullAccessByWorkspace(): boolean {
    if (!this.authService.isLoggedIn()) {
      return false;
    }
    const ws = this.authService.activeWorkspace();
    if (!ws) {
      const user = this.authService.getCurrentUser();
      const wsType = String(user?.workspaceType ?? '').trim().toLowerCase();
      const roleId = Number(this.authService.getRoleId() ?? user?.roleId ?? 0);
      const clinicId = Number(user?.clinicId ?? user?.ClinicId ?? 0);
      if (wsType === 'clinic' || (roleId === 3 && clinicId > 0)) {
        return this.authService.isOwnerWorkspace();
      }
      // Solo Practitioner & Patient workspaces stay separate from clinic RBAC
      return true;
    }
    if ((ws.workspaceType || '').trim().toLowerCase() !== 'clinic') {
      // Solo Practitioner & Patient workspaces stay separate from clinic RBAC
      return true;
    }
    return this.authService.isOwnerWorkspace();
  }

  canWrite(routeOrHint?: string | null): boolean {
    return this.canAdd(routeOrHint) || this.canEdit(routeOrHint);
  }

  canView(routeOrHint?: string | null): boolean {
    if (this.hasFullAccessByWorkspace()) return true;
    return this.getFlags(routeOrHint)?.canView ?? false;
  }

  canAdd(routeOrHint?: string | null): boolean {
    if (this.hasFullAccessByWorkspace()) return true;
    return this.getFlags(routeOrHint)?.canAdd ?? false;
  }

  canEdit(routeOrHint?: string | null): boolean {
    if (this.hasFullAccessByWorkspace()) return true;
    return this.getFlags(routeOrHint)?.canEdit ?? false;
  }

  canDelete(routeOrHint?: string | null): boolean {
    if (this.hasFullAccessByWorkspace()) return true;
    return this.getFlags(routeOrHint)?.canDelete ?? false;
  }

  hasActionPermission(action: ClinicPermissionAction, routeOrHint?: string | null): boolean {
    switch (action) {
      case 'View':
        return this.canView(routeOrHint);
      case 'Add':
        return this.canAdd(routeOrHint);
      case 'Edit':
        return this.canEdit(routeOrHint);
      case 'Delete':
        return this.canDelete(routeOrHint);
    }
  }

  getFirstAllowedRoute(preferredPrefix?: string | null): string | null {
    const allowed = this.menus().filter(m => m.canView !== false && Boolean(m.routing?.trim()));
    if (allowed.length === 0) {
      return null;
    }
    const prefix = preferredPrefix?.trim().toLowerCase();
    if (prefix) {
      const sameTree = allowed.find(m => this.cleanRoutePath(m.routing).startsWith(prefix));
      if (sameTree?.routing) {
        return this.normalizeNavPath(sameTree.routing);
      }
    }
    return this.normalizeNavPath(allowed[0].routing!);
  }

  resolveSubRouteRequirement(routeUrl: string): { targetRoute: string; action: ClinicPermissionAction } {
    const clean = this.cleanRoutePath(routeUrl);
    if (/^\/(?:clinic|doctor)-dashboard\/branches\/new(?:\/|$)/i.test(clean)) {
      return {
        targetRoute: clean.replace(/\/new$/i, ''),
        action: 'Add',
      };
    }
    if (/^\/(?:clinic|doctor)-dashboard\/branches\/edit(?:\/|$)/i.test(clean)) {
      return {
        targetRoute: clean.replace(/\/edit(?:\/.*)?$/i, ''),
        action: 'Edit',
      };
    }
    if (/^\/(?:clinic|doctor)-dashboard\/staff\/new(?:\/|$)/i.test(clean)) {
      return {
        targetRoute: clean.replace(/\/new$/i, ''),
        action: 'Add',
      };
    }
    if (/^\/(?:clinic|doctor)-dashboard\/staff\/edit(?:\/|$)/i.test(clean)) {
      return {
        targetRoute: clean.replace(/\/edit(?:\/.*)?$/i, ''),
        action: 'Edit',
      };
    }
    return { targetRoute: clean, action: 'View' };
  }

  private getFlags(routeOrHint?: string | null): CachedRoutePermission | null {
    const target = this.normalizeLookupTarget(routeOrHint);
    if (!target) {
      return null;
    }

    // 1. Check cached server CheckClinicAccess response first if present
    const cached = this.checkedRouteMap()[target];
    if (cached) {
      return cached;
    }

    // 2. Match against loaded ClinicUserSidebar permissions
    const menuMatch = this.findMenuByRoute(target);
    if (menuMatch) {
      return {
        canView: menuMatch.canView !== false,
        canAdd: Boolean(menuMatch.canAdd),
        canEdit: Boolean(menuMatch.canEdit),
        canDelete: Boolean(menuMatch.canDelete),
      };
    }

    return null;
  }

  findMenuByRoute(routeOrHint?: string | null): ClinicSidebarMenuDto | null {
    const list = this.menus();
    if (!list.length) return null;

    const target = this.normalizeLookupTarget(routeOrHint);
    if (!target) return null;

    // 1. Exact path match
    const exact = list.find(m => this.cleanRoutePath(m.routing) === target);
    if (exact) return exact;

    // 2. Alias / sub-route mapping (e.g. /branches/edit/3 -> /branches, /services -> /practice-management)
    const normalizedAliasTarget = this.applyAlias(target);
    const aliasExact = list.find(m => {
      const menuAlias = this.applyAlias(this.cleanRoutePath(m.routing));
      return !!menuAlias && (menuAlias === normalizedAliasTarget || menuAlias === target);
    });
    if (aliasExact) return aliasExact;

    // 3. Longest prefix match (for child routes like /branches/new or /staff/edit/4)
    const sortedBySpecificity = [...list]
      .map(m => ({ menu: m, path: this.applyAlias(this.cleanRoutePath(m.routing)) }))
      .filter(x => !!x.path)
      .sort((a, b) => b.path.length - a.path.length);

    const prefixMatch = sortedBySpecificity.find(
      ({ path }) => target.startsWith(path + '/') || normalizedAliasTarget.startsWith(path + '/')
    );
    if (prefixMatch) return prefixMatch.menu;

    // 4. Segment suffix fallback across shared trees (/clinic-dashboard/X <-> /doctor-dashboard/X)
    const targetSuffix = this.extractDashboardSuffix(normalizedAliasTarget);
    if (targetSuffix) {
      const suffixMatch = sortedBySpecificity.find(({ path }) => {
        const menuSuffix = this.extractDashboardSuffix(path);
        return !!menuSuffix && (
          menuSuffix === targetSuffix ||
          targetSuffix.startsWith(menuSuffix + '/')
        );
      });
      if (suffixMatch) return suffixMatch.menu;
    }

    return null;
  }

  private normalizeMenuItem(raw: any): ClinicSidebarMenuDto {
    const rawRouting = raw?.routing ?? raw?.Routing ?? '';
    const rawView = raw?.canView ?? raw?.CanView;
    const rawAdd = raw?.canAdd ?? raw?.CanAdd;
    const rawEdit = raw?.canEdit ?? raw?.CanEdit;
    const rawDelete = raw?.canDelete ?? raw?.CanDelete;
    return {
      menuId: Number(raw?.menuId ?? raw?.MenuId ?? 0),
      menuName: raw?.menuName ?? raw?.MenuName ?? '',
      parentMenuId: raw?.parentMenuId ?? raw?.ParentMenuId ?? null,
      type: raw?.type ?? raw?.Type ?? null,
      icon: raw?.icon ?? raw?.Icon ?? '',
      routing: typeof rawRouting === 'string' ? rawRouting : '',
      isActive: raw?.isActive ?? raw?.IsActive ?? true,
      canView: rawView !== undefined ? Boolean(rawView) : true,
      canAdd: Boolean(rawAdd),
      canEdit: Boolean(rawEdit),
      canDelete: Boolean(rawDelete),
    };
  }

  private normalizeLookupTarget(routeOrHint?: string | null): string {
    const raw = (routeOrHint ?? this.router.url ?? '').trim();
    if (!raw) return '';
    if (raw.startsWith('/')) {
      return this.cleanRoutePath(raw);
    }
    // Treat plain hint like 'patients' or 'consultations' using the active dashboard root
    const currentClean = this.cleanRoutePath(this.router.url);
    const root = currentClean.startsWith('/doctor-dashboard') ? '/doctor-dashboard' : '/clinic-dashboard';
    return this.cleanRoutePath(`${root}/${raw}`);
  }

  private applyAlias(cleanPath: string): string {
    const req = this.resolveSubRouteRequirement(cleanPath).targetRoute;
    const parts = req.split('/').filter(Boolean);
    if (parts.length >= 2) {
      const last = parts[parts.length - 1];
      if (last in this.routeAliasSuffixes) {
        parts[parts.length - 1] = this.routeAliasSuffixes[last];
      }
      return '/' + parts.join('/');
    }
    return req;
  }

  private extractDashboardSuffix(cleanPath: string): string {
    const stripped = cleanPath.replace(/^\/(?:clinic|doctor)-dashboard\/?/i, '');
    return stripped.trim();
  }

  cleanRoutePath(path?: string | null): string {
    if (!path) return '';
    const withoutQuery = path.split('?')[0].split('#')[0].trim().toLowerCase();
    if (!withoutQuery) return '';
    const withSlash = withoutQuery.startsWith('/') ? withoutQuery : `/${withoutQuery}`;
    return withSlash.length > 1 ? withSlash.replace(/\/+$/, '') : withSlash;
  }

  private normalizeNavPath(path: string): string {
    const trimmed = path.trim();
    return trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  }
}
