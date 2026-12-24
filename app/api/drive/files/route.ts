import { NextRequest, NextResponse } from 'next/server';
import { getDriveClient, ROOT_FOLDER_ID, FOLDER_MIME } from '@/lib/drive';
import { verifyToken, COOKIE_NAME } from '@/lib/auth';
import { getBranchSubjects, getSemesterCoverage } from '@/lib/subjects';

interface DriveFileBase {
  id: string;
  name?: string;
  mimeType: string;
}

interface DriveFolderOrShortcut extends DriveFileBase {
  shortcutDetails?: {
    targetId?: string;
  };
}

interface DriveFile extends DriveFileBase {
  size?: string;
  modifiedTime?: string;
}

const folderIdCache = new Map<string, string | null>();
const folderListCache = new Map<string, { data: DriveFolderOrShortcut[]; ts: number }>();

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

async function listFolders(parentId: string): Promise<DriveFolderOrShortcut[]> {
  const cacheKey = `folders:${parentId}`;
  const cached = folderListCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < 5 * 60 * 1000) return cached.data;

  const drive = getDriveClient();
  const res = await drive.files.list({
    q: `'${parentId}' in parents and trashed = false and (mimeType = '${FOLDER_MIME}' or mimeType = 'application/vnd.google-apps.shortcut')`,
    fields: 'files(id, name, mimeType, shortcutDetails)',
    pageSize: 100,
    orderBy: 'name',
  });
  const data: DriveFolderOrShortcut[] = (res.data.files as DriveFolderOrShortcut[]) ?? [];
  folderListCache.set(cacheKey, { data, ts: Date.now() });
  return data;
}

async function findFolder(
  parentId: string,
  subject: string,
  label = ''
): Promise<string | null> {
  const key = `${parentId}::${subject}::${label}`;
  if (folderIdCache.has(key)) return folderIdCache.get(key)!;

  const folders = await listFolders(parentId);
  const normSubject = norm(subject);
  const normLabel = norm(label);

  const findMatch = (candidate: DriveFolderOrShortcut): boolean => {
    const fn = norm(candidate.name ?? '');
    if (fn === normSubject) return true;
    if (normLabel && fn === normLabel) return true;
    if (normLabel.length > 3 && fn.length > 2 && normLabel.includes(fn)) return true;
    if (normSubject.length > 3 && fn.includes(normSubject)) return true;
    return false;
  };

  let exactFolder: DriveFolderOrShortcut | undefined;
  let exactShortcut: DriveFolderOrShortcut | undefined;

  for (const f of folders) {
    if (!exactFolder && f.mimeType === FOLDER_MIME && findMatch(f)) exactFolder = f;
    if (!exactShortcut && f.mimeType === 'application/vnd.google-apps.shortcut' && findMatch(f)) exactShortcut = f;
  }

  const match = exactFolder ?? exactShortcut;
  const found = match
    ? match.mimeType === 'application/vnd.google-apps.shortcut'
      ? match.shortcutDetails?.targetId ?? null
      : match.id ?? null
    : null;

  folderIdCache.set(key, found);
  return found;
}

async function listFiles(folderId: string): Promise<DriveFile[]> {
  const drive = getDriveClient();
  const res = await drive.files.list({
    q: `'${folderId}' in parents and mimeType != '${FOLDER_MIME}' and trashed = false`,
    fields: 'files(id, name, mimeType, size, modifiedTime)',
    orderBy: 'name',
    pageSize: 200,
  });
  return (res.data.files as DriveFile[]) ?? [];
}

/**
 * GET /api/drive/files?branch=CSE-AIML&semester=4&subject=DBMS&tab=PYQs
 * Never silently falls back to Semester 4 and never leaks Drive structure errors to students.
 */
