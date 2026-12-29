import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

// ─── User Roles ──────────────────────────────────────────────────────────────

export const role = {
    patient: 1,
    doctor: 2,
    clinic: 3,
};

export const UserRoles = {
    patient: 'User',
    doctor: 'Practitioner',
    clinic: 'Clinic',
};

// ─── Visit / Consultation Types ───────────────────────────────────────────────

export const VisitMode = {
    InClinic: 'In-Clinic',
    VideoCall: 'Video Call',
    HomeVisit: 'Home Visit',
};

export const ConsultationType = {
    Initial: 'Initial Assessment',
    FollowUp: 'Follow-Up',
    Discharge: 'Discharge',
};

// ─── Appointment / Booking Status ────────────────────────────────────────────

export const AppointmentStatus = {
    Scheduled: 'Scheduled',
    InProgress: 'In-Progress',
    Completed: 'Completed',
    Cancelled: 'Cancelled',
};

// ─── Payment Status ───────────────────────────────────────────────────────────

export const PaymentStatus = {
    Paid: 'Paid',
    Due: 'Due',
    PartiallyPaid: 'PartiallyPaid',
};

// ─── Pain Severity ────────────────────────────────────────────────────────────

export const PainSeverity = {
    Mild: 'Mild',
    Moderate: 'Moderate',
    Severe: 'Severe',
};

// ─── Condition Severity ───────────────────────────────────────────────────────

export const ConditionSeverity = {
    Mild: 'Mild',
    Moderate: 'Moderate',
    Severe: 'Severe',
};

// ─── Patient Status ───────────────────────────────────────────────────────────

export const PatientStatus = {
    Active: 'Active',
    Inactive: 'Inactive',
    Hold: 'Hold',
};

// ─── Inquiry Priority ─────────────────────────────────────────────────────────

export const InquiryPriority = {
    High: 'High',
    Medium: 'Medium',
    Low: 'Low',
};

// ─── Inquiry Source ───────────────────────────────────────────────────────────

export const InquirySource = {
    WalkIn: 'Walk-in',
    Phone: 'Phone',
    WhatsApp: 'WhatsApp',
    Referral: 'Referral',
    Online: 'Online',
};

// ─── KPI Period Filters ───────────────────────────────────────────────────────

export const StatsPeriod = {
    Day: 'day',
    Week: 'week',
    Month: 'month',
    Lifetime: 'lifetime',
};

// ─── Default Fee ─────────────────────────────────────────────────────────────

export const DefaultFee = 500;

// ─── Pagination ───────────────────────────────────────────────────────────────

export const Pagination = {
    DefaultPageSize: 15,
    AllRecords: 2147483647,
};

// ─── Booking Reference Prefix ─────────────────────────────────────────────────

export const RefPrefix = {
    Booking: 'PHY',
    Patient: 'PT',
    Plan: 'PLN',
    Appointment: 'BKG',
};

// ─── Table Sort Helper ────────────────────────────────────────────────────────

export class TableSortHelper {
    currentSortColumn: string = '';
    currentSortDirection: 'asc' | 'desc' = 'asc';

    sort<T>(list: T[], column: string, dateColumns: string[] = ['createdDate', 'updatedDate']): T[] {
        if (this.currentSortColumn === column) {
            this.currentSortDirection = this.currentSortDirection === 'asc' ? 'desc' : 'asc';
        } else {
            this.currentSortColumn = column;
            this.currentSortDirection = 'asc';
        }

        return [...list].sort((a: any, b: any) => {
            let va = a[column];
            let vb = b[column];

            if (va == null) return 1;
            if (vb == null) return -1;

            if (dateColumns.includes(column)) {
                return this.currentSortDirection === 'asc'
                    ? new Date(va).getTime() - new Date(vb).getTime()
                    : new Date(vb).getTime() - new Date(va).getTime();
            }

            if (typeof va === 'number') {
                return this.currentSortDirection === 'asc' ? va - vb : vb - va;
            }

            return this.currentSortDirection === 'asc'
                ? va.toString().localeCompare(vb.toString())
                : vb.toString().localeCompare(va.toString());
        });
    }

