import { Injectable } from '@angular/core';
import { initializeApp, FirebaseApp } from 'firebase/app';
import {
  getFirestore,
  Firestore,
  doc,
  setDoc,
  getDocs,
  collection,
  query,
  where,
  initializeFirestore,
  persistentLocalCache
} from 'firebase/firestore';
import { environment } from '../../environments/environment';
import { RootUserRecord } from '../models/user.model';
import { AttendanceRecord } from '../models/attendance.model';
import { EndOfDayReportRecord, MorningReportRecord } from '../models/work-report.model';

@Injectable({
  providedIn: 'root'
})
export class FirebaseService {

  private app: FirebaseApp;
  public db: Firestore;

  constructor() {
    this.app = initializeApp(environment.firebase);
    try {
      this.db = initializeFirestore(this.app, {
        localCache: persistentLocalCache()
      });
    } catch {
      this.db = getFirestore(this.app);
    }
   }
   async saveRootUser(user: RootUserRecord): Promise<void> {
    const ref = doc(this.db, 'users', user.id);
    await setDoc(ref, user, { merge: true });
  }

  async findUserByEmail(email: string): Promise<RootUserRecord | null> {
    const normalizedEmail = email.trim().toLowerCase();
    const usersRef = collection(this.db, 'users');
    const q = query(usersRef, where('email', '==', normalizedEmail));
    const snapshot = await getDocs(q);

    if (snapshot.empty) {
      return null;
    }

    return snapshot.docs[0].data() as RootUserRecord;
  }

  async syncAttendanceRecord(record: AttendanceRecord): Promise<void> {
    const ref = doc(this.db, 'attendance_logs', record.dateKey, 'logs', record.id);

    const payload: Record<string, unknown> = {
      id: record.id,
      dateKey: record.dateKey,
      userId: record.userId,
      username: record.username,
      fullName: record.fullName,
      role: record.role,
      type: record.type,
      timestamp: record.timestamp,
      synced: true,
      syncedAt: new Date().toISOString()
    };

    if (record.location !== undefined) {
      payload['location'] = record.location;
      }
    if (record.locationError !== undefined) {
      payload['locationError'] = record.locationError;
    }

    await setDoc(ref, payload, { merge: true });
  }

  // Firestore থেকে নির্দিষ্ট তারিখের (YYYY-MM-DD) সব অ্যাটেনডেন্স লগ আনা
  async getAttendanceByDate(dateKey: string): Promise<AttendanceRecord[]> {
    const logsRef = collection(this.db, 'attendance_logs', dateKey, 'logs');
    const snapshot = await getDocs(logsRef);

    const records: AttendanceRecord[] = [];
    snapshot.forEach((docSnap) => {
      records.push(docSnap.data() as AttendanceRecord);
    });

    return records;
  }

  async syncMorningReport(report: MorningReportRecord): Promise<void> {
    const ref = doc(this.db, 'morning_reports', report.dateKey, 'reports', report.id);
    await setDoc(
      ref,
      {
        ...report,
        synced: true,
        syncedAt: new Date().toISOString()
      },
      { merge: true }
    );
  }

  async syncEodReport(report: EndOfDayReportRecord): Promise<void> {
    const ref = doc(this.db, 'eod_reports', report.dateKey, 'reports', report.id);
    await setDoc(
      ref,
      {
        ...report,
        synced: true,
        syncedAt: new Date().toISOString()
      },
      { merge: true }
    );
  }

  async getMorningReportsByDate(dateKey: string): Promise<MorningReportRecord[]> {
    const reportsRef = collection(this.db, 'morning_reports', dateKey, 'reports');
    const snapshot = await getDocs(reportsRef);

    const records: MorningReportRecord[] = [];
    snapshot.forEach((docSnap) => {
      records.push(docSnap.data() as MorningReportRecord);
    });

    return records;
  }

  async getEodReportsByDate(dateKey: string): Promise<EndOfDayReportRecord[]> {
    const reportsRef = collection(this.db, 'eod_reports', dateKey, 'reports');
    const snapshot = await getDocs(reportsRef);

    const records: EndOfDayReportRecord[] = [];
    snapshot.forEach((docSnap) => {
      records.push(docSnap.data() as EndOfDayReportRecord);
    });

    return records;
  }


}
