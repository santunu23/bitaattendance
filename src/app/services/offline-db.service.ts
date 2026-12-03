import { Injectable } from '@angular/core';
import { RootUserRecord, StoredUserSession } from '../models/user.model';
import { AttendanceRecord } from '../models/attendance.model';
import { MorningReportRecord } from '../models/work-report.model';
import { EndOfDayReportRecord } from '../models/work-report.model';

@Injectable({
  providedIn: 'root'
})
export class OfflineDbService {
  private readonly dbName = 'FieldOpsDB';
  private readonly dbVersion = 2;
  private dbPromise: Promise<IDBDatabase>;

  constructor() {
    this.dbPromise = this.openDatabase();
  }

  private openDatabase(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(this.dbName, this.dbVersion);

      request.onupgradeneeded = () => {
        const db = request.result;

        if (!db.objectStoreNames.contains('eod_reports')) {
          const eodStore = db.createObjectStore('eod_reports', { keyPath: 'id' });
          eodStore.createIndex('dateKey', 'dateKey', { unique: false });
          eodStore.createIndex('userId', 'userId', { unique: false });
        }

        if (!db.objectStoreNames.contains('session')) {
          db.createObjectStore('session', { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains('users_cache')) {
          db.createObjectStore('users_cache', { keyPath: 'email' });
        }
        if (!db.objectStoreNames.contains('attendance_logs')) {
          const attStore = db.createObjectStore('attendance_logs', { keyPath: 'id' });
          attStore.createIndex('dateKey', 'dateKey', { unique: false });
          attStore.createIndex('userId', 'userId', { unique: false });
        }
        if (!db.objectStoreNames.contains('morning_reports')) {
          const mrStore = db.createObjectStore('morning_reports', { keyPath: 'id' });
          mrStore.createIndex('dateKey', 'dateKey', { unique: false });
          mrStore.createIndex('userId', 'userId', { unique: false });
        }
      };

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  private async withStore<T>(
    storeName: string,
    mode: IDBTransactionMode,
    action: (store: IDBObjectStore) => IDBRequest<T>
  ): Promise<T> {
    const db = await this.dbPromise;
    return new Promise<T>((resolve, reject) => {
      const tx = db.transaction(storeName, mode);
      const store = tx.objectStore(storeName);
      const req = action(store);

      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  // --- সেশন (IndexedDB) ---
  async saveSession(session: StoredUserSession): Promise<void> {
    await this.withStore('session', 'readwrite', (store) =>
      store.put({ key: 'active_session', data: session })
    );
  }

  async getSession(): Promise<StoredUserSession | null> {
    const record = await this.withStore<{ key: string; data: StoredUserSession } | undefined>(
      'session',
      'readonly',
      (store) => store.get('active_session')
    );
    return record ? record.data : null;
  }

  async clearSession(): Promise<void> {
    await this.withStore('session', 'readwrite', (store) =>
      store.delete('active_session')
    );
  }

  // --- অফলাইন ইউজার ক্যাশ (IndexedDB) ---
  async cacheUser(user: RootUserRecord): Promise<void> {
    const normalized: RootUserRecord = {
      ...user,
      email: user.email.trim().toLowerCase()
    };
    await this.withStore('users_cache', 'readwrite', (store) => store.put(normalized));
  }

  async getCachedUserByEmail(email: string): Promise<RootUserRecord | null> {
    const normalizedEmail = email.trim().toLowerCase();
    const user = await this.withStore<RootUserRecord | undefined>(
      'users_cache',
      'readonly',
      (store) => store.get(normalizedEmail)
    );
    return user || null;
  }

  // --- চেক-ইন টাইম (IndexedDB থেকে নেওয়া) ---
  async getLatestCheckInTime(userId: string, dateKey: string): Promise<string | null> {
    const allLogs = await this.withStore<AttendanceRecord[]>(
      'attendance_logs',
      'readonly',
      (store) => store.getAll()
    );

    const matchingCheckIns = allLogs
      .filter(
        (item) =>
          item.userId === userId &&
          item.dateKey === dateKey &&
          item.type === 'check_in'
      )
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

    return matchingCheckIns.length > 0 ? matchingCheckIns[0].timestamp : null;
  }

  // --- Morning Report (IndexedDB) ---
  async saveMorningReport(report: MorningReportRecord): Promise<void> {
    await this.withStore('morning_reports', 'readwrite', (store) => store.put(report));
  }

  async getMorningReportsByDate(dateKey: string, userId?: string): Promise<MorningReportRecord[]> {
    const all = await this.withStore<MorningReportRecord[]>(
      'morning_reports',
      'readonly',
      (store) => store.getAll()
    );

    return all
      .filter((r) => r.dateKey === dateKey && (!userId || r.userId === userId))
      .sort((a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime());
  }

  // আজকের সর্বশেষ রেকর্ডটি 'check_in' কি না তা IndexedDB থেকে যাচাই করা
  async hasActiveCheckInToday(userId: string, dateKey: string): Promise<boolean> {
    const allLogs = await this.withStore<AttendanceRecord[]>(
      'attendance_logs',
      'readonly',
      (store) => store.getAll()
    );

    const userTodayLogs = allLogs
      .filter((item) => item.userId === userId && item.dateKey === dateKey)
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

    return userTodayLogs.length > 0 && userTodayLogs[0].type === 'check_in';
  }

  async saveAttendanceLog(record: AttendanceRecord): Promise<void> {
    await this.withStore('attendance_logs', 'readwrite', (store) => store.put(record));
  }

  async getUnsyncedMorningReports(): Promise<MorningReportRecord[]> {
  const all = await this.withStore<MorningReportRecord[]>(
    'morning_reports',
    'readonly',
    (store) => store.getAll()
  );
  return all.filter((r) => !r.synced);
}


// আজকের দিনে Check Out করা হয়েছে কি না যাচাই করা
  async hasCheckedOutToday(userId: string, dateKey: string): Promise<boolean> {
        const allLogs = await this.withStore<AttendanceRecord[]>(
      'attendance_logs',
      'readonly',
      (store) => store.getAll()
    );

    const userTodayLogs = allLogs
      .filter((item) => item.userId === userId && item.dateKey === dateKey)
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

    return userTodayLogs.length > 0 && userTodayLogs[0].type === 'check_out';


    
  }

  // সর্বশেষ Check Out টাইম (Departure / finish time) IndexedDB থেকে নেওয়া
  async getLatestCheckOutTime(userId: string, dateKey: string): Promise<string | null> {
    const allLogs = await this.withStore<AttendanceRecord[]>(
      'attendance_logs',
      'readonly',
      (store) => store.getAll()
    );

    const matchingCheckOuts = allLogs
      .filter(
        (item) =>
          item.userId === userId &&
          item.dateKey === dateKey &&
          item.type === 'check_out'
      )
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

    return matchingCheckOuts.length > 0 ? matchingCheckOuts[0].timestamp : null;
  }

  // আজকের দিনে Morning Report সাবমিট হয়েছে কি না যাচাই করা
  async hasSubmittedMorningReportToday(userId: string, dateKey: string): Promise<boolean> {
    const reports = await this.getMorningReportsByDate(dateKey, userId);
    return reports.length > 0;
  }

  // EOD Report সংরক্ষণ ও পড়া
  async saveEodReport(report: EndOfDayReportRecord): Promise<void> {
    await this.withStore('eod_reports', 'readwrite', (store) => store.put(report));
  }

  async getEodReportsByDate(dateKey: string, userId?: string): Promise<EndOfDayReportRecord[]> {
    const all = await this.withStore<EndOfDayReportRecord[]>(
      'eod_reports',
      'readonly',
      (store) => store.getAll()
    );

    return all
      .filter((r) => r.dateKey === dateKey && (!userId || r.userId === userId))
      .sort((a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime());
  }

  async getUnsyncedEodReports(): Promise<EndOfDayReportRecord[]> {
    const all = await this.withStore<EndOfDayReportRecord[]>(
      'eod_reports',
      'readonly',
      (store) => store.getAll()
    );
    return all.filter((r) => !r.synced);
  }

  // আজকের দিনে ইতিমধ্যে অন্তত একবার Check In হয়েছে কি না
  async hasCheckedInToday(userId: string, dateKey: string): Promise<boolean> {
    const allLogs = await this.withStore<AttendanceRecord[]>(
      'attendance_logs',
      'readonly',
      (store) => store.getAll()
    );

    return allLogs.some(
      (item) => item.userId === userId && item.dateKey === dateKey && item.type === 'check_in'
    );
  }

  // আজকের দিনে ইতিমধ্যে অন্তত একবার Check Out হয়েছে কি না
  async hasCompletedCheckOutToday(userId: string, dateKey: string): Promise<boolean> {
    const allLogs = await this.withStore<AttendanceRecord[]>(
      'attendance_logs',
      'readonly',
      (store) => store.getAll()
    );

    return allLogs.some(
      (item) => item.userId === userId && item.dateKey === dateKey && item.type === 'check_out'
    );
  }

}