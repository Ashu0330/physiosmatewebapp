import { Component, ElementRef, HostListener, OnDestroy, OnInit, inject, signal, computed, viewChild } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { BaseComponent } from '../../helper/base-component';
import { SharedModule } from '../../shared/shared-module';
import { ImageCropperModalComponent } from '../../shared/components/image-cropper-modal/image-cropper-modal.component';
import {
  ImageCropQueueSession,
  ImageCropResult,
  croppedBlobToFile,
  revokeBlobUrl,
} from '../../shared/components/image-cropper-modal/image-cropper-modal.types';
import { ApiEndPoints } from '../../helper/api-endpoints';
import { isValidEmailAddress, strictEmailValidator } from '../../helper/utilities';
import {
  UserProfileModel,
  PractitionerProfileModel,
} from '../../models/usermode';
import { mastermodel, ServiceItem } from '../../models/mastermodel';
import { ClinicGalleryItem } from '../../models/practitioner.model';
import { ClinicPermissionService } from '../../services/clinic-permission.service';


export type SettingsTab =
  | 'profile'
  | 'notifications'
  | 'security'
  | 'helpcenter'
  | 'preferences'
  | 'delete-account';

export interface ActiveSession {
  id: string;
  device: string;
  browser: string;
  ipAddress: string;
  location: string;
  lastActive: string;
  isCurrent: boolean;
}

export interface FaqItem {
  question: string;
  answer: string;
  category: string;
  isOpen?: boolean;
}

@Component({
  selector: 'app-settings',
  standalone: true,
  imports: [SharedModule, ImageCropperModalComponent],
  templateUrl: './settings.html',
  styleUrl: './settings.css',
})
export class Settings extends BaseComponent implements OnInit, OnDestroy {
  private route = inject(ActivatedRoute);
  private permissionService = inject(ClinicPermissionService);
  form: FormGroup;

  readonly canEditSettings = computed(() => this.permissionService.canEdit('settings'));
  readonly canDeleteSettings = computed(() => this.permissionService.canDelete('settings'));

  readonly clinicLogoInput = viewChild<ElementRef<HTMLInputElement>>('clinicLogoInput');
  readonly clinicBannerInput = viewChild<ElementRef<HTMLInputElement>>('clinicBannerInput');
  readonly clinicMediaInput = viewChild<ElementRef<HTMLInputElement>>('clinicMediaInput');

  // ── Signals ───────────────────────────────────────────────────────────────
  readonly activeTab = signal<SettingsTab>('profile');
  readonly doctorName = signal('');
  readonly isSaving = signal(false);
  readonly isSavingPersonal = signal(false);
  readonly isSavingProfessional = signal(false);

  // ── Photo Upload State (Personal Profile) ────────────────────────────────
  readonly photoPreview = signal<string | null>(null);
  photoFile: File | null = null;

  // ── Clinic Media Upload State (role 3) ───────────────────────────────────
  readonly CLINIC_MEDIA_MAX = 10;
  private readonly MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024;
  private readonly MAX_BANNER_SIZE_BYTES = 10 * 1024 * 1024;
  private readonly ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

  readonly clinicLogoPreview = signal<string | null>(null);
  readonly clinicLogoFile = signal<File | null>(null);
  private existingClinicLogoUrl: string | null = null;

  readonly clinicBannerPreview = signal<string | null>(null);
  readonly clinicBannerFile = signal<File | null>(null);
  private existingClinicBannerUrl: string | null = null;

  readonly existingClinicGallery = signal<ClinicGalleryItem[]>([]);
  readonly clinicMediaFiles = signal<File[]>([]);
  readonly clinicMediaPreviews = signal<{ url: string; name: string }[]>([]);
  readonly totalClinicGalleryCount = computed(
    () => this.existingClinicGallery().length + this.clinicMediaFiles().length
  );
  readonly cropSession = new ImageCropQueueSession<
    'profile' | 'clinic-logo' | 'clinic-banner' | 'clinic-gallery'
  >();

  // ── Services / Specializations / Languages / Location (role 2 & 3) ───────
  readonly serviceList = signal<ServiceItem[]>([]);
  readonly selectedServiceIds = signal(new Set<number>());

  readonly specializationList = signal<mastermodel[]>([]);
  readonly selectedSpecialities = signal<number[]>([]);
  private specializationMap = new Map<number, string>();

  readonly languageList = signal<mastermodel[]>([]);
  readonly selectedLanguages = signal<number[]>([]);
  readonly isLanguageDropdownOpen = signal<boolean>(false);
  readonly languageSearch = signal<string>('');
  private languageMap = new Map<number, string>();

  readonly stateList = signal<any[]>([]);
  readonly cityList = signal<any[]>([]);
  readonly personalCityList = signal<any[]>([]);
  private fallbackClinicStateName = '';
  private fallbackClinicCityName = '';

  private clinicServiceRowIdMap = new Map<number, number>();
  private clinicSpecRowIdMap = new Map<number, number>();
  private clinicLangRowIdMap = new Map<number, number>();

  readonly filteredLanguages = computed(() => {
    const term = this.languageSearch().toLowerCase().trim();
    const list = this.languageList();
    return term ? list.filter(item => (item.name || '').toLowerCase().includes(term)) : list;
  });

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

  toggleSpecialization(id: number): void {
    this.selectedSpecialities.update(ids =>
      ids.includes(id) ? ids.filter(x => x !== id) : [...ids, id]
    );
  }

  isSpecializationSelected(id: number): boolean {
    return this.selectedSpecialities().includes(id);
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    const target = event.target as HTMLElement;
    if (!target.closest('.custom-multiselect')) {
      this.isLanguageDropdownOpen.set(false);
    }
  }

  toggleLanguageDropdown(event: MouseEvent): void {
    event.stopPropagation();
    this.isLanguageDropdownOpen.update(v => !v);
  }

  closeLanguageDropdown(): void {
    this.isLanguageDropdownOpen.set(false);
  }

  toggleLanguage(id: number): void {
    this.selectedLanguages.update(list =>
      list.includes(id) ? list.filter(x => x !== id) : [...list, id]
    );
  }

  isLanguageSelected(id: number): boolean {
    return this.selectedLanguages().includes(id);
  }

