import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { verifyToken, COOKIE_NAME } from '@/lib/auth';
import { getBranchFromRollNumber, isValidCatalogBranch } from '@/lib/branch';
import { DEFAULT_ACADEMIC_SEM } from '@/lib/subjects';
import User from '@/models/User';

async function requireSession(req: NextRequest) {
  const token = req.cookies.get(COOKIE_NAME)?.value || req.cookies.get('__session')?.value;
  if (!token) return null;
  return verifyToken(token);
}

function serializePreferences(user: any, rollNumber: string) {
  const fallbackBranch = getBranchFromRollNumber(rollNumber);
  return {
    academicBranch: isValidCatalogBranch(user?.academicBranch) ? user.academicBranch : fallbackBranch,
    academicSemester:
      typeof user?.academicSemester === 'number' && user.academicSemester >= 1 && user.academicSemester <= 8
        ? user.academicSemester
        : DEFAULT_ACADEMIC_SEM,
    selectedPE: user?.selectedPE || '',
    selectedOE: user?.selectedOE || '',
    pinnedSubjects: Array.isArray(user?.pinnedSubjects) ? user.pinnedSubjects : [],
    savedResources: Array.isArray(user?.savedResources)
      ? user.savedResources.map((r: any) => ({ ...r, savedAt: r.savedAt ? new Date(r.savedAt).toISOString() : new Date().toISOString() }))
      : [],
    recentResources: Array.isArray(user?.recentResources)
      ? user.recentResources.map((r: any) => ({ ...r, savedAt: r.savedAt ? new Date(r.savedAt).toISOString() : new Date().toISOString() }))
      : [],
    showNameInCredits: user?.showNameInCredits !== false,
  };
}

export async function GET(req: NextRequest) {
  const session = await requireSession(req);
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const db = await connectDB();
  if (!db) {
    return NextResponse.json({ preferences: serializePreferences(null, session.rollNumber) });
  }

  const user = await User.findOne({ rollNumber: session.rollNumber })
    .select('academicBranch academicSemester selectedPE selectedOE pinnedSubjects savedResources recentResources showNameInCredits')
    .lean();

  return NextResponse.json({ preferences: serializePreferences(user, session.rollNumber) });
}

export async function PATCH(req: NextRequest) {
  const session = await requireSession(req);
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const db = await connectDB();
  if (!db) return NextResponse.json({ error: 'Database unavailable' }, { status: 503 });

  let body: Record<string, any> = {};
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 });
  }

  const user = await User.findOne({ rollNumber: session.rollNumber });
  if (!user) return NextResponse.json({ error: 'User not found' }, { status: 404 });

  if (body.academicBranch && isValidCatalogBranch(body.academicBranch)) {
    user.academicBranch = body.academicBranch;
  }
  if (typeof body.academicSemester === 'number' && body.academicSemester >= 1 && body.academicSemester <= 8) {
    user.academicSemester = Math.floor(body.academicSemester);
  }
  if (typeof body.selectedPE === 'string') {
    user.selectedPE = body.selectedPE.trim().slice(0, 60);
  }
  if (typeof body.selectedOE === 'string') {
    user.selectedOE = body.selectedOE.trim().slice(0, 60);
  }
  if (typeof body.showNameInCredits === 'boolean') {
    user.showNameInCredits = body.showNameInCredits;
  }

  // Toggle pinned subject ("Also studying")
  if (body.togglePin && body.togglePin.id && body.togglePin.branch && body.togglePin.semester) {
    const p = body.togglePin;
    const current = Array.isArray(user.pinnedSubjects) ? [...user.pinnedSubjects] : [];
    const keyMatch = (item: any) =>
      item.id === p.id && item.branch === p.branch && Number(item.semester) === Number(p.semester);
    const exists = current.some(keyMatch);
    if (exists) {
      user.pinnedSubjects = current.filter((item) => !keyMatch(item));
    } else {
      user.pinnedSubjects = [
        {
          id: String(p.id).slice(0, 60),
          label: String(p.label || p.id).slice(0, 140),
          short: p.short ? String(p.short).slice(0, 24) : undefined,
          branch: String(p.branch).slice(0, 20),
          semester: Math.min(8, Math.max(1, Number(p.semester))),
        },
        ...current,
      ].slice(0, 20);
    }
  }

  // Toggle saved resource bookmark
  if (body.toggleSaved && body.toggleSaved.key && body.toggleSaved.viewUrl) {
    const r = body.toggleSaved;
    const current = Array.isArray(user.savedResources) ? [...user.savedResources] : [];
    const exists = current.some((item) => item.key === r.key);
    if (exists) {
      user.savedResources = current.filter((item) => item.key !== r.key);
    } else {
      user.savedResources = [
        {
          key: String(r.key).slice(0, 220),
          title: String(r.title || 'Study resource').slice(0, 200),
          subjectId: String(r.subjectId || '').slice(0, 60),
          subjectLabel: String(r.subjectLabel || r.subjectId || '').slice(0, 140),
          branch: String(r.branch || 'CSE-AIML').slice(0, 20),
          semester: Math.min(8, Math.max(1, Number(r.semester) || 4)),
          tab: String(r.tab || 'Notes').slice(0, 40),
          fileType: String(r.fileType || 'file').slice(0, 20),
          size: r.size ? String(r.size).slice(0, 30) : undefined,
          viewUrl: String(r.viewUrl).slice(0, 500),
          downloadUrl: r.downloadUrl ? String(r.downloadUrl).slice(0, 500) : undefined,
          source: (r.source === 'db' ? 'db' : 'drive') as 'db' | 'drive',
          savedAt: new Date(),
        },
        ...current,
      ].slice(0, 60);
    }
  }

  // Push recently opened resource
  if (body.recordRecent && body.recordRecent.key && body.recordRecent.viewUrl) {
    const r = body.recordRecent;
    const current = Array.isArray(user.recentResources) ? [...user.recentResources] : [];
    const filtered = current.filter((item) => item.key !== r.key);
    user.recentResources = [
      {
        key: String(r.key).slice(0, 220),
        title: String(r.title || 'Study resource').slice(0, 200),
        subjectId: String(r.subjectId || '').slice(0, 60),
        subjectLabel: String(r.subjectLabel || r.subjectId || '').slice(0, 140),
        branch: String(r.branch || 'CSE-AIML').slice(0, 20),
        semester: Math.min(8, Math.max(1, Number(r.semester) || 4)),
        tab: String(r.tab || 'Notes').slice(0, 40),
        fileType: String(r.fileType || 'file').slice(0, 20),
        size: r.size ? String(r.size).slice(0, 30) : undefined,
        viewUrl: String(r.viewUrl).slice(0, 500),
        downloadUrl: r.downloadUrl ? String(r.downloadUrl).slice(0, 500) : undefined,
        source: (r.source === 'db' ? 'db' : 'drive') as 'db' | 'drive',
        savedAt: new Date(),
      },
      ...filtered,
    ].slice(0, 20);
  }

  if (body.clearRecent === true) {
    user.recentResources = [];
  }

  await user.save();
  return NextResponse.json({ preferences: serializePreferences(user, session.rollNumber) });
}