    getSortIcon(column: string): string {
        if (this.currentSortColumn !== column) return 'fa-sort';
        return this.currentSortDirection === 'asc' ? 'fa-sort-up' : 'fa-sort-down';
    }
}

// ─── Date Helper ──────────────────────────────────────────────────────────────

export class DateHelper {
    /** Calculates age in years from a date string or Date object. */
    static calculateAge(dob: string | Date): number {
        if (!dob) return 0;
        const birth = new Date(dob);
        const today = new Date();
        let age = today.getFullYear() - birth.getFullYear();
        const m = today.getMonth() - birth.getMonth();
        if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) age--;
        return age;
    }
    static formatLocalDate(date: Date | string | null | undefined): string {
        if (!date) return '';
        const d = date instanceof Date ? date : new Date(date);
        if (isNaN(d.getTime())) return '';
        const year = d.getFullYear();
        const month = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');

        return `${year}-${month}-${day}`;
    }
    /** Formats a date to 'DD MMM YYYY' (e.g. 12 Sep 2026). */
    static formatDisplay(date: string | Date | null | undefined): string {
        if (!date) return '—';
        return new Date(date).toLocaleDateString('en-IN', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
        });
    }

    /** Returns today's date as 'YYYY-MM-DD' for date input default values. */
    static today(): string {
        return new Date().toISOString().substring(0, 10);
    }

    /** Extracts 'YYYY-MM-DD' for HTML <input type="date"> without UTC day shift. */
    static toDateInputValue(raw?: string | null): string {
        if (!raw) return '';
        const trimmed = raw.trim();
        if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) return trimmed.slice(0, 10);
        return DateHelper.formatLocalDate(trimmed);
    }

    /** Normalizes 'HH:mm', 'HH:mm:ss', or 'hh:mm AM/PM' to 'HH:mm' for <input type="time">. */
    static toTimeInputValue(raw?: string | null): string {
        if (!raw) return '';
        const trimmed = raw.trim();
        const ampmMatch = trimmed.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)$/i);
        if (ampmMatch) {
            let h = parseInt(ampmMatch[1], 10);
            const mm = ampmMatch[2];
            const period = ampmMatch[3].toUpperCase();
            if (period === 'PM' && h < 12) h += 12;
            if (period === 'AM' && h === 12) h = 0;
            return `${String(h).padStart(2, '0')}:${mm}`;
        }
        const parts = trimmed.split(':');
        if (parts.length >= 2) {
            const hh = parseInt(parts[0], 10);
            const mm = parts[1].slice(0, 2);
            if (!isNaN(hh)) return `${String(hh).padStart(2, '0')}:${mm.padStart(2, '0')}`;
        }
        return '';
    }

    /** Converts time input string to 'HH:mm:00' for backend TimeSpan binding. */
    static toApiTimeString(raw?: string | null): string {
        const hhmm = DateHelper.toTimeInputValue(raw);
        return hhmm ? `${hhmm}:00` : '';
    }

    /** Formats a time string into 12-hour 'hh:mm AM/PM' display text. */
    static formatDisplayTime(raw?: string | null): string {
        const hhmm = DateHelper.toTimeInputValue(raw);
        if (!hhmm) return raw?.trim() || '';
        const [hStr, mStr] = hhmm.split(':');
        let h = parseInt(hStr, 10);
        const ampm = h >= 12 ? 'PM' : 'AM';
        h = h % 12 || 12;
        return `${String(h).padStart(2, '0')}:${mStr} ${ampm}`;
    }
}

export interface ConsultancySlotOption {
    id: number;
    startTime: string;
    endTime: string;
    isActive: boolean;
}

