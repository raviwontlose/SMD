export type UserRole = 'ADMIN' | 'OPERATOR';

export type ProgrammeTypeCode = 'PROJECTOR_SHOW' | 'APT_SATSANG';

export type BookingStatus = 'Reserved' | 'Confirmed' | 'Rejected' | 'Cancelled' | 'Expired';

export type CompletionStatus = 'NotDue' | 'ReportPending' | 'Completed' | 'Reopened';

export type ExceptionRequestType =
  | 'CAPACITY_OVERRIDE'
  | 'AV_TRANSFER_BUFFER'
  | 'SEVARTHI_CONFLICT'
  | 'REPORT_DATE_CORRECTION';

export interface AuthUser {
  userId: string;
  username: string;
  name: string;
  email: string;
  role: UserRole;
}

export interface ManagedUser extends AuthUser {
  active: boolean;
  createdAt: string;
  updatedAt: string;
  lastLoginAt: string;
}

export interface Sevarthi {
  sevarthiId: string;
  name: string;
  mobile: string;
  active: boolean;
  notes: string;
  unavailableDates: string[];
  createdAt?: string;
  updatedAt?: string;
}

export interface Host {
  hostId: string;
  name: string;
  mobile: string;
  addressNotes: string;
  active: boolean;
}

export interface Venue {
  venueId: string;
  name: string;
  area: string;
  address: string;
  contactPerson: string;
  googleMapsUrl: string;
  active: boolean;
}

export interface AvKit {
  avKitId: string;
  name: string;
  active: boolean;
  notes: string;
}

export interface ProgrammeTypeMaster {
  typeId: string;
  code: ProgrammeTypeCode;
  name: string;
  dailyLimit: number;
  defaultDurationMins: number;
  active: boolean;
}

export interface MastersBundle {
  sevarthis: Sevarthi[];
  hosts: Host[];
  venues: Venue[];
  avKits: AvKit[];
  programmeTypes: ProgrammeTypeMaster[];
}

export interface BookingAllocationItem {
  allocationId?: string;
  sevarthiId: string;
  sevarthiName?: string;
  roleLabel: 'POC' | 'Support';
}

export interface Booking {
  bookingId: string;
  programmeType: ProgrammeTypeCode;
  date: string;
  startTime: string;
  endTime: string;
  venueId: string;
  venueName: string;
  area: string;
  hostId: string;
  hostName: string;
  hostMobile: string;
  sevarthiPocId: string;
  sevarthiPocName: string;
  mahatmaCoordinator: string;
  dinnerRequired: boolean;
  notes: string;
  status: BookingStatus;
  completionStatus: CompletionStatus;
  avKitId: string;
  avKitName: string;
  exceptionApproved: boolean;
  exceptionId: string;
  expiresAt: string;
  createdBy: string;
  createdAt: string;
  updatedBy: string;
  updatedAt: string;
  allocatedSevarthis: BookingAllocationItem[];
  reportId: string;
}

export interface AllocationOptionSevarthi {
  sevarthiId: string;
  name: string;
  mobile: string;
  active: boolean;
  available: boolean;
  unavailableReason: string;
  stats: {
    weeklyCount: number;
    monthlyCount: number;
    allTimeCount: number;
    consecutiveDays: number;
  };
  warnings: string[];
}

export interface AllocationOptionAvKit {
  avKitId: string;
  name: string;
  active: boolean;
  notes: string;
  available: boolean;
  sameVenuePreferred: boolean;
  transferIssue: boolean;
  conflictReason: string;
}

export interface ExceptionApproval {
  exceptionId: string;
  bookingId: string;
  requestType: ExceptionRequestType;
  requestedBy: string;
  requestedAt: string;
  reason: string;
  payload: Record<string, unknown>;
  status: 'Pending' | 'Approved' | 'Rejected';
  reviewedBy: string;
  reviewedAt: string;
  decisionReason: string;
}

export type ReportFieldType = 'Text' | 'Number' | 'Date' | 'Dropdown' | 'Yes/No' | 'Multiline';

export interface ProgrammeReportField {
  fieldId: string;
  programmeType: ProgrammeTypeCode;
  label: string;
  type: ReportFieldType;
  required: boolean;
  displayOrder: number;
  active: boolean;
  dropdownOptions: string[];
}

export interface ProgrammeReport {
  reportId: string;
  bookingId: string;
  programmeType: ProgrammeTypeCode;
  date: string;
  startTime: string;
  endTime: string;
  mahatmaCoordinator: string;
  venueId: string;
  venueName: string;
  area: string;
  maleAttendance: number;
  maleMumukshus: number;
  femaleAttendance: number;
  femaleMumukshus: number;
  childrenAttendance: number;
  totalAttendance: number;
  totalMumukshus: number;
  customFields: Record<string, string | number | boolean>;
  remarks: string;
  submittedBy: string;
  submittedAt: string;
  updatedBy: string;
  updatedAt: string;
  reportVersion: number;
  submissionStatus?: CompletionStatus;
}

