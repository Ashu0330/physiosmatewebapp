import { signal } from '@angular/core';

export type ImageCropShape = 'circle' | 'rect';

export type ImageCropPresetKey =
  | 'practitioner-avatar'
  | 'clinic-logo'
  | 'clinic-banner'
  | 'clinic-gallery'
  | 'branch-logo'
  | 'branch-banner'
  | 'branch-gallery';

export interface ImageCropPreset {
  key: ImageCropPresetKey;
  label: string;
  description: string;
  shape: ImageCropShape;
  aspectRatio: number;
  maintainAspectRatio: boolean;
  resizeToWidth: number;
  resizeToHeight: number;
  onlyScaleDown: boolean;
  minWidth: number;
  minHeight: number;
  maxFileSizeBytes: number;
  imageQuality: number;
  defaultFileName: string;
}

export interface ImageCropResult {
  blob: Blob;
  fileName: string;
  mimeType: string;
  width: number;
  height: number;
}

export interface CropQueueItem<TTarget extends string = string> {
  file: File;
  target: TTarget;
  preset: ImageCropPresetKey;
  title?: string;
}

const MB = 1024 * 1024;

export const ALLOWED_CROP_IMAGE_TYPES: readonly string[] = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
];

export const IMAGE_CROP_PRESETS: Record<ImageCropPresetKey, ImageCropPreset> = {
  'practitioner-avatar': {
    key: 'practitioner-avatar',
    label: 'Profile Photo',
    description: 'Circular portrait crop (1:1 • max 512 × 512 px)',
    shape: 'circle',
    aspectRatio: 1,
    maintainAspectRatio: true,
    resizeToWidth: 512,
    resizeToHeight: 512,
    onlyScaleDown: true,
    minWidth: 100,
    minHeight: 100,
    maxFileSizeBytes: 5 * MB,
    imageQuality: 85,
    defaultFileName: 'profile-photo.webp',
  },
  'clinic-logo': {
    key: 'clinic-logo',
    label: 'Clinic Logo',
    description: 'Square logo crop (1:1 • max 512 × 512 px)',
    shape: 'rect',
    aspectRatio: 1,
    maintainAspectRatio: true,
    resizeToWidth: 512,
    resizeToHeight: 512,
    onlyScaleDown: true,
    minWidth: 100,
    minHeight: 100,
    maxFileSizeBytes: 5 * MB,
    imageQuality: 88,
    defaultFileName: 'clinic-logo.webp',
  },
  'clinic-banner': {
    key: 'clinic-banner',
    label: 'Clinic Banner',
    description: 'Wide banner crop (3:1 • recommended 1200 × 400 px)',
    shape: 'rect',
    aspectRatio: 3,
    maintainAspectRatio: true,
    resizeToWidth: 1200,
    resizeToHeight: 400,
    onlyScaleDown: true,
    minWidth: 400,
    minHeight: 134,
    maxFileSizeBytes: 10 * MB,
    imageQuality: 85,
    defaultFileName: 'clinic-banner.webp',
  },
  'clinic-gallery': {
    key: 'clinic-gallery',
    label: 'Clinic Gallery Photo',
    description: 'Square gallery tile crop (1:1 • max 1024 × 1024 px)',
    shape: 'rect',
    aspectRatio: 1,
    maintainAspectRatio: true,
    resizeToWidth: 1024,
    resizeToHeight: 1024,
    onlyScaleDown: true,
    minWidth: 150,
    minHeight: 150,
    maxFileSizeBytes: 5 * MB,
    imageQuality: 85,
    defaultFileName: 'clinic-gallery.webp',
  },
  'branch-logo': {
    key: 'branch-logo',
    label: 'Branch Logo',
    description: 'Square logo crop (1:1 • max 512 × 512 px)',
    shape: 'rect',
    aspectRatio: 1,
    maintainAspectRatio: true,
    resizeToWidth: 512,
    resizeToHeight: 512,
    onlyScaleDown: true,
    minWidth: 100,
    minHeight: 100,
    maxFileSizeBytes: 5 * MB,
    imageQuality: 88,
    defaultFileName: 'branch-logo.webp',
  },
  'branch-banner': {
    key: 'branch-banner',
    label: 'Branch Banner',
    description: 'Wide banner crop (3:1 • recommended 1200 × 400 px)',
    shape: 'rect',
    aspectRatio: 3,
    maintainAspectRatio: true,
    resizeToWidth: 1200,
    resizeToHeight: 400,
    onlyScaleDown: true,
    minWidth: 400,
    minHeight: 134,
    maxFileSizeBytes: 10 * MB,
    imageQuality: 85,
    defaultFileName: 'branch-banner.webp',
  },
  'branch-gallery': {
    key: 'branch-gallery',
    label: 'Branch Gallery Photo',
    description: 'Square gallery tile crop (1:1 • max 1024 × 1024 px)',
    shape: 'rect',
    aspectRatio: 1,
    maintainAspectRatio: true,
    resizeToWidth: 1024,
    resizeToHeight: 1024,
    onlyScaleDown: true,
    minWidth: 150,
    minHeight: 150,
    maxFileSizeBytes: 5 * MB,
    imageQuality: 85,
    defaultFileName: 'branch-gallery.webp',
  },
};

