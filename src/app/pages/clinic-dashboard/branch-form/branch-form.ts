import { ChangeDetectorRef, Component, ElementRef, HostListener, OnDestroy, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, ActivatedRoute, RouterModule } from '@angular/router';
import { ClinicRelationshipService } from '../../../services/clinic-relationship.service';
import { Authservice } from '../../../services/authservice';
import { ClinicPermissionService } from '../../../services/clinic-permission.service';
import { SweetAlertService } from '../../../services/sweet-alert.service';
import { ApiService } from '../../../services/api.service';
import { ApiEndPoints } from '../../../helper/api-endpoints';
import { isValidEmailAddress } from '../../../helper/utilities';
import { ClinicBranchScheduleItem, ClinicBranchViewModel } from '../../../models/clinic.model';
import { mastermodel, ProviderAddon, ServiceItem } from '../../../models/mastermodel';
import { ClinicGalleryItem } from '../../../models/practitioner.model';
import { ImageCropperModalComponent } from '../../../shared/components/image-cropper-modal/image-cropper-modal.component';
import {
  ImageCropQueueSession,
  ImageCropResult,
  croppedBlobToFile,
} from '../../../shared/components/image-cropper-modal/image-cropper-modal.types';

@Component({
  selector: 'app-branch-form',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, ImageCropperModalComponent],
  templateUrl: './branch-form.html',
  styleUrl: './branch-form.css'
})
export class BranchFormComponent implements OnInit, OnDestroy {
  private relationshipService = inject(ClinicRelationshipService);
  private authService = inject(Authservice);
  private permissionService = inject(ClinicPermissionService);
  private apiService = inject(ApiService);
  private cdr = inject(ChangeDetectorRef);

  readonly isValidEmail = isValidEmailAddress;

