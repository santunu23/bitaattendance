import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { LoginComponent } from './pages/login/login.component';
import { RootRegisterComponent } from './pages/root-register/root-register.component';
import { AttendanceComponent } from './pages/attendance/attendance.component';
import { DashboardComponent } from './pages/dashboard/dashboard.component';
import { MorningReportComponent } from './pages/morning-report/morning-report.component';
import { MorningCheckInGuard } from './guards/morning-check-in.guard';
import { EodReportComponent } from './pages/eod-report/eod-report.component';
import { EodPrereqGuard } from './guards/eod-prereq.guard';

const routes: Routes = [
  { path: '', redirectTo: 'login', pathMatch: 'full' },
  { path: 'login', component: LoginComponent },
  // { path: 'register-root', component: RootRegisterComponent },
  { path: 'attendance', component: AttendanceComponent },
  {
    path: 'morning-report',
    component: MorningReportComponent,
    canActivate: [MorningCheckInGuard]
  },
  {
  path: 'eod-report',
  component: EodReportComponent,
  canActivate: [EodPrereqGuard]
}, 
  { path: 'dashboard', component: DashboardComponent },
  { path: 'morning-report', component: MorningReportComponent },
  { path: '**', redirectTo: 'login' }
];

@NgModule({
  imports: [RouterModule.forRoot(routes)],
  exports: [RouterModule]
})
export class AppRoutingModule {}