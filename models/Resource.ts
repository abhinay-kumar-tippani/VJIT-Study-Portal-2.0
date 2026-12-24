import mongoose, { Schema, Document, Model } from 'mongoose';

export interface IResourceDoc extends Document {
  title: string;
  type: 'notes' | 'qbank' | 'pyq' | 'syllabus' | 'textbook' | 'youtube';
  branch: string;
  semester: number;
  subject: string;
  url: string;
  fileType: 'pdf' | 'image' | 'docx' | 'youtube' | 'other';
  uploadedBy: string; // rollNumber (private/admin/owner only)
  status: 'pending' | 'approved' | 'rejected';
  rejectionReason?: string;
  // Backward-compatible optional academic metadata
  unit?: number | null;
  examType?: 'regular' | 'supply' | 'mid1' | 'mid2' | 'unknown';
  examMonth?: string;
  examYear?: number | null;
  regulation?: string;
  creditMode?: 'name' | 'anonymous';
  metadataVerified?: boolean;
  embedding?: number[];
  textContent?: string;
  isIngested?: boolean;
  ingestedAt?: Date;
  createdAt: Date;
}

const ResourceSchema = new Schema<IResourceDoc>(
  {
    title: { type: String, required: true, trim: true },
    type: {
      type: String,
      required: true,
      enum: ['notes', 'qbank', 'pyq', 'syllabus', 'textbook', 'youtube'],
    },
    branch: {
      type: String,
      required: true,
      enum: ['CSE', 'CSE-AIML', 'CSE-DS', 'IT'],
    },
    semester: { type: Number, required: true, min: 1, max: 8 },
    subject: { type: String, required: true, trim: true },
    url: { type: String, required: true },
    fileType: {
      type: String,
      required: true,
      enum: ['pdf', 'image', 'docx', 'youtube', 'other'],
    },
    uploadedBy: { type: String, required: true },
    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected'],
      default: 'pending',
    },
    rejectionReason: {
      type: String,
      default: '',
    },
    unit: { type: Number, min: 1, max: 5, default: null },
    examType: {
      type: String,
      enum: ['regular', 'supply', 'mid1', 'mid2', 'unknown'],
      default: 'unknown',
    },
    examMonth: { type: String, trim: true, default: '' },
    examYear: { type: Number, min: 2015, max: 2035, default: null },
    regulation: { type: String, trim: true, default: '' },
    creditMode: {
      type: String,
      enum: ['name', 'anonymous'],
      default: 'name',
    },
    metadataVerified: { type: Boolean, default: false },
    embedding: { type: [Number], select: false },
    textContent: { type: String, select: false },
    isIngested: { type: Boolean, default: false },
    ingestedAt: { type: Date },
  },
  { timestamps: true, collection: 'resources' }
);

ResourceSchema.index({ branch: 1, semester: 1, subject: 1, type: 1 });
ResourceSchema.index({ status: 1 });

const Resource: Model<IResourceDoc> =
  mongoose.models.Resource ??
  mongoose.model<IResourceDoc>('Resource', ResourceSchema, 'resources');

export default Resource;
