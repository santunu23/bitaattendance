import { Component, OnDestroy, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { Subscription } from 'rxjs';
import { AuthService } from '../../services/auth.service';
import { OfflineDbService } from '../../services/offline-db.service';
import { FirebaseService } from '../../services/firebase.service';
import {
  CompressedImageResult,
  ImageCompressorService
} from '../../services/image-compressor.service';
import { StoredUserSession } from '../../models/user.model';
import {
  EndOfDayReportRecord,
  EodWorkLocationOption,
  PriorityCompletionOption
} from '../../models/work-report.model';

@Component({
  selector: 'app-eod-report',
  templateUrl: './eod-report.component.html',
  styleUrls: ['./eod-report.component.css']
})
export class EodReportComponent implements OnInit, OnDestroy {
  eodForm!: FormGroup;
  currentUser: StoredUserSession | null = null;
  finishTime: string | null = null;
  isOnline = navigator.onLine;
  isSubmitting = false;
  isCompressingPhoto = false;
  successMessage = '';
  errorMessage = '';
  todayReports: EndOfDayReportRecord[] = [];

  selectedPhoto: CompressedImageResult | null = null;

  hasCheckIn = false;
  hasMorningReport = false;
  hasCheckedOut = false;

  workLocationOptions: EodWorkLocationOption[] = ['Office', 'Field', 'Remote / home'];
  priorityCompletionOptions: PriorityCompletionOption[] = [
    'Yes, all completed',
    'Most completed',
    'Some completed',
    'None completed'
  ];
  yesNoOptions: ('Yes' | 'No')[] = ['No', 'Yes'];

  private userSub?: Subscription;

  constructor(
    private fb: FormBuilder,
    private authService: AuthService,
    private offlineDb: OfflineDbService,
    private firebaseService: FirebaseService,
    private imageCompressor: ImageCompressorService
  ) {}

  get canSubmitEod(): boolean {
    return this.hasCheckIn && this.hasMorningReport && this.hasCheckedOut;
  }

  ngOnInit(): void {
    window.addEventListener('online', this.updateNetworkStatus);
    window.addEventListener('offline', this.updateNetworkStatus);

    this.eodForm = this.fb.group({
      workLocation: ['', Validators.required],
      prioritiesCompleted: ['', Validators.required],
      completedTasks: ['', [Validators.required, Validators.minLength(5)]],
      incompleteReason: ['', Validators.required],
      facedBlockers: ['', Validators.required],
      incidentOrSafetyConcern: ['', Validators.required],
      tomorrowPriorities: ['', [Validators.required, Validators.minLength(5)]],
      handoverOrFlag: ['', Validators.required],
      supervisorNote: ['']
    });

    this.userSub = this.authService.currentUser$.subscribe(async (user) => {
      this.currentUser = user;
      await this.refreshStateFromDb();
      if (this.isOnline) {
        void this.syncPendingEodReports();
      }
    });
  }

  ngOnDestroy(): void {
    window.removeEventListener('online', this.updateNetworkStatus);
    window.removeEventListener('offline', this.updateNetworkStatus);
    this.userSub?.unsubscribe();
  }

  private updateNetworkStatus = (): void => {
    this.isOnline = navigator.onLine;
    if (this.isOnline) {
      void this.syncPendingEodReports();
    }
  };

  private getTodayDateKey(): string {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  async onPhotoSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    this.errorMessage = '';
    this.isCompressingPhoto = true;

    try {
      this.selectedPhoto = await this.imageCompressor.compressToUnderTarget(file);
    } catch (err: unknown) {
      this.selectedPhoto = null;
      input.value = '';
      this.errorMessage =
        err instanceof Error ? err.message : 'ছবি প্রসেস করতে সমস্যা হয়েছে।';
    } finally {
      this.isCompressingPhoto = false;
    }
  }

  clearSelectedPhoto(fileInput?: HTMLInputElement): void {
    this.selectedPhoto = null;
    if (fileInput) {
      fileInput.value = '';
    }
  }

  async refreshStateFromDb(): Promise<void> {
    const session = (await this.offlineDb.getSession()) || this.currentUser;
    this.currentUser = session;

    if (!session) {
      this.hasCheckIn = false;
      this.hasMorningReport = false;
      this.hasCheckedOut = false;
      this.finishTime = null;
      this.todayReports = [];
      return;
    }

    const dateKey = this.getTodayDateKey();
    const checkInTime = await this.offlineDb.getLatestCheckInTime(session.id, dateKey);
    this.hasCheckIn = !!checkInTime;
    this.hasMorningReport = await this.offlineDb.hasSubmittedMorningReportToday(session.id, dateKey);
    this.hasCheckedOut = await this.offlineDb.hasCheckedOutToday(session.id, dateKey);
    this.finishTime = await this.offlineDb.getLatestCheckOutTime(session.id, dateKey);
    this.todayReports = await this.offlineDb.getEodReportsByDate(dateKey, session.id);
  }

  async onSubmit(): Promise<void> {
    await this.refreshStateFromDb();

    if (!this.canSubmitEod) {
      this.errorMessage =
        'End of Day Report জমা দিতে আজকের Check In, Morning Report সাবমিশন এবং Check Out—সবগুলো সম্পন্ন থাকতে হবে।';
      return;
    }

    if (this.eodForm.invalid) {
      this.eodForm.markAllAsTouched();
      return;
    }

    this.isSubmitting = true;
    this.successMessage = '';
    this.errorMessage = '';

    try {
      const dbSession = (await this.offlineDb.getSession()) || this.authService.getCurrentUser();
      if (!dbSession) {
        throw new Error('লগিন তথ্য পাওয়া যায়নি। আগে লগিন করুন।');
      }

      const dateKey = this.getTodayDateKey();
      const latestFinishTime = await this.offlineDb.getLatestCheckOutTime(dbSession.id, dateKey);
      if (!latestFinishTime) {
        throw new Error('Check Out সময় IndexedDB-তে পাওয়া যায়নি।');
      }

      const val = this.eodForm.value;
      const record: EndOfDayReportRecord = {
        id: `eod_${dbSession.username}_${Date.now()}`,
        dateKey,
        userId: dbSession.id,
        username: dbSession.username,
        fullName: dbSession.fullName,
        department: dbSession.department,
        designation: dbSession.designation,
        area: dbSession.area,
        workLocation: val.workLocation,
        finishTime: latestFinishTime,
        prioritiesCompleted: val.prioritiesCompleted,
        completedTasks: val.completedTasks.trim(),
        incompleteReason: val.incompleteReason.trim(),
        facedBlockers: val.facedBlockers,
        incidentOrSafetyConcern: val.incidentOrSafetyConcern,
        tomorrowPriorities: val.tomorrowPriorities.trim(),
        handoverOrFlag: val.handoverOrFlag,
        supervisorNote: (val.supervisorNote || '').trim(),
        photoDataUrl: this.selectedPhoto?.dataUrl,
        photoFileName: this.selectedPhoto?.fileName,
        photoSizeBytes: this.selectedPhoto?.sizeBytes,
        submittedAt: new Date().toISOString(),
        synced: false
      };

      // অফলাইন ও অনলাইন উভয় ক্ষেত্রেই আগে IndexedDB-তে সেভ হচ্ছে
      await this.offlineDb.saveEodReport(record);

      if (navigator.onLine) {
        try {
          await this.firebaseService.syncEodReport(record);
          record.synced = true;
          record.syncedAt = new Date().toISOString();
          await this.offlineDb.saveEodReport(record);
          this.successMessage = 'End of Day Report (কম্প্রেসড ছবিসহ) IndexedDB-তে সেভ ও সার্ভারে সিংক হয়েছে।';
        } catch {
          this.successMessage = 'End of Day Report IndexedDB-তে সেভ হয়েছে; নেটওয়ার্ক পেলে সিংক হবে।';
        }
      } else {
        this.successMessage = 'অফলাইনে End of Day Report ও কম্প্রেসড ছবি IndexedDB-তে সেভ হয়েছে। অনলাইনে ফিরলে সিংক হবে।';
      }

      this.eodForm.reset();
      this.selectedPhoto = null;
      await this.refreshStateFromDb();
    } catch (err: unknown) {
      this.errorMessage =
        err instanceof Error ? err.message : 'End of Day Report সাবমিট করা যায়নি।';
    } finally {
      this.isSubmitting = false;
    }
  }

  async syncPendingEodReports(): Promise<void> {
    if (!navigator.onLine) return;

    const unsynced = await this.offlineDb.getUnsyncedEodReports();
    for (const rep of unsynced) {
      try {
        await this.firebaseService.syncEodReport(rep);
        const updated: EndOfDayReportRecord = {
          ...rep,
          synced: true,
          syncedAt: new Date().toISOString()
        };
        await this.offlineDb.saveEodReport(updated);
      } catch {
        // পরের চেষ্টায় সিংক হবে
      }
    }

    await this.refreshStateFromDb();
  }
}