/** Extracts active consultancy slots matching the target date's day-of-week (falling back to all active slots). */
export function extractAvailabilitySlotsForDate(
    rawData: any,
    date?: string | null
): ConsultancySlotOption[] {
    if (!rawData) return [];
    const rawGroups = Array.isArray(rawData) ? rawData : [rawData];

    let targetDayOfWeek: number | null = null;
    const dateVal = DateHelper.toDateInputValue(date);
    if (dateVal) {
        const [y, m, d] = dateVal.split('-').map(Number);
        const parsed = new Date(y, m - 1, d);
        if (!isNaN(parsed.getTime())) {
            targetDayOfWeek = parsed.getDay();
        }
    }

    const collectGroupSlots = (filterDay: number | null): ConsultancySlotOption[] => {
        const collected: ConsultancySlotOption[] = [];
        for (const group of rawGroups) {
            const groupDay = group?.dayOfWeek ?? group?.DayOfWeek;
            if (filterDay !== null && groupDay !== undefined && Number(groupDay) !== filterDay) {
                continue;
            }
            const slots = group?.slots ?? group?.Slots ?? [];
            for (const s of slots) {
                collected.push({
                    id: Number(s?.id ?? s?.Id ?? 0),
                    startTime: String(s?.startTime ?? s?.StartTime ?? ''),
                    endTime: String(s?.endTime ?? s?.EndTime ?? ''),
                    isActive: (s?.isActive ?? s?.IsActive ?? true) !== false,
                });
            }
        }
        return collected.filter(s => s.isActive && !!s.startTime);
    };

    const daySlots = collectGroupSlots(targetDayOfWeek);
    return daySlots.length > 0 ? daySlots : collectGroupSlots(null);
}

/** Finds the slot id whose start and end times match the given time values. */
export function findMatchingSlotId<T extends { startTime: string; endTime: string; id?: number; slotId?: number }>(
    slots: T[],
    startTime?: string | null,
    endTime?: string | null
): number | null {
    const startNorm = DateHelper.toTimeInputValue(startTime);
    const endNorm = DateHelper.toTimeInputValue(endTime);
    if (!startNorm) return null;
    const exact = slots.find(
        s =>
            DateHelper.toTimeInputValue(s.startTime) === startNorm &&
            (!endNorm || DateHelper.toTimeInputValue(s.endTime) === endNorm)
    );
    return exact ? (exact.slotId ?? exact.id ?? null) : null;
}

export function parsePositiveId(val: number | string | null | undefined): number | null {
    const num = val !== null && val !== undefined && val !== '' ? Number(val) : null;
    return num && !isNaN(num) && num > 0 ? num : null;
}

export function validateConsultancyUpdateInput(
    dateRaw?: string | null,
    startRaw?: string | null,
    endRaw?: string | null
): { error?: string; consultancyDate: string; startTime: string | null; endTime: string | null } {
    const consultancyDate = (dateRaw || '').trim();
    const startTime = DateHelper.toApiTimeString(startRaw) || null;
    const endTime = DateHelper.toApiTimeString(endRaw) || null;

    if (!consultancyDate) {
        return { error: 'Please select a consultancy date.', consultancyDate, startTime, endTime };
    }
    if ((startTime && !endTime) || (!startTime && endTime)) {
        return { error: 'Please enter both start time and end time.', consultancyDate, startTime, endTime };
    }
    if (startTime && endTime && startTime >= endTime) {
        return { error: 'End time must be after start time.', consultancyDate, startTime, endTime };
    }
    return { consultancyDate, startTime, endTime };
}

export function validateAppointmentRescheduleInput(
    dateRaw?: string | null,
    slotId?: number | null
): { error?: string; newAppointmentDate: string; newAppointmentSlotId: number } {
    const newAppointmentDate = DateHelper.toDateInputValue(dateRaw);
    const newAppointmentSlotId = parsePositiveId(slotId) ?? 0;

    if (!newAppointmentDate) {
        return { error: 'Please select an appointment date.', newAppointmentDate, newAppointmentSlotId };
    }
    if (newAppointmentSlotId <= 0) {
        return { error: 'Please select an appointment slot.', newAppointmentDate, newAppointmentSlotId };
    }
    return { newAppointmentDate, newAppointmentSlotId };
}

