import mongoose, { Schema, Document, Model } from 'mongoose';

export interface IPinnedSubjectDoc {
  id: string;
  label: string;
  short?: string;
  branch: string;
  semester: number;
}

export interface ISavedResourceDoc {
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
  savedAt: Date;
}

export interface IUserDoc extends Document {
  rollNumber: string;
  name: string;
  passwordEncrypted: string;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  createdAt: Date;
  lastActiveAt?: Date;
  communityLastReadAt?: Date;
  // Backward-compatible optional student preferences
  academicBranch?: string;
  academicSemester?: number;
  selectedPE?: string;
  selectedOE?: string;
  pinnedSubjects?: IPinnedSubjectDoc[];
  savedResources?: ISavedResourceDoc[];
  recentResources?: ISavedResourceDoc[];
  showNameInCredits?: boolean;
}

const PinnedSubjectSchema = new Schema<IPinnedSubjectDoc>(
  {
    id:       { type: String, required: true, trim: true },
    label:    { type: String, required: true, trim: true },
    short:    { type: String, trim: true },
    branch:   { type: String, required: true, trim: true },
    semester: { type: Number, required: true, min: 1, max: 8 },
  },
  { _id: false }
);

const SavedResourceSchema = new Schema<ISavedResourceDoc>(
  {
    key:          { type: String, required: true, trim: true },
    title:        { type: String, required: true, trim: true },
    subjectId:    { type: String, required: true, trim: true },
    subjectLabel: { type: String, required: true, trim: true },
    branch:       { type: String, required: true, trim: true },
    semester:     { type: Number, required: true, min: 1, max: 8 },
    tab:          { type: String, required: true, trim: true },
    fileType:     { type: String, default: 'file' },
    size:         { type: String },
    viewUrl:      { type: String, required: true },
    downloadUrl:  { type: String },
    source:       { type: String, enum: ['drive', 'db'], default: 'drive' },
    savedAt:      { type: Date, default: Date.now },
  },
  { _id: false }
);

const UserSchema = new Schema<IUserDoc>(
  {
    rollNumber:          { type: String, required: true, unique: true, uppercase: true, trim: true },
    name:                { type: String, required: true, trim: true },
    passwordEncrypted:   { type: String, required: true },
    isAdmin:             { type: Boolean, default: false },
    isSuperAdmin:        { type: Boolean, default: false },
    lastActiveAt:        { type: Date },
    communityLastReadAt: { type: Date },
    academicBranch:      { type: String, trim: true },
    academicSemester:    { type: Number, min: 1, max: 8 },
    selectedPE:          { type: String, trim: true, default: '' },
    selectedOE:          { type: String, trim: true, default: '' },
    pinnedSubjects:      { type: [PinnedSubjectSchema], default: [] },
    savedResources:      { type: [SavedResourceSchema], default: [] },
    recentResources:     { type: [SavedResourceSchema], default: [] },
    showNameInCredits:   { type: Boolean, default: true },
  },
  { timestamps: true }
);

const User: Model<IUserDoc> =
  mongoose.models.User ?? mongoose.model<IUserDoc>('User', UserSchema);

export default User;
