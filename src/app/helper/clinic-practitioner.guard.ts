import { isPlatformBrowser } from '@angular/common';
import { inject, PLATFORM_ID } from '@angular/core';
import {
  ActivatedRouteSnapshot,
  CanActivateFn,
  Router,
  RouterStateSnapshot,
  UrlTree,
} from '@angular/router';
import { Authservice } from '../services/authservice';
import { ClinicRelationshipService } from '../services/clinic-relationship.service';
import { ClinicPermissionService } from '../services/clinic-permission.service';
import { SweetAlertService } from '../services/sweet-alert.service';

export const clinicPractitionerRestrictedGuard: CanActivateFn = () => {
  const auth = inject(Authservice);
  const router = inject(Router);
  if (auth.isClinicPractitionerWorkspace()) {
    const fallback = auth.getRoleId() === 3
      ? '/clinic-dashboard/consultations'
      : '/doctor-dashboard/consultations';
    return router.createUrlTree([fallback]);
  }
  return true;
};

/**
 * Legacy receptionist guard kept exported for backward compatibility.
 */
export const receptionistRestrictedGuard: CanActivateFn = () => {
  const auth = inject(Authservice);
  const router = inject(Router);
  if (auth.isReceptionistWorkspace()) {
    const fallback = auth.getWorkspaceNavigationRoute(
      auth.getActiveWorkspace(),
      auth.getRoleId()
    );
    return router.createUrlTree([fallback]);
  }
  return true;
};

async function evaluateClinicRouteAccess(
  _route: ActivatedRouteSnapshot,
  state: RouterStateSnapshot
): Promise<boolean | UrlTree> {
  const platformId = inject(PLATFORM_ID);
  if (!isPlatformBrowser(platformId)) {
    return true;
  }

  const auth = inject(Authservice);
  const router = inject(Router);
  const relationshipService = inject(ClinicRelationshipService);
  const permissionService = inject(ClinicPermissionService);
  const alert = inject(SweetAlertService);

  const ws = auth.activeWorkspace();
  if (!ws || ws.workspaceType !== 'Clinic') {
    return true;
  }

  if (auth.isOwnerWorkspace()) {
    void permissionService.ensureLoadedForActiveWorkspace();
    return true;
  }

  const clinicId = Number(ws.clinicId || 0);
  if (clinicId <= 0) {
    return true;
  }

  const branchId = ws.branchId && Number(ws.branchId) > 0 ? Number(ws.branchId) : null;
  await permissionService.ensureLoadedForActiveWorkspace();

  const cleanRouting = permissionService.cleanRoutePath(state.url || '/');
  const { targetRoute, action } = permissionService.resolveSubRouteRequirement(cleanRouting);
  const preferredPrefix = cleanRouting.startsWith('/clinic-dashboard')
    ? '/clinic-dashboard'
    : cleanRouting.startsWith('/doctor-dashboard')
      ? '/doctor-dashboard'
      : null;

  const sidebarMenu = permissionService.findMenuByRoute(targetRoute);
  if (sidebarMenu) {
    if (permissionService.hasActionPermission(action, targetRoute)) {
      return true;
    }
    const deniedFallback = permissionService.getFirstAllowedRoute(preferredPrefix) || '/';
    alert.toastWarning(`You do not have '${action}' permission for '${sidebarMenu.menuName || targetRoute}'.`);
    return router.parseUrl(
      permissionService.cleanRoutePath(deniedFallback) === cleanRouting ? '/' : deniedFallback
    );
  }

  // Silently redirect default dashboard landing URLs when user's role starts on another module
  const isDefaultDashboardLanding =
    cleanRouting === '/clinic-dashboard' ||
    cleanRouting === '/clinic-dashboard/dashboard' ||
    cleanRouting === '/doctor-dashboard' ||
    cleanRouting === '/doctor-dashboard/dashboard';

  if (isDefaultDashboardLanding) {
    const firstAllowed = permissionService.getFirstAllowedRoute(preferredPrefix);
    if (firstAllowed && permissionService.cleanRoutePath(firstAllowed) !== cleanRouting) {
      return router.parseUrl(firstAllowed);
    }
  }

  try {
    const res = await relationshipService.checkClinicAccess({
      clinicId,
      branchId,
      clinicBranchId: branchId,
      routing: targetRoute,
      action,
    });

    permissionService.cacheRouteCheck(targetRoute, res.data);

    if (res.isSuccess && res.data?.isAuthorized) {
      return true;
    }

    if (res.responseCode !== 403) {
      alert.toastWarning(
        res.data?.denialReason || res.message || 'You do not have permission to access this menu.'
      );
    }

    const fromSidebar = permissionService.getFirstAllowedRoute(preferredPrefix);
    const fromCheck = res.data?.permittedMenus?.find(m => Boolean(m.routing?.trim()))?.routing?.trim();
    const fallbackUrl =
      fromSidebar ||
      (fromCheck ? (fromCheck.startsWith('/') ? fromCheck : `/${fromCheck}`) : '/');

    return router.parseUrl(
      permissionService.cleanRoutePath(fallbackUrl) === cleanRouting ? '/' : fallbackUrl
    );
  } catch {
    const fallbackUrl = permissionService.getFirstAllowedRoute(preferredPrefix) || '/';
    return router.parseUrl(
      permissionService.cleanRoutePath(fallbackUrl) === cleanRouting ? '/' : fallbackUrl
    );
  }
}

/**
 * Validates clinic workspace navigation against dynamic ClinicRole CRUD permissions
 * from ClinicUserSidebar and CheckClinicAccess (View / Add / Edit).
 * Leaves Owners, Solo Practitioners, and Patients untouched.
 */
export const clinicMenuAccessGuard: CanActivateFn = (route, state) =>
  evaluateClinicRouteAccess(route, state);
