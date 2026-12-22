export interface DoctorPatient {
  id: string;
  patientCode: string; // e.g. "PT-1041"
  fullName: string;
  age: number;
  gender: string | '';
  phone: string;
  mobile?: string;
  email: string;
  primaryCondition?: string;
  status: 'Active' | 'Completed' | 'Pending';
  currentPlan?: string;
  sessionsCompleted: number;
  totalSessions: number;
  lastVisit: string;
  nextAppointment?: string;
  emergencyContact?: string;
  dob?: string;
  address?: string;
  city?: string;
  state?: string;
  photoUrl?: string;
  userId?: number;
  roleId?: number;
  redFlags?: string;
  relevantMedicalHistory?: string;
  allergies?: string;
  existingConditions?: string;
  initialComplaint?: string;
  initialNotes?: string;
  precautionNotes?: string[];
  notes?: string;
}

export interface DoctorTreatmentPhase {
  phaseNumber: number;
  phaseName: string;
  description: string;
  status: 'Completed' | 'Current' | 'Upcoming';
  targetDuration: string;
}

export interface DoctorTreatmentPlan {
  id: string;
  planCode: string; // e.g. "PLN-301"
  title: string;
  patientId: string;
  patientName: string;
  diagnosis: string;
  totalSessions: number;
  completedSessions: number;
  frequency: string; // e.g. "3x weekly"
  durationWeeks: number;
  status: 'In Progress' | 'Pending Approval' | 'Completed';
  statusType: 'in-progress' | 'pending' | 'completed';
  startDate: string;
  targetEndDate: string;
  progressPercent: number;
  phases: DoctorTreatmentPhase[];
  clinicalNotes: string;
  isExpanded?: boolean;
  userSubscriptionId?: number;
}

export interface DoctorAppointment {
  id: string;
  bookingCode: string;
  patientId: string;
  patientName: string;
  timeSlot: string; // e.g. "09:30 AM - 10:15 AM"
  date: string;
  visitType: 'In-Clinic' | 'Video Call';
  condition: string;
  sessionNumber: number;
  totalSessions: number;
  status: 'Scheduled' | 'In-Progress' | 'Completed';
  phone?: string;
}

export type DoctorStatsFilter = 'day' | 'week' | 'month' | 'lifetime';

export interface PractitionerOverviewDto {
  totalTreatment: number;
  completedTreatment: number;
  pendingTreatment: number;
  totalConsultancy: number;
  completedConsultancy: number;
  pendingConsultancy: number;
  pendingPayments: number;
  activePatients: number;
  newPatients: number;
  cashRevenue: number;
  onlineRevenue: number;
}

export interface DoctorStats {
  totalTreatment: number;
  completedTreatment: number;
  pendingTreatment: number;
  totalConsultancy: number;
  completedConsultancy: number;
  pendingConsultancy: number;
  totalAppointments: number;
  completedAppointments: number;
  pendingAppointments: number;
  cancelledAppointments: number;
  activePatients: number;
  newPatients: number;
  revenue: number;
  cashRevenue: number;
  onlineRevenue: number;
  pendingPayments: number;
  pendingPaymentCount: number;
  completionRate: number;
  averageRating: number;
  totalReviews: number;
  upcomingAppointments?: number;
  totalPatients?: number;
  activePlans?: number;
}

export interface NewPatientFormData {
  file?: File | null;
  photoPreview?: string;
  fullName: string;
  mobile?: string;
  email?: string;
  gender?: 'Male' | 'Female' | 'Other';
  dob?: string;
  address?: string;
  fees: number;
  visitType?: 'Consultancy' | 'Treatment' | 'Enquiry';
  visitFor?: 'Consultation' | 'Treatment' | 'Enquiry';
  visitMode?: 'Clinic' | 'Home';
  assignedPractitionerId?: number;
  consultationDate?: string;
  startTime?: string;
  endTime?: string;
  amount?: number;
  paymentMode?: 'Upi' | 'Cash' | 'Card';
  paymentStatus?: 'Paid' | 'Due' | 'PartiallyPaid';
  city?: string;
  state?: string;
  userId?: number;
  roleId?: number;
  height?: string;
  weight?: string;
  age?: number | null;
  phone?: string;
  primaryCondition?: string;
  initialComplaint?: string;
  existingConditions?: string;
  allergies?: string;
  referringDoctor?: string;
  redFlags?: string;
  relevantMedicalHistory?: string;
  initialNotes?: string;
  notes?: string;
  precautionNotes?: string[];
  emergencyContact?: string;
}

