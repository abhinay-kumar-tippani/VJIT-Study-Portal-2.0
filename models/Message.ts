import mongoose, { Schema, Document, Model } from 'mongoose';
import { COMMUNITY_CONFIG } from '@/lib/community';

export interface IReplyRef {
  messageId: string;
  authorName: string;
  snippet: string;
}

export interface IView {
  rollNumber: string;
  name: string;
  viewedAt: Date;
}

export interface IMessageDoc extends Document {
  authorId: string;       // rollNumber (hidden from non-admins in API response)
  authorName: string;
  authorRole: 'student' | 'admin';
  text: string;
  channel: string;
  subjectTag?: string;
  semesterTag?: number | null;
  isResolved?: boolean;
  resolvedBy?: string;
  replyTo?: IReplyRef;
  views?: IView[];
  createdAt: Date;
  updatedAt: Date;
}

const ReplyRefSchema = new Schema(
  {
    messageId:  { type: String, required: true },
    authorName: { type: String, required: true },
    snippet:    { type: String, required: true, maxlength: 120 },
  },
  { _id: false }
);

const ViewSchema = new Schema(
  {
    rollNumber: { type: String, required: true, uppercase: true, trim: true },
    name:       { type: String, required: true, trim: true },
    viewedAt:   { type: Date, default: Date.now },
  },
  { _id: false }
);

const MessageSchema = new Schema<IMessageDoc>(
  {
    authorId:    { type: String, required: true, trim: true, uppercase: true },
    authorName:  { type: String, required: true, trim: true },
    authorRole:  { type: String, required: true, enum: ['student', 'admin'] },
    text:        { type: String, required: true, trim: true, maxlength: 2000 },
    channel:     { type: String, required: true, default: COMMUNITY_CONFIG.DEFAULT_CHANNEL, index: true },
    subjectTag:  { type: String, trim: true, default: '' },
    semesterTag: { type: Number, min: 1, max: 8, default: null },
    isResolved:  { type: Boolean, default: false },
    resolvedBy:  { type: String, default: '' },
    replyTo:     { type: ReplyRefSchema, default: undefined },
    views:       { type: [ViewSchema], default: [] },
  },
  { timestamps: true, collection: COMMUNITY_CONFIG.COLLECTION }
);

MessageSchema.index({ channel: 1, createdAt: -1 });
MessageSchema.index({ subjectTag: 1, semesterTag: 1 });

const Message: Model<IMessageDoc> =
  mongoose.models.Message ??
  mongoose.model<IMessageDoc>('Message', MessageSchema, COMMUNITY_CONFIG.COLLECTION);

export default Message;
