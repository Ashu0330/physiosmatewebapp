import { Component, ElementRef, OnDestroy, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { ClinicRelationshipService } from '../../../services/clinic-relationship.service';
import { ClinicPermissionService } from '../../../services/clinic-permission.service';
import { SweetAlertService } from '../../../services/sweet-alert.service';
import { isValidEmailAddress } from '../../../helper/utilities';
import {
  AddClinicUserViewModel,
  ClinicBranchDto,
  ClinicPractitionerDto,
  ClinicRoleDto,
  ClinicUserDto,
  ClinicUserRoles,
  RemoveClinicUserViewModel
} from '../../../models/clinic.model';
import { ImageCropperModalComponent } from '../../../shared/components/image-cropper-modal/image-cropper-modal.component';
import {
  ImageCropQueueSession,
  ImageCropResult,
  croppedBlobToFile,
} from '../../../shared/components/image-cropper-modal/image-cropper-modal.types';

interface RoleOption {
  id: number | null;
  value: string;
  label: string;
  isPractitioner: boolean;
  description: string;
}

@Component({
  selector: 'app-staff-form',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, ImageCropperModalComponent],
  templateUrl: './staff-form.html',
  styleUrl: './staff-form.css'
})
export class StaffFormComponent implements OnInit, OnDestroy {
  private relationshipService = inject(ClinicRelationshipService);
  private permissionService = inject(ClinicPermissionService);
  private alert = inject(SweetAlertService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  readonly isValidEmail = isValidEmailAddress;

  readonly canSaveStaff = computed(() =>
    this.isEditMode() ? this.permissionService.canEdit('staff') : this.permissionService.canAdd('staff')
  );

  private readonly ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
  private readonly MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024;
  private readonly profileImageInput = viewChild<ElementRef<HTMLInputElement>>('profileImageInput');
  private objectUrlToRevoke: string | null = null;
  private existingProfileImageUrl: string | null = null;

  readonly isEditMode = signal<boolean>(false);
  readonly clinicUserId = signal<number>(0);
  readonly clinicId = signal<number>(0);
  readonly previousBranchId = signal<number | null>(null);
  readonly isSaving = signal<boolean>(false);
  readonly isLoading = signal<boolean>(false);

  readonly branches = signal<ClinicBranchDto[]>([]);
  readonly practitioners = signal<ClinicPractitionerDto[]>([]);
  readonly clinicRoles = signal<ClinicRoleDto[]>([]);
  readonly staffModel = signal<AddClinicUserViewModel>(new AddClinicUserViewModel({ role: '' }));
  readonly profileImageFile = signal<File | null>(null);
  readonly profileImagePreview = signal<string | null>(null);

  readonly roleOptions = computed<RoleOption[]>(() => {
    const merged: RoleOption[] = [];
    const seenIds = new Set<number>();

    for (const cr of this.clinicRoles()) {
      const name = (cr.roleName || '').trim();
      const lower = name.toLowerCase();
      if (!name || cr.isActive === false || lower === 'owner' || seenIds.has(cr.id)) {
        continue;
      }
      seenIds.add(cr.id);
      const count = cr.menus?.length || cr.menuIds?.length || 0;
      const pracTag = cr.isPractitioner ? 'Practitioner / Doctor · ' : '';
      merged.push({
        id: cr.id,
        value: name,
        label: name,
        isPractitioner: Boolean(cr.isPractitioner),
        description: `${pracTag}${count} permitted ${count === 1 ? 'menu' : 'menus'}.`,
      });
    }

    const currentRoleId = this.staffModel().clinicRoleId ?? null;
    const currentRoleName = (this.staffModel().role || '').trim();
    const hasMatchedCurrent =
      (currentRoleId && merged.some(r => r.id === currentRoleId)) ||
      (currentRoleName && merged.some(r => r.value.toLowerCase() === currentRoleName.toLowerCase()));

    if (this.isEditMode() && currentRoleName && !hasMatchedCurrent) {
      merged.push({
        id: currentRoleId,
        value: currentRoleName,
        label: `${currentRoleName} (Existing)`,
        isPractitioner: false,
        description: 'Currently assigned clinic role.',
      });
    }

    return merged;
  });

  readonly selectedRoleOption = computed<RoleOption | null>(() => {
    const model = this.staffModel();
    const opts = this.roleOptions();
    if (model.clinicRoleId && model.clinicRoleId > 0) {
      const byId = opts.find(r => r.id === model.clinicRoleId);
      if (byId) return byId;
    }
    const roleName = (model.role || '').trim().toLowerCase();
    return opts.find(r => r.value.toLowerCase() === roleName) ?? null;
  });

  readonly selectedRoleDescription = computed(() => this.selectedRoleOption()?.description ?? '');

  readonly isPractitionerRole = computed(() => Boolean(this.selectedRoleOption()?.isPractitioner));

  async ngOnInit(): Promise<void> {
    const resolvedClinicId = await this.relationshipService.resolveCurrentClinicId();
    this.clinicId.set(resolvedClinicId);
    this.updateField('clinicId', resolvedClinicId);

    const idParam = this.route.snapshot.paramMap.get('id');
    const parsedId = idParam ? Number(idParam) : 0;

    if (resolvedClinicId > 0) {
      await Promise.all([
        this.loadBranches(resolvedClinicId),
        this.loadPractitioners(resolvedClinicId),
        this.loadClinicRoles(resolvedClinicId),
      ]);
    }

    if (parsedId > 0) {
      this.isEditMode.set(true);
      this.clinicUserId.set(parsedId);
      await this.loadMemberDetails(parsedId);
    }
  }

  onRoleSelect(roleIdVal: number | string | null): void {
    const parsedId = roleIdVal !== null && roleIdVal !== '' ? Number(roleIdVal) : null;
    const matched = parsedId && parsedId > 0
      ? this.clinicRoles().find(r => r.id === parsedId)
      : null;
    this.staffModel.update(prev => new AddClinicUserViewModel({
      ...prev,
      clinicRoleId: matched?.id ?? (parsedId && parsedId > 0 ? parsedId : null),
      role: matched?.roleName ?? prev.role,
    }));
  }

  updateField<K extends keyof AddClinicUserViewModel>(field: K, value: AddClinicUserViewModel[K]): void {
    this.staffModel.update(prev => new AddClinicUserViewModel({ ...prev, [field]: value }));
  }

  onBranchChange(value: string | number | null): void {
    const parsed = value ? Number(value) : null;
    this.updateField('clinicBranchId', parsed && parsed > 0 ? parsed : null);
  }

  readonly cropSession = new ImageCropQueueSession<'staff-avatar'>();

  ngOnDestroy(): void {
    this.cropSession.close();
    this.revokePreviewObjectUrl();
  }

  private revokePreviewObjectUrl(): void {
    if (this.objectUrlToRevoke) {
      URL.revokeObjectURL(this.objectUrlToRevoke);
      this.objectUrlToRevoke = null;
    }
  }

  triggerProfileImageUpload(): void {
    this.profileImageInput()?.nativeElement.click();
  }

  onProfileImageChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;

    this.cropSession.openSingle('staff-avatar', 'practitioner-avatar', file);
  }

