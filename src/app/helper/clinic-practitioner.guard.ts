import { inject, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { CanActivateFn, Router } from '@angular/router';
import { Authservice } from '../services/authservice';
import { ClinicRelationshipService } from '../services/clinic-relationship.service';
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
 * Blocks Receptionist workspace users from routes outside their allowed set
 * (Dashboard, Assigned Branch, Add Patient, Patients, Practice Management, Schedule Treatment).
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

/**
 * Validates non-owner clinic workspace navigation against dynamic ClinicRole permissions
 * via ClinicRelationship/CheckClinicAccess. Leaves Owners, Solo Practitioners, and legacy
 * unconfigured roles (clinicRoleId == null) untouched.
 */
export const clinicMenuAccessGuard: CanActivateFn = async (_route, state) => {
  const platformId = inject(PLATFORM_ID);
  if (!isPlatformBrowser(platformId)) {
    return true;
  }

  const auth = inject(Authservice);
  const router = inject(Router);
  const relationshipService = inject(ClinicRelationshipService);
  const alert = inject(SweetAlertService);

  const ws = auth.activeWorkspace();
  if (!ws || ws.workspaceType !== 'Clinic') {
    return true;
  }

  const accessLevel = (ws.accessLevel || '').trim().toLowerCase();
  if (accessLevel === 'owner') {
    return true;
  }

  const clinicId = Number(ws.clinicId || 0);
  if (clinicId <= 0) {
    return true;
  }

  const cleanRouting = (state.url || '/').split('?')[0].split('#')[0];

  try {
    const res = await relationshipService.checkClinicAccess({
      clinicId,
      branchId: ws.branchId ?? null,
      clinicBranchId: ws.branchId ?? null,
      routing: cleanRouting,
    });

    if (res.isSuccess && res.data?.isAuthorized && res.data?.canView) {
      return true;
    }

    const check = res.data;
    if (check?.isOwner || !check?.clinicRoleId) {
      // No dynamic ClinicRole configured for this user's role — preserve legacy route guards
      return true;
    }

    // Dynamic ClinicRole exists: deny unauthorized menu routes and /roles management
    const isRolesManagementRoute = /^\/(?:clinic|doctor)-dashboard\/roles(?:\/|$)/i.test(cleanRouting);
    const hasConfiguredMenus = (check.permittedMenus?.length ?? 0) > 0;
    const isExplicitlyDenied = Boolean(check.menuId && check.menuId > 0) || !hasConfiguredMenus || isRolesManagementRoute;

    if (!isExplicitlyDenied) {
      return true;
    }

    alert.toastWarning(check.denialReason || 'You do not have permission to access this menu.');
    const firstAllowed = check.permittedMenus?.find(m => Boolean(m.routing?.trim()))?.routing?.trim();
    const fallbackUrl = firstAllowed
      ? (firstAllowed.startsWith('/') ? firstAllowed : `/${firstAllowed}`)
      : '/';
    return router.parseUrl(fallbackUrl === cleanRouting ? '/' : fallbackUrl);
  } catch {
    return true;
  }
};
