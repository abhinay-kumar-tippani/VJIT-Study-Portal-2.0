import { NextRequest, NextResponse } from 'next/server';
import { verifyToken, COOKIE_NAME } from '@/lib/auth';
import { getBranchFromRollNumber, isValidCatalogBranch } from '@/lib/branch';
import { DEFAULT_ACADEMIC_SEM } from '@/lib/subjects';
import { connectDB } from '@/lib/db';
import User from '@/models/User';

export async function GET(req: NextRequest) {
  const token = req.cookies.get(COOKIE_NAME)?.value;
  if (!token) return NextResponse.json({ error: 'Not logged in' }, { status: 401 });
  const session = await verifyToken(token);
  if (!session) return NextResponse.json({ error: 'Invalid session' }, { status: 401 });

  const fallbackBranch = getBranchFromRollNumber(session.rollNumber);
  let academicBranch = fallbackBranch;
  let academicSemester = DEFAULT_ACADEMIC_SEM;

  try {
    const db = await connectDB();
    if (db) {
      const user = await User.findOne({ rollNumber: session.rollNumber })
        .select('academicBranch academicSemester')
        .lean();
      if (isValidCatalogBranch(user?.academicBranch)) {
        academicBranch = user.academicBranch;
      }
      if (
        typeof user?.academicSemester === 'number' &&
        user.academicSemester >= 1 &&
        user.academicSemester <= 8
      ) {
        academicSemester = user.academicSemester;
      }
    }
  } catch {
    // Gracefully keep roll-number branch & default active sem if DB momentarily unreachable
  }

  return NextResponse.json({
    ...session,
    branch: academicBranch,
    academicBranch,
    academicSemester,
  });
}