export function applyAppointmentRescheduleUpdate<
    T extends {
        appointmentId?: number;
        appointmentDate?: string;
        startTime?: string;
        endTime?: string;
        appointmentStatus?: string;
        assignedPractitionerId?: number | null;
    }
>(
    list: T[],
    appointmentId: number,
    newAppointmentDate: string,
    slot?: { startTime?: string; endTime?: string } | null,
    assignedPractitionerId?: number | null
): T[] {
    return list.map(a => {
        if (a.appointmentId !== appointmentId) return a;
        const startTime = slot?.startTime || a.startTime;
        const endTime = slot?.endTime || a.endTime;
        const timePart = DateHelper.toApiTimeString(startTime);
        return {
            ...a,
            appointmentDate: timePart ? `${newAppointmentDate}T${timePart}` : newAppointmentDate,
            startTime,
            endTime,
            appointmentStatus: 'Rescheduled',
            assignedPractitionerId:
                assignedPractitionerId && assignedPractitionerId > 0
                    ? assignedPractitionerId
                    : a.assignedPractitionerId,
        };
    });
}

export function closeBootstrapModal(
    modalId: string,
    isBrowser: boolean,
    closeBtn?: HTMLButtonElement | null,
    onHidden?: () => void
): void {
    if (isBrowser) {
        const el = document.getElementById(modalId);
        const bootstrapModal = (window as any)?.bootstrap?.Modal;
        if (el && bootstrapModal) {
            const modal = bootstrapModal.getInstance(el) ?? bootstrapModal.getOrCreateInstance(el);
            if (modal) {
                if (onHidden) {
                    el.addEventListener(
                        'hidden.bs.modal',
                        () => {
                            if (!el.classList.contains('show')) {
                                onHidden();
                            }
                        },
                        { once: true }
                    );
                }
                modal.hide();
                return;
            }
        }
        if (closeBtn) {
            closeBtn.disabled = false;
            closeBtn.click();
        }
    }
    onHidden?.();
}

// ─── Booking Reference Generator ─────────────────────────────────────────────

export class BookingHelper {
    /** Generates a unique reference like PHY-482917. */
    static generateRef(prefix: string = RefPrefix.Booking): string {
        const digits = Math.floor(100000 + Math.random() * 900000);
        return `${prefix}-${digits}`;
    }
}

// ─── Slug Helper ──────────────────────────────────────────────────────────────

export class SlugHelper {
    static create(name: string, id: number): string {
        if (!name) return `provider-${id}`;
        const clean = name.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
        return `${clean}-${id}`;
    }

    static extractId(slug: string | null | undefined): number | null {
        if (!slug) return null;
        if (/^\d+$/.test(slug)) return parseInt(slug, 10);
        const match = slug.match(/-(\d+)$/);
        return match ? parseInt(match[1], 10) : null;
    }
}

// ─── Strict Email Validation ──────────────────────────────────────────────────
// Allows any valid domain (e.g. gmail.com, outlook.com, company.co.in) while
// rejecting missing TLDs (user@gmail), 1-char TLDs (user@a.b), spaces,
// leading/trailing/consecutive dots, and invalid domain labels.
export const STRICT_EMAIL_REGEX =
    /^(?!.*\.\.)[A-Za-z0-9](?:[A-Za-z0-9._%+-]{0,62}[A-Za-z0-9])?@(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,24}$/;

export function isValidEmailAddress(value: string | null | undefined): boolean {
    const email = String(value ?? '').trim();
    if (!email || email.length > 254) {
        return false;
    }
    const atIndex = email.indexOf('@');
    if (atIndex <= 0 || atIndex > 64) {
        return false;
    }
    const local = email.slice(0, atIndex);
    if (local.startsWith('.') || local.endsWith('.') || local.includes('..')) {
        return false;
    }
    return STRICT_EMAIL_REGEX.test(email);
}

export function strictEmailValidator(): ValidatorFn {
    return (control: AbstractControl): ValidationErrors | null => {
        const value = String(control.value ?? '').trim();
        if (!value) {
            return null;
        }
        return isValidEmailAddress(value) ? null : { email: true };
    };
}