export interface DoctorConsultationRecord {
  id: string;
  consultationCode: string; // e.g. "CNS-501"
  patientId: string;
  patientCode: string;
  patientName: string;
  age: number;
  gender: 'Male' | 'Female' | 'Other';
  phone: string;
  email?: string;
  primaryCondition: string;
  chiefComplaint: string;
  date: string;
  time: string;
  consultationType: 'Initial Assessment' | 'Follow-up Visit' | 'Second Opinion' | 'Pre-Rehab Review';
  visitMode: 'In-Clinic' | 'Video Call' | 'Home Visit';
  fee: number;
  paymentStatus: 'Paid' | 'Due' | 'PartiallyPaid';
  paymentMethod: 'Cash' | 'UPI / QR' | 'Card' | 'Insurance';
  symptomsNotes: string;
  provisionalDiagnosis: string;
  painSeverity: 'Mild' | 'Moderate' | 'Severe';
  bp?: string;
  pulse?: string;
  romNotes?: string;
  treatmentGiven?: string;
  recommendedPlan?: string;
  clinicalAdvice: string;
  nextFollowUpDate?: string;
}

export interface DoctorInquiryOrAppointment {
  id: string;
  bookingCode: string; // e.g. "APT-801" or "INQ-201"
  entryType: 'appointment' | 'inquiry';
  patientId?: string;
  patientCode?: string;
  patientName: string;
  phone: string;
  email?: string;
  age?: number | null;
  gender?: 'Male' | 'Female' | 'Other';
  date: string;
  timeSlot?: string;
  visitType?: 'In-Clinic' | 'Video Call' | 'Home Visit';
  conditionOrInterest: string;
  notes?: string;
  status: 'Scheduled' | 'In-Progress' | 'Completed' | 'Open Lead' | 'Follow-up Needed' | 'Converted' | 'Cancelled';
  inquirySource?: 'Phone Call' | 'Walk-in' | 'WhatsApp' | 'Referral';
  followUpDate?: string;
  fee?: number;
  addOn?: { addOnId: number; addOnService: string }[];
}

// ── Consultation Search & Finalize ───────────────────────────────────────────

export interface PatientSearchItem {
  patientId: number;
  fullName: string;
  mobile: string;
  profileImage: string;
  email: string;
  gender: string;
  dob: string;
  age: number;
  city: string;
  state: string;
  address: string;
  firstVisitDate: string;
  lastVisitDate: string;
  isRegistered: boolean;
  isPrimaryProvider: boolean;
}

export interface AppointmentPatientSearchItem {
  patientId: number;
  profile?: string | null;
  fullName: string;
  mobile: string;
  profileImage?: string | null;
  email?: string | null;
  gender: string;
  dob?: string | null;
  age: number;
  isRegistered?: boolean;
  firstVisitDate?: string | null;
  lastVisitDate?: string | null;
  isPrimaryProvider?: boolean;
  city?: string | null;
  state?: string | null;
  address?: string | null;
  paymentStatus?: string | null;
  consultancyStatus?: string | null;
  consultancyDate?: string | null;
  appointmentStatus?: string | null;
  appointmentDate?: string | null;
  fees?: number | null;
  startTime?: string | null;
  endTime?: string | null;
  notes?: string | null;
}

