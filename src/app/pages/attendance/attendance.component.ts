import { Component, OnDestroy, OnInit } from '@angular/core';
import { Subscription } from 'rxjs';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { FirebaseService } from '../../services/firebase.service';
import { OfflineDbService } from '../../services/offline-db.service';
import { StoredUserSession } from '../../models/user.model';
import { AttendanceRecord, AttendanceType, GeoLocationData } from '../../models/attendance.model';

@Component({
  selector: 'app-attendance',
  templateUrl: './attendance.component.html',
  styleUrls: ['./attendance.component.css']
})
export class AttendanceComponent implements OnInit, OnDestroy {
  currentUser: StoredUserSession | null = null;
  isOnline = navigator.onLine;
  isSubmitting = false;
  statusMessage = '';
  errorMessage = '';
  todayLogs: AttendanceRecord[] = [];

  private userSub?: Subscription;
  private querySub?: Subscription;

  constructor(
    private authService: AuthService,
    private firebaseService: FirebaseService,
    private route: ActivatedRoute,
    private router: Router,
    private offlineDb: OfflineDbService
  ) {}

  ngOnInit(): void {
    window.addEventListener('online', this.updateNetworkStatus);
    window.addEventListener('offline', this.updateNetworkStatus);

    this.userSub = this.authService.currentUser$.subscribe(async (user) => {
      this.currentUser = user;
      this.loadTodayLocalLogs();
      await this.syncLogsFromIndexedDb();
    });

    this.querySub = this.route.queryParams.subscribe((params) => {
      if (params['reason'] === 'checkin_required' && !this.hasDoneCheckInToday) {
        this.errorMessage = 'Morning Report ফিলাপ করতে আগে Check In বাটনে ক্লিক করুন।';
      } else if (params['reason'] === 'checkout_required' && !this.hasDoneCheckOutToday) {
        this.errorMessage =
          'তুমি যদি EOD report fill up করতে চাও তাহলে তোমাকে Check out বাটনে ক্লিক করতে হবে।';
      }
    });
  }

  get hasDoneCheckInToday(): boolean {
    return this.todayLogs.some((log) => log.type === 'check_in');
  }

  get hasDoneCheckOutToday(): boolean {
    return this.todayLogs.some((log) => log.type === 'check_out');
  }

  get isCheckedIn(): boolean {
    if (!this.todayLogs || this.todayLogs.length === 0) {
      return false;
    }
    return this.hasDoneCheckInToday && !this.hasDoneCheckOutToday;
  }

  // দিনে মাত্র ১ বার Check In করা যাবে
  get canCheckIn(): boolean {
    return !this.isSubmitting && !this.hasDoneCheckInToday;
  }

  // আগে Check In হয়ে থাকলে এবং আজ এখনো Check Out না হয়ে থাকলে মাত্র ১ বার Check Out করা যাবে
  get canCheckOut(): boolean {
    return !this.isSubmitting && this.hasDoneCheckInToday && !this.hasDoneCheckOutToday;
  }

  ngOnDestroy(): void {
    window.removeEventListener('online', this.updateNetworkStatus);
    window.removeEventListener('offline', this.updateNetworkStatus);
    this.userSub?.unsubscribe();
    this.querySub?.unsubscribe();
  }

  private updateNetworkStatus = (): void => {
    this.isOnline = navigator.onLine;
    if (this.isOnline) {
      void this.syncPendingLogs();
    }
  };

