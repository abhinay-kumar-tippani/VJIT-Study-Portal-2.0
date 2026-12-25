'use client';

import { useEffect, useState, useCallback, useMemo, useRef, Suspense } from 'react';
import { useParams, useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  ChevronRight, FileText, HelpCircle, Clock, BookOpen,
  Youtube, Library, ExternalLink, Download, Bookmark,
  Link2, Pin, Bot, Upload, AlertCircle, Search, Play,
  Check, HardDrive,
} from 'lucide-react';
import {
  RESOURCE_CATEGORIES,
  SUBJECT_TYPE_LABELS,
  getCategoryByParam,
  getSemesterMeta,
  getSubjectById,
  getAvailableSemesters,
  type ResourceCategoryMeta,
} from '@/lib/subjects';
import {
  formatFileSize,
  isLargeFile,
  parseResourceMeta,
  getViewActionLabel,
  groupByUnit,
  sortPYQs,
  type ExamType,
  type ParsedResourceMeta,
} from '@/lib/resourceMeta';
import { StudyStatePanel } from '@/components/ui/StatusState';
import { usePreferences, useStudyContext } from '@/components/providers/AppProviders';
import { toast } from '@/components/ui/toaster';

interface DriveFile {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  modifiedTime?: string;
}

interface DBResource {
  _id: string;
  title: string;
  type: string;
  branch: string;
  semester: number;
  subject: string;
  url: string;
  fileType: string;
  status: 'pending' | 'approved' | 'rejected';
  rejectionReason?: string;
  uploaderDisplayName?: string;
  isOwner?: boolean;
  unit?: number | null;
  examType?: ExamType;
  examMonth?: string;
  examYear?: number | null;
  regulation?: string;
  createdAt?: string;
}

interface DisplayResource {
  key: string;
  source: 'drive' | 'db';
  meta: ParsedResourceMeta;
  size?: string;
  sizeBytes?: string;
  uploadedAt?: string;
  viewUrl: string;
  downloadUrl?: string;
  status?: 'pending' | 'approved' | 'rejected';
  rejectionReason?: string;
  uploaderDisplayName?: string;
}

type FetchState = 'loading' | 'ok' | 'empty' | 'not_published' | 'error';

function SubjectPlaylistCard({ title, url }: { title: string; url: string }) {
  return (
    <div className="study-surface p-4 flex flex-col justify-between gap-4">
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-lg bg-danger/10 border border-danger/25 text-danger flex items-center justify-center flex-shrink-0">
          <Youtube className="w-5 h-5" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <h3 className="study-file-title line-clamp-2">{title}</h3>
          <p className="study-meta mt-0.5">YouTube playlist</p>
        </div>
      </div>
      <a href={url} target="_blank" rel="noopener noreferrer" className="study-action w-full">
        <Play className="w-4 h-4" aria-hidden="true" />
        <span>Watch playlist</span>
        <ExternalLink className="w-4 h-4" aria-hidden="true" />
      </a>
    </div>
  );
}

const TAB_ICONS: Record<ResourceCategoryMeta['slug'], typeof FileText> = {
  notes: FileText,
  pyq: Clock,
  qbank: HelpCircle,
  syllabus: BookOpen,
  textbook: Library,
  youtube: Youtube,
};

