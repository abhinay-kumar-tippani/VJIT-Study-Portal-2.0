import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { connectDB } from '@/lib/db';
import { verifyToken, COOKIE_NAME } from '@/lib/auth';
import Message from '@/models/Message';
import User from '@/models/User';
import { COMMUNITY_CONFIG } from '@/lib/community';

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function makeOpaqueAuthorKey(rollNumber: string): string {
  return crypto.createHash('sha256').update(rollNumber).digest('hex').slice(0, 12);
}

/**
 * GET /api/messages?before=<isoDate>&q=<search>&subject=<tag>&semester=<num>&resolved=<true|false>
 */
export async function GET(req: NextRequest) {
  const token = req.cookies.get(COOKIE_NAME)?.value || req.cookies.get('__session')?.value;
  if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const session = await verifyToken(token);
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const db = await connectDB();
  if (!db) return NextResponse.json({ error: 'Database unavailable' }, { status: 503 });

  const { searchParams } = new URL(req.url);
  const before = searchParams.get('before');
  const q = (searchParams.get('q') ?? '').trim();
  const subject = (searchParams.get('subject') ?? '').trim();
  const semester = searchParams.get('semester');
  const resolved = searchParams.get('resolved');

  const filter: Record<string, any> = { channel: COMMUNITY_CONFIG.DEFAULT_CHANNEL };
  if (before) filter.createdAt = { $lt: new Date(before) };
  if (subject) filter.subjectTag = subject;
  if (semester && Number(semester) >= 1 && Number(semester) <= 8) filter.semesterTag = Number(semester);
  if (resolved === 'true') filter.isResolved = true;
  if (resolved === 'false') filter.isResolved = { $ne: true };
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ text: rx }, { subjectTag: rx }, { authorName: rx }];
  }

  const messages = await Message.find(filter)
    .sort({ createdAt: -1 })
    .limit(COMMUNITY_CONFIG.PAGE_SIZE)
    .lean();

  messages.reverse();

  // Only update read views on unfiltered main feed loads
  const isMainFeed = !q && !subject && !semester && !resolved;
  if (isMainFeed && messages.length > 0) {
    const messageIds = messages.map((m) => m._id);
    await Message.updateMany(
      { _id: { $in: messageIds }, 'views.rollNumber': { $ne: session.rollNumber } },
      { $push: { views: { rollNumber: session.rollNumber, name: session.name, viewedAt: new Date() } } }
    );
    await User.updateOne(
      { rollNumber: session.rollNumber },
      { $set: { communityLastReadAt: new Date() } }
    );
  }

  const isAdmin = Boolean(session.isAdmin || session.isSuperAdmin);

  const sanitized = messages.map((msg: any) => {
    const isOwnMessage = msg.authorId === session.rollNumber;
    const base: Record<string, any> = {
      _id: String(msg._id),
      authorKey: makeOpaqueAuthorKey(msg.authorId || ''),
      authorName: msg.authorName,
      authorRole: msg.authorRole,
      isOwnMessage,
      text: msg.text,
      subjectTag: msg.subjectTag || '',
      semesterTag: msg.semesterTag ?? null,
      isResolved: Boolean(msg.isResolved),
      replyTo: msg.replyTo,
      createdAt: msg.createdAt,
    };

    if (isAdmin) {
      base.authorId = msg.authorId;
      base.views = msg.views ?? [];
    }
    return base;
  });

  const hasOlder = messages.length === COMMUNITY_CONFIG.PAGE_SIZE;
  return NextResponse.json({ messages: sanitized, hasOlder });
}

/**
 * POST /api/messages
 */
export async function POST(req: NextRequest) {
  const token = req.cookies.get(COOKIE_NAME)?.value || req.cookies.get('__session')?.value;
  if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const session = await verifyToken(token);
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const db = await connectDB();
  if (!db) return NextResponse.json({ error: 'Database unavailable' }, { status: 503 });

  const body = await req.json();
  const { text, replyTo, subjectTag, semesterTag } = body;

  if (!text || typeof text !== 'string' || text.trim().length === 0) {
    return NextResponse.json({ error: 'Message text is required' }, { status: 400 });
  }
  if (text.trim().length > 2000) {
    return NextResponse.json({ error: 'Message too long (max 2000 chars)' }, { status: 400 });
  }

  let replyRef = undefined;
  if (replyTo && replyTo.messageId && replyTo.authorName && replyTo.snippet) {
    replyRef = {
      messageId: String(replyTo.messageId),
      authorName: String(replyTo.authorName),
      snippet: String(replyTo.snippet).slice(0, 120),
    };
  }

  const semVal = semesterTag !== undefined && semesterTag !== null && semesterTag !== ''
    ? Number(semesterTag)
    : null;

  const message = await Message.create({
    authorId: session.rollNumber,
    authorName: session.name,
    authorRole: session.isAdmin ? 'admin' : 'student',
    text: text.trim(),
    channel: COMMUNITY_CONFIG.DEFAULT_CHANNEL,
    subjectTag: typeof subjectTag === 'string' ? subjectTag.trim().slice(0, 40) : '',
    semesterTag: semVal && semVal >= 1 && semVal <= 8 ? semVal : null,
    isResolved: false,
    replyTo: replyRef,
  });

  return NextResponse.json(
    {
      message: {
        _id: String(message._id),
        authorKey: makeOpaqueAuthorKey(message.authorId),
        authorName: message.authorName,
        authorRole: message.authorRole,
        isOwnMessage: true,
        text: message.text,
        subjectTag: message.subjectTag,
        semesterTag: message.semesterTag,
        isResolved: message.isResolved,
        replyTo: message.replyTo,
        createdAt: message.createdAt,
      },
    },
    { status: 201 }
  );
}