  readonly canSaveBranch = computed(() =>
    this.isEditMode()
      ? this.permissionService.canEdit('branches')
      : this.permissionService.canAdd('branches')
  );
  private alert = inject(SweetAlertService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  readonly clinicLogoInput = viewChild<ElementRef<HTMLInputElement>>('clinicLogoInput');
  readonly clinicBannerInput = viewChild<ElementRef<HTMLInputElement>>('clinicBannerInput');
  readonly clinicMediaInput = viewChild<ElementRef<HTMLInputElement>>('clinicMediaInput');

  readonly isEditMode = signal<boolean>(false);
  branchId: number = 0;
  clinicId: number = 0;
  readonly isSaving = signal<boolean>(false);
  readonly isLoading = signal<boolean>(false);
  readonly stateList = signal<any[]>([]);
  readonly cityList = signal<any[]>([]);
  readonly isLoadingCities = signal<boolean>(false);


  private latestCityLoadSeq = 0;

  branch: ClinicBranchViewModel = {
    id: 0,
    clinicId: 0,
    branchName: '',
    branchCode: '',
    phone: '',
    email: '',
    address: '',
    city: '',
    stateName: '',
    pincode: '',
    isActive: true,
    defaultConsultationFee: null,
    operatingHours: '',
    logoUrl: null,
    bannerImageUrl: null,
  };

  // ── Master Data & Selection Signals (same pattern as Add Clinic) ─────────
  readonly specializationList = signal<mastermodel[]>([]);
  readonly serviceList = signal<ServiceItem[]>([]);
  private specializationMap = new Map<number, string>();

  readonly selectedSpecialities = signal<number[]>([]);
  readonly selectedServiceIds = signal<Set<number>>(new Set<number>());
  readonly isSpecializationDropdownOpen = signal<boolean>(false);
  readonly specializationSearch = signal<string>('');

  readonly filteredSpecializations = computed(() => {
    const term = this.specializationSearch().toLowerCase().trim();
    const list = this.specializationList();
    if (!term) return list;
    return list.filter(s => s.name?.toLowerCase().includes(term));
  });

  // ── File & Gallery Preview Signals (same pattern as Add Clinic) ──────────
  readonly clinicLogoFile = signal<File | null>(null);
  readonly clinicLogoPreview = signal<string | null>(null);
  readonly clinicBannerFile = signal<File | null>(null);
  readonly clinicBannerPreview = signal<string | null>(null);
  readonly clinicMediaFiles = signal<File[]>([]);
  readonly clinicMediaPreviews = signal<{ url: string; name: string }[]>([]);
  readonly existingGallery = signal<ClinicGalleryItem[]>([]);

  readonly CLINIC_MEDIA_MAX = 10;
  private readonly ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
  private readonly MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024;
  private readonly MAX_BANNER_SIZE_BYTES = 10 * 1024 * 1024;

  // ── Add-ons, Availability & Appointment Slots ────────────────────────────
  readonly branchAddOns = signal<ProviderAddon[]>([]);
  editingAddonIndex: number | null = null;
  addonName: string = '';
  addonPrice: number = 0;

  readonly branchAvailabilities = signal<ClinicBranchScheduleItem[]>([]);
  editingAvailIndex: number | null = null;
  availDay: number = 1;
  availStartTime: string = '09:30:00';
  availEndTime: string = '10:00:00';
  availIsActive: boolean = true;

  readonly branchAppointmentSlots = signal<ClinicBranchScheduleItem[]>([]);
  editingSlotIndex: number | null = null;
  slotDay: number = 1;
  slotStartTime: string = '09:00:00';
  slotEndTime: string = '10:00:00';
  slotMaxCapacity: number = 1;
  slotIsActive: boolean = true;

  // C# DayOfWeek enum: 0 = Sunday .. 6 = Saturday (SaveClinicBranchAsync rejects > 6)
  readonly daysList = [
    { id: 1, name: 'Monday' },
    { id: 2, name: 'Tuesday' },
    { id: 3, name: 'Wednesday' },
    { id: 4, name: 'Thursday' },
    { id: 5, name: 'Friday' },
    { id: 6, name: 'Saturday' },
    { id: 0, name: 'Sunday' },
  ];

  readonly timeOptions = [
    { label: '08:00 AM', value: '08:00:00' },
    { label: '08:30 AM', value: '08:30:00' },
    { label: '09:00 AM', value: '09:00:00' },
    { label: '09:30 AM', value: '09:30:00' },
    { label: '10:00 AM', value: '10:00:00' },
    { label: '10:30 AM', value: '10:30:00' },
    { label: '11:00 AM', value: '11:00:00' },
    { label: '11:30 AM', value: '11:30:00' },
    { label: '12:00 PM', value: '12:00:00' },
    { label: '12:30 PM', value: '12:30:00' },
    { label: '01:00 PM', value: '13:00:00' },
    { label: '01:30 PM', value: '13:30:00' },
    { label: '02:00 PM', value: '14:00:00' },
    { label: '02:30 PM', value: '14:30:00' },
    { label: '03:00 PM', value: '15:00:00' },
    { label: '03:30 PM', value: '15:30:00' },
    { label: '04:00 PM', value: '16:00:00' },
    { label: '04:30 PM', value: '16:30:00' },
    { label: '05:00 PM', value: '17:00:00' },
    { label: '05:30 PM', value: '17:30:00' },
    { label: '06:00 PM', value: '18:00:00' },
    { label: '06:30 PM', value: '18:30:00' },
    { label: '07:00 PM', value: '19:00:00' },
    { label: '07:30 PM', value: '19:30:00' },
    { label: '08:00 PM', value: '20:00:00' },
    { label: '08:30 PM', value: '20:30:00' },
    { label: '09:00 PM', value: '21:00:00' },
    { label: '10:00 PM', value: '22:00:00' },
    { label: '11:00 PM', value: '23:00:00' },
  ];

  async ngOnInit(): Promise<void> {
    const idParam = this.route.snapshot.paramMap.get('id');
    const parsedBranchId = idParam ? Number(idParam) : 0;
    if (parsedBranchId > 0) {
      this.isEditMode.set(true);
      this.branchId = parsedBranchId;
      this.isLoading.set(true);
    }

    await Promise.all([
      this.resolveClinicInfo(),
      this.loadSpecializations(),
      this.loadServices(),
      this.loadStates()
    ]);

    if (parsedBranchId > 0) {
      await this.loadBranchDetails(this.branchId);
    }
  }

  readonly cropSession = new ImageCropQueueSession<
    'branch-logo' | 'branch-banner' | 'branch-gallery'
  >();

  ngOnDestroy(): void {
    this.cropSession.close();
    this.revokeObjectUrls();
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    const target = event.target as HTMLElement;
    if (!target.closest('.custom-multiselect')) {
      this.isSpecializationDropdownOpen.set(false);
    }
  }

  private async loadSpecializations(): Promise<void> {
    try {
      const res = await this.apiService.Get<mastermodel[]>(ApiEndPoints.GetAllSpecialization);
      const list = res.isSuccess ? (res.data ?? []) : [];
      this.specializationList.set(list);
      this.specializationMap = new Map(list.map(x => [x.id, x.name ?? '']));
    } catch {
      this.specializationList.set([]);
    }
  }

  private async loadServices(): Promise<void> {
    try {
      const res = await this.apiService.Get<ServiceItem[]>(ApiEndPoints.GetAllServices);
      this.serviceList.set(res.isSuccess ? (res.data ?? []) : []);
    } catch {
      this.serviceList.set([]);
    }
  }

  private async resolveClinicInfo(): Promise<void> {
    const directClinicId = this.authService.getClinicId();
    if (directClinicId) {
      this.clinicId = Number(directClinicId);
      this.branch.clinicId = this.clinicId;
      return;
    }

    const professionalId = this.authService.getCurrentProfessionalId();
    if (this.authService.getRoleId() === 3 && professionalId) {
      this.clinicId = Number(professionalId);
      this.branch.clinicId = this.clinicId;
      return;
    }

    const user = this.authService.getCurrentUser();
    if (user?.clinicId || user?.ClinicId) {
      this.clinicId = Number(user.clinicId || user.ClinicId);
      this.branch.clinicId = this.clinicId;
      return;
    }

    try {
      const res = await this.relationshipService.resolveWorkspaces();
      if (res.isSuccess && res.data?.workspaces?.length) {
        const clinicWs = res.data.workspaces.find(w => w.clinicId && w.clinicId > 0);
        if (clinicWs?.clinicId) {
          this.clinicId = clinicWs.clinicId;
          this.branch.clinicId = this.clinicId;
          this.authService.setClinicId(this.clinicId);
        }
      }
    } catch {
      // silently proceed
    }
  }
  async loadStates(): Promise<void> {
    try {
      const res = await this.apiService.Get<any[]>(ApiEndPoints.GetAllState);
      this.stateList.set(res.isSuccess && Array.isArray(res.data) ? res.data : []);
    } catch {
      this.stateList.set([]);
    }
  }
  async onStateChange(stateName: string): Promise<void> {
    this.branch.city = '';

    const selectedState = this.stateList().find(
      s => s.name?.toLowerCase() === stateName?.toLowerCase()
    );

    if (!selectedState) {
      this.cityList.set([]);
      return;
    }

    await this.loadCitiesForState(Number(selectedState.id));
  }
  async loadCitiesForState(stateId: number): Promise<void> {
    const seq = ++this.latestCityLoadSeq;

    if (!stateId || stateId <= 0) {
      this.cityList.set([]);
      this.isLoadingCities.set(false);
      return;
    }

    this.isLoadingCities.set(true);

    try {
      const res = await this.apiService.Get<any[]>(
        `${ApiEndPoints.GetAllCity}?stateId=${stateId}`
      );

      if (seq !== this.latestCityLoadSeq) return;

      this.cityList.set(
        res.isSuccess && Array.isArray(res.data) ? res.data : []
      );
    } catch {
      if (seq === this.latestCityLoadSeq) {
        this.cityList.set([]);
      }
    } finally {
      if (seq === this.latestCityLoadSeq) {
        this.isLoadingCities.set(false);
        this.cdr.markForCheck();
      }
    }
  }

  async loadBranchDetails(id: number): Promise<void> {
    this.isLoading.set(true);

    try {
      const res = await this.relationshipService.getBranchById(id);

      if (res.isSuccess && res.data) {
        const d = res.data;

        const logoUrl = d.logoUrl || d.logo || null;
        const bannerImageUrl = d.bannerImageUrl || d.bannerImage || null;

        // 1. Map branch details
        this.branch = {
          id: d.id,
          clinicId: d.clinicId,
          branchName: d.branchName,
          branchCode: d.branchCode || '',
          phone: d.phone || '',
          email: d.email || '',
          address: d.address || '',
          city: d.city || '',
          stateName: d.stateName || '',
          pincode: d.pincode || '',
          isActive: d.isActive,
          defaultConsultationFee: null,
          operatingHours: '',
          logoUrl,
          bannerImageUrl,
        };

        // 2. Restore clinic information
        if (d.clinicId) {
          this.clinicId = d.clinicId;
        }

        if (logoUrl) {
          this.clinicLogoPreview.set(logoUrl);
        }

        if (bannerImageUrl) {
          this.clinicBannerPreview.set(bannerImageUrl);
        }

        if (Array.isArray(d.clinicGallery)) {
          this.existingGallery.set(
            d.clinicGallery.filter(g => Boolean(g?.imageUrl))
          );
        }

        // 3. Restore services
        if (Array.isArray(d.services)) {
          this.selectedServiceIds.set(
            new Set(
              d.services
                .map(s => Number(s?.serviceId ?? s?.id ?? 0))
                .filter(sid => sid > 0)
            )
          );
        }

        // 4. Restore specializations
        const rawSpecs =
          Array.isArray(d.specializations) && d.specializations.length
            ? d.specializations
            : Array.isArray(d.specialities)
              ? d.specialities
              : [];

        if (rawSpecs.length) {
          this.selectedSpecialities.set(
            rawSpecs
              .map(s =>
                typeof s === 'number'
                  ? s
                  : Number(s?.specializationId ?? s?.id ?? 0)
              )
              .filter(sid => sid > 0)
          );
        }

        // 5. Restore add-ons
        if (Array.isArray(d.addOns)) {
          this.branchAddOns.set(
            d.addOns.map(a => ({ ...a }))
          );
        }

        // 6. Restore availabilities
        if (Array.isArray(d.availabilities)) {
          this.branchAvailabilities.set(
            d.availabilities.map(a => ({
              id: Number(a.id || 0),
              dayOfWeek: this.normalizeDayOfWeek(a.dayOfWeek),
              startTime: this.normalizeTime(a.startTime),
              endTime: this.normalizeTime(a.endTime),
              isActive: a.isActive !== false,
            }))
          );
        }

        // 7. Restore appointment slots
        if (Array.isArray(d.appointmentSlots)) {
          this.branchAppointmentSlots.set(
            d.appointmentSlots.map(s => ({
              id: Number(s.id || 0),
              dayOfWeek: this.normalizeDayOfWeek(s.dayOfWeek),
              startTime: this.normalizeTime(s.startTime),
              endTime: this.normalizeTime(s.endTime),
              maxCapacity: Number(s.maxCapacity || 1),
              isActive: s.isActive !== false,
            }))
          );
        }

        // 8. Restore State and City dropdowns
        // State and City IDs are used internally only.
        const savedStateName = (d.stateName || '').trim();
        const savedCityName = (d.city || '').trim();

        if (savedStateName) {
          const selectedState = this.stateList().find(
            s =>
              s.name?.trim().toLowerCase() ===
              savedStateName.toLowerCase()
          );

          if (selectedState) {
            // Load cities using State ID internally
            await this.loadCitiesForState(Number(selectedState.id));

            // Restore saved city by matching its name
            const selectedCity = this.cityList().find(
              c =>
                c.name?.trim().toLowerCase() ===
                savedCityName.toLowerCase()
            );

            this.branch.city = selectedCity?.name || savedCityName;
          } else {
            // State not found in master list
            this.cityList.set([]);
            this.branch.city = savedCityName;
          }
        } else {
          this.cityList.set([]);
          this.branch.city = savedCityName;
        }

      } else {
        this.alert.toastError(
          res.message || 'Failed to load branch details.'
        );
      }

    } catch {
      this.alert.toastError('Failed to load branch details.');
    } finally {
      this.isLoading.set(false);
      this.cdr.markForCheck();
    }
  }

  // ── Media Upload Handlers (same pattern as RegisterComponent) ────────────
  private validateImageFile(file: File, maxSizeBytes: number = this.MAX_IMAGE_SIZE_BYTES): boolean {
    if (!this.ALLOWED_IMAGE_TYPES.includes(file.type)) {
      this.alert.toastError('Only JPG, PNG, or WebP images are allowed.');
      return false;
    }
    if (file.size > maxSizeBytes) {
      const mb = (maxSizeBytes / (1024 * 1024)).toFixed(0);
      this.alert.toastError(`Image size must be less than ${mb} MB.`);
      return false;
    }
    return true;
  }

  private safeRevoke(url: string | null | undefined): void {
    if (url && url.startsWith('blob:')) {
      URL.revokeObjectURL(url);
    }
  }

  private revokeObjectUrls(): void {
    this.safeRevoke(this.clinicLogoPreview());
    this.safeRevoke(this.clinicBannerPreview());
    this.clinicMediaPreviews().forEach(p => this.safeRevoke(p.url));
  }

  triggerClinicLogoUpload(): void {
    this.clinicLogoInput()?.nativeElement.click();
  }

  onClinicLogoChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;

    this.cropSession.openSingle('branch-logo', 'branch-logo', file);
  }