  onCropperSaved(result: ImageCropResult): void {
    const croppedFile = croppedBlobToFile(result);
    this.revokePreviewObjectUrl();
    const previewUrl = URL.createObjectURL(croppedFile);
    this.objectUrlToRevoke = previewUrl;
    this.profileImageFile.set(croppedFile);
    this.profileImagePreview.set(previewUrl);
    this.cropSession.advance();
  }

  onCropperCancelled(): void {
    this.cropSession.close();
  }

  removeProfileImage(): void {
    this.revokePreviewObjectUrl();
    this.profileImageFile.set(null);
    this.profileImagePreview.set(null);
    this.existingProfileImageUrl = null;
    this.staffModel.update(prev => new AddClinicUserViewModel({
      ...prev,
      profileImageUrl: null,
      profileImage: null
    }));
    const inputEl = this.profileImageInput()?.nativeElement;
    if (inputEl) inputEl.value = '';
  }

  onPractitionerSelect(value: string | number | null): void {
    const pracId = value ? Number(value) : null;
    if (!pracId || pracId <= 0) {
      this.updateField('practitionerId', null);
      return;
    }
    const matched = this.practitioners().find(p => p.practitionerId === pracId);
    const matchedPhoto = matched?.profileImageUrl || matched?.profileImage || null;
    this.staffModel.update(prev => new AddClinicUserViewModel({
      ...prev,
      practitionerId: pracId,
      userId: matched?.userId ?? prev.userId,
      fullName: matched?.practitionerName || prev.fullName,
      email: matched?.userEmail || prev.email,
      mobile: matched?.userPhone || prev.mobile,
      clinicBranchId: matched?.clinicBranchId ?? prev.clinicBranchId,
      profileImageUrl: matchedPhoto ?? prev.profileImageUrl ?? null
    }));
    if (!this.profileImageFile() && matchedPhoto) {
      this.existingProfileImageUrl = matchedPhoto;
      this.profileImagePreview.set(matchedPhoto);
    }
  }

