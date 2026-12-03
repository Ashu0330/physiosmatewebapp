import { isPlatformBrowser } from '@angular/common';
import { inject, Injectable, PLATFORM_ID } from '@angular/core';
import Swal, { SweetAlertIcon, SweetAlertOptions, SweetAlertResult } from 'sweetalert2';

const SSR_DISMISSED_RESULT: SweetAlertResult = {
  isConfirmed: false,
  isDenied: false,
  isDismissed: true,
};

@Injectable({
  providedIn: 'root'
})
export class SweetAlertService {
  private readonly platformId = inject(PLATFORM_ID);

  private fireSwal(options: SweetAlertOptions): Promise<SweetAlertResult> {
    if (!isPlatformBrowser(this.platformId)) {
      return Promise.resolve(SSR_DISMISSED_RESULT);
    }
    return Swal.fire(options);
  }

  success(title: string, text?: string): Promise<SweetAlertResult> {
    return this.fireSwal({ icon: 'success', title, text, confirmButtonColor: '#4f46e5' });
  }

  error(title: string, text?: string): Promise<SweetAlertResult> {
    return this.fireSwal({ icon: 'error', title, text, confirmButtonColor: '#ef4444' });
  }

  warning(title: string, text?: string): Promise<SweetAlertResult> {
    return this.fireSwal({ icon: 'warning', title, text, confirmButtonColor: '#f59e0b' });
  }

  info(title: string, text?: string): Promise<SweetAlertResult> {
    return this.fireSwal({ icon: 'info', title, text, confirmButtonColor: '#3b82f6' });
  }

  // --- Toast Notifications ---------------------------------------------------

  toast(icon: SweetAlertIcon, title: string, timer = 3000): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }
    const Toast = Swal.mixin({
      toast: true,
      position: 'top-end',
      showConfirmButton: false,
      timer,
      timerProgressBar: true,
      didOpen: (toast: HTMLElement) => {
        toast.addEventListener('mouseenter', Swal.stopTimer);
        toast.addEventListener('mouseleave', Swal.resumeTimer);
      }
    });
    Toast.fire({ icon, title });
  }

  toastSuccess(title: string, timer = 3000): void {
    this.toast('success', title, timer);
  }

  toastError(title: string, timer = 3000): void {
    this.toast('error', title, timer);
  }

  toastWarning(title: string, timer = 3000): void {
    this.toast('warning', title, timer);
  }

  toastInfo(title: string, timer = 3000): void {
    this.toast('info', title, timer);
  }

  // --- Confirmation Dialog ---------------------------------------------------

  confirm(
    title: string,
    text?: string,
    confirmButtonText = 'Yes, confirm',
    cancelButtonText = 'Cancel'
  ): Promise<SweetAlertResult> {
    return this.fireSwal({
      icon: 'warning',
      title,
      text,
      showCancelButton: true,
      confirmButtonColor: '#4f46e5',
      cancelButtonColor: '#6b7280',
      confirmButtonText,
      cancelButtonText
    });
  }

  confirmDelete(title = 'Are you sure?', text = 'This action cannot be undone.'): Promise<SweetAlertResult> {
    return this.fireSwal({
      icon: 'warning',
      title,
      text,
      showCancelButton: true,
      confirmButtonColor: '#ef4444',
      cancelButtonColor: '#6b7280',
      confirmButtonText: 'Yes, delete it!',
      cancelButtonText: 'Cancel'
    });
  }

  // --- Custom Alert ----------------------------------------------------------

  custom(options: SweetAlertOptions): Promise<SweetAlertResult> {
    return this.fireSwal(options);
  }

  // --- Loading / Progress ----------------------------------------------------

  showLoading(title = 'Please wait...', text?: string): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }
    Swal.fire({
      title,
      text,
      allowOutsideClick: false,
      allowEscapeKey: false,
      didOpen: () => Swal.showLoading()
    });
  }

  closeLoading(): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }
    Swal.close();
  }
}