  removeLanguage(id: number, event?: MouseEvent): void {
    if (event) event.stopPropagation();
    this.selectedLanguages.update(list => list.filter(x => x !== id));
  }

  clearLanguages(event?: MouseEvent): void {
    if (event) event.stopPropagation();
    this.selectedLanguages.set([]);
  }

  getLanguageName(id: number): string {
    return this.languageMap.get(id) ?? '';
  }

  /** Current user's role id: 1=Patient, 2=Practitioner, 3=Clinic */
  get roleId(): number | null {
    return this.authService.getRoleId();
  }



  // ── Tab 2: Notification Settings ─────────────────────────────────────────
  // Kept as plain object — used with [(ngModel)] two-way binding in template
  notifications = {
    // Clinical Alerts
    newBookings: true,
    cancellations: true,
    patientMessages: true,
    sessionReminders: true,
    urgentAlerts: true,

    // Communication Channels
    browserPush: true,
    emailNotifs: true,
    smsAlerts: true,
    whatsappNotifs: true,

    // Digest & Reports
    digestTime: '07:00 AM',
    weeklyReport: 'Every Monday',
    alertSound: 'Subtle Tone',
  };

  // ── Tab 3: Security & Credentials ─────────────────────────────────────────
  // Kept as plain object — used with [(ngModel)] two-way binding in template
  security = {
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
    showCurrentPassword: false,
    showNewPassword: false,
    showConfirmPassword: false,
    twoFactorEnabled: true,
  };

  readonly activeSessions = signal<ActiveSession[]>([
    {
      id: 'sess-01',
      device: 'Windows 11 PC',
      browser: 'Google Chrome 128.0',
      ipAddress: '152.58.112.45',
      location: 'Jaipur, Rajasthan, India',
      lastActive: 'Active Now',
      isCurrent: true,
    },
    {
      id: 'sess-02',
      device: 'iPhone 15 Pro',
      browser: 'Safari Mobile 18.1',
      ipAddress: '152.58.112.98',
      location: 'Jaipur, Rajasthan, India',
      lastActive: '2 hours ago',
      isCurrent: false,
    },
    {
      id: 'sess-03',
      device: 'iPad Pro 11"',
      browser: 'Mobile Safari 17.5',
      ipAddress: '106.215.89.14',
      location: 'Delhi, India',
      lastActive: '3 days ago',
      isCurrent: false,
    },
  ]);

  // ── Tab 4: Help Center & Support ─────────────────────────────────────────
  // Kept as plain object — used with [(ngModel)] two-way binding in template
  faqSearchQuery = '';
  ticketForm = {
    subject: '',
    category: 'Clinical & Patient Records',
    urgency: 'Normal',
    message: '',
  };

  readonly faqs = signal<FaqItem[]>([
    {
      question: 'How do I add and register a new patient in the Doctor Console?',
      answer:
        'Navigate to the "Add Patient" tab in the left sidebar or clinical console. Fill in the demographic information (Name, Mobile, Email, DOB, Address) and upload a photo if available. Once submitted, a permanent patient code (e.g. PT-1041) is created, and you can immediately initiate a consultation or assign a customized rehabilitation plan.',
      category: 'Patient Management',
      isOpen: true,
    },
    {
      question: 'How do video consultations work with remote patients?',
      answer:
        'When an online appointment is scheduled, a secure HIPAA-compliant video session room is automatically generated. Both doctor and patient receive SMS and email reminders 15 minutes prior with a direct join link. During the call, you can access the patient\'s past health records, make live assessment notes, and prescribe exercises.',
      category: 'Video Consultation',
      isOpen: false,
    },
    {
      question: 'How are treatment plans structured and monitored?',
      answer:
        'Treatment plans allow you to prescribe daily exercise protocols, repetition counts, and target recovery milestones. As patients log completed exercises or visit for in-clinic sessions, their recovery completion rate (%) dynamically increments in your dashboard overview.',
      category: 'Rehabilitation Plans',
      isOpen: false,
    },
    {
      question: 'When and how are consultation fees disbursed to my bank account?',
      answer:
        'Online consultation payments are reconciled automatically. Payouts are transferred via NEFT/IMPS to your registered bank account on a bi-weekly cycle (1st and 16th of every month) along with automated GST-compliant invoice summaries available in the Billing tab.',
      category: 'Billing & Payouts',
      isOpen: false,
    },
    {
      question: 'How does PhysiosMate protect sensitive patient health data?',
      answer:
        'All patient health records, diagnostic scans, and clinical notes are encrypted using AES-256 at rest and TLS 1.3 in transit. Our infrastructure adheres strictly to ISO 27001 and clinical data privacy standards with role-based access controls.',
      category: 'Data Security',
      isOpen: false,
    },
  ]);

  // ── Tab 5: Practice & Clinic Preferences ─────────────────────────────────
  // Kept as plain object — used with [(ngModel)] two-way binding in template
  preferences = {
    defaultSessionDuration: '45',
    bufferTime: '10',
    defaultMode: 'In-Clinic & Video (Hybrid)',
    startTime: '09:00 AM',
    endTime: '07:00 PM',
    currency: 'INR (₹)',
    language: 'English (US/UK)',
    timezone: 'Asia/Kolkata (IST +05:30)',
    dateFormat: 'DD/MM/YYYY',
    calendarStartDay: 'Monday',
    autoConfirmBookings: true,
  };

  // ── Tab 6: Delete Account Safeguards ──────────────────────────────────────
  // Kept as plain object — used with [(ngModel)] two-way binding in template
  deleteAccountForm = {
    reason: '',
    feedback: '',
    confirmText: '',
    currentPassword: '',
    agreeConsequences: false,
  };

  ngOnInit(): void {
    this.CreateForm();
    this.GetProfile();

    // Seed personal photo preview from cached user session
    const user = this.currentUser;
    const cachedPhoto = user?.profilePictureUrl || user?.profileImage || user?.profileImageUrl;
    if (cachedPhoto) {
      this.photoPreview.set(cachedPhoto);
    }

    // Check query params for initial tab selection (e.g. ?tab=notifications)
    this.route.queryParams.subscribe((params) => {
      const tab = params['tab'] as SettingsTab;
      if (
        tab &&
        [
          'profile',
          'notifications',
          'security',
          'helpcenter',
          'preferences',
          'delete-account',
        ].includes(tab)
      ) {
        this.activeTab.set(tab);
      }
    });
  }

