// ─── All backend API endpoint fragments ─────────────────────────────────────
// Usage:  this.apiService.Get(ApiEndPoints.GetPractitioners)
//         this.apiService.Post(ApiEndPoints.BookConsultancy, model)
//         this.apiService.Delete(ApiEndPoints.DeletePatient + id)

export const ApiEndPoints = {

    // ── Auth ────────────────────────────────────────────────────────────────────
    Login: 'Auth/Login',
    Register: 'Auth/Register',
    VerifyOtp: 'Auth/VerifyOtp',
    ResendOtp: 'Auth/ResendOtp',
    GetAllExpertise: 'ProviderCatalog/GetAllExpertise',
    AddUpdateExpertise: 'ProviderCatalog/AddUpdateExpertise',
    GetAllTreatmentServices: 'ProviderCatalog/GetAllTreatmentServices',
    AddUpdateTreatmentServices: 'ProviderCatalog/AddUpdateTreatmentServices',

    // ── Practitioner (Doctor) Registration ─────────────────────────────────────
    AddPractitioner: 'Practitioner/AddPractitioner',

    // ── Clinic Registration & Branches ──────────────────────────────────────────
    AddClinic: 'Clinic/AddClinic',
    SaveClinicBranch: 'ClinicRelationship/SaveClinicBranch',
    SetBranchStatus: 'ClinicRelationship/SetBranchStatus',
    ClinicBranches: 'ClinicRelationship/ClinicBranches',
    BranchById: 'ClinicRelationship/BranchById',
    ResolveWorkspaces: 'ClinicRelationship/ResolveWorkspaces',
    ToggleSoloPractice: 'ClinicRelationship/ToggleSoloPractice',
    ClinicPractitioners: 'ClinicRelationship/ClinicPractitioners',
    AssignPatient: 'ClinicRelationship/AssignPatient',
    UnassignPatient: 'ClinicRelationship/UnassignPatient',
    ClinicPatients: 'ClinicRelationship/ClinicPatients',
    AddClinicUser: 'ClinicRelationship/AddClinicUser',
    RemoveClinicUser: 'ClinicRelationship/RemoveClinicUser',
    ClinicUsers: 'ClinicRelationship/ClinicUsers',
    MyManagedClinics: 'ClinicRelationship/MyManagedClinics',
    SaveClinicRole: 'ClinicRelationship/SaveClinicRole',
    ClinicRoles: 'ClinicRelationship/ClinicRoles',
    ClinicUserSidebar: 'ClinicRelationship/ClinicUserSidebar',
    CheckClinicAccess: 'ClinicRelationship/CheckClinicAccess',

    // ── Explore / Discovery ─────────────────────────────────────────────────────
    GetPractitioners: 'Explore/GetPractitioners',
    GetPractitionerById: 'Explore/GetPractitionerById',
    GetClinics: 'Explore/GetClinics',
    GetClinicById: 'Explore/GetClinicById',

    // ── Consultancy / Booking ────────────────────────────────────────────────────
    GetAvailability: 'Consultancy/GetAvailability',
    AddAvailability: 'ProviderCatalog/AddAvailability',
    DeleteAvailability: 'ProviderCatalog/DeleteAvailability',
    BookConsultancy: 'Consultancy/BookConsultancy',
    BookConsultancyByProvider: 'Consultancy/BookConsultancyByProvider',
    CancelConsultancy: 'Consultancy/CancelConsultancy',
    MyBookings: 'Consultancy/MyBookings',
    MyAppointments: 'Appointment/MyAppointments',
    FinalizeConsultancy: 'Consultancy/FinalizeConsultancy',
    PatientConsultancyBookingDetails: 'Consultancy/PatientConsultancyBookingDetails',

    // ── User / Patient ────────────────────────────────────────────────────────────
    SavePractitioner: 'User/SavePractitioner',
    AddHealthReport: 'User/AddHealthReport',
    GetHealthReport: 'User/GetHealthReport',
    DeleteHealthReport: 'User/DeleteHealthReport',
    GetSavedPractitioners: 'User/SavedPractitioners',
    RemoveSavedPractitioner: 'User/RemoveSavedPractitioner',
    SaveClinic: 'User/SaveClinic',
    GetSavedClinics: 'User/SavedClinics',
    RemoveSavedClinic: 'User/RemoveSavedClinic',
    AddUserSubscription: 'User/AddUserSubscription',
    GetUserSubscription: 'User/GetUserSubscription',
    GetSubscriptions: 'Subscription/Current',
    GetUserProfile: 'User/GetProfile',
    GetPatientProfile: 'User/GetProfile',
    GetPractitionerProfile: 'Explore/GetPractitionerById',
    GetClinicProfile: 'Clinic/GetClinicProfile',
    UpdateProfile: 'User/UpdateProfile',
    UpdatePractitioner: 'Practitioner/AddPractitioner',
    UpdateClinic: 'Clinic/AddClinic',
    AddReview: 'Review/AddProviderReview',
    GetAllReviews: 'Review/GetAllReview',

    // ── Patient ───────────────────────────────────────────────────────────────────
    AddPatient: 'Patient/AddPatient',
    GetMyPatients: 'Patient/GetMyPatients',
    DownloadHealthReport: 'Patient/DownloadHealthReport',
    // TodayConsultancyPatient: 'Consultancy/TodayConsultancyPatient',

    // ── Doctor Dashboard ──────────────────────────────────────────────────────────
    DoctorPatients: 'Doctor/Patients',
    DoctorPatientById: 'Doctor/Patient',
    DoctorAddPatient: 'Doctor/AddPatient',
    DoctorAppointments: 'Doctor/Appointments',
    DoctorStats: 'Doctor/Stats',
    GetProviderOverview: 'Dashboard/GetProviderOverview',
    DoctorUpdateAppointmentStatus: 'Doctor/UpdateAppointmentStatus',
    ConsultancyPatient: 'Consultancy/ConsultancyPatient',
    GetPractitionerAppointments: 'Appointment/GetPractitionerAppointments',
    PatientAppointmentDetails: 'Appointment/PatientAppointmentDetails',
    BookAppointment: 'Appointment/Book',
    RescheduleAppointment: 'Appointment/updateAppointment',
    UpdateAppointment: 'Appointment/updateAppointment',
    CreateWeeklyAppointments: 'Appointment/CreateWeeklyAppointments',
    CompleteAppointment: 'Appointment/CompleteAppointment',
    GetSubscriptionCurrent: 'Subscription/Current',

    // ── Payment ───────────────────────────────────────────────────────────────────
    UpdatePayment: 'PaymentJob/UpdatePayment',


    // ── Provider Catalog ──────────────────────────────────────────────────────────
    // GetAllExpertise: 'ProviderCatalog/GetAllExpertise',
    GetProviderPlans: 'ProviderCatalog/GetProviderPlans',
    AddProviderPlans: 'ProviderCatalog/AddProviderPlans',
    AddAddons: 'ProviderCatalog/AddAddons',
    GetAllAddOns: 'ProviderCatalog/GetAllAddOns',
    GetAllPayment: 'ProviderCatalog/GetAllPayment',
    CreateAppointmentSlot: 'ProviderCatalog/CreateAppoimentSlot',
    DeleteAppointmentSlot: 'ProviderCatalog/DeleteAppointmentslot',
    GetAppointmentSlots: 'Appointment/GetAppoimentSlot',
    GetAvailableAppointmentSlots: 'Appointment/GetAvailableSlots',

    // ── Master Data ────────────────────────────────────────────────────────────────
    GetAllRoles: 'Master/GetAllRoles',
    GetAllSpecialization: 'Master/GetAllSpecialization',
    GetAllServices: 'Master/GetAllService',
    GetAllLanguage: 'Master/GetAllLanguage',
    GetAllQualification: 'Master/GetAllQualification',
    GetAllState: 'Master/GetAllState',
    GetAllCity: 'Master/GetAllCity',

    // ── Push Notifications ─────────────────────────────────────────────────────────
    PushSubscribe: 'Push/Subscribe',
    PushUnsubscribe: 'Push/Unsubscribe',

    // ── SideBar Menus ─────────────────────────────────────────────────────────
    GetAllMenu: 'Master/GetSideMenu',
};
