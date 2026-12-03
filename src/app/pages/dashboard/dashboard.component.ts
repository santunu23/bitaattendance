import { Component, OnInit } from '@angular/core';
import { collection, getDocs } from 'firebase/firestore';
import { FirebaseService } from '../../services/firebase.service';
import { AttendanceRecord, GeoLocationData } from '../../models/attendance.model';
import {
  EndOfDayReportRecord,
  MorningReportRecord
} from '../../models/work-report.model';
import { RootUserRecord } from '../../models/user.model';

export type DashboardTab = 'attendance' | 'morning' | 'eod';

export interface DailyAttendanceSummary {
  userId: string;
  name: string;
  area: string;
  checkInTime?: string;
  checkInLocation?: GeoLocationData;
  checkOutTime?: string;
  checkOutLocation?: GeoLocationData;
}

@Component({
  selector: 'app-dashboard',
  templateUrl: './dashboard.component.html',
  styleUrls: ['./dashboard.component.css']
})
export class DashboardComponent implements OnInit {
  activeTab: DashboardTab = 'attendance';
  selectedDate: string = this.getTodayDateKey();

  attendanceRows: DailyAttendanceSummary[] = [];
  morningReports: MorningReportRecord[] = [];
  eodReports: EndOfDayReportRecord[] = [];

  isLoading = false;
  errorMessage = '';
  previewPhotoUrl: string | null = null;
  previewPhotoTitle = '';

  private userAreaMap = new Map<string, string>();

  constructor(private firebaseService: FirebaseService) {}

  async ngOnInit(): Promise<void> {
    await this.loadUsersAreaMap();
    await this.loadAllForSelectedDate();
  }

  private getTodayDateKey(): string {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  private async loadUsersAreaMap(): Promise<void> {
    try {
      const usersSnap = await getDocs(collection(this.firebaseService.db, 'users'));
      usersSnap.forEach((docSnap) => {
        const u = docSnap.data() as RootUserRecord;
        if (u.id && u.area) {
          this.userAreaMap.set(u.id, u.area);
        }
      });
    } catch {
      // অফলাইন বা এরর হলে রেকর্ডের নিজস্ব area ব্যবহার করবে
    }
  }

  selectTab(tab: DashboardTab): void {
    this.activeTab = tab;
  }

  async onDateChange(): Promise<void> {
    await this.loadAllForSelectedDate();
  }

  async loadAllForSelectedDate(): Promise<void> {
    if (!this.selectedDate) return;

    this.isLoading = true;
    this.errorMessage = '';
    this.attendanceRows = [];
    this.morningReports = [];
    this.eodReports = [];

    try {
      const [logs, morning, eod] = await Promise.all([
        this.firebaseService.getAttendanceByDate(this.selectedDate),
        this.firebaseService.getMorningReportsByDate(this.selectedDate),
        this.firebaseService.getEodReportsByDate(this.selectedDate)
      ]);

      this.attendanceRows = this.groupLogsByUser(logs);
      this.morningReports = [...morning].sort(
        (a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime()
      );
      this.eodReports = [...eod].sort(
        (a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime()
      );
    } catch (err: unknown) {
      this.errorMessage =
        err instanceof Error ? err.message : 'ডাটা লোড করতে সমস্যা হয়েছে।';
    } finally {
      this.isLoading = false;
    }
  }

  private groupLogsByUser(logs: AttendanceRecord[]): DailyAttendanceSummary[] {
    const sorted = [...logs].sort(
      (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
    );

    const summaryMap = new Map<string, DailyAttendanceSummary>();

    for (const log of sorted) {
      let item = summaryMap.get(log.userId);
      if (!item) {
        item = {
          userId: log.userId,
          name: log.fullName || log.username,
          area:
            (log as AttendanceRecord & { area?: string }).area ||
            this.userAreaMap.get(log.userId) ||
            'N/A'
        };
        summaryMap.set(log.userId, item);
      }

      if (log.type === 'check_in' && !item.checkInTime) {
        item.checkInTime = log.timestamp;
        item.checkInLocation = log.location;
      } else if (log.type === 'check_out') {
        item.checkOutTime = log.timestamp;
        item.checkOutLocation = log.location;
      }
    }

    return Array.from(summaryMap.values());
  }

  getGoogleMapUrl(loc?: GeoLocationData): string | null {
    if (!loc || loc.lat === undefined || loc.lng === undefined) {
      return null;
    }
    return `https://www.google.com/maps?q=${loc.lat},${loc.lng}`;
  }

  openPhotoPreview(dataUrl: string | undefined, title: string): void {
    if (!dataUrl) return;
    this.previewPhotoUrl = dataUrl;
    this.previewPhotoTitle = title;
  }

  closePhotoPreview(): void {
    this.previewPhotoUrl = null;
    this.previewPhotoTitle = '';
  }
}