  private getTodayDateKey(): string {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  private getLocalStorageKey(dateKey: string): string {
    return `fieldops_attendance_${dateKey}`;
  }

  private loadTodayLocalLogs(): void {
    const dateKey = this.getTodayDateKey();
    try {
      const raw = localStorage.getItem(this.getLocalStorageKey(dateKey));
      const allLogs: AttendanceRecord[] = raw ? JSON.parse(raw) : [];
      const filtered = this.currentUser
        ? allLogs.filter((item) => item.userId === this.currentUser?.id && item.dateKey === dateKey)
        : allLogs.filter((item) => item.dateKey === dateKey);

      this.todayLogs = filtered.sort(
        (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
      );
    } catch {
      this.todayLogs = [];
    }
  }

  private async syncLogsFromIndexedDb(): Promise<void> {
    if (!this.currentUser) return;
    const dateKey = this.getTodayDateKey();
    try {
      const dbAny = this.offlineDb as unknown as {
        getAttendanceLogsByDate?: (d: string, u: string) => Promise<AttendanceRecord[]>;
      };
      if (typeof dbAny.getAttendanceLogsByDate === 'function') {
        const dbLogs = await dbAny.getAttendanceLogsByDate(dateKey, this.currentUser.id);
        for (const item of dbLogs) {
          this.writeLocalLogOnly(item);
        }
        this.loadTodayLocalLogs();
      }
    } catch {
      // লোকাল লগ থেকেই দেখাবে
    }
  }

  private writeLocalLogOnly(record: AttendanceRecord): void {
    const raw = localStorage.getItem(this.getLocalStorageKey(record.dateKey));
    const list: AttendanceRecord[] = raw ? JSON.parse(raw) : [];
    const idx = list.findIndex((item) => item.id === record.id);
    if (idx >= 0) {
      list[idx] = record;
    } else {
      list.unshift(record);
    }
    localStorage.setItem(this.getLocalStorageKey(record.dateKey), JSON.stringify(list));
  }

  private saveLocalLog(record: AttendanceRecord): void {
    this.writeLocalLogOnly(record);
    this.loadTodayLocalLogs();

    // IndexedDB-তেও সংরক্ষণ করা হচ্ছে যাতে Guard, Morning Report ও EOD Report সরাসরি পায়
    void this.offlineDb.saveAttendanceLog(record);
  }

  private getCurrentLocation(): Promise<{ location?: GeoLocationData; locationError?: string }> {
    return new Promise((resolve) => {
      if (!navigator.geolocation) {
        resolve({ locationError: 'Geolocation supported নয়' });
        return;
      }

      navigator.geolocation.getCurrentPosition(
        (pos) => {
          resolve({
            location: {
              lat: pos.coords.latitude,
              lng: pos.coords.longitude,
              accuracy: pos.coords.accuracy,
              capturedAt: new Date().toISOString()
            }
          });
        },
        (err) => {
          resolve({ locationError: err.message || 'Location পাওয়া যায়নি' });
        },
        { enableHighAccuracy: false, timeout: 6000, maximumAge: 60000 }
      );
    });
  }

  async markAttendance(type: AttendanceType): Promise<void> {
    if (!this.currentUser) {
      this.errorMessage = 'আগে লগিন করুন।';
      return;
    }

    const dateKey = this.getTodayDateKey();
    const alreadyCheckedIn =
      this.hasDoneCheckInToday ||
      (await this.offlineDb.hasCheckedInToday(this.currentUser.id, dateKey));
    const alreadyCheckedOut =
      this.hasDoneCheckOutToday ||
      (await this.offlineDb.hasCompletedCheckOutToday(this.currentUser.id, dateKey));

    if (type === 'check_in' && alreadyCheckedIn) {
      this.errorMessage =
        'আপনি আজকের Check In ইতিমধ্যে সম্পন্ন করেছেন। দিনে একাধিকবার Check In করা যাবে না।';
      return;
    }

    if (type === 'check_out' && !alreadyCheckedIn) {
      this.errorMessage = 'Check Out করার আগে আপনাকে আজকের Check In করতে হবে।';
      return;
    }

    if (type === 'check_out' && alreadyCheckedOut) {
      this.errorMessage =
        'আপনি আজকের Check Out ইতিমধ্যে সম্পন্ন করেছেন। দিনে একাধিকবার Check Out করা যাবে না।';
      return;
    }

    this.isSubmitting = true;
    this.errorMessage = '';
    this.statusMessage = '';

    const now = new Date();
    const { location, locationError } = await this.getCurrentLocation();

    const record: AttendanceRecord & { area?: string } = {
      id: `${this.currentUser.username}_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      dateKey,
      userId: this.currentUser.id,
      username: this.currentUser.username,
      fullName: this.currentUser.fullName,
      role: this.currentUser.role,
      area: this.currentUser.area,
      type,
      timestamp: now.toISOString(),
      location,
      locationError,
      synced: false
    };

    this.saveLocalLog(record);

    if (navigator.onLine) {
      try {
        await this.firebaseService.syncAttendanceRecord(record);
        record.synced = true;
        record.syncedAt = new Date().toISOString();
        this.saveLocalLog(record);
        this.statusMessage = `${type === 'check_in' ? 'Check In' : 'Check Out'} সফলভাবে সেভ ও সিংক হয়েছে (${dateKey})।`;
        void this.router.navigate([], { relativeTo: this.route, queryParams: {}, replaceUrl: true });
      } catch {
        this.statusMessage = `${type === 'check_in' ? 'Check In' : 'Check Out'} লোকালি সেভ হয়েছে; নেটওয়ার্ক পেলে সিংক হবে।`;
      }
    } else {
      this.statusMessage = `অফলাইনে ${type === 'check_in' ? 'Check In' : 'Check Out'} সেভ হয়েছে। অনলাইনে ফিরলে স্বয়ংক্রিয়ভাবে সিংক হবে।`;
    }

    this.isSubmitting = false;
  }

  async syncPendingLogs(): Promise<void> {
    if (!navigator.onLine) return;
    const dateKey = this.getTodayDateKey();
    const raw = localStorage.getItem(this.getLocalStorageKey(dateKey));
    const list: AttendanceRecord[] = raw ? JSON.parse(raw) : [];

    for (const item of list) {
      if (!item.synced) {
        try {
          await this.firebaseService.syncAttendanceRecord(item);
          item.synced = true;
          item.syncedAt = new Date().toISOString();
          this.saveLocalLog(item);
        } catch {
          // পরের চেষ্টায় সিংক হবে
        }
      }
    }
  }
}