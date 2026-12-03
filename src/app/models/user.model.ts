export type UserRole = 'root' | 'manager' | 'office_lead' | 'super_lead';

export interface RootUserRecord {
  id: string;
  email: string;
  password: string;
  fullName: string;
  department: string;
  designation: string;
  area: string;
  role: UserRole;
  createdAt: string;
}

export interface StoredUserSession {
  id: string;
  email: string;
  username: string;
  fullName: string;
  department: string;
  designation: string;
  area: string;
  role: UserRole;
  loggedInAt: string;
}