import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { verifyToken, COOKIE_NAME } from '@/lib/auth';
import Message from '@/models/Message';

/**
 * PATCH /api/messages/:id — Toggle resolved marker (author or admin).
 */
export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const token = req.cookies.get(COOKIE_NAME)?.value || req.cookies.get('__session')?.value;
  if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const session = await verifyToken(token);
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const db = await connectDB();
  if (!db) return NextResponse.json({ error: 'Database unavailable' }, { status: 503 });

  const msg = await Message.findById(params.id);
  if (!msg) return NextResponse.json({ error: 'Message not found' }, { status: 404 });

  const isOwner = msg.authorId === session.rollNumber;
  const isAdmin = Boolean(session.isAdmin || session.isSuperAdmin);
  if (!isOwner && !isAdmin) {
    return NextResponse.json({ error: 'Only the author or an admin can mark this resolved' }, { status: 403 });
  }

  let body: { isResolved?: boolean } = {};
  try {
    body = await req.json();
  } catch {}

  const nextResolved = typeof body.isResolved === 'boolean' ? body.isResolved : !msg.isResolved;
  msg.isResolved = nextResolved;
  msg.resolvedBy = nextResolved ? session.name : '';
  await msg.save();

  return NextResponse.json({
    id: String(msg._id),
    isResolved: msg.isResolved,
  });
}

/**
 * DELETE /api/messages/:id — Admin only.
 */
export async function DELETE(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const token = req.cookies.get(COOKIE_NAME)?.value || req.cookies.get('__session')?.value;
  if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const session = await verifyToken(token);
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  if (!session.isAdmin) {
    return NextResponse.json({ error: 'Forbidden — admin only' }, { status: 403 });
  }

  const db = await connectDB();
  if (!db) return NextResponse.json({ error: 'Database unavailable' }, { status: 503 });

  const deleted = await Message.findByIdAndDelete(params.id);
  if (!deleted) {
    return NextResponse.json({ error: 'Message not found' }, { status: 404 });
  }

  return NextResponse.json({ message: 'Deleted' });
}
