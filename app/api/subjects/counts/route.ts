import { NextRequest, NextResponse } from 'next/server';
import { getDriveClient, ROOT_FOLDER_ID, FOLDER_MIME } from '@/lib/drive';
import { verifyToken, COOKIE_NAME } from '@/lib/auth';
import { connectDB } from '@/lib/db';
import Resource from '@/models/Resource';
import {
  RESOURCE_CATEGORIES,
  getBranchSubjects,
  getSharedBranches,
} from '@/lib/subjects';

const countsCache = new Map<string, { data: Record<string, number | null>; ts: number }>();
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

async function listChildFolders(parentId: string) {
  const drive = getDriveClient();
  const res = await drive.files.list({
    q: `'${parentId}' in parents and trashed = false and (mimeType = '${FOLDER_MIME}' or mimeType = 'application/vnd.google-apps.shortcut')`,
    fields: 'files(id, name, mimeType, shortcutDetails)',
    pageSize: 100,
  });
  return res.data.files ?? [];
}

function resolveFolderId(
  folders: Array<{ id?: string | null; name?: string | null; mimeType?: string | null; shortcutDetails?: { targetId?: string | null } | null }>,
  target: string,
  label = ''
): string | null {
  const nt = norm(target);
  const nl = norm(label);
  const match = folders.find((f) => {
    const fn = norm(f.name ?? '');
    if (fn === nt) return true;
    if (nl && fn === nl) return true;
    if (nl.length > 3 && fn.length > 2 && nl.includes(fn)) return true;
    if (nt.length > 3 && fn.includes(nt)) return true;
    return false;
  });
  if (!match) return null;
  return match.mimeType === 'application/vnd.google-apps.shortcut'
    ? match.shortcutDetails?.targetId ?? null
    : match.id ?? null;
}

/**
 * GET /api/subjects/counts?branch=CSE-AIML&semester=4&subject=DBMS
 * Returns verified counts per resource category slug. Returns null (never fake 0) if a lookup failed.
 */
export async function GET(req: NextRequest) {
  const token = req.cookies.get(COOKIE_NAME)?.value || req.cookies.get('__session')?.value;
  const session = token ? await verifyToken(token) : null;
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const branch = searchParams.get('branch') ?? '';
  const semester = Number(searchParams.get('semester'));
  const subject = searchParams.get('subject') ?? '';

  if (!branch || !subject || !Number.isFinite(semester) || semester < 1 || semester > 8) {
    return NextResponse.json({ error: 'Invalid branch, semester, or subject' }, { status: 400 });
  }

  const cacheKey = `${branch}:${semester}:${subject}`;
  const cached = countsCache.get(cacheKey);
  const baseCounts: Record<string, number | null> = {};

  if (cached && Date.now() - cached.ts < 2 * 60 * 1000) {
    Object.assign(baseCounts, cached.data);
  } else {
    // 1. Initialize to null (unknown) so failures never masquerade as 0
    for (const cat of RESOURCE_CATEGORIES) {
      baseCounts[cat.slug] = null;
    }

    const branchConfig = getBranchSubjects(branch, semester);
    const subjectConfig = branchConfig
      ? [...(branchConfig.theory || []), ...(branchConfig.lab || [])].find(
          (s) => s.id === subject || s.label === subject
        )
      : undefined;
    const driveFolderName = subjectConfig?.driveFolder ?? subject;
    const searchLabel = subjectConfig?.label ?? '';

    if (ROOT_FOLDER_ID) {
      try {
        const branchFolders = await listChildFolders(ROOT_FOLDER_ID);
        const branchId = resolveFolderId(branchFolders, branch);
        if (branchId) {
          const semFolders = await listChildFolders(branchId);
          const semCandidates = [`semester${semester}`, `sem${semester}`, String(semester)];
          const semMatch = semFolders.find((f) => {
            const fn = norm(f.name ?? '');
            return semCandidates.some((c) => fn === c || fn.includes(c));
          });
          const semId = semMatch
            ? semMatch.mimeType === 'application/vnd.google-apps.shortcut'
              ? semMatch.shortcutDetails?.targetId ?? null
              : semMatch.id ?? null
            : null;

          if (semId) {
            const subjectFolders = await listChildFolders(semId);
            const subjectId = resolveFolderId(subjectFolders, driveFolderName, searchLabel);
            if (subjectId) {
              const tabFolders = await listChildFolders(subjectId);
              const drive = getDriveClient();

              const results = await Promise.allSettled(
                RESOURCE_CATEGORIES.map(async (cat) => {
                  const tabId = resolveFolderId(tabFolders, cat.tab);
                  if (!tabId) {
                    const curatedYt = cat.slug === 'youtube' ? subjectConfig?.youtube?.length ?? 0 : 0;
                    return { slug: cat.slug, count: curatedYt };
                  }
                  const fileRes = await drive.files.list({
                    q: `'${tabId}' in parents and mimeType != '${FOLDER_MIME}' and trashed = false`,
                    fields: 'files(id, name)',
                    pageSize: 200,
                  });
                  let count = (fileRes.data.files ?? []).length;
                  if (cat.slug === 'youtube') {
                    count = Math.min(count, 1) + (subjectConfig?.youtube?.length ?? 0);
                  }
                  return { slug: cat.slug, count };
                })
              );

              for (const r of results) {
                if (r.status === 'fulfilled') {
                  baseCounts[r.value.slug] = r.value.count;
                }
              }
            } else {
              // Subject folder missing in Drive -> 0 Drive files verified (curated YT still counts)
              for (const cat of RESOURCE_CATEGORIES) {
                baseCounts[cat.slug] = cat.slug === 'youtube' ? subjectConfig?.youtube?.length ?? 0 : 0;
              }
            }
          } else {
            for (const cat of RESOURCE_CATEGORIES) {
              baseCounts[cat.slug] = cat.slug === 'youtube' ? subjectConfig?.youtube?.length ?? 0 : 0;
            }
          }
        }
      } catch (err: unknown) {
        console.warn('[api/subjects/counts] Drive lookup skipped:', err instanceof Error ? err.message : String(err));
      }
    }

    // Only cache when we successfully fetched at least one value
    if (Object.values(baseCounts).some((v) => v !== null)) {
      countsCache.set(cacheKey, { data: { ...baseCounts }, ts: Date.now() });
    }
  }

  // 2. Add approved DB resources (plus current user's own pending/rejected)
  try {
    const db = await connectDB();
    if (db) {
      const shared = getSharedBranches(subject, semester);
      const branchQuery = shared.length > 1 ? { $in: shared } : branch;
      const rows = await Resource.aggregate([
        {
          $match: {
            branch: branchQuery,
            semester,
            subject,
            $or: [{ status: 'approved' }, { uploadedBy: session.rollNumber }],
          },
        },
        { $group: { _id: '$type', count: { $sum: 1 } } },
      ]);

      for (const row of rows) {
        const slug = String(row._id);
        if (slug in baseCounts) {
          baseCounts[slug] = (baseCounts[slug] ?? 0) + Number(row.count || 0);
        }
      }
    }
  } catch (err: unknown) {
    console.warn('[api/subjects/counts] DB lookup skipped:', err instanceof Error ? err.message : String(err));
  }

  return NextResponse.json(
    { counts: baseCounts },
    { headers: { 'Cache-Control': 'private, max-age=60' } }
  );
}