export interface PatientAppointmentHistoryItem {
  id: number;
  patientId: number;
  patientName?: string | null;
  fullName?: string | null;
  mobile?: string | null;
  gender?: string | null;
  dob?: string | null;
  userId?: number;
  userName?: string | null;
  practitionerId?: number | null;
  practitionerName?: string | null;
  assignmentStatus?: string | null;
  clinicId?: number | null;
  clinicName?: string | null;
  assignedPractitionerId?: number | null;
  assignedPractitionerName?: string | null;
  userSubscriptionId?: number;
  sessionNumber?: number;
  providerType?: string | null;
  visitType?: string | null;
  providerId?: number | null;
  appointmentSlotId?: number | null;
  appointmentDate?: string;
  appointmentTime?: string | null;
  timeSlot?: string | null;
  startTime?: string | null;
  endTime?: string | null;
  status?: string;
  notes?: string | null;
  homeVisitAddress?: string | null;
  createdAt?: string;
  updatedAt?: string | null;
  treatments?: any[];
  billing?: any | null;
  amount?: number;
  paymentStatus?: string | null;
  paymentMethod?: string | null;
  paymentId?: number | null;
  hasAddOnTreatment?: boolean;
  addOnFees?: number;
  addOnPaymentStatus?: string | null;
  addOnPaymentId?: number | null;
  addOns?: AppointmentAddOnItem[];
}

export interface AppointmentAddOnItem {
  paymentId?: number | null;
  addOnId: number;
  treatmentAddOnMappingId?: number | null;
  addOnName: string;
  amount: number;
  paymentStatus?: string | null;
  paymentMethod?: string | null;
  paidAt?: string | null;
}

export interface PatientConsultancyBooking {
  bookingId: number;
  slotId: number;
  consultancyDate: string;
  dob: string;
  startTime: string;
  endTime: string;
  practitionerId: number | null;
  consultancyBookingId: number;
  amount: number;
  practitionerName: string | null;
  clinicId: number | null;
  clinicName: string | null;
  clinicAddress: string | null;
  status: string | null;
  notes: string | null;
  patientId: number;
  userId: number | null;
  bookedAt: string;
  patientName: string;
  consultancyfees: number | null;
  gender: string;
  visitType: string;
  homeVisitAddress: string | null;
  assignedPractitionerId: number | null;
  assignedPractitionerName: string | null;
  assignmentStatus: string;
  billing: any | null;
  chiefComplaint: string | null;
  clinicalFindings: string | null;
  provisionalDiagnosis: string | null;
  painSeverity: string | null;
  bloodPressure: string | null;
  pulse: string | null;
  treatmentGiven: string | null;
  clinicalAdvice: string | null;
  investigation: string | null;
}

export interface FinalizeConsultancyRequest {
  consultancyBookingId?: number;
  patientId?: number;
  clinicId?: number | null;
  branchId?: number | null;
  clinicBranchId?: number | null;
  practitionerId?: number | null;
  assignedPractitionerId?: number | null;
  chiefComplaint: string;
  clinicalFindings: string;
  provisionalDiagnosis: string;
  painSeverity: string;
  bloodPressure: string;
  pulse: string;
  treatmentGiven: string;
  clinicalAdvice: string;
  investigation: string;
}
export class PaymentSummary {
  id: number;
  patientId: number;
  referenceId: number;
  referenceType: string;
  providerType: string;
  providerId: number;
  amount: number;
  paymentStatus: string;
  paymentMethod: string;
  transactionId: number;
  paidAt: string;
  createdAt: string;
  serviceDate: string;
}
export class Payment {
  date: string;
  TotalAmount: number;
  totalPayments: number;
  Payments?: PaymentSummary[]
}
export class PatientConsultancyDetails {
  patientId: number;
  fullName: string;
  mobile: string;
  isRegistered: boolean;
  paymentStatus: string;
  consultancyStatus: string;
  consultancyDate: string;
  fees: number;
  path: string;
  // Payment modal fields
  consultancyId?: number;
  paymentId?: number;
  paymentMethod?: string;
  assignedPractitionerId?: number | null;
  clinicBranchId?: number | null;
  startTime: string;
  endTime: string;

}

// ── Book Appointment (Daily Treatment) ──────────────────────────────────────

export interface BookAppointmentRequest {
  patientId: number;
  userId: number;
  userSubscriptionId: number;
  appointmentSlotId: number;
  appointmentDate: string;
  homeVisitAddress?: string | null;
  visitType?: string | null;
  practitionerId: number;
  clinicId: number;
  clinicBranchId?: number | null;
  assignedPractitionerId: number | null;
  bookingType?: string | null;
  amount?: number | null;
  PaymentMethod?: string | null;
  paymentStatus?: string | null;
}

