import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import User from '@/models/User';
import Resource from '@/models/Resource';
import { BRANCHES, getBranchCoverageSummary } from '@/lib/subjects';
import { getBranchFromRollNumber } from '@/lib/branch';

export const dynamic = 'force-dynamic';

export async function GET() {
  // Always compute real academic catalog coverage from single source of truth
  const coverage: Record<
    string,
    {
      availableSemesters: number[];
      partialSemesters: number[];
      totalSubjects: number;
      summaryText: string;
      hasPartial: boolean;
    }
  > = {};

  for (const b of BRANCHES) {
    coverage[b.id] = getBranchCoverageSummary(b.id);
  }

  try {
    const db = await connectDB();
    if (!db) {
      return NextResponse.json({ totalUsers: null, topContributors: [], branchCounts: null, coverage });
    }

    const totalUsers = await User.countDocuments({});

    const contributors = await Resource.aggregate([
      { $match: { status: 'approved' } },
      { $group: { _id: '$uploadedBy', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 5 },
    ]);

    // Never expose student roll numbers in public study/dashboard contributor lists
    const topContributors = await Promise.all(
      contributors.map(async (c, idx) => {
        const user = await User.findOne({ rollNumber: c._id })
          .select('name showNameInCredits academicBranch')
          .lean();
        const isAnon = user?.showNameInCredits === false;
        const displayName = isAnon ? 'Student contributor' : (user?.name || 'Student contributor');
        return {
          id: `contrib-${idx + 1}`,
          name: displayName,
          branch: user?.academicBranch || getBranchFromRollNumber(c._id),
          count: c.count,
        };
      })
    );

    const users = await User.find({}).select('rollNumber').lean();
    const branchCounts: Record<string, number> = {
      CSE: 0,
      'CSE-AIML': 0,
      'CSE-DS': 0,
      IT: 0,
    };
    for (const u of users) {
      const b = getBranchFromRollNumber(u.rollNumber);
      if (branchCounts[b] !== undefined) branchCounts[b]++;
    }

    return NextResponse.json({ totalUsers, topContributors, branchCounts, coverage });
  } catch (err: unknown) {
    console.error('[api/stats]', err);
    return NextResponse.json({ error: 'Unable to load portal statistics', coverage }, { status: 500 });
  }
}
