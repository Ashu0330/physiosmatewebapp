import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../environment/environment';
import { Loader } from './loader';
import { SweetAlertService } from './sweet-alert.service';
import { AppMessage } from '../helper/app-message';
import { ApiResponse } from '../models/apiresponse';
import { ApiEndPoints } from '../helper/api-endpoints';

export interface ApiRequestOptions {
    showLoader?: boolean;
    skipLoader?: boolean;
}

@Injectable({
    providedIn: 'root'
})
export class ApiService {
    private http = inject(HttpClient);
    private loader = inject(Loader);
    private alert = inject(SweetAlertService);
    // Only shared, read-only reference lists. Never cache patient or slot data.
    private readonly referenceLists = new Map<string, {
        expires: number;
        request: Promise<ApiResponse<unknown>>;
    }>();

    private async getReferenceList<T>(path: string): Promise<ApiResponse<T>> {
        const cached = this.referenceLists.get(path);
        if (cached && cached.expires > Date.now()) {
            return structuredClone(await cached.request) as ApiResponse<T>;
        }
        const request = firstValueFrom(this.http.get<ApiResponse<T>>(environment.baseUrl + path));
        const entry = { request, expires: Date.now() + 300_000 };
        this.referenceLists.set(path, entry);
        try {
            const response = await request;
            if (!response.isSuccess || !Array.isArray(response.data)) {
                this.referenceLists.delete(path);
            }
            return structuredClone(response);
        } catch (error) {
            if (this.referenceLists.get(path) === entry) this.referenceLists.delete(path);
            throw error;
        }
    }

    private handleHttpError<T>(err: any): ApiResponse<T> {
        const status = Number(err?.status ?? 500) || 500;
        const message =
            err?.error?.message ||
            err?.error?.Message ||
            err?.error?.data?.denialReason ||
            err?.message ||
            AppMessage.ServerError;
        // 403 notifications are surfaced globally by authInterceptor.
        if (status !== 403) {
            this.alert.toastError(message);
        }
        return {
            isSuccess: false,
            message,
            data: err?.error?.data as T,
            responseCode: status,
        };
    }

    // ─── GET ────────────────────────────────────────────────────────────────────

    async Get<T>(apiUrl: string, options?: ApiRequestOptions): Promise<ApiResponse<T>> {
        const useLoader = options?.showLoader === true;
        if (useLoader) this.loader.startLoader();
        try {
            if (apiUrl === ApiEndPoints.GetAllState || apiUrl === ApiEndPoints.GetAllSpecialization) {
                return await this.getReferenceList<T>(apiUrl);
            }
            return await firstValueFrom(
                this.http.get<ApiResponse<T>>(`${environment.baseUrl}${apiUrl}`)
            );
        } catch (err: any) {
            return this.handleHttpError<T>(err);
        } finally {
            if (useLoader) this.loader.stopLoader();
        }
    }

    // ─── POST ───────────────────────────────────────────────────────────────────

    async Post<T>(apiUrl: string, data?: any, options?: ApiRequestOptions): Promise<ApiResponse<T>> {
        const useLoader = options?.showLoader === true;
        if (useLoader) this.loader.startLoader();
        try {
            return await firstValueFrom(
                this.http.post<ApiResponse<T>>(`${environment.baseUrl}${apiUrl}`, data ?? {})
            );
        } catch (err: any) {
            return this.handleHttpError<T>(err);
        } finally {
            if (useLoader) this.loader.stopLoader();
        }
    }

    // ─── PUT ────────────────────────────────────────────────────────────────────

    async Put<T>(apiUrl: string, data?: any, options?: ApiRequestOptions): Promise<ApiResponse<T>> {
        const useLoader = !options?.skipLoader;
        if (useLoader) this.loader.startLoader();
        try {
            return await firstValueFrom(
                this.http.put<ApiResponse<T>>(`${environment.baseUrl}${apiUrl}`, data ?? {})
            );
        } catch (err: any) {
            return this.handleHttpError<T>(err);
        } finally {
            if (useLoader) this.loader.stopLoader();
        }
    }

    // ─── DELETE ─────────────────────────────────────────────────────────────────

    async Delete<T>(apiUrl: string, confirmMessage: string = AppMessage.Delete, options?: ApiRequestOptions): Promise<ApiResponse<T>> {
        const confirm = await this.alert.confirmDelete('Are you sure?', confirmMessage);
        if (!confirm?.isConfirmed) {
            return { isSuccess: false, message: 'Operation cancelled', data: undefined as any, responseCode: 0 };
        }

        const useLoader = !options?.skipLoader;
        if (useLoader) this.loader.startLoader();
        try {
            return await firstValueFrom(
                this.http.delete<ApiResponse<T>>(`${environment.baseUrl}${apiUrl}`)
            );
        } catch (err: any) {
            return this.handleHttpError<T>(err);
        } finally {
            if (useLoader) this.loader.stopLoader();
        }
    }

    // ─── POST with FormData (file uploads) ──────────────────────────────────────

    async PostForm<T>(apiUrl: string, formData: FormData, options?: ApiRequestOptions): Promise<ApiResponse<T>> {
        const useLoader = !options?.skipLoader;
        if (useLoader) this.loader.startLoader();
        try {
            return await firstValueFrom(
                this.http.post<ApiResponse<T>>(`${environment.baseUrl}${apiUrl}`, formData)
            );
        } catch (err: any) {
            return this.handleHttpError<T>(err);
        } finally {
            if (useLoader) this.loader.stopLoader();
        }
    }
}
