import { ProviderAddon } from './mastermodel';
import { ClinicGalleryItem, PractitionerServiceItem } from './practitioner.model';

export interface ClinicBranchScheduleItem {
  id?: number;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  maxCapacity?: number;
  isActive: boolean;
}

export interface ClinicBranchViewModel {
  id?: number | null;
  clinicId: number;
  branchName: string;
  branchCode?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  city?: string | null;
  stateName?: string | null;
  pincode?: string | null;
  isActive: boolean;
  defaultConsultationFee?: number | null;
  operatingHours?: string | null;
  logoUrl?: string | null;
  bannerImageUrl?: string | null;
  services?: Array<{ serviceId: number }>;
  specializations?: Array<{ specializationId: number }>;
  addOns?: Array<{ id?: number; addOnName: string; price: number }>;
  availabilities?: ClinicBranchScheduleItem[];
  appointmentSlots?: ClinicBranchScheduleItem[];
  clinicGallery?: ClinicGalleryItem[];
}

export interface SetBranchStatusViewModel {
  branchId: number;
  isActive: boolean;
}

export interface ClinicBranchDto {
  id: number;
  clinicId: number;
  clinicName?: string | null;
  branchName: string;
  branchCode?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  city?: string | null;
  stateName?: string | null;
  pincode?: string | null;
  logoUrl?: string | null;
  logo?: string | null;
  bannerImageUrl?: string | null;
  bannerImage?: string | null;
  isActive: boolean;
  activePractitionersCount: number;
  activeStaffCount: number;
  createdAt: string;
  services?: PractitionerServiceItem[];
  specializations?: Array<number | { id?: number; specializationId?: number; name?: string; specializationName?: string }>;
  specialities?: Array<number | { id?: number; specializationId?: number; name?: string; specializationName?: string }>;
  addOns?: ProviderAddon[];
  availabilities?: ClinicBranchScheduleItem[];
  appointmentSlots?: ClinicBranchScheduleItem[];
  clinicGallery?: ClinicGalleryItem[];
}

export interface WorkspaceResolutionDto {
  userId: number;
  fullName?: string | null;
  roleId?: number | null;
  practitionerId?: number | null;
  isProfileCompleted?: boolean;
  isSoloPracticeEnabled: boolean;
  workspaces: UserWorkspaceItemDto[];
}

export interface UserWorkspaceItemDto {
  workspaceType: string;
  accessLevel: string;
  roleId?: number | null;
  clinicId?: number | null;
  clinicName?: string | null;
  branchId?: number | null;
  branchName?: string | null;
  branchCode?: string | null;
  city?: string | null;
  clinicRoleId?: number | null;
  isPractitioner?: boolean;
  isPrimary: boolean;
}

// ─── Clinic User / Team & Staff Models ────────────────────────────────────────

export const ClinicUserRoles = {
  Manager: 'Manager',
  Staff: 'Staff',
  Receptionist: 'Receptionist',
  Doctor: 'Practitioner',
  HR: 'HR'
} as const;

export type ClinicUserRoleType = (typeof ClinicUserRoles)[keyof typeof ClinicUserRoles];

/** Request payload matching C# AddClinicUserViewModel */
export class AddClinicUserViewModel {
  clinicId: number = 0;
  clinicBranchId?: number | null = null;
  clinicRoleId?: number | null = null;
  userId: number = 0;
  practitionerId?: number | null = null;
  fullName?: string | null = '';
  email?: string | null = '';
  mobile?: string | null = '';
  role: string = ClinicUserRoles.Staff;
  profileImageUrl?: string | null = null;
  profileImage?: string | null = null;

  constructor(init?: Partial<AddClinicUserViewModel>) {
    if (init) {
      Object.assign(this, init);
    }
  }
}

/** Request payload matching C# RemoveClinicUserViewModel */
export class RemoveClinicUserViewModel {
  clinicUserId: number = 0;
  clinicBranchId?: number | null = null;

  constructor(init?: Partial<RemoveClinicUserViewModel>) {
    if (init) {
      Object.assign(this, init);
    }
  }
}