export interface ProgrammeReportHistoryItem {
  historyId: string;
  reportId: string;
  bookingId: string;
  previousVersion: number;
  updatedVersion: number;
  previousData: ProgrammeReport;
  updatedData: ProgrammeReport;
  changedBy: string;
  changedAt: string;
  changeReason: string;
}

export interface DashboardFilterState {
  preset: 'CURRENT_MONTH' | 'PREVIOUS_MONTH' | 'CURRENT_QUARTER' | 'CURRENT_FY' | 'CALENDAR_YEAR' | 'CUSTOM' | 'ALL_TIME';
  dateFrom?: string;
  dateTo?: string;
  programmeType?: '' | ProgrammeTypeCode;
  venueId?: string;
  mahatma?: string;
  forceRefresh?: boolean;
}

export interface DashboardData {
  lastRefreshedAt: string;
  filtersApplied: {
    preset: string;
    dateFrom: string;
    dateTo: string;
    programmeType: string;
    venueId: string;
    mahatma: string;
  };
  overview: {
    total: number;
    projectorShows: number;
    aptSatsangs: number;
    completed: number;
    confirmed: number;
    reserved: number;
    cancelled: number;
    rejected: number;
    expired: number;
    pendingCompletionReports: number;
  };
  attendance: {
    completedWithReports: number;
    totalAttendance: number;
    totalMumukshus: number;
    male: number;
    female: number;
    children: number;
    averagePerProgramme: number;
    mumukshuParticipationPct: number;
  };
  comparison: Array<{
    programmeType: ProgrammeTypeCode;
    label: string;
    bookingCount: number;
    completedReports: number;
    totalAttendance: number;
    totalMumukshus: number;
    male: number;
    female: number;
    children: number;
    averageAttendance: number;
    participationPct: number;
  }>;
  monthlyTrends: Array<{
    month: string;
    count: number;
    projectorCount: number;
    aptCount: number;
    attendance: number;
    mumukshus: number;
    reportedCount: number;
    averageAttendance: number;
    momAttendanceChange: number | null;
    momAttendanceGrowthPct: number | null;
  }>;
  venues: {
    all: Array<{ venueId: string; venueName: string; area: string; programmes: number; reportedCount: number; totalAttendance: number; averageAttendance: number }>;
    topByProgrammes: Array<{ venueId: string; venueName: string; area: string; programmes: number; reportedCount: number; totalAttendance: number; averageAttendance: number }>;
    topByAttendance: Array<{ venueId: string; venueName: string; area: string; programmes: number; reportedCount: number; totalAttendance: number; averageAttendance: number }>;
  };
  dayWise: Array<{
    weekdayIndex: number;
    weekday: string;
    programmes: number;
    projectorCount: number;
    aptCount: number;
    attendance: number;
    reportedCount: number;
    averageAttendance: number;
  }>;
  sevarthis: {
    activeCount: number;
    totalAssignments: number;
    averageAssignments: number;
    highestWorkload: { sevarthiId: string; name: string; assignments: number } | null;
    perPerson: Array<{
      sevarthiId: string;
      name: string;
      assignments: number;
      weeklyCount: number;
      monthlyCount: number;
      consecutiveDays: number;
      consecutiveWarning: boolean;
    }>;
    consecutiveWarnings: Array<{ sevarthiId: string; name: string; consecutiveDays: number }>;
    underutilised: Array<{ sevarthiId: string; name: string; assignments: number }>;
  };
  avKits: {
    totalKits: number;
    totalAllocations: number;
    overallUtilisationPct: number;
    distinctPeriodDays: number;
    sameVenueReuseCount: number;
    transferCount: number;
    conflictCount: number;
    transferBufferMins: number;
    perKit: Array<{
      avKitId: string;
      name: string;
      allocationCount: number;
      activeDaysUsed: number;
      utilisationRatePct: number;
    }>;
  };
  operational: {
    todaysProgrammes: number;
    upcomingProgrammes: number;
    pendingConfirmations: number;
    pendingAllocations: number;
    pendingCompletionReports: number;
    expiredReservations: number;
    exceptionsAwaitingApproval: number;
  };
  insights: Array<{
    id: string;
    severity: 'positive' | 'warning' | 'info';
    title: string;
    detail: string;
  }>;
}

export interface AuditLogItem {
  auditId: string;
  istTimestamp: string;
  userId: string;
  name: string;
  role: string;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  details: Record<string, unknown>;
}
