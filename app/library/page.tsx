'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Search, ArrowRight, RotateCcw } from 'lucide-react';
import {
  RESOURCE_CATEGORIES,
  getSemesterCoverage,
  getSemesterMeta,
  groupBranchSubjects,
} from '@/lib/subjects';
import { searchCatalog } from '@/lib/search';
import { BranchSelect, SemesterSelect } from '@/components/ui/StudySelects';
import { SubjectCard } from '@/components/ui/SubjectCard';
import { CoverageBadge, StudyStatePanel } from '@/components/ui/StatusState';
import { usePreferences, useStudyContext } from '@/components/providers/AppProviders';

function LibraryContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { preferences, togglePin, isPinned } = usePreferences();
  const { setStudyContext, openReportModal } = useStudyContext();

  const homeBranch = preferences.academicBranch;
  const homeSem = preferences.academicSemester;
  const homeSemMeta = getSemesterMeta(homeSem);

  const initialBranch = searchParams.get('branch') || homeBranch;
  const initialSem = Number(searchParams.get('semester')) || homeSem;
  const initialTab = searchParams.get('tab') || '';
  const initialExamType = searchParams.get('examType') || '';
  const initialQ = searchParams.get('q') || '';

  const [branch, setBranch] = useState(initialBranch);
  const [semester, setSemester] = useState(initialSem);
  const [tab, setTab] = useState(initialTab);
  const [examType, setExamType] = useState(initialExamType);
  const [query, setQuery] = useState(initialQ);

  // Sync URL whenever browsing filters change
  useEffect(() => {
    const params = new URLSearchParams();
    params.set('branch', branch);
    params.set('semester', String(semester));
    if (tab) params.set('tab', tab);
    if (examType) params.set('examType', examType);
    if (query.trim()) params.set('q', query.trim());
    router.replace(`/library?${params.toString()}`, { scroll: false });
  }, [branch, semester, tab, examType, query, router]);

  useEffect(() => {
    setStudyContext({ branch, semester, tab: tab || undefined });
  }, [branch, semester, tab, setStudyContext]);

  const isBrowsingElsewhere = branch !== homeBranch || semester !== homeSem;
  const browsingMeta = getSemesterMeta(semester);
  const coverage = getSemesterCoverage(branch, semester);
  const grouped = groupBranchSubjects(branch, semester);

  // Instant search results when user types inside Library search
  const searchResults = useMemo(() => {
    if (!query.trim()) return null;
    return searchCatalog(query, {
      homeBranch: branch,
      homeSemester: semester,
      pinnedKeys: preferences.pinnedSubjects.map((p) => `${p.branch}:${p.semester}:${p.id}`),
      recentKeys: preferences.recentResources.map((r) => `${r.branch}:${r.semester}:${r.subjectId}`),
    });
  }, [query, branch, semester, preferences.pinnedSubjects, preferences.recentResources]);

  const buildSubjectHref = (subjectId: string) => {
    const p = new URLSearchParams({ branch, semester: String(semester) });
    if (tab) p.set('tab', tab);
    if (examType) p.set('examType', examType);
    return `/subject/${encodeURIComponent(subjectId)}?${p.toString()}`;
  };

  return (
    <div className="max-w-6xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-5 sm:py-8 space-y-6">
      {/* Header matching PDF Page 2 Proposal */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="study-title">Study library</h1>
          <p className="study-meta text-sm mt-1">
            Browse any semester or branch without changing your saved academic semester.
          </p>
        </div>

        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 study-meta flex-shrink-0">
          <span className="px-3 py-1.5 rounded-full bg-surface border border-border text-primary font-medium whitespace-nowrap">
            Home semester: {homeSemMeta.shortLabel}
          </span>
          {isBrowsingElsewhere && (
            <button
              type="button"
              onClick={() => {
                setBranch(homeBranch);
                setSemester(homeSem);
                setQuery('');
              }}
              className="study-action-secondary whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              <span>Return to my semester</span>
            </button>
          )}
        </div>
      </div>

      {/* Unified Search + Filter Bar */}
      <div className="study-surface p-4 space-y-3">
        <div className="relative">
          <label htmlFor="library-search" className="sr-only">
            Search subjects, past papers, or notes
          </label>
          <Search
            className="w-5 h-5 text-secondary absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            id="library-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="DBMS PYQs, July 2024 supply, CN Unit 2, or DM"
            className="study-input pl-11"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <BranchSelect
            id="library-branch"
            label="Browse branch"
            value={branch}
            onChange={setBranch}
          />
          <SemesterSelect
            id="library-semester"
            label="Browse semester"
            branch={branch}
            value={semester}
            onChange={setSemester}
          />
          <div>
            <label htmlFor="library-category" className="sr-only">Resource category</label>
            <select
              id="library-category"
              value={tab}
              onChange={(e) => setTab(e.target.value)}
              className="study-select w-full"
            >
              <option value="">All resource types</option>
              {RESOURCE_CATEGORIES.map((c) => (
                <option key={c.slug} value={c.slug}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="library-exam-type" className="sr-only">Exam type</label>
            <select
              id="library-exam-type"
              value={examType}
              onChange={(e) => {
                setExamType(e.target.value);
                if (e.target.value && !tab) setTab('pyq');
              }}
              className="study-select w-full"
            >
              <option value="">All exam types</option>
              <option value="supply">Supplementary</option>
              <option value="regular">Regular</option>
              <option value="mid1">Mid 1</option>
              <option value="mid2">Mid 2</option>
            </select>
          </div>
        </div>
      </div>

      {/* Live Search Results Mode */}
      {searchResults ? (
        <section aria-label="Search results" className="space-y-4">
          <p className="study-meta" aria-live="polite">
            {searchResults.smartActions.length + searchResults.subjects.length === 0
              ? `No matches for "${query}".`
              : `Showing ${searchResults.smartActions.length + searchResults.subjects.length} matches for "${query}"`}
          </p>

          {searchResults.smartActions.length > 0 && (
            <div className="space-y-2">
              <h2 className="text-sm font-semibold text-secondary">Direct matches</h2>
              <div className="study-surface divide-y divide-border overflow-hidden">
                {searchResults.smartActions.map((res) => (
                  <Link
                    key={res.key}
                    href={res.href}
                    className="p-4 flex items-center justify-between gap-3 hover:bg-surface-hover transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="px-2 py-1 rounded-md bg-surface-hover border border-border font-mono text-[12px] font-medium text-primary flex-shrink-0">
                        {res.shortCode}
                      </span>
                      <div className="min-w-0">
                        <p className="study-file-title">{res.title}</p>
                        <p className="study-meta mt-0.5">{res.subtitle}</p>
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-accent flex-shrink-0" aria-hidden="true" />
                  </Link>
                ))}
              </div>
            </div>
          )}

          {searchResults.subjects.length > 0 ? (
            <div className="space-y-2">
              <h2 className="text-sm font-semibold text-secondary">Subjects</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {searchResults.subjects.map((res) => (
                  <Link
                    key={res.key}
                    href={res.href}
                    className="study-surface-interactive p-4 flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="study-file-title line-clamp-2">{res.title}</p>
                      <p className="study-meta mt-1">
                        <span className="font-mono font-medium text-primary/80">{res.shortCode}</span>
                        {' · '}
                        {res.subtitle}
                      </p>
                    </div>
                    <ArrowRight className="w-4 h-4 text-secondary flex-shrink-0 mt-1" aria-hidden="true" />
                  </Link>
                ))}
              </div>
            </div>
          ) : searchResults.smartActions.length === 0 ? (
            <StudyStatePanel
              variant="empty"
              title={`No subjects match "${query}"`}
              description="Try a shorter abbreviation like DBMS, CN, DM, or Java, or clear your semester filter."
              primaryAction={{ label: 'Clear search', onClick: () => setQuery('') }}
              secondaryAction={{
                label: 'Request material',
                onClick: () =>
                  openReportModal({
                    branch,
                    semester,
                    defaultIssueType: 'Missing Study Material',
                    defaultDescription: `Looking for: ${query}`,
                  }),
              }}
            />
          ) : null}
        </section>
      ) : (
        /* Catalog Browse Mode */
        <section aria-label="Semester subjects" className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="study-section-title">
                {branch} · {browsingMeta.fullLabel}
              </h2>
              <CoverageBadge status={coverage.status} label={coverage.label} />
            </div>

            {grouped && grouped.lab.length > 0 && (
              <a
                href="#library-labs"
                className="text-sm font-medium text-accent hover:underline min-h-[44px] inline-flex items-center"
              >
                Jump to Labs ({grouped.lab.length})
              </a>
            )}
          </div>

          {!grouped ? (
            <StudyStatePanel
              variant="not_published"
              title={`${branch} · ${browsingMeta.fullLabel} is coming soon`}
              description="Materials for this semester have not been published yet. Switch to Semester 4 or Semester 5, or request this semester."
              primaryAction={{
                label: 'Browse 2-2 / Sem 4',
                onClick: () => setSemester(4),
              }}
              secondaryAction={{
                label: 'Request this semester',
                onClick: () =>
                  openReportModal({
                    branch,
                    semester,
                    defaultIssueType: 'Missing Study Material',
                    defaultDescription: `Please add subjects and materials for ${branch} ${browsingMeta.fullLabel}.`,
                  }),
              }}
            />
          ) : (
            <div className="space-y-6">
              {grouped.theory.length > 0 && (
                <div className="space-y-3">
                  <h3 className="text-sm font-semibold text-secondary">
                    Theory ({grouped.theory.length})
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {grouped.theory.map((s) =>
                      tab || examType ? (
                        <Link
                          key={s.id}
                          href={buildSubjectHref(s.id)}
                          className="study-surface-interactive p-4 flex items-start justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="study-file-title line-clamp-2">{s.label}</p>
                            <p className="study-meta mt-1">
                              <span className="font-mono font-medium">{s.short}</span> · Theory
                            </p>
                          </div>
                          <ArrowRight className="w-4 h-4 text-accent flex-shrink-0 mt-1" aria-hidden="true" />
                        </Link>
                      ) : (
                        <SubjectCard
                          key={s.id}
                          id={s.id}
                          label={s.label}
                          short={s.short}
                          branch={branch}
                          semester={semester}
                          type="theory"
                          pinned={isPinned(s.id, branch, semester)}
                          onTogglePin={() =>
                            togglePin({ id: s.id, label: s.label, short: s.short, branch, semester })
                          }
                        />
                      )
                    )}
                  </div>
                </div>
              )}

              {grouped.pe.length > 0 && (
                <div className="space-y-3">
                  <h3 className="text-sm font-semibold text-secondary">
                    Professional electives ({grouped.pe.length})
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {grouped.pe.map((s) => (
                      <SubjectCard
                        key={s.id}
                        id={s.id}
                        label={s.label}
                        short={s.short}
                        branch={branch}
                        semester={semester}
                        type="pe"
                        pinned={isPinned(s.id, branch, semester)}
                        onTogglePin={() =>
                          togglePin({ id: s.id, label: s.label, short: s.short, branch, semester })
                        }
                      />
                    ))}
                  </div>
                </div>
              )}

              {grouped.oe.length > 0 && (
                <div className="space-y-3">
                  <h3 className="text-sm font-semibold text-secondary">
                    Open electives ({grouped.oe.length})
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {grouped.oe.map((s) => (
                      <SubjectCard
                        key={s.id}
                        id={s.id}
                        label={s.label}
                        short={s.short}
                        branch={branch}
                        semester={semester}
                        type="oe"
                        pinned={isPinned(s.id, branch, semester)}
                        onTogglePin={() =>
                          togglePin({ id: s.id, label: s.label, short: s.short, branch, semester })
                        }
                      />
                    ))}
                  </div>
                </div>
              )}

              {grouped.lab.length > 0 && (
                <div id="library-labs" className="space-y-3 scroll-mt-20">
                  <h3 className="text-sm font-semibold text-secondary">
                    Laboratories ({grouped.lab.length})
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {grouped.lab.map((s) => (
                      <SubjectCard
                        key={s.id}
                        id={s.id}
                        label={s.label}
                        short={s.short}
                        branch={branch}
                        semester={semester}
                        type="lab"
                        pinned={isPinned(s.id, branch, semester)}
                        onTogglePin={() =>
                          togglePin({ id: s.id, label: s.label, short: s.short, branch, semester })
                        }
                      />
                    ))}
                  </div>
                </div>
              )}

              {coverage.status === 'partial' && (
                <div className="study-surface p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <p className="study-meta text-sm">
                    Partial catalog: only {coverage.subjectCount} subject{coverage.subjectCount !== 1 ? 's are' : ' is'} listed for {branch} {browsingMeta.shortLabel} so far.
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      openReportModal({
                        branch,
                        semester,
                        defaultIssueType: 'Missing Study Material',
                        defaultDescription: `Please add more subjects for ${branch} ${browsingMeta.fullLabel}.`,
                      })
                    }
                    className="study-action-secondary flex-shrink-0"
                  >
                    Request missing subjects
                  </button>
                </div>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

export default function LibraryPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-6xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-8 space-y-4">
          <div className="skeleton h-9 w-48" />
          <div className="skeleton h-28 w-full rounded-study" />
          <div className="skeleton h-40 w-full rounded-study" />
        </div>
      }
    >
      <LibraryContent />
    </Suspense>
  );
}