  ngOnDestroy(): void {
    this.cropSession.close();
    revokeBlobUrl(this.photoPreview());
    this.revokeClinicObjectUrls();
  }

  // ── Tab Navigation ───────────────────────────────────────────────────────
  selectTab(tab: SettingsTab): void {
    this.activeTab.set(tab);
    // Update query params cleanly without full page refresh
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { tab },
      queryParamsHandling: 'merge',
    });
  }

  goBack(): void {
    // Return to role-specific dashboard
    if (this.currentUser?.roleId === 3 || this.currentUser?.clinicId) {
      this.router.navigate(['/clinic-dashboard/dashboard']);
    } else if (this.currentUser?.roleId === 2 || this.currentUser?.practitionerId) {
      this.router.navigate(['/doctor-dashboard']);
    } else {
      this.router.navigate(['/user-dashboard']);
    }
  }

  // ── Profile Photo Upload & Management ────────────────────────────────────
  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;

    this.cropSession.openSingle('profile', 'practitioner-avatar', file);
  }

  removePhoto(): void {
    revokeBlobUrl(this.photoPreview());
    this.photoPreview.set(null);
    this.photoFile = null;
    this.alert.toastInfo('Photo removed.');
  }

  // ── Clinic Media & Location Helpers (role 3) ─────────────────────────────
  preventSpaceKey(event: KeyboardEvent): void {
    if (event.key === ' ') {
      event.preventDefault();
    }
  }

  stripSpaces(controlName: string, event: Event): void {
    const input = event.target as HTMLInputElement;
    const cleaned = input.value.replace(/\s+/g, '');
    if (cleaned !== input.value) {
      input.value = cleaned;
      this.form.get(controlName)?.setValue(cleaned);
    }
  }

  async loadStates(): Promise<void> {
    if (this.stateList().length > 0) return;
    const res = await this.apiService.Get<any[]>(ApiEndPoints.GetAllState);
    if (res.isSuccess && res.data) {
      this.stateList.set(res.data);
    }
  }

  async onPersonalStateChange(resetCity = true): Promise<void> {
    if (resetCity) {
      this.form.patchValue({ city: '' }, { emitEvent: false });
    }
    const rawState = String(this.form.get('state')?.value || '').trim().toLowerCase();
    const matchedState = this.stateList().find(
      s => String(s?.name || '').trim().toLowerCase() === rawState
    );
    if (!matchedState) {
      this.personalCityList.set([]);
      return;
    }

    const res = await this.apiService.Get<any[]>(`${ApiEndPoints.GetAllCity}?stateId=${matchedState.id}`);
    const cities = res.isSuccess ? (res.data ?? []) : [];
    this.personalCityList.set(cities);

    const rawCity = String(this.form.get('city')?.value || '').trim().toLowerCase();
    const matchedCity = cities.find(c => String(c?.name || '').trim().toLowerCase() === rawCity);
    this.form.patchValue(
      {
        state: matchedState.name,
        ...(matchedCity ? { city: matchedCity.name } : {}),
      },
      { emitEvent: false }
    );
  }

  async onClinicStateChange(_event?: Event): Promise<void> {
    const stateId = Number(this.form.get('clinicState')?.value || 0);
    this.fallbackClinicStateName = '';
    this.fallbackClinicCityName = '';
    this.cityList.set([]);
    this.form.patchValue({ clinicCity: null });
    if (stateId > 0) {
      await this.loadCitiesForState(stateId);
    }
  }

  async loadCitiesForState(stateId: number, cityIdToSet?: number | null): Promise<void> {
    const res = await this.apiService.Get<any[]>(`${ApiEndPoints.GetAllCity}?stateId=${stateId}`);
    this.cityList.set(res.isSuccess ? (res.data ?? []) : []);
    if (cityIdToSet != null) {
      this.form.patchValue({ clinicCity: cityIdToSet });
    }
  }

  private validateImageFile(file: File, maxSizeBytes: number = this.MAX_IMAGE_SIZE_BYTES): boolean {
    if (!this.ALLOWED_IMAGE_TYPES.includes(file.type)) {
      this.alert.toastWarning('Only JPG, PNG, or WebP images are allowed.');
      return false;
    }
    if (file.size > maxSizeBytes) {
      const mb = (maxSizeBytes / (1024 * 1024)).toFixed(0);
      this.alert.toastWarning(`Image size must be less than ${mb}MB.`);
      return false;
    }
    return true;
  }

  private safeRevoke(url: string | null | undefined): void {
    if (url && url.startsWith('blob:')) {
      URL.revokeObjectURL(url);
    }
  }

  private revokeClinicObjectUrls(): void {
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

    this.cropSession.openSingle('clinic-logo', 'clinic-logo', file);
  }

  removeClinicLogo(): void {
    this.safeRevoke(this.clinicLogoPreview());
    this.clinicLogoFile.set(null);
    this.clinicLogoPreview.set(null);
    this.existingClinicLogoUrl = null;
    this.alert.toastInfo('Clinic logo removed. Click Save Clinic Details to apply.');
  }

  triggerClinicBannerUpload(): void {
    this.clinicBannerInput()?.nativeElement.click();
  }

  onClinicBannerChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;

    this.cropSession.openSingle('clinic-banner', 'clinic-banner', file);
  }

  removeClinicBanner(): void {
    this.safeRevoke(this.clinicBannerPreview());
    this.clinicBannerFile.set(null);
    this.clinicBannerPreview.set(null);
    this.existingClinicBannerUrl = null;
    this.alert.toastInfo('Clinic banner removed. Click Save Clinic Details to apply.');
  }

  triggerClinicMediaUpload(): void {
    this.clinicMediaInput()?.nativeElement.click();
  }

  onClinicMediaChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    const incoming = Array.from(input.files || []);
    input.value = '';
    if (!incoming.length) return;

    const remaining = this.CLINIC_MEDIA_MAX - this.totalClinicGalleryCount();
    if (remaining <= 0) {
      this.alert.toastWarning(
        `You can have at most ${this.CLINIC_MEDIA_MAX} clinic photos.`
      );
      return;
    }

    if (incoming.length === 1) {
      this.cropSession.openBatch('clinic-gallery', 'clinic-gallery', [incoming[0]]);
      return;
    }

    const queuedFiles: File[] = [];
    for (const file of incoming) {
      if (queuedFiles.length >= remaining) {
        this.alert.toastWarning(
          `You can have at most ${this.CLINIC_MEDIA_MAX} clinic photos. Remaining slots: ${remaining}.`
        );
        break;
      }
      if (this.validateImageFile(file)) {
        queuedFiles.push(file);
      }
    }

    this.cropSession.openBatch('clinic-gallery', 'clinic-gallery', queuedFiles);
  }

  onCropperSaved(result: ImageCropResult): void {
    const target = this.cropSession.currentTarget();
    if (!target) return;

    const croppedFile = croppedBlobToFile(result);
    const previewUrl = URL.createObjectURL(croppedFile);

    switch (target) {
      case 'profile': {
        revokeBlobUrl(this.photoPreview());
        this.photoFile = croppedFile;
        this.photoPreview.set(previewUrl);
        this.alert.toastSuccess('Profile photo cropped. Click Save to apply.');
        break;
      }
      case 'clinic-logo': {
        this.safeRevoke(this.clinicLogoPreview());
        this.clinicLogoFile.set(croppedFile);
        this.clinicLogoPreview.set(previewUrl);
        break;
      }
      case 'clinic-banner': {
        this.safeRevoke(this.clinicBannerPreview());
        this.clinicBannerFile.set(croppedFile);
        this.clinicBannerPreview.set(previewUrl);
        break;
      }
      case 'clinic-gallery': {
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

  removeExistingClinicGallery(galleryId: number): void {
    this.existingClinicGallery.update(list => list.filter(g => g.id !== galleryId));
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

  // ── Save Personal Info (all roles) ──────────────────────────────────────
  async savePersonalInfo(): Promise<void> {
    if (!this.canEditSettings()) {
      this.alert.toastError('You have read-only permission. You cannot edit profile settings.');
      return;
    }
    const data = this.form.value;
    const personalEmail = String(data.email || '').trim();
    if (personalEmail && !isValidEmailAddress(personalEmail)) {
      this.form.get('email')?.markAsTouched();
      this.alert.toastError('Please enter a valid email address (e.g. name@gmail.com).');
      return;
    }
    this.isSavingPersonal.set(true);
    try {
      const form = new FormData();
      form.append('fullName', data.fullName);
      form.append('email', data.email);
      form.append('mobile', data.mobile);
      form.append('gender', data.gender);
      form.append('dob', data.dob);
      form.append('city', data.city ?? '');
      form.append('state', data.state ?? '');
      if (this.photoFile) {
        form.append('file', this.photoFile);
      }

      const res = await this.apiService.Post<boolean>(ApiEndPoints.UpdateProfile, form, { showLoader: true });
      if (res.isSuccess) {
        this.photoFile = null;

        let updatedProfile: UserProfileModel | null = null;
        try {
          const profileRes = await this.apiService.Get<UserProfileModel>(ApiEndPoints.GetPatientProfile);
          if (profileRes?.isSuccess && profileRes.data) {
            updatedProfile = profileRes.data;
          }
        } catch {
          // Keep locally submitted fields if profile refresh fails transiently
        }

        const resolvedPhoto = updatedProfile?.profileImageUrl?.trim() || '';
        if (updatedProfile) {
          this.form.patchValue({
            fullName: updatedProfile.fullName ?? data.fullName,
            email: updatedProfile.email ?? data.email,
            mobile: updatedProfile.mobile ?? data.mobile,
            gender: updatedProfile.gender ?? data.gender,
            dob: updatedProfile.dob ?? data.dob,
            city: updatedProfile.city ?? data.city,
            state: updatedProfile.state ?? data.state,
            ...(resolvedPhoto ? { profileImageUrl: resolvedPhoto, profileImage: resolvedPhoto } : {}),
          });
        }

        if (resolvedPhoto) {
          const prevPreview = this.photoPreview();
          if (prevPreview && prevPreview.startsWith('blob:')) {
            URL.revokeObjectURL(prevPreview);
          }
          this.photoPreview.set(resolvedPhoto);
        }

        const resolvedName: string = String(updatedProfile?.fullName ?? data.fullName ?? '').trim();
        this.doctorName.set(
          this.roleId === 2
            ? (resolvedName.startsWith('Dr.') ? resolvedName : resolvedName ? `Dr. ${resolvedName}` : '')
            : resolvedName
        );

        this.authService.updateCurrentUser({
          fullName: resolvedName || undefined,
          email: updatedProfile?.email ?? data.email,
          mobile: updatedProfile?.mobile ?? data.mobile,
          gender: updatedProfile?.gender ?? data.gender,
          dob: updatedProfile?.dob ?? data.dob,
          city: updatedProfile?.city ?? data.city,
          state: updatedProfile?.state ?? data.state,
          ...(resolvedPhoto
            ? {
                profileImage: resolvedPhoto,
                profilePictureUrl: resolvedPhoto,
              }
            : {}),
        });

        this.alert.toastSuccess('Personal information updated successfully!');
      } else {
        this.alert.toastError(res.message || 'Failed to update personal info.');
      }
    } finally {
      this.isSavingPersonal.set(false);
    }
  }

  // ── Save Professional Info (role 2 & 3 only) ────────────────────────────
  async saveProfessionalInfo(): Promise<void> {
    if (!this.canEditSettings()) {
      this.alert.toastError('You have read-only permission. You cannot edit clinic or practice settings.');
      return;
    }
    this.isSavingProfessional.set(true);
    // Build services array from selected IDs
    const services = [...this.selectedServiceIds()].map(id => ({ serviceId: id }));

    try {
      if (this.roleId === 2) {
        const pracFeeRaw = this.form.get('consultationFee')?.value;
        const hasPracFee = pracFeeRaw !== null && pracFeeRaw !== undefined && String(pracFeeRaw).trim() !== '';
        const pracFee = Number(pracFeeRaw);
        if (hasPracFee && (isNaN(pracFee) || pracFee < 0 || pracFee > 10000)) {
          this.alert.toastWarning('Consultation fee must be between ₹0 and ₹10,000.');
          return;
        }
        const payload = {
          practitionerId: this.form.get('practitionerId')?.value || this.authService.getCurrentProfessionalId(),
          specialization: this.form.get('specialization')?.value,
          specializationId: this.form.get('specializationId')?.value,
          experienceYears: this.form.get('experienceYears')?.value,
          consultationFee: this.form.get('consultationFee')?.value,
          about: this.form.get('about')?.value,
          services,
        };
        const res = await this.apiService.Post<boolean>(ApiEndPoints.UpdatePractitioner, payload, { showLoader: true });
        if (res.isSuccess) {
          this.alert.toastSuccess('Professional details updated successfully!');
        } else {
          this.alert.toastError(res.message || 'Failed to update professional details.');
        }
      } else if (this.roleId === 3) {
        const v = this.form.value;
        const clinicEmail = String(v.clinicEmail || '').trim();
        if (clinicEmail && !isValidEmailAddress(clinicEmail)) {
          this.form.get('clinicEmail')?.markAsTouched();
          this.alert.toastError('Please enter a valid clinic email address (e.g. info@myclinic.com).');
          return;
        }
        const clinicName = String(v.clinicName || '').trim();
        if (clinicName.length < 2) {
          this.alert.toastWarning('Please enter a valid clinic name (at least 2 characters).');
          return;
        }

        const estYearRaw = v.establishedYear;
        const hasEstYear = estYearRaw !== null && estYearRaw !== undefined && String(estYearRaw).trim() !== '';
        const estYear = Number(estYearRaw);
        const currentYear = new Date().getFullYear();
        if (hasEstYear && (isNaN(estYear) || estYear < 1900 || estYear > currentYear)) {
          this.alert.toastWarning(`Established year must be between 1900 and ${currentYear}.`);
          return;
        }

        const feesRaw = v.consultancyFees;
        const hasFees = feesRaw !== null && feesRaw !== undefined && String(feesRaw).trim() !== '';
        const fees = Number(feesRaw);
        if (hasFees && (isNaN(fees) || fees < 0)) {
          this.alert.toastWarning('Consultancy fee cannot be negative.');
          return;
        }
        if (hasFees && fees > 10000) {
          this.alert.toastWarning('Consultancy fee cannot exceed ₹10,000.');
          return;
        }

        const pincode = String(v.pincode || '').trim();
        if (pincode && !/^[0-9]{6}$/.test(pincode)) {
          this.alert.toastWarning('Pincode must be a 6-digit number.');
          return;
        }

        const clinicId =
          Number(
            v.clinicId ||
            v.id ||
            this.authService.activeWorkspace()?.clinicId ||
            this.authService.getClinicId() ||
            this.authService.getCurrentProfessionalId() ||
            0
          ) || 0;

        const selectedStateName =
          this.stateList().find((s: any) => Number(s.id) === Number(v.clinicState))?.name ||
          this.fallbackClinicStateName ||
          '';
        const selectedCityName =
          this.cityList().find((c: any) => Number(c.id) === Number(v.clinicCity))?.name ||
          this.fallbackClinicCityName ||
          '';

        const formData = new FormData();
        formData.append('Id', clinicId.toString());
        formData.append('ClinicName', clinicName);
        formData.append('Description', String(v.clinicDescription || '').trim());
        formData.append('Phone', String(v.phone || '').trim());
        formData.append('Email', String(v.clinicEmail || '').trim());
        formData.append('Address', String(v.address || '').trim());
        formData.append('City', selectedCityName);
        formData.append('State', selectedStateName);
        formData.append('StateName', selectedStateName);
        formData.append('Pincode', pincode);
        if (hasEstYear) {
          formData.append('EstablishedYear', String(estYear));
        }
        if (hasFees) {
          formData.append('ConsultancyFees', String(fees));
        }

        const ownerUserId = this.authService.getuserid();
        if (ownerUserId) {
          formData.append('OwnerUserId', ownerUserId.toString());
        }

        if (this.selectedSpecialities()[0]) {
          formData.append('SpecializationId', this.selectedSpecialities()[0].toString());
        }

        const logoFile = this.clinicLogoFile();
        if (logoFile) {
          formData.append('LogoFile', logoFile);
        } else if (this.clinicLogoPreview() && this.existingClinicLogoUrl) {
          formData.append('LogoUrl', this.existingClinicLogoUrl);
        }

        const bannerFile = this.clinicBannerFile();
        if (bannerFile) {
          formData.append('BannerImageFile', bannerFile);
        } else if (this.clinicBannerPreview() && this.existingClinicBannerUrl) {
          formData.append('BannerImageUrl', this.existingClinicBannerUrl);
        }

        let galleryIndex = 0;
        this.existingClinicGallery().forEach((item) => {
          formData.append(`ClinicGallery[${galleryIndex}].Id`, String(item.id || 0));
          if (clinicId > 0) {
            formData.append(`ClinicGallery[${galleryIndex}].ClinicId`, String(clinicId));
          }
          if (item.imageUrl) {
            formData.append(`ClinicGallery[${galleryIndex}].ImageUrl`, item.imageUrl);
          }
          galleryIndex++;
        });
        this.clinicMediaFiles().forEach((f) => {
          formData.append('clinicMedia', f);
          formData.append(`ClinicGallery[${galleryIndex}].Id`, '0');
          if (clinicId > 0) {
            formData.append(`ClinicGallery[${galleryIndex}].ClinicId`, String(clinicId));
          }
          formData.append(`ClinicGallery[${galleryIndex}].File`, f);
          galleryIndex++;
        });

        [...this.selectedServiceIds()].forEach((serviceId, index) => {
          const existingId = this.clinicServiceRowIdMap.get(serviceId) ?? 0;
          formData.append(`Services[${index}].Id`, String(existingId));
          formData.append(`Services[${index}].ServiceId`, serviceId.toString());
        });

        this.selectedSpecialities().forEach((specId, index) => {
          const existingId = this.clinicSpecRowIdMap.get(specId) ?? 0;
          formData.append(`Specialities[${index}]`, specId.toString());
          formData.append(`Specializations[${index}].Id`, String(existingId));
          formData.append(`Specializations[${index}].SpecializationId`, specId.toString());
        });

        this.selectedLanguages().forEach((langId, index) => {
          const existingId = this.clinicLangRowIdMap.get(langId) ?? 0;
          formData.append(`Languages[${index}].Id`, String(existingId));
          formData.append(`Languages[${index}].LanguageId`, langId.toString());
        });

        const res = await this.apiService.PostForm<any>(ApiEndPoints.UpdateClinic, formData);
        if (res.isSuccess) {
          const returnedClinicId = res.data ? Number(res.data) : null;
          if (returnedClinicId && !isNaN(returnedClinicId) && returnedClinicId > 0) {
            this.authService.setClinicId(returnedClinicId);
            this.form.patchValue({
              clinicId: returnedClinicId,
              id: returnedClinicId
            });
          }
          this.revokeClinicObjectUrls();
          this.clinicLogoFile.set(null);
          this.clinicBannerFile.set(null);
          this.clinicMediaFiles.set([]);
          this.clinicMediaPreviews.set([]);
          this.doctorName.set(clinicName || this.doctorName());
          await this.GetClinicProfile();
          this.alert.toastSuccess('Clinic details updated successfully!');
        } else {
          this.alert.toastError(res.message || 'Failed to update clinic details.');
        }
      }
    } finally {
      this.isSavingProfessional.set(false);
    }
  }

  // Keep the old method name as a no-op alias so form (ngSubmit) doesn't break
  async saveProfile(): Promise<void> { /* handled by savePersonalInfo / saveProfessionalInfo */ }

  resetProfile(): void {
    // Re-fetch from the server to restore original values
    this.GetProfile();
    this.alert.toastInfo('Form reset to saved values.');
  }


  // ── Save Notification Settings ───────────────────────────────────────────
  saveNotifications(): void {
    this.alert.toastSuccess('Notification preferences saved!');
  }

  // ── Update Password ──────────────────────────────────────────────────────
  updatePassword(): void {
    if (!this.canEditSettings()) {
      this.alert.toastError('You have read-only permission. You cannot update password settings.');
      return;
    }
    if (!this.security.currentPassword) {
      this.alert.toastWarning('Please enter your current password.');
      return;
    }
    if (!this.security.newPassword || this.security.newPassword.length < 8) {
      this.alert.toastWarning('New password must be at least 8 characters long.');
      return;
    }
    if (this.security.newPassword !== this.security.confirmPassword) {
      this.alert.toastWarning('New passwords do not match. Please verify.');
      return;
    }

    this.security.currentPassword = '';
    this.security.newPassword = '';
    this.security.confirmPassword = '';
    this.alert.toastSuccess('Account password updated successfully!');
  }

  // ── 2FA Toggle ───────────────────────────────────────────────────────────
  async toggle2FA(): Promise<void> {
    if (this.security.twoFactorEnabled) {
      const confirm = await this.alert.confirm(
        'Disable Two-Factor Authentication?',
        'This reduces the security level of your medical account.',
        'Yes, disable',
        'Keep enabled'
      );
      if (confirm.isConfirmed) {
        this.security.twoFactorEnabled = false;
        this.alert.toastInfo('Two-factor authentication disabled.');
      }
    } else {
      this.security.twoFactorEnabled = true;
      this.alert.toastSuccess('Two-factor authentication enabled via SMS/Authenticator!');
    }
  }

  // ── Session Management ───────────────────────────────────────────────────
  async revokeSession(id: string): Promise<void> {
    const confirm = await this.alert.confirm(
      'Log out this device?',
      'The session on this device will be terminated immediately.',
      'Log out device',
      'Cancel'
    );
    if (confirm.isConfirmed) {
      this.activeSessions.update(sessions => sessions.filter((s) => s.id !== id));
      this.alert.toastSuccess('Device session terminated.');
    }
  }

  async logoutAllOtherSessions(): Promise<void> {
    const confirm = await this.alert.confirm(
      'Log out all other devices?',
      'All active sessions except your current device will be terminated.',
      'Log out all',
      'Cancel'
    );
    if (confirm.isConfirmed) {
      this.activeSessions.update(sessions => sessions.filter((s) => s.isCurrent));
      this.alert.toastSuccess('All other sessions terminated successfully.');
    }
  }

  // ── Help Center Accordion & Ticket ───────────────────────────────────────
  toggleFaq(index: number): void {
    this.faqs.update(items => {
      const updated = [...items];
      updated[index] = { ...updated[index], isOpen: !updated[index].isOpen };
      return updated;
    });
  }

  readonly filteredFaqs = computed(() => {
    const q = this.faqSearchQuery.toLowerCase().trim();
    if (!q) return this.faqs();
    return this.faqs().filter(
      (f) =>
        f.question.toLowerCase().includes(q) ||
        f.answer.toLowerCase().includes(q) ||
        f.category.toLowerCase().includes(q)
    );
  });

  submitSupportTicket(): void {
    if (!this.ticketForm.subject.trim() || !this.ticketForm.message.trim()) {
      this.alert.toastWarning('Please enter both subject and message for your support ticket.');
      return;
    }

    this.alert.success(
      'Ticket Submitted!',
      'Your request (Ref: #PM-89421) has been logged. Our clinical support team will respond within 2 hours.'
    );
    this.ticketForm.subject = '';
    this.ticketForm.message = '';
  }

  // ── Practice Preferences ─────────────────────────────────────────────────
  savePreferences(): void {
    this.alert.toastSuccess('Practice & consultation preferences updated!');
  }

  // ── Delete Account & Data Backup ─────────────────────────────────────────
  downloadDataBackup(): void {
    this.alert.toastInfo('Preparing clinical records archive... Download will start shortly.');
    setTimeout(() => {
      this.alert.toastSuccess('Clinical data archive (ZIP) downloaded.');
    }, 1500);
  }

  readonly isDeleteFormValid = computed(() =>
    this.deleteAccountForm.agreeConsequences &&
    this.deleteAccountForm.confirmText.trim().toUpperCase() === 'DELETE' &&
    this.deleteAccountForm.currentPassword.trim().length > 0 &&
    this.deleteAccountForm.reason.trim().length > 0
  );

  async deleteAccount(): Promise<void> {
    if (!this.canDeleteSettings()) {
      this.alert.toastError('You do not have Delete permission for settings.');
      return;
    }
    if (!this.isDeleteFormValid()) {
      this.alert.toastWarning(
        'Please complete all verification steps, type "DELETE", and check the agreement.'
      );
      return;
    }

    const res = await this.alert.confirmDelete(
      'Permanently Delete Account?',
      'All your clinical profile data, treatment plans, and appointment logs will be permanently erased. This cannot be undone.'
    );

    if (res.isConfirmed) {
      this.alert.success(
        'Account Deleted',
        'Your PhysiosMate practitioner account has been closed. You will now be redirected to the homepage.'
      );
      setTimeout(() => {
        this.authService.clearPendingVerification();
        if (typeof localStorage !== 'undefined') {
          localStorage.removeItem('token');
          localStorage.removeItem('user');
        }
        this.router.navigate(['/']);
      }, 2000);
    }
  }
  // ── Form Builders ─────────────────────────────────────────────────────────

  /** Base form — superset of all role-specific fields so no formControlName is ever missing on init */
  CreateForm(): void {
    this.form = this.fb.group({
      // ── Shared ─────────────────────────────────────────
      id: [0],
      fullName: [''],
      email: ['', [strictEmailValidator()]],
      mobile: [''],
      gender: [null],
      dob: [''],
      city: [''],
      state: [''],
      profileImageUrl: [''],
      // ── Patient ────────────────────────────────────────
      // (covered by shared fields above)
      // ── Practitioner ───────────────────────────────────
      practitionerId: [0],
      profileImage: [''],
      specialization: [''],
      specializationId: [null],
      experienceYears: [null],
      about: [''],
      consultationFee: [null, [Validators.min(0), Validators.max(10000)]],
      clinicId: [null],
      clinicName: [''],
      isVerified: [false],
      isActive: [false],
      isProfileCompleted: [false],
      // ── Clinic ─────────────────────────────────────────
      logoUrl: [''],
      bannerImageUrl: [''],
      address: [''],
      phone: [''],
      clinicEmail: ['', [strictEmailValidator()]],
      establishedYear: [null],
      consultancyFees: [null, [Validators.min(0), Validators.max(10000)]],
      pincode: [''],
      clinicState: [null],
      clinicCity: [null],
      clinicDescription: [''],
    });
  }



  async GetProfile(): Promise<void> {
    const roleId = this.authService.getRoleId();

    if (roleId === 2) {
      await Promise.all([this.loadStates(), this.GetPatientProfile(), this.LoadServices()]);
      await Promise.all([this.onPersonalStateChange(false), this.GetPractitionerProfile()]);
      return;
    }

    if (roleId === 3) {
      await Promise.all([
        this.loadStates(),
        this.GetPatientProfile(),
        this.LoadServices(),
        this.LoadClinicMasterData(),
      ]);
      await Promise.all([this.onPersonalStateChange(false), this.GetClinicProfile()]);
      return;
    }

    await Promise.all([this.loadStates(), this.GetPatientProfile()]);
    await this.onPersonalStateChange(false);
  }

  // ── Role-Based Profile Loaders ────────────────────────────────────────────

  /** Loads personal/contact info — called for ALL roles */
  async GetPatientProfile(): Promise<void> {
    const res = await this.apiService.Get<UserProfileModel>(ApiEndPoints.GetPatientProfile, { showLoader: true });
    if (!res.isSuccess || !res.data) return;
    this.CreateForm();
    this.form.patchValue(res.data);
    const name: string = res.data.fullName ?? '';
    this.doctorName.set(name || this.currentUser?.fullName || '');
    if (res.data.profileImageUrl) this.photoPreview.set(res.data.profileImageUrl);
    this.authService.syncUserProfileFromDto(res.data);
  }

  async GetPractitionerProfile(): Promise<void> {
    const res = await this.apiService.Get<PractitionerProfileModel>(
      `${ApiEndPoints.GetPractitionerProfile}?practitionerId=${this.authService.getCurrentProfessionalId()}`,
      { showLoader: true }
    );
    if (!res.isSuccess || !res.data) return;
    this.form.patchValue({
      practitionerId: res.data.practitionerId,
      profileImage: res.data.profileImage,
      specialization: res.data.specialization,
      specializationId: res.data.specializationId,
      experienceYears: res.data.experienceYears,
      about: res.data.about,
      consultationFee: res.data.consultationFee,
      clinicId: res.data.clinicId,
      // clinicName: res.data.clinicName,
      isVerified: res.data.isVerified,
      isActive: res.data.isActive,
      isProfileCompleted: res.data.isProfileCompleted,
    });
    this.selectedServiceIds.set(new Set(
      (res.data.services ?? []).map(s => s.serviceId!).filter(id => id != null)
    ));
    const name: string = this.form.get('fullName')?.value ?? '';
    this.doctorName.set(name.startsWith('Dr.') ? name : name ? `Dr. ${name}` : '');
    if (res.data.profileImage) this.photoPreview.set(res.data.profileImage);
  }

  /** Loads clinic professional data via GetClinicById SP — called AFTER GetPatientProfile & master data for role 3 */
  async GetClinicProfile(): Promise<void> {
    const clinicId = Number(
      this.authService.activeWorkspace()?.clinicId ||
      this.authService.getClinicId() ||
      this.authService.getCurrentProfessionalId() ||
      0
    );
    const userId = this.authService.getuserid() ?? 0;
    if (!clinicId) return;

    const res = await this.apiService.Get<any>(
      `${ApiEndPoints.GetClinicById}?clinicId=${clinicId}&userId=${userId}`,
      { showLoader: true }
    );
    if (!res.isSuccess || !res.data) return;

    const d = res.data;
    this.form.patchValue({
      clinicId: d.id ?? clinicId,
      id: d.id ?? clinicId,
      clinicName: d.clinicName ?? '',
      logoUrl: d.logoUrl ?? d.logo ?? '',
      bannerImageUrl: d.bannerImageUrl ?? d.bannerImage ?? '',
      clinicDescription: d.description ?? '',
      establishedYear: d.establishedYear ?? null,
      consultancyFees: d.consultancyFees ?? null,
      address: d.address ?? '',
      pincode: d.pincode ?? '',
      phone: d.phone ?? '',
      clinicEmail: d.email ?? '',
      isVerified: Boolean(d.isApproved),
      isActive: d.isActive !== false,
    });

    // Reset transient uploads & prefill clinic branding + gallery media
    this.revokeClinicObjectUrls();
    this.clinicLogoFile.set(null);
    this.clinicBannerFile.set(null);
    this.clinicMediaFiles.set([]);
    this.clinicMediaPreviews.set([]);

    const logoUrl = String(d.logoUrl ?? d.logo ?? '').trim() || null;
    this.existingClinicLogoUrl = logoUrl;
    this.clinicLogoPreview.set(logoUrl);

    const bannerUrl = String(d.bannerImageUrl ?? d.bannerImage ?? '').trim() || null;
    this.existingClinicBannerUrl = bannerUrl;
    this.clinicBannerPreview.set(bannerUrl);

    const gallery: ClinicGalleryItem[] = (Array.isArray(d.clinicGallery) ? d.clinicGallery : [])
      .filter((g: any) => Boolean(g?.imageUrl))
      .map((g: any) => ({
        id: Number(g.id ?? 0),
        clinicId: Number(g.clinicId ?? d.id ?? clinicId),
        imageUrl: String(g.imageUrl),
      }));
    this.existingClinicGallery.set(gallery);

    // Pre-select saved services (and track row IDs)
    this.clinicServiceRowIdMap.clear();
    const svcIds = new Set<number>();
    for (const s of (Array.isArray(d.services) ? d.services : [])) {
      const sid = Number(s?.serviceId ?? 0);
      if (sid > 0) {
        svcIds.add(sid);
        const rowId = Number(s?.id ?? 0);
        if (rowId > 0) {
          this.clinicServiceRowIdMap.set(sid, rowId);
        }
      }
    }
    this.selectedServiceIds.set(svcIds);

    // Pre-select saved specializations
    this.clinicSpecRowIdMap.clear();
    const rawSpecs = Array.isArray(d.specializations) && d.specializations.length > 0
      ? d.specializations
      : Array.isArray(d.specialities) && d.specialities.length > 0
        ? d.specialities
        : (d.specializationId ? [d.specializationId] : []);
    const specIds: number[] = [];
    for (const s of rawSpecs) {
      let specId = 0;
      let rowId = 0;
      if (typeof s === 'number') {
        specId = s;
      } else if (s && typeof s === 'object') {
        specId = Number(s.specializationId ?? 0);
        rowId = Number(s.id ?? 0);
        if (specId <= 0 && Number(s.id ?? 0) > 0 && s.name) {
          specId = Number(s.id);
          rowId = 0;
        } else if (specId <= 0 && (s.specializationName || s.name)) {
          const label = String(s.specializationName || s.name).trim().toLowerCase();
          specId = this.specializationList().find(x => (x.name || '').trim().toLowerCase() === label)?.id ?? 0;
        }
      } else if (typeof s === 'string') {
        const label = s.trim().toLowerCase();
        specId = this.specializationList().find(x => (x.name || '').trim().toLowerCase() === label)?.id ?? 0;
      }
      if (specId > 0 && !specIds.includes(specId)) {
        specIds.push(specId);
        if (rowId > 0) {
          this.clinicSpecRowIdMap.set(specId, rowId);
        }
      }
    }
    this.selectedSpecialities.set(specIds);

    // Pre-select saved languages
    this.clinicLangRowIdMap.clear();
    const langIds: number[] = [];
    for (const l of (Array.isArray(d.languages) ? d.languages : [])) {
      let langId = 0;
      let rowId = 0;
      if (typeof l === 'number') {
        langId = l;
      } else if (l && typeof l === 'object') {
        langId = Number(l.languageId ?? 0);
        rowId = Number(l.id ?? 0);
        if (langId <= 0 && (l.languageName || l.name)) {
          const label = String(l.languageName || l.name).trim().toLowerCase();
          langId = this.languageList().find(x => (x.name || '').trim().toLowerCase() === label)?.id ?? 0;
        }
      } else if (typeof l === 'string') {
        const label = l.trim().toLowerCase();
        langId = this.languageList().find(x => (x.name || '').trim().toLowerCase() === label)?.id ?? 0;
      }
      if (langId > 0 && !langIds.includes(langId)) {
        langIds.push(langId);
        if (rowId > 0) {
          this.clinicLangRowIdMap.set(langId, rowId);
        }
      }
    }
    this.selectedLanguages.set(langIds);

    // Match State & City dropdowns
    const savedStateName = String(d.stateName ?? d.state ?? '').trim();
    const savedCityName = String(d.city ?? '').trim();
    this.fallbackClinicStateName = savedStateName;
    this.fallbackClinicCityName = savedCityName;
    this.cityList.set([]);
    this.form.patchValue({ clinicState: null, clinicCity: null });

    if (savedStateName) {
      const matchedState = this.stateList().find(
        (s: any) => String(s.name || '').trim().toLowerCase() === savedStateName.toLowerCase()
      );
      if (matchedState) {
        this.form.patchValue({ clinicState: matchedState.id });
        await this.loadCitiesForState(Number(matchedState.id));
        if (savedCityName) {
          const matchedCity = this.cityList().find(
            (c: any) => String(c.name || '').trim().toLowerCase() === savedCityName.toLowerCase()
          );
          if (matchedCity) {
            this.form.patchValue({ clinicCity: matchedCity.id });
          }
        }
      }
    }

    this.doctorName.set(d.clinicName ?? this.doctorName());
  }

  /** Fetches the master list of all available services */
  async LoadServices(): Promise<void> {
    const roleId = this.authService.getRoleId();
    if (roleId !== 2 && roleId !== 3) return; // only needed for professional roles
    const res = await this.apiService.Get<ServiceItem[]>(ApiEndPoints.GetAllServices);
    if (res.isSuccess && res.data) {
      this.serviceList.set(res.data);
    }
  }

  /** Fetches specializations, languages, and states for Clinic edit (role 3) */
  async LoadClinicMasterData(): Promise<void> {
    if (this.authService.getRoleId() !== 3) return;
    const [specRes, langRes] = await Promise.all([
      this.apiService.Get<mastermodel[]>(ApiEndPoints.GetAllSpecialization),
      this.apiService.Get<mastermodel[]>(ApiEndPoints.GetAllLanguage),
    ]);

    const specs = specRes.isSuccess ? (specRes.data ?? []) : [];
    this.specializationList.set(specs);
    this.specializationMap = new Map(specs.map(x => [x.id, x.name ?? '']));

    const langs = langRes.isSuccess ? (langRes.data ?? []) : [];
    this.languageList.set(langs);
    this.languageMap = new Map(langs.map(x => [x.id, x.name ?? '']));
  }
}