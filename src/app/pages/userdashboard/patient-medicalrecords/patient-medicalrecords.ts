import { HttpClient } from '@angular/common/http';
import { Component, OnInit, inject, input, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { MedicalReportItem, HealthReport, HealthReportViewModel } from '../../../models/usermode';
import { SweetAlertService } from '../../../services/sweet-alert.service';
import { SharedModule } from '../../../shared/shared-module';
import { ApiService } from '../../../services/api.service';
import { Authservice } from '../../../services/authservice';
import { ApiEndPoints } from '../../../helper/api-endpoints';
import { environment } from '../../../environment/environment';

@Component({
  selector: 'app-patient-medicalrecords',
  standalone: true,
  imports: [SharedModule],
  templateUrl: './patient-medicalrecords.html',
  styleUrl: './patient-medicalrecords.css',
})
export class PatientMedicalrecords implements OnInit {
  readonly currentUser = input<any>(null);
  private http = inject(HttpClient);
  private apiService = inject(ApiService);
  private authService = inject(Authservice);
  private sweetAlert = inject(SweetAlertService);

  readonly isLoading = signal<boolean>(false);
  readonly isUploading = signal<boolean>(false);
  readonly downloadingReportId = signal<string | null>(null);

  // Modal state
  readonly showUploadModal = signal<boolean>(false);
  readonly showReportViewerModal = signal<boolean>(false);
  readonly selectedReport = signal<MedicalReportItem | null>(null);
  readonly selectedUploadFile = signal<File | null>(null);

  readonly reportTitle = signal<string>('');
  readonly reportCategory = signal<MedicalReportItem['category']>('Assessment');
  readonly reportDate = signal<string>(this.getTodayIsoDate());

  readonly medicalReports = signal<MedicalReportItem[]>([]);

  private getTodayIsoDate(): string {
    return new Date().toISOString().split('T')[0];
  }

  ngOnInit(): void {
    void this.loadMedicalReports();
  }

  private resolvePatientId(reportFallback?: number | null): number {
    const cu = this.currentUser();
    const sessionUser = this.authService.getCurrentUser();
    const explicitPatientId = Number(
      cu?.patientId ??
      cu?.PatientId ??
      this.authService.getPatientId() ??
      sessionUser?.patientId ??
      sessionUser?.PatientId ??
      0
    );
    if (Number.isFinite(explicitPatientId) && explicitPatientId > 0) {
      return explicitPatientId;
    }
    return Number(
      reportFallback ??
      this.authService.getuserid() ??
      cu?.id ??
      0
    );
  }

  async loadMedicalReports(): Promise<void> {
    const patientId = this.resolvePatientId();
    if (!patientId || patientId <= 0) {
      this.medicalReports.set([]);
      this.isLoading.set(false);
      return;
    }

    this.isLoading.set(true);
    try {
      const res = await this.apiService.Post<HealthReport[]>(
        `${ApiEndPoints.GetHealthReport}?patientId=${patientId}`,
        undefined,
        { skipLoader: true }
      );
      if (res?.isSuccess && Array.isArray(res.data) && res.data.length > 0) {
        this.medicalReports.set(res.data.map(r => {
          const dateStr = r.uploadedAt
            ? new Date(r.uploadedAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
            : 'N/A';
          const filePath = r.filePath || '';
          const ext = filePath.split('?')[0].split('#')[0].split('.').pop()?.toLowerCase() || 'pdf';
          const isImg = ['jpg', 'jpeg', 'png', 'webp'].includes(ext);

          return {
            id: `REP-${r.id}`,
            reportId: r.id,
            patientId: r.patientId ?? patientId,
            title: r.reportName || 'Medical Report',
            category: 'Assessment',
            doctorName: 'Self Uploaded',
            date: dateStr,
            fileSize: isImg ? 'Image' : 'PDF Document',
            fileType: isImg ? 'image' : 'pdf',
            downloadUrl: filePath
          };
        }));
      } else {
        this.medicalReports.set([]);
      }
    } catch (e) {
      console.error('Error loading health reports', e);
      this.medicalReports.set([]);
    } finally {
      this.isLoading.set(false);
    }
  }

  openUploadModal(): void {
    this.reportTitle.set('');
    this.reportCategory.set('Assessment');
    this.reportDate.set(this.getTodayIsoDate());
    this.selectedUploadFile.set(null);
    this.showUploadModal.set(true);
  }

  closeUploadModal(): void {
    this.showUploadModal.set(false);
    this.selectedUploadFile.set(null);
  }

  onFileSelected(event: Event): void {
    const inputEl = event.target as HTMLInputElement;
    if (inputEl.files && inputEl.files.length > 0) {
      const file = inputEl.files[0];
      this.selectedUploadFile.set(file);
      if (!this.reportTitle().trim()) {
        this.reportTitle.set(file.name.replace(/\.[^/.]+$/, ''));
      }
    }
  }

  viewReport(report: MedicalReportItem): void {
    if (report.downloadUrl) {
      window.open(report.downloadUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    this.selectedReport.set(report);
    this.showReportViewerModal.set(true);
  }

  closeReportViewer(): void {
    this.showReportViewerModal.set(false);
    this.selectedReport.set(null);
  }

  async downloadReport(report: MedicalReportItem): Promise<void> {
    const reportId = Number(report.reportId || String(report.id || '').replace(/^REP-/i, '') || 0);
    const patientId = Number(report.patientId || this.resolvePatientId() || 0);
    if (!reportId || reportId <= 0 || !patientId || patientId <= 0) {
      this.sweetAlert.warning('Download Unavailable', 'Missing report or patient information.');
      return;
    }

    if (this.downloadingReportId() === report.id) {
      return;
    }

    this.downloadingReportId.set(report.id);
    try {
      const url = `${environment.baseUrl}${ApiEndPoints.DownloadHealthReport}?reportId=${reportId}&patientId=${patientId}`;
      const response = await firstValueFrom(
        this.http.get(url, { responseType: 'blob', observe: 'response' })
      );
      const blob = response.body;
      if (!blob || blob.size === 0) {
        this.sweetAlert.error('Download Failed', 'Empty file received from server.');
        return;
      }

      const fileName = this.extractDownloadFilename(
        response.headers.get('content-disposition'),
        report,
        blob.type
      );
      this.saveBlobAsFile(blob, fileName);
      // this.sweetAlert.toastSuccess(`Downloaded ${fileName}`);
    } catch (err: any) {
      console.error('Download health report error', err);
      this.sweetAlert.error('Download Failed');
    } finally {
      this.downloadingReportId.set(null);
    }
  }

  private extractDownloadFilename(
    contentDisposition: string | null,
    report: MedicalReportItem,
    mimeType: string
  ): string {
    if (contentDisposition) {
      const utf8Match = contentDisposition.match(/filename\*\s*=\s*(?:UTF-8'')?([^;\r\n]+)/i);
      if (utf8Match?.[1]) {
        try {
          return decodeURIComponent(utf8Match[1].trim().replace(/^["']|["']$/g, ''));
        } catch {
          // Fall through to standard filename or fallback title
        }
      }
      const basicMatch = contentDisposition.match(/filename\s*=\s*"?([^";\r\n]+)"?/i);
      if (basicMatch?.[1]?.trim()) {
        return basicMatch[1].trim();
      }
    }
    return this.buildDownloadFilename(report.title, report.downloadUrl || '', mimeType);
  }

  private buildDownloadFilename(title: string, url: string, mimeType: string): string {
    const baseName = (title || 'medical-report').replace(/[\\/:*?"<>|]+/g, '-').trim() || 'medical-report';
    const cleanUrl = url.split('?')[0].split('#')[0];
    const urlExtMatch = cleanUrl.match(/\.([a-z0-9]{2,5})$/i);
    const mimeExtMap: Record<string, string> = {
      'application/pdf': 'pdf',
      'image/jpeg': 'jpg',
      'image/jpg': 'jpg',
      'image/png': 'png',
      'image/webp': 'webp',
    };
    const mimeExt = mimeType ? mimeExtMap[mimeType.toLowerCase()] : '';
    const ext = urlExtMatch?.[1]?.toLowerCase() || mimeExt || '';
    if (!ext || baseName.toLowerCase().endsWith(`.${ext}`)) {
      return baseName;
    }
    return `${baseName}.${ext}`;
  }


  private saveBlobAsFile(blob: Blob, fileName: string): void {
    if (typeof document === 'undefined') return;
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = fileName;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  }

  printReport(): void {
    window.print();
  }

  async AddMedicalRecord(): Promise<void> {
    const uploadFile = this.selectedUploadFile();
    if (!uploadFile) {
      this.sweetAlert.warning('File Required', 'Please select a document or scan to upload.');
      return;
    }

    const title = this.reportTitle().trim();
    if (!title) {
      this.sweetAlert.warning('Title Required', 'Please enter a document title.');
      return;
    }

    const patientId = this.resolvePatientId();
    if (!patientId || patientId <= 0) {
      this.sweetAlert.error('Authentication Error', 'Please log in to upload medical records.');
      return;
    }

    // Prepare model payload matching backend HealthReportViewModel
    const formData = new FormData();
    formData.append('PatientId', patientId.toString());
    formData.append('ReportName', title || uploadFile.name);
    formData.append('File', uploadFile, uploadFile.name);

    this.isUploading.set(true);
    try {
      const result = await this.apiService.PostForm<boolean>(ApiEndPoints.AddHealthReport, formData);
      if (result.isSuccess) {
        this.sweetAlert.toastSuccess(result.message || 'Report uploaded successfully');
        this.closeUploadModal();
        await this.loadMedicalReports();
      } else {
        this.sweetAlert.error(result.message || 'Failed to upload report');
      }
    } catch (err: any) {
      console.error('Upload health report error', err);
      this.sweetAlert.error(err?.error?.message || err?.message || 'Unable to upload report. Please try again.');
    } finally {
      this.isUploading.set(false);
    }
  }
}
