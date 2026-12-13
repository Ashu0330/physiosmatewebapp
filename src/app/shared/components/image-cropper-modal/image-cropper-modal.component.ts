import { CommonModule, isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  ElementRef,
  HostListener,
  OnDestroy,
  PLATFORM_ID,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import {
  ImageCroppedEvent,
  ImageCropperComponent,
  ImageTransform,
  LoadedImage,
} from 'ngx-image-cropper';
import {
  ALLOWED_CROP_IMAGE_TYPES,
  IMAGE_CROP_PRESETS,
  ImageCropPreset,
  ImageCropPresetKey,
  ImageCropResult,
  buildWebpFileName,
  revokeBlobUrl,
} from './image-cropper-modal.types';

const INITIAL_TRANSFORM: ImageTransform = {
  scale: 1,
  rotate: 0,
  flipH: false,
  flipV: false,
  translateH: 0,
  translateV: 0,
  translateUnit: 'px',
};

@Component({
  selector: 'app-image-cropper-modal',
  standalone: true,
  imports: [CommonModule, ImageCropperComponent],
  templateUrl: './image-cropper-modal.component.html',
  styleUrl: './image-cropper-modal.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ImageCropperModalComponent implements OnDestroy {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly cdr = inject(ChangeDetectorRef);
  readonly isBrowser = isPlatformBrowser(this.platformId);

  readonly isOpen = input<boolean>(false);
  readonly sourceFile = input<File | null>(null);
  readonly preset = input<ImageCropPresetKey | ImageCropPreset>('practitioner-avatar');
  readonly title = input<string | null>(null);
  readonly queueIndex = input<number>(0);
  readonly queueTotal = input<number>(0);

  readonly cropped = output<ImageCropResult>();
  readonly cancelled = output<void>();

  private readonly cropperRef = viewChild(ImageCropperComponent);
  private readonly replaceInput = viewChild<ElementRef<HTMLInputElement>>('replaceFileInput');

  readonly resolvedPreset = computed<ImageCropPreset>(() => {
    const p = this.preset();
    return typeof p === 'string' ? IMAGE_CROP_PRESETS[p] : p;
  });

  readonly modalTitle = computed<string>(() => {
    return this.title()?.trim() || `Crop ${this.resolvedPreset().label}`;
  });

  readonly activeFile = signal<File | undefined>(undefined);
  readonly transform = signal<ImageTransform>({ ...INITIAL_TRANSFORM });
  readonly zoomScale = signal<number>(1);
  readonly previewUrl = signal<string | null>(null);
  readonly croppedWidth = signal<number>(0);
  readonly croppedHeight = signal<number>(0);
  readonly croppedSizeKb = signal<number>(0);
  readonly isCropperReady = signal<boolean>(false);
  readonly isExporting = signal<boolean>(false);
  readonly validationError = signal<string | null>(null);

  private activePreviewObjectUrl: string | null = null;
  private latestCroppedEvent: ImageCroppedEvent | null = null;

  readonly canSave = computed<boolean>(() => {
    return (
      this.isBrowser &&
      this.isOpen() &&
      Boolean(this.activeFile()) &&
      this.isCropperReady() &&
      !this.validationError() &&
      !this.isExporting()
    );
  });

  readonly zoomPercent = computed<number>(() => Math.round(this.zoomScale() * 100));

  constructor() {
    effect(() => {
      const open = this.isOpen();
      const file = this.sourceFile();
      this.resolvedPreset();

      if (!this.isBrowser) {
        return;
      }

      if (!open) {
        this.resetEditorState();
        return;
      }

      if (file) {
        this.loadCandidateFile(file);
      } else {
        this.resetEditorState();
      }
    });
  }

  ngOnDestroy(): void {
    this.clearPreviewObjectUrl();
  }

  @HostListener('document:keydown.escape')
  onEscapeKey(): void {
    if (this.isBrowser && this.isOpen() && !this.isExporting()) {
      this.onCancel();
    }
  }

  private clearPreviewObjectUrl(): void {
    revokeBlobUrl(this.activePreviewObjectUrl);
    this.activePreviewObjectUrl = null;
    this.previewUrl.set(null);
  }

  private resetEditorState(): void {
    this.clearPreviewObjectUrl();
    this.latestCroppedEvent = null;
    this.activeFile.set(undefined);
    this.transform.set({ ...INITIAL_TRANSFORM });
    this.zoomScale.set(1);
    this.croppedWidth.set(0);
    this.croppedHeight.set(0);
    this.croppedSizeKb.set(0);
    this.isCropperReady.set(false);
    this.isExporting.set(false);
    this.validationError.set(null);
  }

  private validateFileMetadata(file: File, preset: ImageCropPreset): string | null {
    const mime = (file.type || '').toLowerCase();
    if (!ALLOWED_CROP_IMAGE_TYPES.includes(mime)) {
      return 'Unsupported image format. Please choose a JPG, PNG, or WebP file.';
    }

    if (file.size <= 0) {
      return 'The selected file is empty. Please choose a valid image.';
    }

    if (file.size > preset.maxFileSizeBytes) {
      const maxMb = (preset.maxFileSizeBytes / (1024 * 1024)).toFixed(0);
      const selectedMb = (file.size / (1024 * 1024)).toFixed(1);
      return `Image size (${selectedMb} MB) exceeds the ${maxMb} MB limit for ${preset.label}.`;
    }

    return null;
  }

  private loadCandidateFile(file: File): void {
    const preset = this.resolvedPreset();
    this.clearPreviewObjectUrl();
    this.latestCroppedEvent = null;
    this.transform.set({ ...INITIAL_TRANSFORM });
    this.zoomScale.set(1);
    this.croppedWidth.set(0);
    this.croppedHeight.set(0);
    this.croppedSizeKb.set(0);
    this.isCropperReady.set(false);

    const metadataError = this.validateFileMetadata(file, preset);
    if (metadataError) {
      this.activeFile.set(undefined);
      this.validationError.set(metadataError);
      return;
    }

    this.validationError.set(null);
    this.activeFile.set(file);
  }

  onImageLoaded(image: LoadedImage): void {
    const preset = this.resolvedPreset();
    const { width, height } = image.original.size;

    if (width < preset.minWidth || height < preset.minHeight) {
      this.clearPreviewObjectUrl();
      this.latestCroppedEvent = null;
      this.isCropperReady.set(false);
      this.validationError.set(
        `Image dimensions (${width} × ${height} px) are too small for ${preset.label}. Minimum required is ${preset.minWidth} × ${preset.minHeight} px.`
      );
      this.cdr.markForCheck();
      return;
    }

    this.validationError.set(null);
    this.cdr.markForCheck();
  }

  onCropperReady(): void {
    this.isCropperReady.set(true);
    this.cdr.markForCheck();
  }

  onLoadImageFailed(): void {
    this.clearPreviewObjectUrl();
    this.latestCroppedEvent = null;
    this.isCropperReady.set(false);
    this.validationError.set('Could not decode this image file. Please select a valid JPG, PNG, or WebP image.');
    this.cdr.markForCheck();
  }

  onImageCropped(event: ImageCroppedEvent): void {
    const nextUrl = event.objectUrl ?? null;
    if (this.activePreviewObjectUrl && this.activePreviewObjectUrl !== nextUrl) {
      revokeBlobUrl(this.activePreviewObjectUrl);
    }

    this.activePreviewObjectUrl = nextUrl;
    this.latestCroppedEvent = event;
    this.previewUrl.set(nextUrl);
    this.croppedWidth.set(event.width || 0);
    this.croppedHeight.set(event.height || 0);
    this.croppedSizeKb.set(event.blob ? Math.max(1, Math.round(event.blob.size / 1024)) : 0);
    this.cdr.markForCheck();
  }

  onTransformChange(next: ImageTransform): void {
    this.transform.set({ ...next });
    if (typeof next.scale === 'number' && !Number.isNaN(next.scale)) {
      this.zoomScale.set(Math.min(3, Math.max(1, Number(next.scale.toFixed(2)))));
    }
  }

  onZoomSliderChange(event: Event): void {
    const value = Number((event.target as HTMLInputElement).value);
    this.setZoom(value);
  }

  stepZoom(delta: number): void {
    this.setZoom(this.zoomScale() + delta);
  }

  private setZoom(rawScale: number): void {
    const clamped = Math.min(3, Math.max(1, Number(rawScale.toFixed(2))));
    this.zoomScale.set(clamped);
    this.transform.update((prev) => ({
      ...prev,
      scale: clamped,
    }));
  }

  onReset(): void {
    this.transform.set({ ...INITIAL_TRANSFORM });
    this.zoomScale.set(1);
    this.cropperRef()?.resetCropperPosition();
    queueMicrotask(() => {
      if (this.isBrowser && this.isOpen() && !this.validationError()) {
        void this.cropperRef()?.crop('blob');
      }
    });
  }

  triggerReplaceImage(): void {
    this.replaceInput()?.nativeElement.click();
  }

  onReplaceFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    this.loadCandidateFile(file);
  }

  onCancel(): void {
    if (this.isExporting()) return;
    this.resetEditorState();
    this.cancelled.emit();
  }

  onBackdropClick(event: MouseEvent): void {
    if (event.target === event.currentTarget) {
      this.onCancel();
    }
  }

  async onSave(): Promise<void> {
    if (!this.canSave()) return;
    const preset = this.resolvedPreset();
    const currentFile = this.activeFile();
    const cropper = this.cropperRef();

    this.isExporting.set(true);
    let freshEvent: ImageCroppedEvent | null = null;
    try {
      const pending = cropper?.crop('blob');
      freshEvent = pending ? await pending : null;
      const finalEvent = freshEvent ?? this.latestCroppedEvent;
      const blob = finalEvent?.blob ?? null;

      if (!blob) {
        this.validationError.set('Unable to export cropped image. Please try adjusting the crop or selecting another image.');
        return;
      }

      const fileName = buildWebpFileName(currentFile?.name, preset.defaultFileName);
      const result: ImageCropResult = {
        blob,
        fileName,
        mimeType: blob.type || 'image/webp',
        width: finalEvent?.width || preset.resizeToWidth,
        height: finalEvent?.height || preset.resizeToHeight,
      };

      revokeBlobUrl(freshEvent?.objectUrl);
      this.resetEditorState();
      this.cropped.emit(result);
    } catch {
      revokeBlobUrl(freshEvent?.objectUrl);
      this.validationError.set('Failed to generate cropped WebP image. Please try again.');
    } finally {
      this.isExporting.set(false);
      this.cdr.markForCheck();
    }
  }
}
