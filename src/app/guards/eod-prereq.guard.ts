import { Injectable } from '@angular/core';
import { CanActivate, Router, UrlTree } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { OfflineDbService } from '../services/offline-db.service';

@Injectable({
  providedIn: 'root'
})
export class EodPrereqGuard implements CanActivate {
  constructor(
    private authService: AuthService,
    private offlineDb: OfflineDbService,
    private router: Router
  ) {}

  private getTodayDateKey(): string {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  async canActivate(): Promise<boolean | UrlTree> {
    const session = (await this.offlineDb.getSession()) || this.authService.getCurrentUser();
    if (!session) {
      return this.router.createUrlTree(['/login']);
    }

    const dateKey = this.getTodayDateKey();
    const hasCheckIn = !!(await this.offlineDb.getLatestCheckInTime(session.id, dateKey));
    const hasMorningReport = await this.offlineDb.hasSubmittedMorningReportToday(session.id, dateKey);
    const hasCheckedOut = await this.offlineDb.hasCheckedOutToday(session.id, dateKey);

    if (!hasCheckIn) {
      return this.router.createUrlTree(['/attendance'], {
        queryParams: { reason: 'checkin_required' }
      });
    }

    if (!hasMorningReport) {
      return this.router.createUrlTree(['/morning-report'], {
        queryParams: { reason: 'morning_report_required' }
      });
    }

    if (!hasCheckedOut) {
      return this.router.createUrlTree(['/attendance'], {
        queryParams: { reason: 'checkout_required' }
      });
    }

    return true;
  }
}