function SubjectPageContent() {
  const { subjectId } = useParams<{ subjectId: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const { preferences, togglePin, isPinned, toggleSaved, isSaved, recordRecent } = usePreferences();
  const { setStudyContext, openReportModal } = useStudyContext();

  const decodedSubjectId = decodeURIComponent(subjectId);
  const branch = searchParams.get('branch') || preferences.academicBranch || 'CSE-AIML';
  const semParam = Number(searchParams.get('semester'));
  const semester = Number.isFinite(semParam) && semParam >= 1 && semParam <= 8
    ? semParam
    : preferences.academicSemester;

  const subjectInfo = useMemo(
    () => getSubjectById(branch, semester, decodedSubjectId),
    [branch, semester, decodedSubjectId]
  );
  const hasCuratedYtConfig = Boolean(subjectInfo?.subject.youtube?.length);
  const label = searchParams.get('label') || subjectInfo?.subject.label || decodedSubjectId;
  const semMeta = getSemesterMeta(semester);
  const subjectType = subjectInfo?.type ?? (decodedSubjectId.toLowerCase().endsWith('-lab') ? 'lab' : 'theory');

  // URL-synced category & filters (shareable + Back/Forward safe!)
  const activeCategory = getCategoryByParam(searchParams.get('tab'));
  const urlExamType = (searchParams.get('examType') || 'all') as 'all' | ExamType;
  const urlUnit = searchParams.get('unit') || 'all';
  const urlYear = searchParams.get('year') || 'all';
  const urlMonth = searchParams.get('month') || 'all';
  const urlReg = searchParams.get('regulation') || 'all';
  const urlQuery = searchParams.get('q') || '';
  const urlSort = searchParams.get('sort') || 'smart';

  const [files, setFiles] = useState<DriveFile[]>([]);
  const [dbResources, setDbResources] = useState<DBResource[]>([]);
  const [ytLink, setYtLink] = useState('');
  const [fetchState, setFetchState] = useState<FetchState>('loading');
  const [fetchError, setFetchError] = useState('');
  const [categoryCounts, setCategoryCounts] = useState<Record<string, number | null>>({});
  const [copiedLink, setCopiedLink] = useState(false);

  const reqSeqRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  // Sync URL filter helper
  const updateParams = useCallback(
    (patch: Record<string, string | null>) => {
      const next = new URLSearchParams(searchParams.toString());
      next.set('branch', branch);
      next.set('semester', String(semester));
      for (const [k, v] of Object.entries(patch)) {
        if (!v || v === 'all' || (k === 'sort' && v === 'smart')) next.delete(k);
        else next.set(k, v);
      }
      router.replace(`/subject/${encodeURIComponent(decodedSubjectId)}?${next.toString()}`, {
        scroll: false,
      });
    },
    [branch, semester, decodedSubjectId, searchParams, router]
  );

  // Register context for Report Issue, Contribute & JARVIS
  useEffect(() => {
    setStudyContext({
      branch,
      semester,
      subjectId: decodedSubjectId,
      subjectLabel: label,
      tab: activeCategory.tab,
      pageUrl: typeof window !== 'undefined' ? window.location.href : undefined,
    });
  }, [branch, semester, decodedSubjectId, label, activeCategory.tab, setStudyContext]);

  // Fetch verified category counts (never fakes 0 on failure)
  useEffect(() => {
    const ctrl = new AbortController();
    fetch(
      `/api/subjects/counts?branch=${encodeURIComponent(branch)}&semester=${semester}&subject=${encodeURIComponent(decodedSubjectId)}`,
      { signal: ctrl.signal }
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.counts && !ctrl.signal.aborted) {
          setCategoryCounts(data.counts);
        }
      })
      .catch(() => {});
    return () => ctrl.abort();
  }, [branch, semester, decodedSubjectId]);

  // Resilient tab file fetch with AbortController + sequence guard (no stale flashes!)
  const loadFiles = useCallback(async () => {
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    const seq = ++reqSeqRef.current;

    setFetchState('loading');
    setFetchError('');
    setFiles([]);
    setDbResources([]);
    setYtLink('');

    try {
      const driveParams = new URLSearchParams({
        branch,
        semester: String(semester),
        subject: decodedSubjectId,
        label,
        tab: activeCategory.tab,
      });

      const dbParams = new URLSearchParams({
        branch,
        semester: String(semester),
        subject: decodedSubjectId,
        type: activeCategory.dbType,
      });

      const [driveResult, dbResult] = await Promise.allSettled([
        fetch(`/api/drive/files?${driveParams}`, { signal: ctrl.signal }).then(async (r) => ({
          ok: r.ok,
          status: r.status,
          data: await r.json(),
        })),
        fetch(`/api/resources?${dbParams}`, { signal: ctrl.signal }).then(async (r) => ({
          ok: r.ok,
          data: await r.json(),
        })),
      ]);

      if (seq !== reqSeqRef.current || ctrl.signal.aborted) return;

      let loadedDrive: DriveFile[] = [];
      let loadedYt = '';
      let driveStatus: 'ok' | 'empty' | 'not_published' | 'error' = 'empty';
      let errorMsg = '';

      if (driveResult.status === 'fulfilled') {
        const d = driveResult.value;
        if (d.ok) {
          if (d.data?.state === 'not_published') {
            driveStatus = 'not_published';
          } else if (d.data?.ytLink) {
            loadedYt = d.data.ytLink;
            driveStatus = 'ok';
          } else if (Array.isArray(d.data?.files) && d.data.files.length > 0) {
            loadedDrive = d.data.files;
            driveStatus = 'ok';
          } else {
            driveStatus = 'empty';
          }
        } else {
          driveStatus = 'error';
          errorMsg = d.data?.error || "Couldn't load files right now. Check your connection and try again.";
        }
      } else if (driveResult.reason?.name !== 'AbortError') {
        driveStatus = 'error';
        errorMsg = "Couldn't reach the portal. Check your connection and retry.";
      }

      let loadedDB: DBResource[] = [];
      if (dbResult.status === 'fulfilled' && dbResult.value.ok) {
        loadedDB = Array.isArray(dbResult.value.data?.resources)
          ? dbResult.value.data.resources
          : [];
      }

      setFiles(loadedDrive);
      setYtLink(loadedYt);
      setDbResources(loadedDB);

      const hasCuratedYt = activeCategory.slug === 'youtube' && hasCuratedYtConfig;

      if (loadedDrive.length > 0 || loadedDB.length > 0 || loadedYt || hasCuratedYt) {
        setFetchState('ok');
        if (driveStatus === 'error') setFetchError(errorMsg);
      } else if (driveStatus === 'error') {
        setFetchState('error');
        setFetchError(errorMsg);
      } else if (driveStatus === 'not_published') {
        setFetchState('not_published');
      } else {
        setFetchState('empty');
      }
    } catch (err: unknown) {
      if ((err as { name?: string })?.name === 'AbortError' || seq !== reqSeqRef.current) return;
      setFetchState('error');
      setFetchError("Couldn't load files right now. Check your connection and try again.");
    }
  }, [activeCategory.tab, activeCategory.dbType, activeCategory.slug, branch, semester, decodedSubjectId, label, hasCuratedYtConfig]);

  useEffect(() => {
    loadFiles();
    return () => abortRef.current?.abort();
  }, [loadFiles]);

  // Normalize all files through resourceMeta
  const allItems = useMemo<DisplayResource[]>(() => {
    const driveItems: DisplayResource[] = files.map((f) => {
      const meta = parseResourceMeta(f.name, { mimeType: f.mimeType, tab: activeCategory.tab });
      return {
        key: `drive:${f.id}`,
        source: 'drive',
        meta,
        size: formatFileSize(f.size),
        sizeBytes: f.size,
        uploadedAt: f.modifiedTime,
        viewUrl: `/api/proxy/file/preview?id=${encodeURIComponent(f.id)}`,
        downloadUrl: `/api/proxy/file?id=${encodeURIComponent(f.id)}`,
      };
    });

    const contributedItems: DisplayResource[] = dbResources.map((r) => {
      const meta = parseResourceMeta(r.title, {
        mimeType: r.fileType,
        tab: activeCategory.tab,
        override: {
          title: r.title,
          unit: r.unit,
          examType: r.examType,
          examMonth: r.examMonth,
          examYear: r.examYear,
          regulation: r.regulation,
        },
      });
      return {
        key: `db:${r._id}`,
        source: 'db',
        meta,
        uploadedAt: r.createdAt,
        viewUrl: r.url,
        downloadUrl: r.fileType !== 'youtube' ? r.url : undefined,
        status: r.status,
        rejectionReason: r.rejectionReason,
        uploaderDisplayName: r.uploaderDisplayName || 'Student contributor',
      };
    });

    return [...driveItems, ...contributedItems];
  }, [files, dbResources, activeCategory.tab]);

  // Dynamic filter options derived strictly from actual data (no invented dates/regulations!)
  const pyqFilterOptions = useMemo(() => {
    const years = Array.from(
      new Set(allItems.map((i) => i.meta.examYear).filter((y): y is number => y !== null))
    ).sort((a, b) => b - a);
    const months = Array.from(
      new Set(allItems.map((i) => i.meta.examSession).filter((s): s is string => Boolean(s)))
    );
    const regs = Array.from(
      new Set(allItems.map((i) => i.meta.regulation).filter((r): r is string => Boolean(r)))
    ).sort();
    return { years, months, regs };
  }, [allItems]);

  // Verified unit counts (Notes / Q-Banks)
  const unitCounts = useMemo(() => {
    const counts: Record<string, number> = { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0, additional: 0 };
    for (const item of allItems) {
      if (item.meta.unit && item.meta.unit >= 1 && item.meta.unit <= 5) {
        counts[String(item.meta.unit)]++;
      } else {
        counts.additional++;
      }
    }
    return counts;
  }, [allItems]);

  // Apply search, unit, examType, year, month, regulation, and sort
  const filteredItems = useMemo(() => {
    const q = urlQuery.trim().toLowerCase();
    let list = allItems.filter((item) => {
      if (activeCategory.slug === 'pyq') {
        if (urlExamType !== 'all' && item.meta.examType !== urlExamType) return false;
        if (urlYear !== 'all' && String(item.meta.examYear ?? '') !== urlYear) return false;
        if (urlMonth !== 'all' && !(item.meta.examSession ?? '').toLowerCase().includes(urlMonth.toLowerCase())) return false;
        if (urlReg !== 'all' && (item.meta.regulation ?? '').toUpperCase() !== urlReg.toUpperCase()) return false;
      }
      if (activeCategory.slug === 'notes' && urlUnit !== 'all') {
        if (urlUnit === 'additional') {
          if (item.meta.unit !== null && item.meta.unit >= 1 && item.meta.unit <= 5) return false;
        } else if (String(item.meta.unit ?? '') !== urlUnit) {
          return false;
        }
      }
      if (q) {
        const hay = `${item.meta.displayTitle} ${item.meta.rawName} ${item.meta.qualifier} ${item.meta.topic ?? ''} ${item.meta.examSession ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (urlSort === 'title') {
      list = [...list].sort((a, b) => a.meta.displayTitle.localeCompare(b.meta.displayTitle, undefined, { numeric: true }));
    } else if (urlSort === 'size') {
      list = [...list].sort((a, b) => Number(b.sizeBytes || 0) - Number(a.sizeBytes || 0));
    } else if (activeCategory.slug === 'pyq') {
      list = sortPYQs(list);
    }

    return list;
  }, [allItems, activeCategory.slug, urlExamType, urlYear, urlMonth, urlReg, urlUnit, urlQuery, urlSort]);

  const unitGroups = useMemo(
    () => (activeCategory.slug === 'notes' && urlSort === 'smart' ? groupByUnit(filteredItems) : null),
    [activeCategory.slug, urlSort, filteredItems]
  );

  const pinned = isPinned(decodedSubjectId, branch, semester);

  const handleCopyPageLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      toast({ variant: 'success', title: 'Link copied', description: 'Anyone signed in opens this exact tab and filter.' });
      setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      toast({ variant: 'error', title: 'Could not copy link' });
    }
  };

  const handleOpenResource = (item: DisplayResource) => {
    recordRecent({
      key: item.key,
      title: item.meta.displayTitle,
      subjectId: decodedSubjectId,
      subjectLabel: label,
      branch,
      semester,
      tab: activeCategory.slug,
      fileType: item.meta.fileFormat,
      size: item.size,
      viewUrl: item.viewUrl,
      downloadUrl: item.downloadUrl,
      source: item.source,
    });
  };

  const contributeHref = `/contribute?branch=${encodeURIComponent(branch)}&semester=${semester}&subject=${encodeURIComponent(decodedSubjectId)}&type=${encodeURIComponent(activeCategory.dbType)}`;
  const jarvisHref = `/ai?branch=${encodeURIComponent(branch)}&semester=${semester}&subject=${encodeURIComponent(decodedSubjectId)}`;
  const availableSems = getAvailableSemesters(branch);

  const onTabKeyDown = (e: React.KeyboardEvent, idx: number) => {
    const len = RESOURCE_CATEGORIES.length;
    let nextIdx = -1;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % len;
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + len) % len;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = len - 1;
    if (nextIdx >= 0) {
      e.preventDefault();
      const target = RESOURCE_CATEGORIES[nextIdx];
      updateParams({ tab: target.slug, unit: null, examType: null, year: null, month: null, regulation: null });
      tabRefs.current[nextIdx]?.focus();
    }
  };

  const renderResourceRow = (item: DisplayResource) => {
    const saved = isSaved(item.key);
    const large = isLargeFile(item.sizeBytes);
    const viewLabel = getViewActionLabel(item.meta.fileFormat);

    // Line 1 & 2 split cleanly for mobile (M2: July 2024 on line 1, Supplementary · PDF · 100 KB on line 2)
    const metaParts: string[] = [];
    if (item.meta.qualifier) metaParts.push(item.meta.qualifier);
    metaParts.push(item.meta.fileFormat);
    if (item.size) metaParts.push(item.size);
    if (item.meta.regulation) metaParts.push(item.meta.regulation);
    if (item.source === 'db' && item.uploaderDisplayName) {
      metaParts.push(`By ${item.uploaderDisplayName}`);
    }
    if (item.uploadedAt) {
      metaParts.push(`Uploaded ${new Date(item.uploadedAt).toLocaleDateString('en-IN')}`);
    }

    return (
      <article
        key={item.key}
        className="study-surface p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5"
      >
        {/* Title & Metadata (always full width on mobile!) */}
        <div className="flex items-start gap-3 min-w-0 flex-1">
          <div className="w-10 h-10 rounded-lg bg-surface-hover border border-border text-accent flex items-center justify-center flex-shrink-0 mt-0.5 text-[11px] font-mono font-semibold">
            {item.meta.fileFormat === 'Image' ? 'IMG' : item.meta.fileFormat.slice(0, 4).toUpperCase()}
          </div>

          <div className="min-w-0 flex-1">
            <h3 className="study-file-title line-clamp-2">
              {item.meta.primaryTitle}
              {item.meta.qualifier && item.meta.qualifier !== 'Needs metadata review' && (
                <span className="hidden sm:inline text-secondary font-medium">
                  {' '}· {item.meta.qualifier}
                </span>
              )}
            </h3>

            <div className="study-meta mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
              {item.meta.examType === 'supply' && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-warning/10 border border-warning/30 text-warning font-medium text-[12px]">
                  Supplementary
                </span>
              )}
              {item.meta.examType === 'regular' && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-success/10 border border-success/25 text-success font-medium text-[12px]">
                  Regular
                </span>
              )}
              {item.meta.needsReview && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-surface-hover border border-border text-secondary font-medium text-[12px]">
                  Needs label review
                </span>
              )}
              {item.status === 'pending' && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-warning/10 border border-warning/30 text-warning font-medium text-[12px]">
                  Pending review
                </span>
              )}
              {item.status === 'rejected' && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-danger/10 border border-danger/30 text-danger font-medium text-[12px]">
                  Rejected
                </span>
              )}
              <span>{metaParts.filter((p) => p !== 'Supplementary' && p !== 'Regular').join(' · ')}</span>
            </div>

            {large && (
              <p className="study-meta mt-1 inline-flex items-center gap-1 text-warning font-medium">
                <HardDrive className="w-3.5 h-3.5" aria-hidden="true" />
                Large file ({item.size}) — Wi-Fi recommended
              </p>
            )}
            {item.status === 'rejected' && item.rejectionReason && (
              <p className="study-meta mt-1 text-danger font-medium">
                Note: {item.rejectionReason}
              </p>
            )}
          </div>
        </div>

        {/* Always-Visible 44px Controls (stacked underneath on mobile, side-by-side on desktop) */}
        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 flex-shrink-0">
          <a
            href={item.viewUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => handleOpenResource(item)}
            className="study-action flex-1 sm:flex-none whitespace-nowrap"
          >
            <span>{viewLabel}</span>
            <ExternalLink className="w-4 h-4" aria-hidden="true" />
          </a>

          {item.downloadUrl && (
            <a
              href={item.downloadUrl}
              download={item.meta.rawName}
              onClick={() => handleOpenResource(item)}
              className="study-action-secondary flex-1 sm:flex-none whitespace-nowrap"
              aria-label={`Download ${item.meta.displayTitle}`}
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              <span>Download</span>
            </a>
          )}

          <button
            type="button"
            onClick={async () => {
              const nowSaved = await toggleSaved({
                key: item.key,
                title: item.meta.displayTitle,
                subjectId: decodedSubjectId,
                subjectLabel: label,
                branch,
                semester,
                tab: activeCategory.slug,
                fileType: item.meta.fileFormat,
                size: item.size,
                viewUrl: item.viewUrl,
                downloadUrl: item.downloadUrl,
                source: item.source,
              });
              toast({
                variant: 'success',
                title: nowSaved ? 'Saved for later' : 'Removed from saved',
              });
            }}
            aria-pressed={saved}
            aria-label={saved ? `Remove ${item.meta.displayTitle} from saved` : `Save ${item.meta.displayTitle}`}
            title={saved ? 'Saved' : 'Save bookmark'}
            className={`min-w-[44px] min-h-[44px] flex items-center justify-center rounded-study border transition-colors cursor-pointer ${
              saved
                ? 'bg-accent/10 border-accent text-accent'
                : 'bg-surface border-control-border/55 text-secondary hover:text-accent hover:border-accent'
            }`}
          >
            <Bookmark className={`w-4 h-4 ${saved ? 'fill-current' : ''}`} aria-hidden="true" />
          </button>
        </div>
      </article>
    );
  };

  return (
    <div className="max-w-6xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-5 sm:py-8 space-y-6">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 study-meta flex-wrap">
        <Link href="/dashboard" className="hover:text-accent">Dashboard</Link>
        <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
        <Link href={`/branch/${encodeURIComponent(branch)}`} className="hover:text-accent">
          {branch}
        </Link>
        <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
        <Link
          href={`/branch/${encodeURIComponent(branch)}/semester/${semester}`}
          className="hover:text-accent"
        >
          {semMeta.shortLabel}
        </Link>
        <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
        <span className="text-primary font-medium truncate">{label}</span>
      </nav>

      {/* Subject Header & Contextual Actions */}
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="study-title break-words">{label}</h1>
          <p className="study-meta text-sm mt-1">
            {branch} · {semMeta.fullLabel} · {SUBJECT_TYPE_LABELS[subjectType]}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
          <button
            type="button"
            onClick={async () => {
              const nowPinned = await togglePin({
                id: decodedSubjectId,
                label,
                short: subjectInfo?.subject.short || decodedSubjectId,
                branch,
                semester,
              });
              toast({
                variant: 'success',
                title: nowPinned ? 'Pinned to Also studying' : 'Removed from Also studying',
              });
            }}
            aria-pressed={pinned}
            className={`study-action-secondary ${pinned ? 'border-accent text-accent bg-surface-hover' : ''}`}
          >
            <Pin className={`w-4 h-4 ${pinned ? 'fill-current' : ''}`} aria-hidden="true" />
            <span>{pinned ? 'Pinned' : 'Pin subject'}</span>
          </button>

          <button type="button" onClick={handleCopyPageLink} className="study-action-secondary">
            {copiedLink ? <Check className="w-4 h-4 text-success" aria-hidden="true" /> : <Link2 className="w-4 h-4" aria-hidden="true" />}
            <span>{copiedLink ? 'Copied' : 'Copy link'}</span>
          </button>

          <Link href={jarvisHref} className="study-action-secondary">
            <Bot className="w-4 h-4 text-accent" aria-hidden="true" />
            <span>Ask JARVIS</span>
          </Link>

          <Link href={contributeHref} className="study-action-secondary">
            <Upload className="w-4 h-4" aria-hidden="true" />
            <span>Contribute</span>
          </Link>
        </div>
      </div>

      {/* Category Switcher: Labeled <select> on mobile (reveals all 6!), ARIA tablist on desktop */}
      <div className="sm:hidden">
        <label htmlFor="mobile-category-select" className="block study-meta font-medium mb-1.5">
          Material category
        </label>
        <select
          id="mobile-category-select"
          value={activeCategory.slug}
          onChange={(e) =>
            updateParams({
              tab: e.target.value,
              unit: null,
              examType: null,
              year: null,
              month: null,
              regulation: null,
            })
          }
          className="study-select w-full text-base"
        >
          {RESOURCE_CATEGORIES.map((cat) => {
            const count = categoryCounts[cat.slug];
            return (
              <option key={cat.slug} value={cat.slug}>
                {cat.label}{typeof count === 'number' ? ` (${count})` : ''}
              </option>
            );
          })}
        </select>
      </div>

      <div
        role="tablist"
        aria-label="Resource categories"
        className="hidden sm:flex items-center gap-0.5 border-b border-border overflow-x-auto overflow-y-hidden no-scrollbar"
      >
        {RESOURCE_CATEGORIES.map((cat, idx) => {
          const Icon = TAB_ICONS[cat.slug];
          const isActive = activeCategory.slug === cat.slug;
          const count = categoryCounts[cat.slug];
          return (
            <button
              key={cat.slug}
              ref={(el) => { tabRefs.current[idx] = el; }}
              role="tab"
              type="button"
              id={`tab-${cat.slug}`}
              aria-selected={isActive}
              aria-controls={`panel-${cat.slug}`}
              tabIndex={isActive ? 0 : -1}
              onKeyDown={(e) => onTabKeyDown(e, idx)}
              onClick={() =>
                updateParams({
                  tab: cat.slug,
                  unit: null,
                  examType: null,
                  year: null,
                  month: null,
                  regulation: null,
                })
              }
              className={`min-h-[44px] px-3 py-2 flex items-center gap-1.5 text-sm font-medium whitespace-nowrap border-b-2 -mb-px transition-colors cursor-pointer flex-shrink-0 ${
                isActive
                  ? 'border-accent text-accent font-semibold bg-surface-hover/40'
                  : 'border-transparent text-secondary hover:text-primary hover:bg-surface-hover/40'
              }`}
            >
              <Icon className="w-4 h-4 flex-shrink-0" aria-hidden="true" />
              <span>{cat.shortLabel}</span>
              {typeof count === 'number' && (
                <span className="px-1.5 py-0.5 rounded-full bg-background border border-border text-[12px] tabular-nums text-secondary">
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Tab Panel */}
      <div
        role="tabpanel"
        id={`panel-${activeCategory.slug}`}
        aria-labelledby={`tab-${activeCategory.slug}`}
        className="space-y-4"
      >
        {/* In-Subject Controls (when loaded with files) */}
        {fetchState === 'ok' && activeCategory.slug !== 'youtube' && (
          <div className="study-surface p-3.5 space-y-3">
            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1 min-w-0">
                <label htmlFor="subject-file-search" className="sr-only">
                  Search within {label}
                </label>
                <Search className="w-4 h-4 text-secondary absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                <input
                  id="subject-file-search"
                  type="search"
                  value={urlQuery}
                  onChange={(e) => updateParams({ q: e.target.value || null })}
                  placeholder={`Search inside ${activeCategory.label.toLowerCase()}...`}
                  className="study-input pl-9 min-h-[44px] text-sm"
                />
              </div>

              <div className="flex items-center gap-2">
                <label htmlFor="subject-sort" className="sr-only">Sort resources</label>
                <select
                  id="subject-sort"
                  value={urlSort}
                  onChange={(e) => updateParams({ sort: e.target.value })}
                  className="study-select min-h-[44px]"
                >
                  <option value="smart">
                    {activeCategory.slug === 'pyq' ? 'Sort: Newest session' : 'Sort: By unit'}
                  </option>
                  <option value="title">Sort: Title (A–Z)</option>
                  <option value="size">Sort: File size</option>
                </select>
              </div>
            </div>

            {/* PYQ Filter Pills & Dropdowns */}
            {activeCategory.slug === 'pyq' && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {([
                  { id: 'all', label: 'All exams' },
                  { id: 'supply', label: 'Supplementary' },
                  { id: 'regular', label: 'Regular' },
                ] as const).map((pill) => {
                  const active = urlExamType === pill.id;
                  return (
                    <button
                      key={pill.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => updateParams({ examType: pill.id === 'all' ? null : pill.id })}
                      className={`px-3.5 min-h-[40px] rounded-full text-sm font-medium border transition-colors cursor-pointer ${
                        active
                          ? 'bg-accent text-on-accent border-accent'
                          : 'bg-background text-primary border-border hover:bg-surface-hover'
                      }`}
                    >
                      {pill.label}
                    </button>
                  );
                })}

                {pyqFilterOptions.years.length > 0 && (
                  <select
                    aria-label="Filter by exam year"
                    value={urlYear}
                    onChange={(e) => updateParams({ year: e.target.value })}
                    className="study-select min-h-[40px]"
                  >
                    <option value="all">All years</option>
                    {pyqFilterOptions.years.map((y) => (
                      <option key={y} value={String(y)}>{y}</option>
                    ))}
                  </select>
                )}

                {pyqFilterOptions.regs.length > 0 && (
                  <select
                    aria-label="Filter by regulation"
                    value={urlReg}
                    onChange={(e) => updateParams({ regulation: e.target.value })}
                    className="study-select min-h-[40px]"
                  >
                    <option value="all">All regulations</option>
                    {pyqFilterOptions.regs.map((r) => (
                      <option key={r} value={r}>{r}</option>
                    ))}
                  </select>
                )}
              </div>
            )}

            {/* Notes Unit Coverage Selector */}
            {activeCategory.slug === 'notes' && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  aria-pressed={urlUnit === 'all'}
                  onClick={() => updateParams({ unit: null })}
                  className={`px-3 min-h-[38px] rounded-full text-[13px] font-medium border cursor-pointer tabular-nums ${
                    urlUnit === 'all'
                      ? 'bg-accent text-on-accent border-accent'
                      : 'bg-background text-primary border-border hover:bg-surface-hover'
                  }`}
                >
                  All ({allItems.length})
                </button>
                {[1, 2, 3, 4, 5].map((u) => {
                  const count = unitCounts[String(u)] ?? 0;
                  const active = urlUnit === String(u);
                  return (
                    <button
                      key={u}
                      type="button"
                      aria-pressed={active}
                      onClick={() => updateParams({ unit: String(u) })}
                      className={`px-3 min-h-[38px] rounded-full text-[13px] font-medium border cursor-pointer tabular-nums ${
                        active
                          ? 'bg-accent text-on-accent border-accent'
                          : count === 0
                            ? 'bg-background text-secondary border-border hover:bg-surface-hover'
                            : 'bg-background text-primary border-border hover:bg-surface-hover'
                      }`}
                    >
                      Unit {u} ({count})
                    </button>
                  );
                })}
                {unitCounts.additional > 0 && (
                  <button
                    type="button"
                    aria-pressed={urlUnit === 'additional'}
                    onClick={() => updateParams({ unit: 'additional' })}
                    className={`px-3 min-h-[38px] rounded-full text-[13px] font-medium border cursor-pointer tabular-nums ${
                      urlUnit === 'additional'
                        ? 'bg-accent text-on-accent border-accent'
                        : 'bg-background text-primary border-border hover:bg-surface-hover'
                    }`}
                  >
                    Additional ({unitCounts.additional})
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* Partial Warning Banner if Drive failed but DB contributions still loaded */}
        {fetchState === 'ok' && fetchError && (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-study bg-warning/10 border border-warning/30 text-warning text-sm">
            <span className="inline-flex items-center gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" aria-hidden="true" />
              {fetchError}
            </span>
            <button type="button" onClick={loadFiles} className="font-semibold underline cursor-pointer">
              Retry
            </button>
          </div>
        )}

        {/* Loading State */}
        {fetchState === 'loading' && (
          <div className="space-y-3" aria-busy="true" aria-label="Loading resources">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="study-surface p-4 flex items-center gap-3">
                <div className="skeleton w-10 h-10 rounded-lg flex-shrink-0" />
                <div className="flex-1 space-y-2">
                  <div className="skeleton h-5 w-2/3" />
                  <div className="skeleton h-4 w-1/3" />
                </div>
                <div className="hidden sm:block skeleton h-11 w-28 rounded-study" />
              </div>
            ))}
          </div>
        )}

        {/* Error State */}
        {fetchState === 'error' && (
          <StudyStatePanel
            variant="error"
            title="Couldn't load files right now"
            description={fetchError || 'Check your connection and try again.'}
            primaryAction={{ label: 'Retry', onClick: loadFiles }}
            secondaryAction={{
              label: 'Report an issue',
              onClick: () =>
                openReportModal({
                  branch,
                  semester,
                  subjectId: decodedSubjectId,
                  subjectLabel: label,
                  tab: activeCategory.tab,
                  defaultIssueType: 'Broken PDF/File',
                }),
            }}
          />
        )}

        {/* Not Published State */}
        {fetchState === 'not_published' && (
          <StudyStatePanel
            variant="not_published"
            title="Not published yet"
            description={`Materials for ${branch} ${semMeta.fullLabel} have not been published yet.`}
            primaryAction={
              availableSems.length > 0
                ? {
                    label: `Browse ${getSemesterMeta(availableSems[0]).shortLabel}`,
                    href: `/branch/${encodeURIComponent(branch)}/semester/${availableSems[0]}`,
                  }
                : { label: 'Open study library', href: '/library' }
            }
            secondaryAction={{
              label: 'Request material',
              onClick: () =>
                openReportModal({
                  branch,
                  semester,
                  subjectId: decodedSubjectId,
                  subjectLabel: label,
                  tab: activeCategory.tab,
                  defaultIssueType: 'Missing Study Material',
                }),
            }}
          />
        )}

        {/* Empty State */}
        {fetchState === 'empty' && (
          <StudyStatePanel
            variant="empty"
            title={`No ${activeCategory.label.toLowerCase()} uploaded yet`}
            description={`We checked ${label} (${semMeta.shortLabel}) and no ${activeCategory.label.toLowerCase()} are available yet.`}
            primaryAction={{ label: `Contribute ${activeCategory.shortLabel}`, href: contributeHref }}
            secondaryAction={{
              label: 'Request material',
              onClick: () =>
                openReportModal({
                  branch,
                  semester,
                  subjectId: decodedSubjectId,
                  subjectLabel: label,
                  tab: activeCategory.tab,
                  defaultIssueType: 'Missing Study Material',
                  defaultDescription: `Please add ${activeCategory.label} for ${label} (${branch}, ${semMeta.fullLabel}).`,
                }),
            }}
          />
        )}

        {/* YouTube Tab Content */}
        {fetchState === 'ok' && activeCategory.slug === 'youtube' && (
          <div className="space-y-6">
            {subjectInfo?.subject.youtube && subjectInfo.subject.youtube.length > 0 && (
              <div className="space-y-3">
                <h2 className="study-section-title">Curated playlists</h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {subjectInfo.subject.youtube.map((pl) => (
                    <SubjectPlaylistCard key={pl.url} title={pl.title} url={pl.url} />
                  ))}
                </div>
              </div>
            )}

            {ytLink && (
              <div className="study-surface p-4 space-y-3">
                <h2 className="text-base font-semibold text-primary">Reference playlist</h2>
                <div className="aspect-video rounded-lg overflow-hidden bg-background border border-border">
                  <iframe
                    src={ytLink
                      .replace('playlist?list=', 'embed/videoseries?list=')
                      .replace('watch?v=', 'embed/')
                      .replace('youtu.be/', 'youtube.com/embed/')}
                    className="w-full h-full"
                    allowFullScreen
                    title={`${label} YouTube playlist`}
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  />
                </div>
                <a
                  href={ytLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-accent hover:underline"
                >
                  Open on YouTube
                  <ExternalLink className="w-4 h-4" aria-hidden="true" />
                </a>
              </div>
            )}

            {dbResources.length > 0 && (
              <div className="space-y-3">
                <h2 className="study-section-title">Contributed video links</h2>
                <div className="space-y-2.5">{allItems.map(renderResourceRow)}</div>
              </div>
            )}
          </div>
        )}

        {/* File Lists (Notes grouped by Unit; PYQs sorted by session; others flat/sorted) */}
        {fetchState === 'ok' && activeCategory.slug !== 'youtube' && (
          filteredItems.length === 0 ? (
            <StudyStatePanel
              variant="empty"
              title={
                activeCategory.slug === 'notes' && urlUnit !== 'all' && urlUnit !== 'additional'
                  ? `No Unit ${urlUnit} notes yet`
                  : 'No files match your filters'
              }
              description={
                activeCategory.slug === 'notes' && urlUnit !== 'all' && urlUnit !== 'additional'
                  ? `We confirmed no Unit ${urlUnit} notes are uploaded for ${label} yet. You can request them or upload your own.`
                  : 'Clear your active filters to see all available resources for this subject.'
              }
              primaryAction={{
                label: 'Clear filters',
                onClick: () =>
                  updateParams({ unit: null, examType: null, year: null, month: null, regulation: null, q: null }),
              }}
              secondaryAction={{
                label:
                  activeCategory.slug === 'notes' && urlUnit !== 'all' && urlUnit !== 'additional'
                    ? `Request Unit ${urlUnit} notes`
                    : 'Request material',
                onClick: () =>
                  openReportModal({
                    branch,
                    semester,
                    subjectId: decodedSubjectId,
                    subjectLabel: label,
                    tab: activeCategory.tab,
                    defaultIssueType: 'Missing Study Material',
                    defaultDescription:
                      activeCategory.slug === 'notes' && urlUnit !== 'all' && urlUnit !== 'additional'
                        ? `Requesting Unit ${urlUnit} notes for ${label} (${branch}, ${semMeta.fullLabel}).`
                        : `Requesting ${activeCategory.label} for ${label}.`,
                  }),
              }}
            />
          ) : unitGroups ? (
            <div className="space-y-6">
              {unitGroups.map((group) => (
                <section key={group.key} className="space-y-2.5">
                  <h2 className="text-base font-semibold text-primary tabular-nums">
                    {group.title}{' '}
                    <span className="text-secondary font-normal">({group.items.length})</span>
                  </h2>
                  <div className="space-y-2.5">{group.items.map(renderResourceRow)}</div>
                </section>
              ))}
            </div>
          ) : (
            <div className="space-y-2.5">{filteredItems.map(renderResourceRow)}</div>
          )
        )}

        {/* Subtle Footer Action */}
        <div className="pt-4 border-t border-border flex flex-wrap items-center justify-between gap-3 study-meta">
          <span>Spot a missing paper or wrong label?</span>
          <button
            type="button"
            onClick={() =>
              openReportModal({
                branch,
                semester,
                subjectId: decodedSubjectId,
                subjectLabel: label,
                tab: activeCategory.tab,
                defaultIssueType: 'Missing Study Material',
              })
            }
            className="text-accent font-medium hover:underline cursor-pointer min-h-[44px] inline-flex items-center"
          >
            Report an issue for {label}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function SubjectPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-6xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-8 space-y-4">
          <div className="skeleton h-4 w-56" />
          <div className="skeleton h-9 w-80" />
          <div className="skeleton h-12 w-full rounded-study" />
          <div className="skeleton h-20 w-full rounded-study" />
          <div className="skeleton h-20 w-full rounded-study" />
        </div>
      }
    >
      <SubjectPageContent />
    </Suspense>
  );
}
