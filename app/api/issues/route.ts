import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { verifyToken, COOKIE_NAME } from '@/lib/auth';
import Issue from '@/models/Issue';
import { getBranchFromRollNumber } from '@/lib/branch';

async function getSessionUser(req: NextRequest) {
  const token = req.cookies.get(COOKIE_NAME)?.value || req.cookies.get('__session')?.value;
  if (!token) return null;
  return verifyToken(token);
}

// GET /api/issues — Admin fetches all reported issues
export async function GET(req: NextRequest) {
  const session = await getSessionUser(req);
  if (!session || (!session.isAdmin && !session.isSuperAdmin)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  try {
    await connectDB();
    const issues = await Issue.find({}).sort({ createdAt: -1 }).lean();
    const mappedIssues = issues.map((iss) => ({
      ...iss,
      _id: String(iss._id),
    }));
    return NextResponse.json({ issues: mappedIssues });
  } catch (err: any) {
    console.error('[api/issues/GET]', err);
    return NextResponse.json({ error: 'Failed to load issues' }, { status: 500 });
  }
}

// POST /api/issues — Student reports an issue or requests missing material/branch
export async function POST(req: NextRequest) {
  const session = await getSessionUser(req);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const {
      issueType,
      subject,
      description,
      screenshotUrl,
      branch,
      semester,
      pageUrl,
      activeTab,
      fileName,
      requestedBranch,
    } = await req.json();

    if (!issueType || !description) {
      return NextResponse.json({ error: 'Issue type and description are required' }, { status: 400 });
    }

    await connectDB();

    const resolvedBranch = branch ? String(branch).trim() : getBranchFromRollNumber(session.rollNumber);
    const resolvedSemester = semester ? String(semester).trim() : 'Unspecified';

    const newIssue = await Issue.create({
      studentRollNo: session.rollNumber,
      studentName: session.name,
      branch: resolvedBranch,
      semester: resolvedSemester,
      issueType,
      subject: subject ? String(subject).trim() : '',
      description: String(description).trim(),
      screenshotUrl: screenshotUrl || '',
      pageUrl: pageUrl ? String(pageUrl).slice(0, 500) : '',
      activeTab: activeTab ? String(activeTab).slice(0, 60) : '',
      fileName: fileName ? String(fileName).slice(0, 200) : '',
      requestedBranch: requestedBranch ? String(requestedBranch).slice(0, 80) : '',
      status: 'pending',
    });

    return NextResponse.json(
      {
        message: "Your report has been submitted. We'll review it shortly.",
        issue: {
          ...newIssue.toObject(),
          _id: String(newIssue._id),
        },
      },
      { status: 201 }
    );
  } catch (err: any) {
    console.error('[api/issues/POST]', err);
    return NextResponse.json({ error: 'Could not submit report. Please try again.' }, { status: 500 });
  }
}