/** Response item matching C# ClinicUserDto */
export interface ClinicUserDto {
  id: number;
  clinicId: number;
  clinicName?: string | null;
  clinicBranchId?: number | null;
  branchName?: string | null;
  clinicRoleId?: number | null;
  isPractitioner?: boolean;
  userId: number;
  userName?: string | null;
  userEmail?: string | null;
  userPhone?: string | null;
  profileImageUrl?: string | null;
  profileImage?: string | null;
  role: string;
  isActive: boolean;
  createdAt: string;
}

/** Response item matching C# ClinicPractitionerDto */
export interface ClinicPractitionerDto {
  id: number;
  clinicId: number;
  clinicName?: string | null;
  clinicBranchId?: number | null;
  branchName?: string | null;
  practitionerId: number;
  userId?: number | null;
  practitionerName?: string | null;
  userEmail?: string | null;
  userPhone?: string | null;
  profileImageUrl?: string | null;
  profileImage?: string | null;
  specialization?: string | null;
  experienceYears?: number | null;
  consultationFee?: number | null;
  avgRating?: number | null;
  status: string;
  requestedAt: string;
  approvedAt?: string | null;
  rejectedAt?: string | null;
  leftAt?: string | null;
}

// ─── Clinic Role & Sidebar Permission Models ──────────────────────────────────

export interface ClinicRolePermissionItem {
  menuId: number;
  canView: boolean;
  canAdd: boolean;
  canEdit: boolean;
  canDelete: boolean;
}

/** Request payload matching C# SaveClinicRoleViewModel */
export interface SaveClinicRoleViewModel {
  id: number;
  clinicId: number;
  roleName: string;
  isPractitioner: boolean;
  isActive: boolean;
  permissions: ClinicRolePermissionItem[];
  menuIds?: number[];
}

/** Response item matching C# ClinicSidebarMenuDto */
export interface ClinicSidebarMenuDto {
  menuId: number;
  menuName?: string | null;
  parentMenuId?: number | null;
  type?: string | null;
  icon?: string | null;
  routing?: string | null;
  isActive?: boolean | null;
  canView: boolean;
  canAdd?: boolean;
  canEdit?: boolean;
  canDelete?: boolean;
}

/** Response item matching C# ClinicRoleDto */
export interface ClinicRoleDto {
  id: number;
  clinicId: number;
  roleName: string;
  isPractitioner?: boolean;
  isActive: boolean;
  createdAt: string;
  menuIds?: number[];
  permissions?: ClinicRolePermissionItem[];
  menus: ClinicSidebarMenuDto[];
}

/** Request payload matching C# CheckClinicMenuAccessViewModel */
export interface CheckClinicMenuAccessViewModel {
  clinicId: number;
  branchId?: number | null;
  clinicBranchId?: number | null;
  menuId?: number | null;
  menuName?: string | null;
  routing?: string | null;
  action?: 'View' | 'Add' | 'Edit' | 'Delete' | string | null;
}

/** Response item matching C# ClinicMenuAccessCheckDto */
export interface ClinicMenuAccessCheckDto {
  isAuthorized: boolean;
  canView: boolean;
  canAdd?: boolean;
  canEdit?: boolean;
  canDelete?: boolean;
  isClinicUser: boolean;
  isOwner: boolean;
  isPractitioner?: boolean;
  clinicId?: number | null;
  branchId?: number | null;
  roleName?: string | null;
  clinicRoleId?: number | null;
  menuId?: number | null;
  menuName?: string | null;
  routing?: string | null;
  checkedAction?: string | null;
  denialReason?: string | null;
  permittedMenus: ClinicSidebarMenuDto[];
}

/** Request payload matching C# AssignPatientViewModel */
export interface AssignPatientViewModel {
  clinicId: number;
  clinicBranchId?: number | null;
  patientId: number;
  practitionerId: number;
  consultancyId?: number | null;
  appointmentId?: number | null;
  referenceType?: 'Consultancy' | 'Appointment';
  referenceId?: number;
  notes?: string | null;
}
