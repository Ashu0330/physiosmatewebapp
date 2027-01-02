import { Routes } from '@angular/router';
import { Layoutwithheaderfooter } from './pages/layout/layoutwithheaderfooter/layoutwithheaderfooter';
import { Home } from './pages/home/home';
import { authChildGuard, authGuard } from './helper/auth.guard';
import { clinicMenuAccessGuard } from './helper/clinic-practitioner.guard';

const loadDoctors = () => import('./pages/doctors/doctors').then(m => m.Doctors);
const loadDoctordetail = () => import('./pages/doctordetail/doctordetail').then(m => m.Doctordetail);
const loadFindphysiotherapist = () => import('./pages/findphysiotherapist/findphysiotherapist').then(m => m.Findphysiotherapist);
const loadAuthPageComponent = () => import('./auth/auth-page/auth-page.component').then(m => m.AuthPageComponent);
const loadBookingAuthComponent = () => import('./pages/booking/booking-auth/booking-auth.component').then(m => m.BookingAuthComponent);
const loadCondition = () => import('./pages/specilization-condition/condition/condition').then(m => m.Condition);
const loadConditionDetail = () => import('./pages/specilization-condition/condition-detail/condition-detail').then(m => m.ConditionDetail);
const loadArticles = () => import('./pages/articles/articles').then(m => m.Articles);
const loadArticleDetail = () => import('./pages/articles/article-detail/article-detail').then(m => m.ArticleDetail);
const loadSettings = () => import('./pages/settings/settings').then(m => m.Settings);
const loadPracticeManagement = () => import('./pages/doctor-dashboard/practice-management/practice-management').then(m => m.PracticeManagement);
const loadScheduleTreatment = () => import('./pages/doctor-dashboard/schedule-treatment/schedule-treatment').then(m => m.ScheduleTreatment);
const loadConsultancyList = () => import('./pages/doctor-dashboard/consultancy-list/consultancy-list').then(m => m.ConsultancyList);

export const routes: Routes = [
  // ─── Main Layout Routes (With Header & Footer) ───────────────────────────
  {
    path: '',
    component: Layoutwithheaderfooter,
    children: [
      { path: '', component: Home },
      { path: 'providers/join', redirectTo: '/login', pathMatch: 'full' },
      { path: 'providers/clinics', redirectTo: '/signup', pathMatch: 'full' },
      { path: 'doctors/profile', redirectTo: '/login', pathMatch: 'full' },
      { path: 'specialties', redirectTo: '/find-doctors', pathMatch: 'full' },
      { path: 'blog', redirectTo: '/articles', pathMatch: 'full' },
      { path: 'articles', loadComponent: loadArticles },
      { path: 'health-articles', loadComponent: loadArticles },
      { path: 'article', loadComponent: loadArticleDetail },
      { path: 'article-detail', loadComponent: loadArticleDetail },
      { path: 'article/:id', loadComponent: loadArticleDetail },
      { path: 'article-detail/:id', loadComponent: loadArticleDetail },
      { path: 'articles/:id', loadComponent: loadArticleDetail },
      { path: 'find-physiotherapist', loadComponent: loadFindphysiotherapist },
      { path: 'findphysiotherapy', loadComponent: loadFindphysiotherapist },
      { path: 'find-physiotherapy', loadComponent: loadFindphysiotherapist },
      { path: 'conditions', loadComponent: loadCondition },
      { path: 'condition', loadComponent: loadConditionDetail },
      { path: 'condition-detail', loadComponent: loadConditionDetail },
      { path: 'condition-detail/:id', loadComponent: loadConditionDetail },
      { path: 'condition/:id', loadComponent: loadConditionDetail },
      { path: 'find-doctors', loadComponent: loadDoctors, data: { isClinic: false } },
      { path: 'doctors', loadComponent: loadDoctors, data: { isClinic: false } },
      { path: 'doctors/:specialty', loadComponent: loadDoctors, data: { isClinic: false } },
      { path: 'find-clinics', loadComponent: loadDoctors, data: { isClinic: true } },
      { path: 'clinics', loadComponent: loadDoctors, data: { isClinic: true } },
      { path: 'clinics/:specialty', loadComponent: loadDoctors, data: { isClinic: true } },
      { path: 'clinics-near-you', loadComponent: loadDoctors, data: { isClinic: true } },
      { path: 'clinic-detail/:id', loadComponent: loadDoctordetail, data: { isClinic: true } },
      { path: 'clinic-detail', loadComponent: loadDoctordetail, data: { isClinic: true } },
      { path: 'clinic/:id', loadComponent: loadDoctordetail, data: { isClinic: true } },
      { path: 'doctor-detail', loadComponent: loadDoctordetail, data: { isClinic: false } },
      { path: 'doctor-detail/:id', loadComponent: loadDoctordetail, data: { isClinic: false } },
      { path: 'doctor/:id', loadComponent: loadDoctordetail, data: { isClinic: false } },
      { path: 'providers/:id', loadComponent: loadDoctordetail, data: { isClinic: false } },

      // ─── Patient Dashboard — single entry, routes handled inside UserdashboardRoutingModule
      {
        path: 'user-dashboard',
        canActivate: [authGuard],
        canActivateChild: [authChildGuard],
        loadChildren: () => import('./pages/userdashboard/userdashboard-routing-module').then(m => m.UserdashboardRoutingModule),
      },

      // ─── Doctor Dashboard — single entry, routes handled inside DoctorDashboardRoutingModule
      {
        path: 'doctor-dashboard',
        canActivate: [authGuard],
        canActivateChild: [authChildGuard],
        loadChildren: () => import('./pages/doctor-dashboard/doctor-dashboard-routing-module').then(m => m.DoctorDashboardRoutingModule),
      },

      // ─── Clinic Dashboard — single entry, routes handled inside ClinicDashboardRoutingModule
      {
        path: 'clinic-dashboard',
        canActivate: [authGuard],
        canActivateChild: [authChildGuard],
        loadChildren: () => import('./pages/clinic-dashboard/clinic-dashboard-routing-module').then(m => m.ClinicDashboardRoutingModule),
      },

      // ─── Global Settings Page ───────────────────────────────────────────────
      { path: 'settings', loadComponent: loadSettings, canActivate: [authGuard, clinicMenuAccessGuard] },
      { path: 'practice-management', loadComponent: loadPracticeManagement, canActivate: [authGuard, clinicMenuAccessGuard] },
      { path: 'schedule-treatment', loadComponent: loadScheduleTreatment, canActivate: [authGuard, clinicMenuAccessGuard] },
      { path: 'consultancy-list', loadComponent: loadConsultancyList, canActivate: [authGuard, clinicMenuAccessGuard] },
    ],
  },

  // ─── Standalone Authentication Routes ────────────────────────────────────
  { path: 'login', loadComponent: loadAuthPageComponent },
  { path: 'signup', loadComponent: loadAuthPageComponent },
  { path: 'register', loadComponent: loadAuthPageComponent },
  { path: 'complete-solo-profile', loadComponent: loadAuthPageComponent },

  // ─── Booking Route ────────────────────────────────────────────────────────
  { path: 'booking/consultancy/:providerId', loadComponent: loadBookingAuthComponent },

  // ─── Fallback ────────────────────────────────────────────────────────────
  { path: '**', redirectTo: '' },
];
