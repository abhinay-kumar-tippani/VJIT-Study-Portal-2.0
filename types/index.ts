export type Branch = 'CSE' | 'CSE-AIML' | 'CSE-DS' | 'IT';

export type ResourceType = 'notes' | 'qbank' | 'pyq' | 'syllabus' | 'textbook' | 'youtube';

export type ResourceStatus = 'pending' | 'approved' | 'rejected';

export interface IUser {
  _id: string;
  rollNumber: string;
  name: string;
  passwordEncrypted: string;
  branch?: Branch;
  semester?: number;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  createdAt: string;
}

export interface PinnedSubject {
  id: string;
  label: string;
  short?: string;
  branch: string;
  semester: number;
}

export interface SavedResourceItem {
  key: string;
  title: string;
  subjectId: string;
  subjectLabel: string;
  branch: string;
  semester: number;
  tab: string;
  fileType: string;
  size?: string;
  viewUrl: string;
  downloadUrl?: string;
  source: 'drive' | 'db';
  savedAt: string;
}

export interface UserPreferences {
  academicBranch: Branch;
  academicSemester: number;
  selectedPE: string;
  selectedOE: string;
  pinnedSubjects: PinnedSubject[];
  savedResources: SavedResourceItem[];
  recentResources: SavedResourceItem[];
  showNameInCredits: boolean;
}

export interface IResource {
  _id: string;
  title: string;
  type: ResourceType;
  branch: Branch;
  semester: number;
  subject: string;
  url: string;
  fileType: 'pdf' | 'image' | 'docx' | 'youtube' | 'other';
  uploadedBy?: string;
  uploaderDisplayName?: string;
  isOwner?: boolean;
  status: ResourceStatus;
  rejectionReason?: string;
  unit?: number | null;
  examType?: 'regular' | 'supply' | 'mid1' | 'mid2' | 'unknown';
  examMonth?: string;
  examYear?: number | null;
  regulation?: string;
  creditMode?: 'name' | 'anonymous';
  metadataVerified?: boolean;
  createdAt: string;
}

export interface ISubject {
  _id: string;
  name: string;
  code: string;
  branch: Branch;
  semester: number;
}

export interface SessionPayload {
  userId?: string;
  rollNumber: string;
  name: string;
  branch?: Branch;
  academicBranch?: Branch;
  academicSemester?: number;
  isAdmin: boolean;
  isSuperAdmin: boolean;
}

export interface AdminUserRow {
  _id: string;
  rollNumber: string;
  name: string;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  createdAt: string;
  plainPassword?: string;
}