  private async loadBranches(clinicId: number): Promise<void> {
    try {
      const res = await this.relationshipService.getClinicBranches(clinicId);
      if (res.isSuccess && res.data) {
        this.branches.set(res.data.filter(b => b.isActive));
      }
    } catch {
    }
  }

  private async loadPractitioners(clinicId: number): Promise<void> {
    try {
      const res = await this.relationshipService.getClinicPractitioners(clinicId, 'All');
      if (res.isSuccess && res.data) {
        this.practitioners.set(res.data);
      }
    } catch {
      // Optional practitioner quick-link list
    }
  }

  private async loadClinicRoles(clinicId: number): Promise<void> {
    try {
      const res = await this.relationshipService.getClinicRoles(clinicId, null, false);
      if (res.isSuccess && Array.isArray(res.data)) {
        const activeRoles = res.data.filter(
          r => r.isActive !== false && (r.roleName || '').trim().toLowerCase() !== 'owner'
        );
        this.clinicRoles.set(activeRoles);
        const cur = this.staffModel();
        if (!this.isEditMode() && !cur.clinicRoleId && activeRoles.length > 0) {
          this.staffModel.update(prev => new AddClinicUserViewModel({
            ...prev,
            clinicRoleId: activeRoles[0].id,
            role: activeRoles[0].roleName,
          }));
        }
      } else {
        this.clinicRoles.set([]);
      }
    } catch {
      this.clinicRoles.set([]);
    }
  }

  private async loadMemberDetails(targetId: number): Promise<void> {
    const stateStaff = history.state?.['staff'] as ClinicUserDto | undefined;
    if (stateStaff && stateStaff.id === targetId) {
      this.populateFromDto(stateStaff);
      return;
    }

    const clinicId = this.clinicId();
    if (clinicId <= 0) return;

    this.isLoading.set(true);
    try {
      const res = await this.relationshipService.getClinicUsers(clinicId);
      const match = res.isSuccess ? res.data?.find(u => u.id === targetId) : undefined;
      if (match) {
        this.populateFromDto(match);
      } else {
        this.alert.toastError('Staff member record not found.');
        this.router.navigate(['/clinic-dashboard/staff']);
      }
    } catch {
      this.alert.toastError('Failed to load staff member details.');
    } finally {
      this.isLoading.set(false);
    }
  }

