'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Search, FileText, Clock, HelpCircle, FlaskConical,
  BookOpen, Library, Bookmark, ExternalLink, X, ArrowRight,
  Pin, Settings2, CheckCircle2,
} from 'lucide-react';
import {
  BRANCHES,
  SEMESTER_META,
  getSemesterMeta,
  getSemesterCoverage,
  groupBranchSubjects,
} from '@/lib/subjects';
import { parseResourceMeta } from '@/lib/resourceMeta';
import { SubjectCard, SubjectCardSkeleton } from '@/components/ui/SubjectCard';
import { BranchSelect, SemesterSelect } from '@/components/ui/StudySelects';
import { CoverageBadge } from '@/components/ui/StatusState';
import { usePreferences, useStudyContext } from '@/components/providers/AppProviders';
import type { Branch } from '@/types';

interface RecentUploadItem {
  _id: string;
  title: string;
  type: string;
  branch: string;
  semester: number;
  subject: string;
  uploaderDisplayName?: string;
  createdAt: string;
}

interface Contributor {
  id: string;
  name: string;
  branch: string;
  count: number;
}

export default function DashboardPage() {
  const {
    session,
    sessionLoaded,
    preferences,
    prefsLoaded,
    updateAcademicTerm,
    updateElectives,
    togglePin,
    isPinned,
  } = usePreferences();
  const { openSearch, setStudyContext } = useStudyContext();

  const [editingTerm, setEditingTerm] = useState(false);
  const [showAllElectives, setShowAllElectives] = useState(false);
  const [shortcutHint, setShortcutHint] = useState('Ctrl+K');
  const [showResolvedBanner, setShowResolvedBanner] = useState(false);
  const [recentUploads, setRecentUploads] = useState<RecentUploadItem[]>([]);
  const [contributors, setContributors] = useState<Contributor[]>([]);
  const [statsLoading, setStatsLoading] = useState(true);

  useEffect(() => {
    const isMac = typeof navigator !== 'undefined' && /mac|iphone|ipad/i.test(navigator.platform);
    setShortcutHint(isMac ? '⌘K' : 'Ctrl+K');
  }, []);

  const homeBranch = preferences.academicBranch || session?.branch || 'CSE-AIML';
  const homeSem = preferences.academicSemester;
  const homeSemMeta = getSemesterMeta(homeSem);
  const coverage = getSemesterCoverage(homeBranch, homeSem);
  const grouped = groupBranchSubjects(homeBranch, homeSem);

  useEffect(() => {
    setStudyContext({ branch: homeBranch, semester: homeSem });
  }, [homeBranch, homeSem, setStudyContext]);

  useEffect(() => {
    const checkNotifications = async () => {
      try {
        const res = await fetch('/api/notifications');
        if (res.ok) {
          const data = await res.json();
          setShowResolvedBanner((data.notifications ?? []).some((n: { isRead?: boolean }) => !n.isRead));
        }
      } catch {
        // silent
      }
    };
    checkNotifications();
    window.addEventListener('notifications-updated', checkNotifications);
    return () => window.removeEventListener('notifications-updated', checkNotifications);
  }, []);

  useEffect(() => {
    Promise.allSettled([
      fetch('/api/stats').then((r) => (r.ok ? r.json() : null)),
      fetch('/api/resources?recent=true&limit=5').then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([statsRes, recentRes]) => {
        if (statsRes.status === 'fulfilled' && statsRes.value?.topContributors) {
          setContributors(statsRes.value.topContributors.filter((c: Contributor) => c.count > 0));
        }
        if (recentRes.status === 'fulfilled' && recentRes.value?.resources) {
          setRecentUploads(recentRes.value.resources);
        }
      })
      .finally(() => setStatsLoading(false));
  }, []);

  const handleDismissBanner = async () => {
    setShowResolvedBanner(false);
    try {
      await fetch('/api/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      window.dispatchEvent(new Event('notifications-updated'));
    } catch {
      // silent
    }
  };

  if (!sessionLoaded || !prefsLoaded) {
    return (
      <div className="max-w-6xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        <div className="skeleton h-12 w-full max-w-2xl rounded-study" />
        <div className="skeleton h-20 w-full rounded-study" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <SubjectCardSkeleton />
          <SubjectCardSkeleton />
          <SubjectCardSkeleton />
        </div>
      </div>
    );
  }

  const displayedPE = grouped?.pe.length
    ? showAllElectives || !preferences.selectedPE
      ? grouped.pe
      : grouped.pe.filter((s) => s.id === preferences.selectedPE)
    : [];

  const displayedOE = grouped?.oe.length
    ? showAllElectives || !preferences.selectedOE
      ? grouped.oe
      : grouped.oe.filter((s) => s.id === preferences.selectedOE)
    : [];

  const quickAccessLinks = [
    { label: 'Notes', icon: FileText, href: `/library?branch=${homeBranch}&semester=${homeSem}&tab=notes` },
    { label: 'Past papers', icon: Clock, href: `/library?branch=${homeBranch}&semester=${homeSem}&tab=pyq` },
    { label: 'Question banks', icon: HelpCircle, href: `/library?branch=${homeBranch}&semester=${homeSem}&tab=qbank` },
    { label: 'Labs', icon: FlaskConical, href: `#labs-section`, local: true },
    { label: 'Syllabus', icon: BookOpen, href: `/library?branch=${homeBranch}&semester=${homeSem}&tab=syllabus` },
    { label: 'Textbooks', icon: Library, href: `/library?branch=${homeBranch}&semester=${homeSem}&tab=textbook` },
    { label: 'Saved', icon: Bookmark, href: '/saved' },
  ];

  return (
    <div className="max-w-6xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-5 sm:py-8 space-y-7">
      {/* Resolved Notification Banner */}
      {showResolvedBanner && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 p-3.5 rounded-study bg-success/10 border border-success/30 text-success text-sm"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <CheckCircle2 className="w-4 h-4 flex-shrink-0" aria-hidden="true" />
            <span className="font-medium">An issue you reported has been resolved.</span>
          </div>
          <button
            type="button"
            onClick={handleDismissBanner}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-study hover:bg-success/15 text-success flex-shrink-0"
            aria-label="Dismiss notification banner"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* 1. Global Search First */}
      <div className="space-y-4">
        <button
          type="button"
          onClick={openSearch}
          className="w-full min-h-[52px] px-4 rounded-study bg-surface border border-control-border/65 hover:border-accent flex items-center gap-3 text-left transition-colors cursor-pointer"
          aria-label="Search subjects, past papers, notes, or labs"
        >
          <Search className="w-5 h-5 text-secondary flex-shrink-0" aria-hidden="true" />
          <span className="flex-1 text-base text-secondary truncate sm:hidden">
            Search subjects or papers...
          </span>
          <span className="flex-1 text-base text-secondary truncate hidden sm:inline">
            Search subjects or papers (DBMS PYQs, CN Unit 2, DM)
          </span>
          <kbd className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-md bg-background border border-border text-[12px] font-mono text-secondary flex-shrink-0">
            {shortcutHint}
          </kbd>
        </button>

        {/* 2. Current Branch & Saved Academic Semester Header */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-5 border-b border-border">
          <div className="min-w-0">
            <h1 className="study-title whitespace-normal">
              {session?.name ? `${session.name.split(' ')[0]}'s study hub` : 'Study hub'}
            </h1>
            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-sm text-secondary">
              <span className="font-medium text-primary">{homeBranch}</span>
              <span aria-hidden="true">·</span>
              <span>{homeSemMeta.fullLabel}</span>
              <CoverageBadge status={coverage.status} label={coverage.label} />
            </div>
          </div>

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 flex-shrink-0">
            <button
              type="button"
              onClick={() => setEditingTerm((v) => !v)}
              className="study-action-secondary whitespace-nowrap"
              aria-expanded={editingTerm}
            >
              <Settings2 className="w-4 h-4" aria-hidden="true" />
              <span>Change my semester</span>
            </button>
            <Link href="/library" className="study-action whitespace-nowrap">
              <span>Browse all semesters</span>
            </Link>
          </div>
        </div>

        {/* Inline Saved Term Editor (keeps browsing completely separate!) */}
        {editingTerm && (
          <div className="study-surface p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-primary">My academic semester</h2>
                <p className="study-meta mt-0.5">
                  This sets your dashboard default. To check an older paper without changing your profile, use Study library instead.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingTerm(false)}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-study text-secondary hover:text-primary hover:bg-surface-hover"
                aria-label="Close semester editor"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-xl">
              <BranchSelect
                id="home-branch-select"
                label="My branch"
                value={homeBranch}
                onChange={(b) => updateAcademicTerm(b as Branch, homeSem)}
                showFullLabelBelow
              />
              <SemesterSelect
                id="home-semester-select"
                label="My academic semester"
                branch={homeBranch}
                value={homeSem}
                onChange={(s) => updateAcademicTerm(homeBranch, s)}
              />
            </div>
          </div>
        )}
      </div>

      {/* 3. Continue Studying (Recently Opened Resources) */}
      {preferences.recentResources.length > 0 && (
        <section aria-labelledby="continue-heading" className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 id="continue-heading" className="study-section-title">Continue studying</h2>
            <Link href="/saved" className="text-sm font-medium text-accent hover:underline min-h-[44px] inline-flex items-center">
              View all
            </Link>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {preferences.recentResources.slice(0, 3).map((item) => (
              <a
                key={item.key}
                href={item.viewUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="study-surface-interactive p-4 flex items-start justify-between gap-3"
              >
                <div className="min-w-0 flex-1">
                  <p className="study-file-title line-clamp-2">{item.title}</p>
                  <p className="study-meta mt-1 truncate">
                    {item.subjectLabel} · {item.branch} · {SEMESTER_META[item.semester]?.code ?? `Sem ${item.semester}`}
                    {item.size ? ` · ${item.size}` : ''}
                  </p>
                </div>
                <ExternalLink className="w-4 h-4 text-accent flex-shrink-0 mt-1" aria-hidden="true" />
              </a>
            ))}
          </div>
        </section>
      )}

      {/* 4. Quick Access Strip */}
      <section aria-labelledby="quick-access-heading" className="space-y-3">
        <h2 id="quick-access-heading" className="sr-only">Quick access</h2>
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 -mx-4 px-4 sm:mx-0 sm:px-0 sm:flex-wrap">
          {quickAccessLinks.map((q) => {
            if (q.local && !grouped?.lab.length) return null;
            return (
              <Link
                key={q.label}
                href={q.href}
                className="inline-flex items-center gap-2 px-3.5 min-h-[44px] rounded-study bg-surface border border-border hover:border-accent hover:bg-surface-hover text-sm font-medium text-primary whitespace-nowrap flex-shrink-0 transition-colors"
              >
                <q.icon className="w-4 h-4 text-accent" aria-hidden="true" />
                <span>{q.label}</span>
              </Link>
            );
          })}
        </div>
      </section>

      {/* 5. My Subjects (Separated cleanly into Theory / PE / OE / Labs with top jump chips) */}
      <section aria-labelledby="my-subjects-heading" className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h2 id="my-subjects-heading" className="study-section-title">
            My subjects ({homeSemMeta.shortLabel})
          </h2>
          {grouped && grouped.lab.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <a
                href="#theory-section"
                className="px-3 min-h-[36px] inline-flex items-center rounded-full bg-surface border border-border hover:bg-surface-hover text-[13px] font-medium text-secondary hover:text-primary"
              >
                Theory ({grouped.theory.length})
              </a>
              {(grouped.pe.length > 0 || grouped.oe.length > 0) && (
                <a
                  href="#electives-section"
                  className="px-3 min-h-[36px] inline-flex items-center rounded-full bg-surface border border-border hover:bg-surface-hover text-[13px] font-medium text-secondary hover:text-primary"
                >
                  Electives ({grouped.pe.length + grouped.oe.length})
                </a>
              )}
              <a
                href="#labs-section"
                className="px-3 min-h-[36px] inline-flex items-center rounded-full bg-surface border border-border hover:bg-surface-hover text-[13px] font-medium text-accent"
              >
                Labs ({grouped.lab.length})
              </a>
            </div>
          )}
        </div>

        {!grouped ? (
          <div className="study-surface p-6 space-y-3">
            <h3 className="text-base font-semibold text-primary">
              No subjects published for {homeBranch} {homeSemMeta.fullLabel} yet
            </h3>
            <p className="study-meta text-sm">
              You can browse available semesters right now without changing your saved academic semester.
            </p>
            <div className="flex flex-wrap gap-2">
              <Link href={`/branch/${homeBranch}/semester/4`} className="study-action-secondary">
                Browse 2-2 (Sem 4)
              </Link>
              <Link href={`/branch/${homeBranch}/semester/5`} className="study-action-secondary">
                Browse 3-1 (Sem 5)
              </Link>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Core Theory */}
            {grouped.theory.length > 0 && (
              <div id="theory-section" className="space-y-3 scroll-mt-20">
                <h3 className="text-sm font-semibold text-secondary">
                  Core theory ({grouped.theory.length})
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {grouped.theory.map((s) => (
                    <SubjectCard
                      key={s.id}
                      id={s.id}
                      label={s.label}
                      short={s.short}
                      branch={homeBranch}
                      semester={homeSem}
                      type="theory"
                      compact
                      pinned={isPinned(s.id, homeBranch, homeSem)}
                      onTogglePin={() =>
                        togglePin({ id: s.id, label: s.label, short: s.short, branch: homeBranch, semester: homeSem })
                      }
                    />
                  ))}
                </div>
              </div>
            )}

            {/* Electives with personal PE / OE selection */}
            {(grouped.pe.length > 0 || grouped.oe.length > 0) && (
              <div id="electives-section" className="space-y-4 scroll-mt-20">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-secondary">Electives</h3>
                  <button
                    type="button"
                    onClick={() => setShowAllElectives((v) => !v)}
                    className="text-sm font-medium text-accent hover:underline cursor-pointer min-h-[36px] px-1"
                    aria-pressed={showAllElectives}
                  >
                    {showAllElectives ? 'Show my selected electives' : 'See all electives'}
                  </button>
                </div>

                {/* Personal PE & OE Pickers */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-2xl">
                  {grouped.pe.length > 0 && (
                    <div>
                      <label htmlFor="select-pe" className="block study-meta font-medium mb-1">
                        My professional elective (PE)
                      </label>
                      <select
                        id="select-pe"
                        value={preferences.selectedPE}
                        onChange={(e) => updateElectives({ selectedPE: e.target.value })}
                        className="study-select w-full"
                      >
                        <option value="">All professional electives</option>
                        {grouped.pe.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.label} ({s.short})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {grouped.oe.length > 0 && (
                    <div>
                      <label htmlFor="select-oe" className="block study-meta font-medium mb-1">
                        My open elective (OE)
                      </label>
                      <select
                        id="select-oe"
                        value={preferences.selectedOE}
                        onChange={(e) => updateElectives({ selectedOE: e.target.value })}
                        className="study-select w-full"
                      >
                        <option value="">All open electives</option>
                        {grouped.oe.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.label} ({s.short})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {displayedPE.map((s) => (
                    <SubjectCard
                      key={s.id}
                      id={s.id}
                      label={s.label}
                      short={s.short}
                      branch={homeBranch}
                      semester={homeSem}
                      type="pe"
                      compact
                      pinned={isPinned(s.id, homeBranch, homeSem)}
                      onTogglePin={() =>
                        togglePin({ id: s.id, label: s.label, short: s.short, branch: homeBranch, semester: homeSem })
                      }
                    />
                  ))}
                  {displayedOE.map((s) => (
                    <SubjectCard
                      key={s.id}
                      id={s.id}
                      label={s.label}
                      short={s.short}
                      branch={homeBranch}
                      semester={homeSem}
                      type="oe"
                      compact
                      pinned={isPinned(s.id, homeBranch, homeSem)}
                      onTogglePin={() =>
                        togglePin({ id: s.id, label: s.label, short: s.short, branch: homeBranch, semester: homeSem })
                      }
                    />
                  ))}
                </div>
              </div>
            )}

            {/* Labs */}
            {grouped.lab.length > 0 && (
              <div id="labs-section" className="space-y-3 scroll-mt-20">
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
                      branch={homeBranch}
                      semester={homeSem}
                      type="lab"
                      compact
                      pinned={isPinned(s.id, homeBranch, homeSem)}
                      onTogglePin={() =>
                        togglePin({ id: s.id, label: s.label, short: s.short, branch: homeBranch, semester: homeSem })
                      }
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* 6. Also Studying (Pinned Cross-Semester / Cross-Branch Subjects — neutral wording!) */}
      <section aria-labelledby="also-studying-heading" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Pin className="w-4 h-4 text-accent" aria-hidden="true" />
            <h2 id="also-studying-heading" className="study-section-title">Also studying</h2>
          </div>
          <Link href="/library" className="text-sm font-medium text-accent hover:underline min-h-[44px] inline-flex items-center">
            Find another subject
          </Link>
        </div>

        {preferences.pinnedSubjects.length === 0 ? (
          <div className="study-surface p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="study-meta text-sm">
              Pin any subject from another semester or branch to keep it right here alongside your current subjects.
            </p>
            <Link href={`/branch/${homeBranch}/semester/4`} className="study-action-secondary flex-shrink-0">
              Browse Sem 4 (2-2)
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {preferences.pinnedSubjects.map((p) => (
              <SubjectCard
                key={`${p.branch}:${p.semester}:${p.id}`}
                id={p.id}
                label={p.label}
                short={p.short || p.id}
                branch={p.branch}
                semester={p.semester}
                type={p.id.toLowerCase().endsWith('-lab') ? 'lab' : p.id.startsWith('PE-') ? 'pe' : p.id.startsWith('OE-') ? 'oe' : 'theory'}
                showBranch
                showSemester
                compact
                pinned
                onTogglePin={() => togglePin(p)}
              />
            ))}
          </div>
        )}
      </section>

      {/* 7. Recently Uploaded (Verified Approved Resources) */}
      {recentUploads.length > 0 && (
        <section aria-labelledby="recent-uploads-heading" className="space-y-3">
          <h2 id="recent-uploads-heading" className="study-section-title">Recently uploaded</h2>
          <div className="study-surface divide-y divide-border overflow-hidden">
            {recentUploads.map((r) => {
              const parsed = parseResourceMeta(r.title, { tab: r.type });
              return (
              <Link
                key={r._id}
                href={`/subject/${encodeURIComponent(r.subject)}?branch=${encodeURIComponent(r.branch)}&semester=${r.semester}&tab=${encodeURIComponent(r.type)}`}
                className="flex items-center justify-between gap-3 p-4 hover:bg-surface-hover transition-colors"
              >
                <div className="min-w-0 flex-1">
                  <p className="study-file-title line-clamp-1">{parsed.displayTitle}</p>
                  <p className="study-meta mt-0.5 truncate">
                    {r.subject} · {r.branch} · {SEMESTER_META[r.semester]?.shortLabel ?? `Sem ${r.semester}`}
                    {r.uploaderDisplayName ? ` · By ${r.uploaderDisplayName}` : ''}
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-secondary flex-shrink-0" aria-hidden="true" />
              </Link>
              );
            })}
          </div>
        </section>
      )}

      {/* 8. Browse All Branches (includes student's own branch too!) + Top Contributors */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 pt-2">
        <section aria-labelledby="branches-heading" className="lg:col-span-2 study-surface p-5 space-y-3">
          <h2 id="branches-heading" className="text-base font-semibold text-primary">
            Explore branches
          </h2>
          <p className="study-meta text-sm">
            Switch between all computing departments anytime without changing your saved semester.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
            {BRANCHES.map((b) => (
              <Link
                key={b.id}
                href={`/branch/${b.id}`}
                className="min-h-[48px] px-3.5 py-2.5 rounded-study border border-border hover:border-accent hover:bg-surface-hover flex items-center justify-between gap-2 transition-colors"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-primary">{b.short}</p>
                  <p className="study-meta truncate">{b.label}</p>
                </div>
                <ArrowRight className="w-4 h-4 text-secondary flex-shrink-0" aria-hidden="true" />
              </Link>
            ))}
          </div>
        </section>

        <section aria-labelledby="contributors-heading" className="study-surface p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 id="contributors-heading" className="text-base font-semibold text-primary">
              Top contributors
            </h2>
            <Link href="/contribute" className="text-[13px] font-medium text-accent hover:underline">
              Contribute
            </Link>
          </div>
          {statsLoading ? (
            <div className="space-y-2.5">
              <div className="skeleton h-10 w-full" />
              <div className="skeleton h-10 w-full" />
              <div className="skeleton h-10 w-full" />
            </div>
          ) : contributors.length === 0 ? (
            <p className="study-meta text-sm">
              Share notes or past papers to help classmates and appear here.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {contributors.map((c) => (
                <li key={c.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-primary truncate">{c.name}</p>
                    <p className="study-meta">{c.branch}</p>
                  </div>
                  <span className="text-sm font-semibold text-accent tabular-nums flex-shrink-0">
                    {c.count}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
