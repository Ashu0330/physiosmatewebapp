import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { Doctordashboard } from './doctordashboard/doctordashboard';
import { Settings } from '../settings/settings';
import { PracticeManagement } from './practice-management/practice-management';
import { ScheduleTreatment } from './schedule-treatment/schedule-treatment';
import { ConsultancyList } from './consultancy-list/consultancy-list';
import { Appointmentlist } from './appointmentlist/appointmentlist';
import { ClinicBranches } from '../clinic-dashboard/branches/clinic-branches';
import { BranchFormComponent } from '../clinic-dashboard/branch-form/branch-form';
import { ClinicRoles } from '../clinic-dashboard/roles/clinic-roles';
import { clinicMenuAccessGuard } from '../../helper/clinic-practitioner.guard';

const routes: Routes = [
  {
    path: '',
    canActivate: [clinicMenuAccessGuard],
    canActivateChild: [clinicMenuAccessGuard],
    children: [
      { path: '', component: Doctordashboard },
      { path: 'dashboard', component: Doctordashboard },
      { path: 'add-patient', component: Doctordashboard },
      { path: 'patients', component: Doctordashboard },
      { path: 'consultations', component: Doctordashboard },
      { path: 'Consultations', component: Doctordashboard },
      { path: 'appointments', component: Doctordashboard },
      { path: 'Appointments', component: Doctordashboard },
      { path: 'consultancy-list', component: ConsultancyList },
      { path: 'Consultancy-List', component: ConsultancyList },
      { path: 'appointment-list', component: Appointmentlist },
      { path: 'Appointment-List', component: Appointmentlist },
      { path: 'appointmentlist', component: Appointmentlist },
      { path: 'settings', component: Settings },
      { path: 'practice-management', component: PracticeManagement },
      { path: 'Practice-Management', component: PracticeManagement },
      { path: 'schedule-treatment', component: ScheduleTreatment },
      { path: 'branches', component: ClinicBranches },
      { path: 'branches/new', component: BranchFormComponent },
      { path: 'branches/edit/:id', component: BranchFormComponent },
      { path: 'roles', component: ClinicRoles },
    ],
  },
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule]
})
export class DoctorDashboardRoutingModule { }