  private populateFromDto(member: ClinicUserDto): void {
    this.clinicId.set(member.clinicId);
    this.previousBranchId.set(member.clinicBranchId ?? null);
    this.revokePreviewObjectUrl();
    this.profileImageFile.set(null);

    const photoUrl = member.profileImageUrl || member.profileImage || null;
    this.existingProfileImageUrl = photoUrl;
    this.profileImagePreview.set(photoUrl);

    const matchedRole =
      (member.clinicRoleId && member.clinicRoleId > 0
        ? this.clinicRoles().find(r => r.id === member.clinicRoleId)
        : undefined) ??
      this.clinicRoles().find(
        r => (r.roleName || '').trim().toLowerCase() === (member.role || '').trim().toLowerCase()
      );

    this.staffModel.set(new AddClinicUserViewModel({
      clinicId: member.clinicId,
      clinicBranchId: member.clinicBranchId ?? null,
      clinicRoleId: matchedRole?.id ?? member.clinicRoleId ?? null,
      userId: member.userId,
      practitionerId: null,
      fullName: member.userName || '',
      email: member.userEmail || '',
      mobile: member.userPhone || '',
      role: matchedRole?.roleName || member.role || '',
      profileImageUrl: photoUrl
    }));
  }

  async onSubmit(): Promise<void> {
    if (!this.canSaveStaff()) {
      this.alert.toastError('You have read-only permission. You cannot save staff members.');
      return;
    }
    const current = this.staffModel();
    if (current.email?.trim() && !isValidEmailAddress(current.email)) {
      this.alert.toastError('Please enter a valid email address (e.g. name@gmail.com).');
      return;
    }
    const matchedRole =
      (current.clinicRoleId && current.clinicRoleId > 0
        ? this.clinicRoles().find(r => r.id === current.clinicRoleId)
        : undefined) ??
      this.clinicRoles().find(
        r => (r.roleName || '').trim().toLowerCase() === (current.role || '').trim().toLowerCase()
      );

    const resolvedRoleId = matchedRole?.id ?? current.clinicRoleId ?? null;
    const resolvedRoleName = (matchedRole?.roleName || current.role || '').trim();
    if (!resolvedRoleId || resolvedRoleId <= 0 || !resolvedRoleName) {
      this.alert.toastError('Please select an active clinic role (create one under Clinic Roles if none exist).');
      return;
    }

    const payload = new AddClinicUserViewModel({
      clinicId: this.clinicId(),
      clinicBranchId: current.clinicBranchId && current.clinicBranchId > 0 ? current.clinicBranchId : null,
      clinicRoleId: resolvedRoleId,
      userId: current.userId || 0,
      practitionerId: current.practitionerId && current.practitionerId > 0 ? current.practitionerId : null,
      fullName: current.fullName?.trim() || null,
      email: current.email?.trim() || null,
      mobile: current.mobile?.trim() || null,
      role: resolvedRoleName,
      profileImageUrl: this.existingProfileImageUrl || null
    });

    this.isSaving.set(true);
    try {
      const res = await this.relationshipService.addClinicUser(payload, this.profileImageFile());
      if (!res.isSuccess) {
        this.alert.toastError(res.message || 'Failed to save staff member.');
        return;
      }

      // When reassigning or clearing a branch in edit mode, deactivate the previous branch mapping
      const prevBranch = this.previousBranchId();
      if (this.isEditMode() && prevBranch && prevBranch > 0 && prevBranch !== payload.clinicBranchId) {
        await this.relationshipService.removeClinicUser(new RemoveClinicUserViewModel({
          clinicUserId: this.clinicUserId() || payload.userId,
          clinicBranchId: prevBranch
        }));
      }

      this.alert.toastSuccess(
        this.isEditMode() ? 'Staff assignment updated successfully!' : 'Staff member added successfully!'
      );
      this.router.navigate(['/clinic-dashboard/staff']);
    } catch {
      this.alert.toastError('An error occurred while saving the staff member.');
    } finally {
      this.isSaving.set(false);
    }
  }

  clearForm(): void {
    if (this.isEditMode()) {
      this.loadMemberDetails(this.clinicUserId());
      return;
    }
    this.removeProfileImage();
    const firstRole = this.clinicRoles()[0];
    this.staffModel.set(new AddClinicUserViewModel({
      clinicId: this.clinicId(),
      clinicRoleId: firstRole?.id ?? null,
      role: firstRole?.roleName ?? '',
    }));
  }
}