  triggerClinicBannerUpload(): void {
    this.clinicBannerInput()?.nativeElement.click();
  }

  onClinicBannerChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;

    this.cropSession.openSingle('branch-banner', 'branch-banner', file);
  }

  triggerClinicMediaUpload(): void {
    this.clinicMediaInput()?.nativeElement.click();
  }

  onClinicMediaChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    const incoming = Array.from(input.files || []);
    input.value = '';
    if (!incoming.length) return;

    const remaining = this.CLINIC_MEDIA_MAX - this.clinicMediaFiles().length;
    if (remaining <= 0) {
      this.alert.toastError(`You can add at most ${this.CLINIC_MEDIA_MAX} photos.`);
      return;
    }

    if (incoming.length === 1) {
      this.cropSession.openBatch('branch-gallery', 'branch-gallery', [incoming[0]]);
      return;
    }

    const validFiles: File[] = [];
    for (const file of incoming) {
      if (validFiles.length >= remaining) {
        this.alert.toastError(`You can add at most ${this.CLINIC_MEDIA_MAX} photos. Remaining capacity: ${remaining}.`);
        break;
      }
      if (this.validateImageFile(file)) {
        validFiles.push(file);
      }
    }

    this.cropSession.openBatch('branch-gallery', 'branch-gallery', validFiles);
  }

  onCropperSaved(result: ImageCropResult): void {
    const target = this.cropSession.currentTarget();
    if (!target) return;

    const croppedFile = croppedBlobToFile(result);
    const previewUrl = URL.createObjectURL(croppedFile);

    switch (target) {
      case 'branch-logo': {
        this.safeRevoke(this.clinicLogoPreview());
        this.clinicLogoFile.set(croppedFile);
        this.clinicLogoPreview.set(previewUrl);
        break;
      }
      case 'branch-banner': {
        this.safeRevoke(this.clinicBannerPreview());
        this.clinicBannerFile.set(croppedFile);
        this.clinicBannerPreview.set(previewUrl);
        break;
      }
      case 'branch-gallery': {
        this.clinicMediaFiles.update((files) => [...files, croppedFile]);
        this.clinicMediaPreviews.update((previews) => [
          ...previews,
          { url: previewUrl, name: croppedFile.name },
        ]);
        break;
      }
    }

    this.cropSession.advance();
  }

  onCropperCancelled(): void {
    this.cropSession.close();
  }

  removeClinicMedia(index: number): void {
    const previews = [...this.clinicMediaPreviews()];
    const files = [...this.clinicMediaFiles()];
    this.safeRevoke(previews[index]?.url);
    files.splice(index, 1);
    previews.splice(index, 1);
    this.clinicMediaFiles.set(files);
    this.clinicMediaPreviews.set(previews);
  }

  clearAllClinicMedia(): void {
    this.clinicMediaPreviews().forEach(p => this.safeRevoke(p.url));
    this.clinicMediaFiles.set([]);
    this.clinicMediaPreviews.set([]);
  }

  // ── Specializations & Services Handlers (same pattern as Add Clinic) ─────
  toggleSpecializationDropdown(event: MouseEvent): void {
    event.stopPropagation();
    this.isSpecializationDropdownOpen.update(v => !v);
  }

  closeSpecializationDropdown(): void {
    this.isSpecializationDropdownOpen.set(false);
  }

  toggleSpecialization(specializationId: number): void {
    this.selectedSpecialities.update(ids =>
      ids.includes(specializationId)
        ? ids.filter(id => id !== specializationId)
        : [...ids, specializationId]
    );
  }

  isSpecializationSelected(id: number): boolean {
    return this.selectedSpecialities().includes(id);
  }

  removeSpecialization(id: number, event?: MouseEvent): void {
    if (event) event.stopPropagation();
    this.selectedSpecialities.update(ids => ids.filter(x => x !== id));
  }

  clearSpecializations(event?: MouseEvent): void {
    if (event) event.stopPropagation();
    this.selectedSpecialities.set([]);
  }

  getSpecializationName(id: number): string {
    return this.specializationMap.get(id) ?? '';
  }

  toggleService(id: number): void {
    this.selectedServiceIds.update(set => {
      const next = new Set(set);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  isServiceSelected(id: number): boolean {
    return this.selectedServiceIds().has(id);
  }

  // ── Add-On Services Handlers ─────────────────────────────────────────────
  saveAddonItem(): void {
    const name = this.addonName.trim();
    const price = Number(this.addonPrice);
    if (!name) {
      this.alert.toastWarning('Add-on name is required.');
      return;
    }
    if (isNaN(price) || price < 0) {
      this.alert.toastWarning('Add-on price cannot be negative.');
      return;
    }

    const list = [...this.branchAddOns()];
    const duplicate = list.some(
      (item, idx) => idx !== this.editingAddonIndex && item.addOnName.trim().toLowerCase() === name.toLowerCase()
    );
    if (duplicate) {
      this.alert.toastWarning(`Duplicate add-on '${name}' is not allowed.`);
      return;
    }

    if (this.editingAddonIndex !== null && list[this.editingAddonIndex]) {
      list[this.editingAddonIndex] = { ...list[this.editingAddonIndex], addOnName: name, price };
    } else {
      const entry = new ProviderAddon();
      entry.id = 0;
      entry.providerId = this.clinicId;
      entry.providerType = 'Clinic';
      entry.addOnName = name;
      entry.price = price;
      list.push(entry);
    }

    this.branchAddOns.set(list);
    this.resetAddonDraft();
  }

  editAddonItem(index: number): void {
    const item = this.branchAddOns()[index];
    if (!item) return;
    this.editingAddonIndex = index;
    this.addonName = item.addOnName;
    this.addonPrice = item.price;
  }

  removeAddonItem(index: number): void {
    this.branchAddOns.update(list => list.filter((_, i) => i !== index));
    if (this.editingAddonIndex === index) this.resetAddonDraft();
  }

  resetAddonDraft(): void {
    this.editingAddonIndex = null;
    this.addonName = '';
    this.addonPrice = 0;
  }

  // ── Availability Handlers ────────────────────────────────────────────────
  saveAvailabilityItem(): void {
    const dayOfWeek = this.normalizeDayOfWeek(this.availDay);
    const startTime = this.normalizeTime(this.availStartTime);
    const endTime = this.normalizeTime(this.availEndTime);

    if (startTime >= endTime) {
      this.alert.toastWarning('Start time must be earlier than end time.');
      return;
    }

    const list = [...this.branchAvailabilities()];
    const duplicate = list.some(
      (item, idx) =>
        idx !== this.editingAvailIndex &&
        item.dayOfWeek === dayOfWeek &&
        item.startTime === startTime &&
        item.endTime === endTime
    );
    if (duplicate) {
      this.alert.toastWarning('Duplicate availability window is not allowed.');
      return;
    }

    if (this.editingAvailIndex !== null && list[this.editingAvailIndex]) {
      list[this.editingAvailIndex] = {
        ...list[this.editingAvailIndex],
        dayOfWeek,
        startTime,
        endTime,
        isActive: this.availIsActive,
      };
    } else {
      list.push({ id: 0, dayOfWeek, startTime, endTime, isActive: this.availIsActive });
    }

    this.branchAvailabilities.set(list);
    this.resetAvailabilityDraft();
  }

  editAvailabilityItem(index: number): void {
    const item = this.branchAvailabilities()[index];
    if (!item) return;
    this.editingAvailIndex = index;
    this.availDay = item.dayOfWeek;
    this.availStartTime = item.startTime;
    this.availEndTime = item.endTime;
    this.availIsActive = item.isActive;
  }

  removeAvailabilityItem(index: number): void {
    this.branchAvailabilities.update(list => list.filter((_, i) => i !== index));
    if (this.editingAvailIndex === index) this.resetAvailabilityDraft();
  }

  resetAvailabilityDraft(): void {
    this.editingAvailIndex = null;
    // this.availDay = 1;
    this.availStartTime = '09:30:00';
    this.availEndTime = '10:00:00';
    this.availIsActive = true;
  }

  // ── Appointment Slot Handlers ────────────────────────────────────────────
  saveAppointmentSlotItem(): void {
    const dayOfWeek = this.normalizeDayOfWeek(this.slotDay);
    const startTime = this.normalizeTime(this.slotStartTime);
    const endTime = this.normalizeTime(this.slotEndTime);
    const maxCapacity = Number(this.slotMaxCapacity);

    if (startTime >= endTime) {
      this.alert.toastWarning('Start time must be earlier than end time for appointment slot.');
      return;
    }
    if (isNaN(maxCapacity) || maxCapacity <= 0) {
      this.alert.toastWarning('Max capacity must be at least 1.');
      return;
    }
    if (maxCapacity > 100) {
      this.alert.toastWarning('Max capacity cannot exceed 100.');
      return;
    }

    const list = [...this.branchAppointmentSlots()];
    const duplicate = list.some(
      (item, idx) =>
        idx !== this.editingSlotIndex &&
        item.dayOfWeek === dayOfWeek &&
        item.startTime === startTime &&
        item.endTime === endTime
    );
    if (duplicate) {
      this.alert.toastWarning('Duplicate appointment slot window is not allowed.');
      return;
    }

    if (this.slotIsActive) {
      const overlaps = list.some(
        (item, idx) =>
          idx !== this.editingSlotIndex &&
          item.isActive &&
          item.dayOfWeek === dayOfWeek &&
          startTime < item.endTime &&
          item.startTime < endTime
      );
      if (overlaps) {
        this.alert.toastWarning('Active appointment slots on the same day cannot overlap.');
        return;
      }
    }

    if (this.editingSlotIndex !== null && list[this.editingSlotIndex]) {
      list[this.editingSlotIndex] = {
        ...list[this.editingSlotIndex],
        dayOfWeek,
        startTime,
        endTime,
        maxCapacity,
        isActive: this.slotIsActive,
      };
    } else {
      list.push({ id: 0, dayOfWeek, startTime, endTime, maxCapacity, isActive: this.slotIsActive });
    }

    this.branchAppointmentSlots.set(list);
    this.resetSlotDraft();
  }

  editAppointmentSlotItem(index: number): void {
    const item = this.branchAppointmentSlots()[index];
    if (!item) return;
    this.editingSlotIndex = index;
    this.slotDay = item.dayOfWeek;
    this.slotStartTime = item.startTime;
    this.slotEndTime = item.endTime;
    this.slotMaxCapacity = Number(item.maxCapacity || 1);
    this.slotIsActive = item.isActive;
  }

  removeAppointmentSlotItem(index: number): void {
    this.branchAppointmentSlots.update(list => list.filter((_, i) => i !== index));
    if (this.editingSlotIndex === index) this.resetSlotDraft();
  }

  resetSlotDraft(): void {
    this.editingSlotIndex = null;
    // this.slotDay = 1;
    this.slotStartTime = '09:00:00';
    this.slotEndTime = '10:00:00';
    this.slotMaxCapacity = 1;
    this.slotIsActive = true;
  }

  getDayName(dayOfWeek: number): string {
    const normalized = this.normalizeDayOfWeek(dayOfWeek);
    return this.daysList.find(d => d.id === normalized)?.name ?? 'Monday';
  }

  formatTime(timeStr: string): string {
    if (!timeStr) return '';
    const [hStr, mStr] = timeStr.split(':');
    let hours = parseInt(hStr, 10);
    const minutes = mStr || '00';
    if (isNaN(hours)) return timeStr;
    const ampm = hours >= 12 ? 'PM' : 'AM';
    hours = hours % 12 || 12;
    return `${String(hours).padStart(2, '0')}:${minutes} ${ampm}`;
  }

  private normalizeDayOfWeek(day: any): number {
    const n = Number(day);
    if (isNaN(n) || n < 0) return 1;
    return n === 7 ? 0 : Math.min(6, n);
  }

  private normalizeTime(t: string): string {
    if (!t) return '09:00:00';
    const parts = t.split(':');
    const hh = (parts[0] || '00').padStart(2, '0');
    const mm = (parts[1] || '00').padStart(2, '0');
    const ss = (parts[2] || '00').padStart(2, '0');
    return `${hh}:${mm}:${ss}`;
  }

  validate(): boolean {
    if (!this.branch.branchName || this.branch.branchName.trim() === '') {
      this.alert.toastWarning('Please enter the branch name.');
      return false;
    }
    if (!this.branch.phone || this.branch.phone.trim() === '') {
      this.alert.toastWarning('Please enter primary phone number.');
      return false;
    }
    if (this.branch.email?.trim() && !isValidEmailAddress(this.branch.email)) {
      this.alert.toastWarning('Please enter a valid branch email address (e.g. name@gmail.com).');
      return false;
    }
    if (!this.branch.address || this.branch.address.trim() === '') {
      this.alert.toastWarning('Please enter the street address.');
      return false;
    }
    if (!this.branch.city || this.branch.city.trim() === '') {
      this.alert.toastWarning('Please enter the city.');
      return false;
    }
    if (!this.branch.stateName || this.branch.stateName.trim() === '') {
      this.alert.toastWarning('Please enter the state.');
      return false;
    }
    if (!this.branch.pincode || this.branch.pincode.trim() === '') {
      this.alert.toastWarning('Please enter the pincode.');
      return false;
    }
    if (this.branchAppointmentSlots().some((s) => Number(s.maxCapacity) < 1 || Number(s.maxCapacity) > 100)) {
      this.alert.toastWarning('Slot max capacity must be between 1 and 100.');
      return false;
    }
    if (
      this.branch.defaultConsultationFee !== null &&
      this.branch.defaultConsultationFee !== undefined &&
      (Number(this.branch.defaultConsultationFee) < 0 || Number(this.branch.defaultConsultationFee) > 10000)
    ) {
      this.alert.toastWarning('Consultation fee must be between 0 and ₹10,000.');
      return false;
    }
    if (!this.clinicId || this.clinicId <= 0) {
      this.alert.toastError('No valid clinic associated with this account.');
      return false;
    }
    return true;
  }

  private buildBranchFormData(): FormData {
    const formData = new FormData();
    if (this.isEditMode() && this.branchId > 0) {
      formData.append('Id', String(this.branchId));
    }
    formData.append('ClinicId', String(this.clinicId));
    formData.append('BranchName', this.branch.branchName.trim());
    if (this.branch.branchCode?.trim()) {
      formData.append('BranchCode', this.branch.branchCode.trim());
    }
    if (this.branch.phone?.trim()) {
      formData.append('Phone', this.branch.phone.trim());
    }
    if (this.branch.email?.trim()) {
      formData.append('Email', this.branch.email.trim());
    }
    if (this.branch.address?.trim()) {
      formData.append('Address', this.branch.address.trim());
    }
    if (this.branch.city?.trim()) {
      formData.append('City', this.branch.city.trim());
    }
    if (this.branch.stateName?.trim()) {
      formData.append('StateName', this.branch.stateName.trim());
    }
    if (this.branch.pincode?.trim()) {
      formData.append('Pincode', this.branch.pincode.trim());
    }
    formData.append('IsActive', String(this.branch.isActive));

    const logo = this.clinicLogoFile();
    if (logo) formData.append('LogoFile', logo);
    if (this.branch.logoUrl) formData.append('LogoUrl', this.branch.logoUrl);

    const banner = this.clinicBannerFile();
    if (banner) formData.append('BannerImageFile', banner);
    if (this.branch.bannerImageUrl) formData.append('BannerImageUrl', this.branch.bannerImageUrl);

    this.clinicMediaFiles().forEach((file, index) => {
      formData.append('ClinicMedia', file);
      formData.append(`ClinicGallery[${index}].Id`, '0');
      formData.append(`ClinicGallery[${index}].File`, file);
    });

    [...this.selectedServiceIds()].forEach((id, index) => {
      formData.append(`Services[${index}].ServiceId`, id.toString());
    });

    this.selectedSpecialities().forEach((id, index) => {
      formData.append(`Specializations[${index}].SpecializationId`, id.toString());
    });

    this.branchAddOns().forEach((item, index) => {
      formData.append(`AddOns[${index}].Id`, String(item.id || 0));
      formData.append(`AddOns[${index}].AddOnName`, item.addOnName.trim());
      formData.append(`AddOns[${index}].Price`, String(item.price));
    });

    this.branchAvailabilities().forEach((item, index) => {
      formData.append(`Availabilities[${index}].Id`, String(item.id || 0));
      formData.append(`Availabilities[${index}].DayOfWeek`, String(this.normalizeDayOfWeek(item.dayOfWeek)));
      formData.append(`Availabilities[${index}].StartTime`, this.normalizeTime(item.startTime));
      formData.append(`Availabilities[${index}].EndTime`, this.normalizeTime(item.endTime));
      formData.append(`Availabilities[${index}].IsActive`, String(item.isActive));
    });

    this.branchAppointmentSlots().forEach((item, index) => {
      formData.append(`AppointmentSlots[${index}].Id`, String(item.id || 0));
      formData.append(`AppointmentSlots[${index}].DayOfWeek`, String(this.normalizeDayOfWeek(item.dayOfWeek)));
      formData.append(`AppointmentSlots[${index}].StartTime`, this.normalizeTime(item.startTime));
      formData.append(`AppointmentSlots[${index}].EndTime`, this.normalizeTime(item.endTime));
      formData.append(`AppointmentSlots[${index}].MaxCapacity`, String(item.maxCapacity || 1));
      formData.append(`AppointmentSlots[${index}].IsActive`, String(item.isActive));
    });

    return formData;
  }

  async onSubmit(): Promise<void> {
    if (!this.canSaveBranch()) {
      this.alert.toastError('You have read-only permission. You cannot save branches.');
      return;
    }
    if (!this.validate()) return;

    this.branch.clinicId = this.clinicId;
    this.branch.id = this.isEditMode() ? this.branchId : 0;
    this.isSaving.set(true);

    try {
      const formData = this.buildBranchFormData();
      const res = await this.relationshipService.saveClinicBranch(formData);
      if (res.isSuccess) {
        try {
          const wsRes = await this.relationshipService.resolveWorkspaces();
          if (wsRes.isSuccess && wsRes.data) {
            this.authService.buildProfileOptions(wsRes.data, this.authService.getCurrentUser());
          }
        } catch {
          // Non-blocking workspace cache refresh
        }
        this.alert.toastSuccess(
          this.isEditMode() ? 'Branch updated successfully!' : 'Branch created successfully!'
        );
        this.router.navigate(['/clinic-dashboard/branches']);
      } else {
        this.alert.toastError(res.message || 'Failed to save branch.');
      }
    } catch {
      this.alert.toastError('An error occurred while saving the branch.');
    } finally {
      this.isSaving.set(false);
      this.cdr.markForCheck();
    }
  }

  clearForm(): void {
    this.revokeObjectUrls();
    if (this.isEditMode()) {
      this.clinicLogoFile.set(null);
      this.clinicLogoPreview.set(null);
      this.clinicBannerFile.set(null);
      this.clinicBannerPreview.set(null);
      this.clinicMediaFiles.set([]);
      this.clinicMediaPreviews.set([]);
      this.loadBranchDetails(this.branchId);
    } else {
      this.branch = {
        id: 0,
        clinicId: this.clinicId,
        branchName: '',
        branchCode: '',
        phone: '',
        email: '',
        address: '',
        city: '',
        stateName: '',
        pincode: '',
        isActive: true,
        defaultConsultationFee: null,
        operatingHours: '',
        logoUrl: null,
        bannerImageUrl: null,
      };
      this.clinicLogoFile.set(null);
      this.clinicLogoPreview.set(null);
      this.clinicBannerFile.set(null);
      this.clinicBannerPreview.set(null);
      this.clinicMediaFiles.set([]);
      this.clinicMediaPreviews.set([]);
      this.existingGallery.set([]);
      this.selectedSpecialities.set([]);
      this.selectedServiceIds.set(new Set<number>());
      this.branchAddOns.set([]);
      this.branchAvailabilities.set([]);
      this.branchAppointmentSlots.set([]);
      this.resetAddonDraft();
      this.resetAvailabilityDraft();
      this.resetSlotDraft();
    }
  }
}