/** Builds a `.webp` filename preserving the original base name where available. */
export function buildWebpFileName(originalName?: string | null, fallback = 'cropped-image.webp'): string {
  const clean = (originalName || '').trim();
  if (!clean) return fallback;
  const dotIdx = clean.lastIndexOf('.');
  const base = dotIdx > 0 ? clean.slice(0, dotIdx) : clean;
  const sanitized = base.replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '');
  return `${sanitized || 'image'}.webp`;
}

/** Wraps the cropped WebP Blob in a `File` for existing FormData S3/R2 endpoints. */
export function croppedBlobToFile(result: ImageCropResult): File {
  const mimeType = result.blob.type || result.mimeType || 'image/webp';
  return new File([result.blob], result.fileName, { type: mimeType });
}

/** Revokes a temporary browser object URL safely during cleanup. */
export function revokeBlobUrl(url: string | null | undefined): void {
  if (typeof URL !== 'undefined' && url && url.startsWith('blob:')) {
    URL.revokeObjectURL(url);
  }
}

/** Coordinates single-image and queued multi-image crop sessions via signals. */
export class ImageCropQueueSession<TTarget extends string> {
  readonly isOpen = signal<boolean>(false);
  readonly currentFile = signal<File | null>(null);
  readonly currentPreset = signal<ImageCropPresetKey>('practitioner-avatar');
  readonly currentTarget = signal<TTarget | null>(null);
  readonly queueIndex = signal<number>(0);
  readonly queueTotal = signal<number>(0);

  private pending: CropQueueItem<TTarget>[] = [];

  openSingle(target: TTarget, preset: ImageCropPresetKey, file: File): void {
    this.pending = [{ target, preset, file }];
    this.queueTotal.set(1);
    this.queueIndex.set(1);
    this.activateCurrent();
  }

  openBatch(target: TTarget, preset: ImageCropPresetKey, files: File[]): void {
    if (!files.length) return;
    this.pending = files.map((file) => ({ target, preset, file }));
    this.queueTotal.set(files.length);
    this.queueIndex.set(1);
    this.activateCurrent();
  }

  advance(): boolean {
    this.pending.shift();
    if (!this.pending.length) {
      this.close();
      return false;
    }
    this.queueIndex.update((n) => n + 1);
    this.activateCurrent();
    return true;
  }

  close(): void {
    this.pending = [];
    this.isOpen.set(false);
    this.currentFile.set(null);
    this.currentTarget.set(null);
    this.queueIndex.set(0);
    this.queueTotal.set(0);
  }

  private activateCurrent(): void {
    const next = this.pending[0];
    if (!next) {
      this.close();
      return;
    }
    this.currentTarget.set(next.target);
    this.currentPreset.set(next.preset);
    this.currentFile.set(next.file);
    this.isOpen.set(true);
  }
}
