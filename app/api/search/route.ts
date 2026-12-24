import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { verifyToken, COOKIE_NAME } from '@/lib/auth';
import Resource from '@/models/Resource';
import Chunk from '@/models/Chunk';
import { parseSearchQuery, type SearchSuggestion } from '@/lib/search';
import { getCategoryByParam, getSemesterMeta } from '@/lib/subjects';
import { parseResourceMeta } from '@/lib/resourceMeta';

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * GET /api/search?q=...
 * Fast deterministic resource & indexed-file search over approved DB resources and RAG Chunk metadata.
 * Zero AI API calls and zero Google Drive quota usage.
 */
export async function GET(req: NextRequest) {
  const token = req.cookies.get(COOKIE_NAME)?.value || req.cookies.get('__session')?.value;
  const session = token ? await verifyToken(token) : null;
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const rawQuery = (searchParams.get('q') ?? '').trim().slice(0, 120);
  if (rawQuery.length < 2) {
    return NextResponse.json({ files: [] });
  }

  const parsed = parseSearchQuery(rawQuery);
  const terms = [
    ...parsed.subjectTerms,
    ...(parsed.month ? [parsed.month] : []),
    ...(parsed.year ? [String(parsed.year)] : []),
    ...(parsed.examType === 'supply' ? ['sup'] : []),
    ...(parsed.examType === 'regular' ? ['reg'] : []),
    ...(parsed.unit ? [`unit`, String(parsed.unit)] : []),
  ].filter((t) => t.length >= 2);

  if (terms.length === 0) {
    return NextResponse.json({ files: [] });
  }

  try {
    const db = await connectDB();
    if (!db) return NextResponse.json({ files: [] });

    const files: SearchSuggestion[] = [];
    const seenKeys = new Set<string>();

    // 1. Approved student/admin contributed resources in MongoDB
    const resFilter: Record<string, unknown> = { status: 'approved' };
    if (parsed.semester) resFilter.semester = parsed.semester;
    if (parsed.category) resFilter.type = parsed.category;
    if (parsed.subjectTerms.length > 0) {
      const orClauses = parsed.subjectTerms.map((term) => {
        const rx = new RegExp(escapeRegex(term), 'i');
        return { $or: [{ title: rx }, { subject: rx }] };
      });
      resFilter.$and = orClauses;
    }

    const dbResources = await Resource.find(resFilter)
      .select('title type branch semester subject fileType unit examType examMonth examYear regulation')
      .sort({ createdAt: -1 })
      .limit(12)
      .lean();

    for (const r of dbResources) {
      const cat = getCategoryByParam(r.type);
      const semMeta = getSemesterMeta(r.semester);
      const meta = parseResourceMeta(r.title, {
        mimeType: r.fileType,
        tab: cat.tab,
        override: {
          title: r.title,
          unit: r.unit,
          examType: r.examType,
          examMonth: r.examMonth,
          examYear: r.examYear,
          regulation: r.regulation,
        },
      });
      const params = new URLSearchParams({
        branch: r.branch,
        semester: String(r.semester),
        tab: cat.slug,
      });
      if (r.unit) params.set('unit', String(r.unit));
      if (r.examType && r.examType !== 'unknown') params.set('examType', r.examType);
      const key = `db:${String(r._id)}`;
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);

      files.push({
        key,
        kind: 'file',
        title: meta.displayTitle,
        subtitle: `${r.subject} · ${r.branch} · ${semMeta.shortLabel} · ${cat.shortLabel}`,
        shortCode: meta.fileFormat,
        branch: r.branch,
        semester: r.semester,
        typeLabel: cat.shortLabel,
        href: `/subject/${encodeURIComponent(r.subject)}?${params.toString()}`,
        score: 60,
        category: cat.slug,
      });
    }

    // 2. Indexed Drive file metadata stored in `chunks` collection (zero Drive API calls)
    const chunkMatch: Record<string, unknown> = {};
    if (parsed.semester) chunkMatch.semester = parsed.semester;
    if (parsed.category) {
      const cat = getCategoryByParam(parsed.category);
      chunkMatch.resourceType = new RegExp(escapeRegex(cat.tab === 'PYQs' ? 'pyq' : cat.tab.split(' ')[0]), 'i');
    }
    if (parsed.subjectTerms.length > 0) {
      chunkMatch.$and = parsed.subjectTerms.map((term) => {
        const rx = new RegExp(escapeRegex(term), 'i');
        return { $or: [{ fileName: rx }, { subject: rx }] };
      });
    }

    const chunkDocs = await Chunk.aggregate([
      { $match: chunkMatch },
      {
        $group: {
          _id: '$driveFileId',
          fileName: { $first: '$fileName' },
          subject: { $first: '$subject' },
          semester: { $first: '$semester' },
          branches: { $first: '$branches' },
          resourceType: { $first: '$resourceType' },
        },
      },
      { $limit: 12 },
    ]);

    for (const c of chunkDocs) {
      const branch = Array.isArray(c.branches) && c.branches.length > 0 ? c.branches[0] : 'CSE-AIML';
      const cat = getCategoryByParam(c.resourceType);
      const semMeta = getSemesterMeta(c.semester);
      const meta = parseResourceMeta(c.fileName || '', { tab: cat.tab });
      const params = new URLSearchParams({
        branch,
        semester: String(c.semester),
        tab: cat.slug,
      });
      if (meta.unit) params.set('unit', String(meta.unit));
      if (meta.examType && meta.examType !== 'unknown') params.set('examType', meta.examType);
      const key = `drive:${String(c._id)}`;
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);

      files.push({
        key,
        kind: 'file',
        title: meta.displayTitle,
        subtitle: `${c.subject} · ${branch} · ${semMeta.shortLabel} · ${cat.shortLabel}`,
        shortCode: meta.fileFormat,
        branch,
        semester: c.semester,
        typeLabel: cat.shortLabel,
        href: `/subject/${encodeURIComponent(c.subject)}?${params.toString()}`,
        score: 55,
        category: cat.slug,
      });
    }

    return NextResponse.json({ files: files.slice(0, 12) });
  } catch (err: unknown) {
    console.error('[api/search]', err instanceof Error ? err.message : String(err));
    return NextResponse.json({ files: [] });
  }
}