export interface BookConsultancyByProviderRequest {
  id?: number;
  slotId: number;
  userId?: number;
  status?: string | null;
  consultancydate: string;
  providerId?: number | null;
  providerType?: string | null;
  startTime?: string | null;
  endTime?: string | null;
  amount?: number | null;
  patientId: number;
  visitType?: string | null;
  homeVisitAddress?: string | null;
  assignedPractitionerId?: number | null;
  chiefComplaint?: string | null;
  clinicBranchId?: number | null;
  PaymentMethod?: string | null;
  paymentStatus?: string | null;
}

export interface AppointmentBookedResponse {
  appointmentId: number;
  doctorName: string;
  doctorImage?: string | null;
  planName: string;
  appointmentDate: string;
  dayName: string;
  startTime?: string | null;
  endTime?: string | null;
  sessionNumber: number;
  remainingSessions: number;
  totalSessions: number;
  status: string;
}

export interface CompleteAppointmentRequest {
  appointmentId: number;
  clinicId?: number | null;
  branchId?: number | null;
  clinicBranchId?: number | null;
  practitionerId?: number | null;
  assignedPractitionerId?: number | null;
  clinicalNotes?: string | null;
  addOn?: { addOnId: number; addOnService: string }[] | null;
}

export interface RescheduleAppointmentViewModel {
  appointmentId: number;
  patientId: number;
  userId: number;
  newAppointmentSlotId: number;
  assignedPractitionerId: number;
  newAppointmentDate: string;
}

export interface TodayAppointmentScheduleItem {
  patientId: number;
  consultancyId?: number;
  appointmentId?: number;
  paymentId?: number;
  profile?: string;
  fullName: string;
  mobile?: string;
  profileImage?: string;
  email?: string;
  gender?: string;
  dob?: string;
  age?: number;
  isRegistered: boolean;
  firstVisitDate?: string;
  lastVisitDate?: string;
  isPrimaryProvider?: boolean;
  visitType: string
  city?: string;
  state?: string;
  address?: string;
  paymentStatus?: string;
  paymentMethod?: string;
  addOnPaymentStatus?: string;
  addOnFees?: number;
  hasAddOnTreatment?: boolean;
  addOnPaymentId?: number;
  consultancyStatus?: string;
  consultancyDate?: string;
  appointmentStatus?: string;
  appointmentDate?: string;
  fees: number;
  startTime?: string;
  endTime?: string;
  totalCount?: number;
  notes?: string;
  addOns?: AppointmentAddOnItem[];
  assignedPractitionerId?: number | null;
  clinicBranchId?: number | null;
}

export interface ActivePaymentModalItem {
  patientId: number;
  fullName: string;
  mobile?: string;
  paymentId?: number;
  paymentStatus?: string;
  paymentMethod?: string;
  fees: number;
  serviceLabel?: string;
}

export interface PaymentSelectableItem {
  id: number;
  name: string;
  amount: number;
  isTreatment: boolean;
  isAlreadyPaid: boolean;
  selected: boolean;
}

export interface PaymentModel {
  paymentId: number;
  amount: number;
  status?: string | null;
  paymentMethod?: string | null;
  addOns?: PaymentAddOnModel[] | null;
}

export interface PaymentAddOnModel {
  paymentId: number;
  amount: number;
  status?: string | null;
  paymentMethod?: string | null;
}

export interface UserSubscriptionViewModel {
  id?: number;
  userId?: number;
  providerId?: number;
  clinicId?: number;
  clinicBranchId?: number | null;
  practitionerId?: number;
  providerType?: string;
  planId: number;
  planName?: string;
  price?: number;
  validityDays?: number;
  providerName?: string;
  totalSessions?: number;
  completedSessions?: number;
  remainingSessions?: number;
  isCurrent?: boolean;
  status?: string;
  startDate?: string | null;
  endDate?: string | null;
  daysRemaining?: number;
  patientId: number;
  paymentType?: string;
  paymentMethod?: string;
  paymentMode?: string;
  paymentStatus?: string;
  amount?: number;
  transactionId?: string;
}

