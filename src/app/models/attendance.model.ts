import { UserRole } from './user.model';

export type AttendanceType = 'check_in' | 'check_out';

export interface GeoLocationData {
  lat: number;
  lng: number;
  accuracy: number;
  capturedAt: string;
}

export interface AttendanceRecord {
  id: string;
  dateKey: string;
  userId: string;
  username: string;
  fullName: string;
  role: UserRole;
  type: AttendanceType;
  timestamp: string;
  location?: GeoLocationData;
  locationError?: string;
  synced: boolean;
  syncedAt?: string;
}