export async function GET(req: NextRequest) {
  const token = req.cookies.get(COOKIE_NAME)?.value;
  const session = token ? await verifyToken(token) : null;
  if (!session) {
    return NextResponse.json({ error: 'Sign in required' }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const branch = searchParams.get('branch') ?? '';
  const semesterRaw = searchParams.get('semester') ?? '';
  const semesterNum = Number(semesterRaw);
  const subject = searchParams.get('subject') ?? '';
  const label = searchParams.get('label') ?? '';
  const tab = searchParams.get('tab') ?? 'Notes';

  if (!branch || !subject || !Number.isFinite(semesterNum) || semesterNum < 1 || semesterNum > 8) {
    return NextResponse.json(
      { state: 'invalid', files: [], ytLink: null, error: 'Branch, semester (1–8), and subject are required.' },
      { status: 400 }
    );
  }

  // If this branch+semester isn't published in the catalog, return clean not_published state
  const coverage = getSemesterCoverage(branch, semesterNum);
  const branchConfig = getBranchSubjects(branch, semesterNum);
  if (coverage.status === 'coming_soon' && !branchConfig) {
    return NextResponse.json({
      state: 'not_published',
      files: [],
      ytLink: null,
      message: 'Materials for this semester have not been published yet.',
    });
  }

  let driveFolderName = subject;
  let searchLabel = label;
  if (branchConfig) {
    const foundSubject = [...(branchConfig.theory || []), ...(branchConfig.lab || [])].find(
      (s) => s.id === subject || s.label === subject
    );
    if (foundSubject) {
      driveFolderName = foundSubject.driveFolder;
      searchLabel = foundSubject.label;
    }
  }

  if (!ROOT_FOLDER_ID) {
    console.error('[drive/files] DRIVE_ROOT_FOLDER_ID not configured');
    return NextResponse.json(
      {
        state: 'drive_error',
        files: [],
        ytLink: null,
        error: 'Unable to load files right now. Please try again shortly.',
      },
      { status: 503 }
    );
  }

  try {
    const branchId = await findFolder(ROOT_FOLDER_ID, branch);
    if (!branchId) {
      return NextResponse.json({
        state: 'not_published',
        files: [],
        ytLink: null,
        message: 'Materials for this branch have not been published yet.',
      });
    }

    const semFolders = await listFolders(branchId);
    const semCandidates = [`semester${semesterNum}`, `sem${semesterNum}`, String(semesterNum)];
    const semFolder = semFolders.find((f) => {
      const fn = norm(f.name ?? '');
      return semCandidates.some((c) => fn === c || fn.includes(c));
    });
    const semId = semFolder
      ? semFolder.mimeType === 'application/vnd.google-apps.shortcut'
        ? semFolder.shortcutDetails?.targetId ?? null
        : semFolder.id ?? null
      : null;

    if (!semId) {
      return NextResponse.json({
        state: 'not_published',
        files: [],
        ytLink: null,
        message: 'No materials have been published for this semester yet.',
      });
    }

    const subjectId = await findFolder(semId, driveFolderName, searchLabel);
    if (!subjectId) {
      return NextResponse.json({
        state: 'empty',
        files: [],
        ytLink: null,
        message: 'No files have been uploaded for this subject yet.',
      });
    }

    const tabId = await findFolder(subjectId, tab);
    if (!tabId) {
      return NextResponse.json({
        state: 'empty',
        files: [],
        ytLink: null,
        message: `No ${tab} uploaded yet.`,
      });
    }

    if (tab === 'YouTube') {
      const drive = getDriveClient();
      const ytRes = await drive.files.list({
        q: `'${tabId}' in parents and trashed = false`,
        fields: 'files(id, name)',
        pageSize: 10,
      });
      const ytFiles = (ytRes.data.files as DriveFile[]) ?? [];
      const txtFile = ytFiles.find(
        (f) => f.name?.endsWith('.txt') || f.name?.toLowerCase().includes('playlist')
      );
      if (!txtFile?.id) {
        return NextResponse.json({ state: 'empty', files: [], ytLink: null });
      }
      const content = (await drive.files.get(
        { fileId: txtFile.id, alt: 'media' },
        { responseType: 'text' }
      )) as unknown as { data: string };

      const ytLink = (content.data ?? '').trim();
      return NextResponse.json(
        { state: ytLink ? 'ok' : 'empty', files: [], ytLink: ytLink || null },
        { headers: { 'Cache-Control': 'private, max-age=60' } }
      );
    }

    const files = await listFiles(tabId);
    return NextResponse.json(
      {
        state: files.length > 0 ? 'ok' : 'empty',
        files,
        ytLink: null,
      },
      { headers: { 'Cache-Control': 'private, max-age=60' } }
    );
  } catch (err: any) {
    console.error('[drive/files]', err?.message);
    return NextResponse.json(
      {
        state: 'drive_error',
        files: [],
        ytLink: null,
        error: "Couldn't load files right now. Check your connection and try again.",
      },
      { status: 500 }
    );
  }
}
