import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { verifyToken, COOKIE_NAME } from '@/lib/auth';
import Resource from '@/models/Resource';
import User from '@/models/User';
import { transformResourceUrl } from '@/lib/resourceHelper';
import { getSharedBranches } from '@/lib/subjects';
import { isValidCatalogBranch } from '@/lib/branch';

const VALID_TYPES = ['notes', 'qbank', 'pyq', 'syllabus', 'textbook', 'youtube'] as const;
const VALID_EXAM_TYPES = ['regular', 'supply', 'mid1', 'mid2', 'unknown'] as const;

// GET /api/resources?branch=CSE&semester=3&subject=xyz&type=notes
// Also supports ?recent=true&limit=6 for Dashboard "Recently uploaded"
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const branch = searchParams.get('branch');
  const semester = searchParams.get('semester');
  const subject = searchParams.get('subject');
  const type = searchParams.get('type');
  const recent = searchParams.get('recent') === 'true';
  const limitParam = Math.min(24, Math.max(1, Number(searchParams.get('limit')) || 8));

  const db = await connectDB();
  if (!db) return NextResponse.json({ error: 'Database unavailable' }, { status: 503 });

  const token = req.cookies.get(COOKIE_NAME)?.value || req.cookies.get('__session')?.value;
  const session = token ? await verifyToken(token) : null;

  const filter: Record<string, any> = {};

  if (branch && semester && subject) {
    const shared = getSharedBranches(subject, Number(semester));
    filter.branch = shared.length > 1 ? { $in: shared } : branch;
  } else if (branch) {
    filter.branch = branch;
  }

  if (semester) filter.semester = Number(semester);
  if (subject) filter.subject = subject;
  if (type) filter.type = type;

  if (!recent && session) {
    filter.$or = [{ status: 'approved' }, { uploadedBy: session.rollNumber }];
  } else {
    filter.status = 'approved';
  }

  const query = Resource.find(filter)
    .select('-embedding -textContent')
    .sort({ createdAt: -1 });

  if (recent) query.limit(limitParam);

  const resources = await query.lean();

  // Resolve display names without exposing student roll numbers in public study views
  const uploaderRolls = Array.from(new Set(resources.map((r) => r.uploadedBy).filter(Boolean)));
  const users = uploaderRolls.length > 0
    ? await User.find({ rollNumber: { $in: uploaderRolls } }).select('rollNumber name showNameInCredits').lean()
    : [];
  const userMap = new Map(users.map((u) => [u.rollNumber, u]));

  const isAdmin = Boolean(session?.isAdmin || session?.isSuperAdmin);

  const transformedResources = resources.map((res: any) => {
    const isOwner = Boolean(session && res.uploadedBy === session.rollNumber);
    const uploaderDoc = userMap.get(res.uploadedBy);
    const hideName = res.creditMode === 'anonymous' || uploaderDoc?.showNameInCredits === false;
    const uploaderDisplayName = hideName ? 'Student contributor' : (uploaderDoc?.name || 'Student contributor');

    const safe: Record<string, any> = {
      ...res,
      _id: String(res._id),
      url: transformResourceUrl(res.url),
      uploaderDisplayName,
      isOwner,
    };

    // Only admins or the uploader themselves see the roll number
    if (!isAdmin && !isOwner) {
      delete safe.uploadedBy;
    }

    return safe;
  });

  return NextResponse.json({ resources: transformedResources });
}

// POST /api/resources — create resource metadata (after GCS/Drive/Atlas upload)
export async function POST(req: NextRequest) {
  const token = req.cookies.get(COOKIE_NAME)?.value || req.cookies.get('__session')?.value;
  if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const session = await verifyToken(token);
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  let body: Record<string, any>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body' }, { status: 400 });
  }

  const {
    title,
    type,
    branch,
    semester,
    subject,
    url,
    fileType,
    unit,
    examType,
    examMonth,
    examYear,
    regulation,
    creditMode,
  } = body;

  if (!title || !type || !branch || !semester || !subject || !url || !fileType) {
    return NextResponse.json({ error: 'Missing required fields (title, type, branch, semester, subject, url, fileType).' }, { status: 400 });
  }

  if (!VALID_TYPES.includes(type)) {
    return NextResponse.json({ error: `Unsupported resource type "${type}".` }, { status: 400 });
  }

  if (!isValidCatalogBranch(branch)) {
    return NextResponse.json(
      { error: `Branch "${branch}" is not in the direct upload catalog yet. Please submit a branch/subject request instead.` },
      { status: 400 }
    );
  }

  const semNum = Number(semester);
  if (!Number.isFinite(semNum) || semNum < 1 || semNum > 8) {
    return NextResponse.json({ error: 'Semester must be between 1 and 8.' }, { status: 400 });
  }

  if (type === 'youtube') {
    try {
      const parsed = new URL(String(url));
      if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('bad protocol');
    } catch {
      return NextResponse.json({ error: 'Please provide a valid YouTube link starting with https://.' }, { status: 400 });
    }
  }

  const db = await connectDB();
  if (!db) return NextResponse.json({ error: 'Database unavailable' }, { status: 503 });

  const safeUnit = unit !== undefined && unit !== null && unit !== ''
    ? Math.min(5, Math.max(1, Number(unit)))
    : null;
  const safeExamType = VALID_EXAM_TYPES.includes(examType) ? examType : 'unknown';
  const safeExamYear = examYear !== undefined && examYear !== null && examYear !== ''
    ? Number(examYear)
    : null;

  try {
    const resource = await Resource.create({
      title: String(title).trim().slice(0, 180),
      type,
      branch,
      semester: semNum,
      subject: String(subject).trim(),
      url: String(url).trim(),
      fileType,
      uploadedBy: session.rollNumber,
      status: 'pending',
      unit: Number.isFinite(safeUnit) ? safeUnit : null,
      examType: safeExamType,
      examMonth: typeof examMonth === 'string' ? examMonth.trim().slice(0, 30) : '',
      examYear: safeExamYear && safeExamYear >= 2015 && safeExamYear <= 2035 ? safeExamYear : null,
      regulation: typeof regulation === 'string' ? regulation.trim().toUpperCase().slice(0, 12) : '',
      creditMode: creditMode === 'anonymous' ? 'anonymous' : 'name',
      metadataVerified: false,
    });

    return NextResponse.json({ resource }, { status: 201 });
  } catch (err: any) {
    console.error('[api/resources/POST]', err?.message);
    return NextResponse.json({ error: err?.message || 'Failed to save resource metadata.' }, { status: 400 });
  }
}
