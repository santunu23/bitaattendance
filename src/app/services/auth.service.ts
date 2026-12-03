import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { RootUserRecord, StoredUserSession } from '../models/user.model';
import { FirebaseService } from './firebase.service';

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private readonly activeSessionKey = 'fieldops_active_session_v1';
  private readonly cachedUsersKey = 'fieldops_cached_users_v1';

  private currentUserSubject = new BehaviorSubject<StoredUserSession | null>(
    this.loadSessionFromStorage()
  );
  public currentUser$ = this.currentUserSubject.asObservable();

  constructor(private firebaseService: FirebaseService) {}

  private loadSessionFromStorage(): StoredUserSession | null {
    try {
      const raw = localStorage.getItem(this.activeSessionKey);
      return raw ? (JSON.parse(raw) as StoredUserSession) : null;
    } catch {
      return null;
    }
  }

  private getCachedUsers(): RootUserRecord[] {
    try {
      const raw = localStorage.getItem(this.cachedUsersKey);
      return raw ? (JSON.parse(raw) as RootUserRecord[]) : [];
    } catch {
      return [];
    }
  }

  private saveUserToCache(user: RootUserRecord): void {
    const users = this.getCachedUsers();
    const index = users.findIndex(
      (u) => u.email.trim().toLowerCase() === user.email.trim().toLowerCase()
    );

    if (index >= 0) {
      users[index] = user;
    } else {
      users.push(user);
    }

    localStorage.setItem(this.cachedUsersKey, JSON.stringify(users));
  }

  private buildSession(user: RootUserRecord): StoredUserSession {
    const usernamePart = user.email.split('@')[0] || user.email;
    return {
      id: user.id,
      email: user.email,
      username: usernamePart,
      fullName: user.fullName,
      department: user.department,
      designation: user.designation,
      area: user.area,
      role: user.role,
      loggedInAt: new Date().toISOString()
    };
  }

  private storeActiveSession(session: StoredUserSession): void {
    localStorage.setItem(this.activeSessionKey, JSON.stringify(session));
    this.currentUserSubject.next(session);
  }

  getCurrentUser(): StoredUserSession | null {
    return this.currentUserSubject.value;
  }

  // সহকর্মী নতুন Root User তৈরি করবেন; এতে বর্তমান সেশন পরিবর্তন হবে না
  async createRootUserByColleague(
    input: Omit<RootUserRecord, 'id' | 'role' | 'createdAt'>
  ): Promise<RootUserRecord> {
    if (!navigator.onLine) {
      throw new Error('নতুন Root User তৈরি করার জন্য ইন্টারনেট সংযোগ প্রয়োজন।');
    }

    const normalizedEmail = input.email.trim().toLowerCase();
    const existing = await this.firebaseService.findUserByEmail(normalizedEmail);
    if (existing) {
      throw new Error('এই ইমেইল দিয়ে ইতিমধ্যে একজন Root User তৈরি করা আছে।');
    }

    const newUser: RootUserRecord = {
      id: `root_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      email: normalizedEmail,
      password: input.password,
      fullName: input.fullName.trim(),
      department: input.department,
      designation: input.designation,
      area: input.area,
      role: 'root',
      createdAt: new Date().toISOString()
    };

    await this.firebaseService.saveRootUser(newUser);
    this.saveUserToCache(newUser);
    return newUser;
  }

  // Root User লগিন করবেন; প্রথমবার অনলাইন লাগবে, তারপর ফোনে ইউজারনেম/সেশন স্টোর থাকবে
  async loginRootUser(email: string, password: string): Promise<StoredUserSession> {
    const normalizedEmail = email.trim().toLowerCase();

    // ১. আগে এই ডিভাইসে ক্যাশ থাকলে অফলাইনেও কাজ করবে
    const cachedUsers = this.getCachedUsers();
    const cachedMatch = cachedUsers.find(
      (u) => u.email.trim().toLowerCase() === normalizedEmail
    );

    if (cachedMatch) {
      if (cachedMatch.password !== password) {
        throw new Error('ইমেইল বা পাসওয়ার্ড সঠিক নয়।');
      }
      const session = this.buildSession(cachedMatch);
      this.storeActiveSession(session);
      return session;
    }

    // ২. প্রথমবার লগিনের জন্য অবশ্যই অনলাইন থাকতে হবে
    if (!navigator.onLine) {
      throw new Error(
        'প্রথমবার লগিন করার জন্য ইন্টারনেট সংযোগ আবশ্যক। অনলাইনে এসে আবার চেষ্টা করুন।'
      );
    }

    // ৩. Firestore থেকে সার্চ করে যাচাই
    const remoteUser = await this.firebaseService.findUserByEmail(normalizedEmail);
    if (!remoteUser || remoteUser.password !== password) {
      throw new Error('ইমেইল বা পাসওয়ার্ড সঠিক নয়।');
    }

    this.saveUserToCache(remoteUser);
    const session = this.buildSession(remoteUser);
    this.storeActiveSession(session);
    return session;
  }

  logout(): void {
    localStorage.removeItem(this.activeSessionKey);
    this.currentUserSubject.next(null);
  }
}