export interface ProviderSubscriptionPlanItem {
  id: number;
  planName: string;
  totalSessions: number;
  validityDays: number;
  price: number;
  isPopular?: boolean;
  isActive?: boolean;
  providerType?: string;
  providerId?: number;
  expertiseId?: number | null;
  benefits?: Array<{ id?: number; planId?: number; title?: string; description?: string }>;
}

export interface WeeklyAppointmentSelectionViewModel {
  appointmentSlotId: number;
  appointmentDate: string;
  AssignedPractitionerId?: number | null;
}

export interface CreateWeeklyAppointmentsViewModel {
  userSubscriptionId: number;
  patientId?: number | null;
  clinicBranchId?: number | null;
  appointments: WeeklyAppointmentSelectionViewModel[];
}

export interface BookedWeeklyAppointmentItem {
  appointmentId: number;
  doctorName?: string;
  planName?: string;
  appointmentDate: string;
  dayName?: string;
  sessionNumber: number;
  remainingSessions: number;
  totalSessions: number;
  status: string;
}

export interface WeeklyAppointmentsBookedViewModel {
  totalBooked: number;
  remainingSessions: number;
  appointments: BookedWeeklyAppointmentItem[];
}

export interface SubscriptionSummaryDto {
  id: number;
  planId: number;
  planName: string;
  price: number;
  totalSessions: number;
  completedSessions: number;
  remainingSessions: number;
  providerType: string;
  providerId: number;
  providerName: string;
  status: string;
  startDate?: string | null;
  expiryDate?: string | null;
  amount: number;
}

export interface SlotTemplateDto {
  id: number;
  providerType?: string;
  providerId?: number;
  dayOfWeek: number;
  dayOfWeekName: string;
  startTime: string;
  endTime: string;
  maxCapacity: number;
  isActive: boolean;
}

export interface PatientAppointmentDetailsDto {
  id: number;
  patientId?: number;
  patientName?: string;
  gender?: string;
  dob?: string;
  status: string;
  visitType?: string;
  homeVisitAddress?: string;
  appointmentDate?: string;
  appointmentTime?: string;
  startTime?: string;
  endTime?: string;
  timeSlot?: string;
  sessionNumber?: number;
  notes?: string;
  assignedPractitionerId?: number;
  assignedPractitionerName?: string;
  practitionerName?: string;
  clinicName?: string;
  amount: number;
  paymentId?: number;
  paymentStatus?: string;
  paymentMethod?: string;
  userSubscriptionId?: number;
  hasAddOnTreatment?: boolean;
  addOnFees?: number;
  addOnPaymentStatus?: string;
  addOnPaymentId?: number;
  addOns?: any[];
}

export interface TreatmentSlot {
  slotId: number;
  slotDate: string;
  startTime: string;
  endTime: string;
  maxCapacity: number;
  currentBookings: number;
  remainingSpots: number;
  isOpen: boolean;
}

export interface PractitionerOption {
  id: number;
  name: string;
}

export interface ScheduledBooking {
  id: string;
  bookingCode: string;
  patientId: string;
  patientName: string;
  patientCode: string;
  phone: string;
  date: string;
  timeSlot: string;
  treatmentName: string;
  therapist: string;
  visitType?: string;
  fee: number;
  advancePaid: number;
  balanceDue: number;
  paymentStatus: 'Paid' | 'Due' | 'PartiallyPaid';
  paymentMode: 'UPI' | 'Cash' | 'Card' | 'NetBanking';
  planId?: string;
  planName?: string;
  status: 'Scheduled' | 'Completed' | 'Cancelled';
}

export interface WeeklyDraftSession {
  id: string;
  date: string;
  timeSlot: string;
  therapist: string;
  slotId?: number;
  practitionerId?: number;
  daySlots?: SlotTemplateDto[];
  availableSlots?: TreatmentSlot[];
  isLoadingSlots?: boolean;
}
