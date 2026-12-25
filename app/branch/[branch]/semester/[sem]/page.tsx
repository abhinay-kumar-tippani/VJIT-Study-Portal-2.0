'use client';

import { useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { ChevronRight, RotateCcw } from 'lucide-react';
import {
  getAvailableSemesters,
  getSemesterCoverage,
  getSemesterMeta,
  groupBranchSubjects,
} from '@/lib/subjects';
import { SubjectCard } from '@/components/ui/SubjectCard';
import { BranchSelect, SemesterSelect } from '@/components/ui/StudySelects';
import { CoverageBadge, StudyStatePanel } from '@/components/ui/StatusState';
import { usePreferences, useStudyContext } from '@/components/providers/AppProviders';

export default function SemesterPage() {
  const { branch, sem } = useParams<{ branch: string; sem: string }>();
  const router = useRouter();
  const { preferences, togglePin, isPinned } = usePreferences();
  const { setStudyContext, openReportModal } = useStudyContext();

  const decodedBranch = decodeURIComponent(branch || 'CSE-AIML');
  const semester = Number(sem);
  const meta = getSemesterMeta(semester);
  const coverage = getSemesterCoverage(decodedBranch, semester);
  const grouped = groupBranchSubjects(decodedBranch, semester);
  const availableSems = getAvailableSemesters(decodedBranch);

  const isHomeTerm =
    decodedBranch === preferences.academicBranch && semester === preferences.academicSemester;
  const homeSemMeta = getSemesterMeta(preferences.academicSemester);

  useEffect(() => {
    setStudyContext({ branch: decodedBranch, semester });
  }, [decodedBranch, semester, setStudyContext]);

  return (
    <div className="max-w-6xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-5 sm:py-8 space-y-6">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 study-meta flex-wrap">
        <Link href="/dashboard" className="hover:text-accent">Dashboard</Link>
        <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
        <Link href={`/branch/${encodeURIComponent(decodedBranch)}`} className="hover:text-accent">
          {decodedBranch}
        </Link>
        <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
        <span className="text-primary font-medium">{meta.shortLabel}</span>
      </nav>

      {/* Header + Real Branch & Term Switchers */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-5 border-b border-border">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="study-title">{meta.fullLabel}</h1>
            <CoverageBadge status={coverage.status} label={coverage.label} />
          </div>
          <p className="study-meta text-sm mt-1">
            {decodedBranch}
            {!isHomeTerm ? ` · Browsing temporarily (home semester: ${homeSemMeta.shortLabel})` : ' · Your saved academic semester'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <BranchSelect
            id="sem-branch-switcher"
            label="Switch branch"
            value={decodedBranch}
            onChange={(b) => router.push(`/branch/${encodeURIComponent(b)}/semester/${semester}`)}
            className="w-36"
          />
          <SemesterSelect
            id="sem-term-switcher"
            label="Switch semester"
            branch={decodedBranch}
            value={semester}
            onChange={(s) => router.push(`/branch/${encodeURIComponent(decodedBranch)}/semester/${s}`)}
            className="w-full sm:w-auto sm:min-w-[260px]"
          />
          {!isHomeTerm && (
            <Link
              href={`/branch/${encodeURIComponent(preferences.academicBranch)}/semester/${preferences.academicSemester}`}
              className="study-action-secondary"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              <span>Return to my semester</span>
            </Link>
          )}
        </div>
      </div>

      {/* Category Jump Links (fast mobile lab access!) */}
      {grouped && (grouped.pe.length > 0 || grouped.oe.length > 0 || grouped.lab.length > 0) && (
        <div className="flex flex-wrap items-center gap-2">
          {grouped.theory.length > 0 && (
            <a href="#sem-theory" className="px-3 min-h-[40px] inline-flex items-center rounded-full bg-surface border border-border hover:bg-surface-hover text-[13px] font-medium text-secondary hover:text-primary">
              Theory ({grouped.theory.length})
            </a>
          )}
          {grouped.pe.length > 0 && (
            <a href="#sem-pe" className="px-3 min-h-[40px] inline-flex items-center rounded-full bg-surface border border-border hover:bg-surface-hover text-[13px] font-medium text-secondary hover:text-primary">
              Professional electives ({grouped.pe.length})
            </a>
          )}
          {grouped.oe.length > 0 && (
            <a href="#sem-oe" className="px-3 min-h-[40px] inline-flex items-center rounded-full bg-surface border border-border hover:bg-surface-hover text-[13px] font-medium text-secondary hover:text-primary">
              Open electives ({grouped.oe.length})
            </a>
          )}
          {grouped.lab.length > 0 && (
            <a href="#sem-labs" className="px-3 min-h-[40px] inline-flex items-center rounded-full bg-surface border border-border hover:bg-surface-hover text-[13px] font-medium text-accent">
              Labs ({grouped.lab.length})
            </a>
          )}
        </div>
      )}

      {/* Content */}
      {!grouped ? (
        <StudyStatePanel
          variant="not_published"
          title={`${decodedBranch} · ${meta.fullLabel} is not published yet`}
          description="We don't have subjects listed for this semester yet. Choose one of the published semesters below or request this semester."
          primaryAction={
            availableSems.length > 0
              ? {
                  label: `Browse ${getSemesterMeta(availableSems[0]).shortLabel}`,
                  href: `/branch/${encodeURIComponent(decodedBranch)}/semester/${availableSems[0]}`,
                }
              : { label: 'All branches', href: '/library' }
          }
          secondaryAction={{
            label: 'Request this semester',
            onClick: () =>
              openReportModal({
                branch: decodedBranch,
                semester,
                defaultIssueType: 'Missing Study Material',
                defaultDescription: `Please publish subjects and materials for ${decodedBranch} ${meta.fullLabel}.`,
              }),
          }}
        />
      ) : (
        <div className="space-y-7">
          {grouped.theory.length > 0 && (
            <section id="sem-theory" className="space-y-3 scroll-mt-20">
              <h2 className="study-section-title">Theory ({grouped.theory.length})</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {grouped.theory.map((s) => (
                  <SubjectCard
                    key={s.id}
                    id={s.id}
                    label={s.label}
                    short={s.short}
                    branch={decodedBranch}
                    semester={semester}
                    type="theory"
                    pinned={isPinned(s.id, decodedBranch, semester)}
                    onTogglePin={() =>
                      togglePin({ id: s.id, label: s.label, short: s.short, branch: decodedBranch, semester })
                    }
                  />
                ))}
              </div>
            </section>
          )}

          {grouped.pe.length > 0 && (
            <section id="sem-pe" className="space-y-3 scroll-mt-20">
              <h2 className="study-section-title">Professional electives ({grouped.pe.length})</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {grouped.pe.map((s) => (
                  <SubjectCard
                    key={s.id}
                    id={s.id}
                    label={s.label}
                    short={s.short}
                    branch={decodedBranch}
                    semester={semester}
                    type="pe"
                    pinned={isPinned(s.id, decodedBranch, semester)}
                    onTogglePin={() =>
                      togglePin({ id: s.id, label: s.label, short: s.short, branch: decodedBranch, semester })
                    }
                  />
                ))}
              </div>
            </section>
          )}

          {grouped.oe.length > 0 && (
            <section id="sem-oe" className="space-y-3 scroll-mt-20">
              <h2 className="study-section-title">Open electives ({grouped.oe.length})</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {grouped.oe.map((s) => (
                  <SubjectCard
                    key={s.id}
                    id={s.id}
                    label={s.label}
                    short={s.short}
                    branch={decodedBranch}
                    semester={semester}
                    type="oe"
                    pinned={isPinned(s.id, decodedBranch, semester)}
                    onTogglePin={() =>
                      togglePin({ id: s.id, label: s.label, short: s.short, branch: decodedBranch, semester })
                    }
                  />
                ))}
              </div>
            </section>
          )}

          {grouped.lab.length > 0 && (
            <section id="sem-labs" className="space-y-3 scroll-mt-20">
              <h2 className="study-section-title">Laboratories ({grouped.lab.length})</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {grouped.lab.map((s) => (
                  <SubjectCard
                    key={s.id}
                    id={s.id}
                    label={s.label}
                    short={s.short}
                    branch={decodedBranch}
                    semester={semester}
                    type="lab"
                    pinned={isPinned(s.id, decodedBranch, semester)}
                    onTogglePin={() =>
                      togglePin({ id: s.id, label: s.label, short: s.short, branch: decodedBranch, semester })
                    }
                  />
                ))}
              </div>
            </section>
          )}

          {coverage.status === 'partial' && (
            <div className="study-surface p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="study-meta text-sm">
                Partial catalog: {coverage.label} in {decodedBranch} {meta.shortLabel}. More subjects are being organized.
              </p>
              <button
                type="button"
                onClick={() =>
                  openReportModal({
                    branch: decodedBranch,
                    semester,
                    defaultIssueType: 'Missing Study Material',
                    defaultDescription: `Please add more subjects for ${decodedBranch} ${meta.fullLabel}.`,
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
    </div>
  );
}
