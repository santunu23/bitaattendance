export type WorkStatusOption = 'Present' | 'On leave / absent';
export type WorkLocationOption = 'Office' | 'Field' | 'Remote / home';
export type YesNoOption = 'Yes' | 'No';

export interface MorningReportRecord {
  id: string;
  dateKey: string;
  userId: string;
  username: string;
  fullName: string;
  department: string;
  designation: string;
  area: string;
  startTime: string;
  workStatus: WorkStatusOption;
  workLocation: WorkLocationOption;
  healthConcern: YesNoOption;
  topPriorities: string;
  hasBlockers: YesNoOption;
  safetyConcern: YesNoOption;
  supervisorNote: string;
  submittedAt: string;
  synced: boolean;
  syncedAt?: string;
}

export type EodWorkLocationOption = 'Office' | 'Field' | 'Remote / home';
export type PriorityCompletionOption =
  | 'Yes, all completed'
  | 'Most completed'
  | 'Some completed'
  | 'None completed';

export interface EndOfDayReportRecord {
  id: string;
  dateKey: string;
  userId: string;
  username: string;
  fullName: string;
  department: string;
  designation: string;
  area?: string;
  workLocation: EodWorkLocationOption;
  finishTime: string;
  prioritiesCompleted: PriorityCompletionOption;
  completedTasks: string;
  incompleteReason: string;
  facedBlockers: 'Yes' | 'No';
  incidentOrSafetyConcern: 'Yes' | 'No';
  tomorrowPriorities: string;
  handoverOrFlag: 'Yes' | 'No';
  supervisorNote: string;
  photoDataUrl?: string;
  photoFileName?: string;
  photoSizeBytes?: number;
  submittedAt: string;
  synced: boolean;
  syncedAt?: string;
}