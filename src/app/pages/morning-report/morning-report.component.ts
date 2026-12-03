import { Component, OnDestroy, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { Subscription } from 'rxjs';
import { AuthService } from '../../services/auth.service';
import { OfflineDbService } from '../../services/offline-db.service';
import { FirebaseService } from '../../services/firebase.service';
import { StoredUserSession } from '../../models/user.model';
import {
  MorningReportRecord,
  WorkLocationOption,
  WorkStatusOption,
  YesNoOption
} from '../../models/work-report.model';
import { Router } from '@angular/router';

@Component({
  selector: 'app-morning-report',
  templateUrl: './morning-report.component.html',
  styleUrls: ['./morning-report.component.css']
})
export class MorningReportComponent implements OnInit, OnDestroy {
  reportForm!: FormGroup;
  currentUser: StoredUserSession | null = null;
  checkInTime: string | null = null;
  isOnline = navigator.onLine;
  isSubmitting = false;
  successMessage = '';
  errorMessage = '';
  todayReports: MorningReportRecord[] = [];
  hasActiveCheckIn = false;
  hasAlreadySubmittedMorning = false;

  workStatusOptions: WorkStatusOption[] = ['Present', 'On leave / absent'];
  workLocationOptions: WorkLocationOption[] = ['Office', 'Field', 'Remote / home'];
  yesNoOptions: YesNoOption[] = ['No', 'Yes'];

  private userSub?: Subscription;

  constructor(
    private fb: FormBuilder,
    private authService: AuthService,
    private offlineDb: OfflineDbService,
    private firebaseService: FirebaseService,
    private router: Router
  ) {}

  ngOnInit(): void {
    window.addEventListener('online', this.updateNetworkStatus);
    window.addEventListener('offline', this.updateNetworkStatus);

    this.reportForm = this.fb.group({
      workStatus: ['', Validators.required],
      workLocation: ['', Validators.required],
      healthConcern: ['', Validators.required],
      topPriorities: ['', [Validators.required, Validators.minLength(10)]],
      hasBlockers: ['', Validators.required],
      safetyConcern: ['', Validators.required],
      supervisorNote: ['']
    });

    this.userSub = this.authService.currentUser$.subscribe(async (user) => {
      this.currentUser = user;
      await this.refreshContextFromDb();
    });
  }

  ngOnDestroy(): void {
    window.removeEventListener('online', this.updateNetworkStatus);
    window.removeEventListener('offline', this.updateNetworkStatus);
    this.userSub?.unsubscribe();
  }

  private updateNetworkStatus = (): void => {
    this.isOnline = navigator.onLine;
      this.isOnline = navigator.onLine;
  if (this.isOnline) {
    void this.syncPendingMorningReports();
  }
  };

  private getTodayDateKey(): string {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  async refreshContextFromDb(): Promise<void> {
    
    
    const session = (await this.offlineDb.getSession()) || this.currentUser;
    this.currentUser = session;

    if (!session) {
      this.checkInTime = null;
      this.todayReports = [];
      return;
    }

    const dateKey = this.getTodayDateKey();
    this.checkInTime = await this.offlineDb.getLatestCheckInTime(session.id, dateKey);
    this.todayReports = await this.offlineDb.getMorningReportsByDate(dateKey, session.id);
    this.hasActiveCheckIn = await this.offlineDb.hasActiveCheckInToday(session.id, dateKey);
    this.checkInTime = await this.offlineDb.getLatestCheckInTime(session.id, dateKey);
    this.todayReports = await this.offlineDb.getMorningReportsByDate(dateKey, session.id);

    this.hasActiveCheckIn = await this.offlineDb.hasActiveCheckInToday(session.id, dateKey);
    this.checkInTime = await this.offlineDb.getLatestCheckInTime(session.id, dateKey);
    this.todayReports = await this.offlineDb.getMorningReportsByDate(dateKey, session.id);
    this.hasAlreadySubmittedMorning = this.todayReports.length > 0;
  }
get canSubmitMorningReport(): boolean {
    return this.hasActiveCheckIn && !this.hasAlreadySubmittedMorning && !this.isSubmitting;
  }
  async onSubmit(): Promise<void> {
    await this.refreshContextFromDb();

    if (!this.hasActiveCheckIn) {
      this.errorMessage = 'Check In না করে Morning Report সাবমিট করা যাবে না।';
      this.isSubmitting = false;
      return;
    }

    if (this.hasAlreadySubmittedMorning) {
      this.errorMessage =
        'আপনি আজকের Morning Report ইতিমধ্যে জমা দিয়েছেন। দিনে একাধিকবার Morning Report জমা দেওয়া যাবে না।';
      this.isSubmitting = false;
      return;
    }
    if (!this.hasActiveCheckIn) {
      this.errorMessage = 'Check In না করে Morning Report সাবমিট করা যাবে না।';
      this.isSubmitting = false;
      return;
    }
    if (this.reportForm.invalid) {
      this.reportForm.markAllAsTouched();
      return;
    }

    this.isSubmitting = true;
    this.successMessage = '';
    this.errorMessage = '';

    try {
      // সর্বশেষ ইউজার প্রোফাইল ও Check-in time IndexedDB থেকে নেওয়া হচ্ছে
      const dbSession = (await this.offlineDb.getSession()) || this.authService.getCurrentUser();
      if (!dbSession) {
        throw new Error('লগিন তথ্য পাওয়া যায়নি। আগে লগিন করুন।');
      }

      const dateKey = this.getTodayDateKey();
      const latestCheckIn = await this.offlineDb.getLatestCheckInTime(dbSession.id, dateKey);
      const startTime = latestCheckIn || new Date().toISOString();

      const val = this.reportForm.value;
      const record: MorningReportRecord = {
        id: `mr_${dbSession.username}_${Date.now()}`,
        dateKey,
        userId: dbSession.id,
        username: dbSession.username,
        fullName: dbSession.fullName,
        department: dbSession.department,
        designation: dbSession.designation,
        area: dbSession.area,
        startTime,
        workStatus: val.workStatus,
        workLocation: val.workLocation,
        healthConcern: val.healthConcern,
        topPriorities: val.topPriorities.trim(),
        hasBlockers: val.hasBlockers,
        safetyConcern: val.safetyConcern,
        supervisorNote: (val.supervisorNote || '').trim(),
        submittedAt: new Date().toISOString(),
        synced: false
      };

      await this.offlineDb.saveMorningReport(record);

      if (navigator.onLine) {
        try {
          await this.firebaseService.syncMorningReport(record);
          record.synced = true;
          record.syncedAt = new Date().toISOString();
          await this.offlineDb.saveMorningReport(record);
          this.successMessage = 'Morning Report সফলভাবে IndexedDB-তে সেভ ও সার্ভারে সিংক হয়েছে।';
        } catch {
          this.successMessage = 'Morning Report IndexedDB-তে সেভ হয়েছে; নেটওয়ার্ক পেলে সিংক হবে।';
        }
      } else {
        this.successMessage = 'অফলাইনে Morning Report IndexedDB-তে সেভ হয়েছে। অনলাইনে ফিরলে সিংক হবে।';
      }

      this.reportForm.reset();
      await this.refreshContextFromDb();4
      setTimeout(() => void this.router.navigate(['/attendance']), 1200);
    } catch (err: unknown) {
      this.errorMessage =
        err instanceof Error ? err.message : 'Morning Report সাবমিট করা যায়নি।';
    } finally {
      this.isSubmitting = false;
    }
  }

async syncPendingMorningReports(): Promise<void> {
  if (!navigator.onLine) return;

  const unsynced = await this.offlineDb.getUnsyncedMorningReports();
  for (const rep of unsynced) {
    try {
      await this.firebaseService.syncMorningReport(rep);
      const updated: MorningReportRecord = {
        ...rep,
        synced: true,
        syncedAt: new Date().toISOString()
      };
      await this.offlineDb.saveMorningReport(updated);
    } catch {
      // সিংক ব্যর্থ হলে পরের চেষ্টায় আবার চেষ্টা করবে
    }
  }

  await this.refreshContextFromDb();
}
}