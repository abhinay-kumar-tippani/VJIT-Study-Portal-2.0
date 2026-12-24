'use client';

import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { ChevronRight, RotateCcw } from 'lucide-react';
import {
  getBranchCoverageSummary,
  getSemesterCoverage,
  getSemesterMeta,
} from '@/lib/subjects';
import { getBranchLabel } from '@/lib/branch';
import { BranchSelect } from '@/components/ui/StudySelects';
import { CoverageBadge } from '@/components/ui/StatusState';
import { usePreferences } from '@/components/providers/AppProviders';

export default function BranchPage() {
  const { branch } = useParams<{ branch: string }>();
  const router = useRouter();
  const { preferences } = usePreferences();

  const decodedBranch = decodeURIComponent(branch || 'CSE-AIML');
  const summary = getBranchCoverageSummary(decodedBranch);
  const homeSemMeta = getSemesterMeta(preferences.academicSemester);

  return (
    <div className="max-w-5xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-5 sm:py-8 space-y-6">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 study-meta flex-wrap">
        <Link href="/dashboard" className="hover:text-accent">Dashboard</Link>
        <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
        <Link href="/library" className="hover:text-accent">Library</Link>
        <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
        <span className="text-primary font-medium">{decodedBranch}</span>
      </nav>

      {/* Header + Branch Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-border">
        <div className="min-w-0">
          <h1 className="study-title">{getBranchLabel(decodedBranch)}</h1>
          <p className="study-meta text-sm mt-1">
            {summary.summaryText}. Select any semester below without changing your saved term ({homeSemMeta.shortLabel}).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <BranchSelect
            id="branch-page-switcher"
            label="Switch branch"
            value={decodedBranch}
            onChange={(b) => router.push(`/branch/${encodeURIComponent(b)}`)}
            className="w-36"
          />
          <Link
            href={`/branch/${encodeURIComponent(preferences.academicBranch)}/semester/${preferences.academicSemester}`}
            className="study-action-secondary"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            <span>My semester</span>
          </Link>
        </div>
      </div>

      {/* Semester Grid (accurate coverage per term — zero fake Live badges!) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {[1, 2, 3, 4, 5, 6, 7, 8].map((sem) => {
          const meta = getSemesterMeta(sem);
          const cov = getSemesterCoverage(decodedBranch, sem);
          const isOpen = cov.status !== 'coming_soon';
          const isHome = decodedBranch === preferences.academicBranch && sem === preferences.academicSemester;

          if (!isOpen) {
            return (
              <div
                key={sem}
                className="study-surface p-4 opacity-70 flex flex-col justify-between gap-3"
                aria-disabled="true"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-mono text-sm font-semibold text-secondary">{meta.code}</p>
                    <h2 className="text-base font-semibold text-secondary mt-0.5">{meta.label}</h2>
                  </div>
                  <CoverageBadge status="coming_soon" />
                </div>
                <p className="study-meta">Year {meta.year} · No materials published yet</p>
              </div>
            );
          }

          return (
            <Link
              key={sem}
              href={`/branch/${encodeURIComponent(decodedBranch)}/semester/${sem}`}
              className="study-surface-interactive p-4 flex flex-col justify-between gap-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-mono text-sm font-semibold text-accent">{meta.code}</p>
                  <h2 className="text-base font-semibold text-primary mt-0.5">{meta.label}</h2>
                </div>
                <CoverageBadge
                  status={cov.status}
                  label={cov.status === 'partial' ? 'Partial' : 'Available'}
                />
              </div>
              <p className="study-meta tabular-nums">
                Year {meta.year} · {cov.label}
                {isHome ? ' · Your semester' : ''}
              </p>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
