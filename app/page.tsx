'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Search, FileText, Clock, BookOpen, Bot } from 'lucide-react';
import { BRANCHES, getBranchCoverageSummary } from '@/lib/subjects';
import { SUPPORTED_COHORTS_SUMMARY } from '@/lib/branch';
import { usePreferences, useStudyContext } from '@/components/providers/AppProviders';
import { CoverageBadge } from '@/components/ui/StatusState';

export default function HomePage() {
  const { session, sessionLoaded } = usePreferences();
  const { openSearch } = useStudyContext();
  const [shortcutHint, setShortcutHint] = useState('Ctrl+K');
  const [userCount, setUserCount] = useState<number | null>(null);

  useEffect(() => {
    const isMac = typeof navigator !== 'undefined' && /mac|iphone|ipad/i.test(navigator.platform);
    setShortcutHint(isMac ? '⌘K' : 'Ctrl+K');
  }, []);

  useEffect(() => {
    fetch('/api/stats')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (typeof data?.totalUsers === 'number' && data.totalUsers > 0) {
          setUserCount(data.totalUsers);
        }
      })
      .catch(() => {});
  }, []);

  return (
    <div className="max-w-5xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-10">
      {/* Focused Hero */}
      <section className="space-y-5 max-w-2xl">
        <h1 className="study-title">
          Find your notes, previous papers and study materials.
        </h1>
        <p className="text-base text-secondary leading-relaxed">
          Organized by branch, semester, and unit for Vidya Jyothi Institute of Technology students—with direct access to regular and supplementary exam papers.
        </p>

        {/* Direct Search Entry */}
        <button
          type="button"
          onClick={openSearch}
          className="w-full min-h-[52px] px-4 rounded-study bg-surface border border-control-border/65 hover:border-accent flex items-center gap-3 text-left transition-colors cursor-pointer"
          aria-label="Search subjects or papers"
        >
          <Search className="w-5 h-5 text-secondary flex-shrink-0" aria-hidden="true" />
          <span className="flex-1 text-base text-secondary truncate">
            Search subjects (e.g. DBMS PYQs, CN Unit 2, DM)
          </span>
          <kbd className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-md bg-background border border-border text-[12px] font-mono text-secondary">
            {shortcutHint}
          </kbd>
        </button>

        {/* Auth-Aware Actions (single styled link per destination — no nested buttons!) */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
          {sessionLoaded && session ? (
            <>
              <Link href="/dashboard" className="study-action">
                <span>Continue studying</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
              <Link href="/library" className="study-action-secondary">
                <span>Browse materials</span>
              </Link>
            </>
          ) : sessionLoaded ? (
            <>
              <Link href="/login" className="study-action">
                <span>Sign in</span>
              </Link>
              <Link href="/signup" className="study-action-secondary">
                <span>Create account</span>
              </Link>
            </>
          ) : (
            <div className="flex gap-3">
              <div className="skeleton h-[44px] w-32 rounded-study" />
              <div className="skeleton h-[44px] w-36 rounded-study" />
            </div>
          )}
        </div>

        <p className="study-meta">
          {SUPPORTED_COHORTS_SUMMARY}
          {userCount !== null
            ? ` · ${userCount.toLocaleString('en-IN')} registered student${userCount === 1 ? '' : 's'}`
            : ''}
        </p>
      </section>

      {/* Available Branches (Academic Coverage instead of student totals!) */}
      <section aria-labelledby="branches-heading" className="space-y-4">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h2 id="branches-heading" className="study-section-title">
              Available branches
            </h2>
            <p className="study-meta mt-0.5">
              Supported semesters: 2-2 (Semester 4) and 3-1 (Semester 5). Other semesters coming soon.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {BRANCHES.map((branch) => {
            const cov = getBranchCoverageSummary(branch.id);
            return (
              <Link
                key={branch.id}
                href={`/branch/${branch.id}`}
                className="study-surface-interactive p-5 flex flex-col justify-between gap-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <span className="font-mono text-[13px] font-semibold text-accent">
                      {branch.short}
                    </span>
                    <h3 className="text-base font-semibold text-primary mt-0.5">
                      {branch.fullName}
                    </h3>
                  </div>
                  <CoverageBadge
                    status={cov.hasPartial ? 'partial' : 'available'}
                    label={cov.hasPartial ? 'Partial Sem 5' : 'Available'}
                  />
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-border study-meta">
                  <span className="truncate">{cov.summaryText}</span>
                  <span className="inline-flex items-center gap-1 text-accent font-medium flex-shrink-0">
                    Browse
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* What's Inside (concise, scannable, single Lucide icon style) */}
      <section aria-labelledby="features-heading" className="border-t border-border pt-8">
        <h2 id="features-heading" className="sr-only">Portal features</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          <div className="space-y-1.5">
            <Clock className="w-5 h-5 text-accent" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-primary">Regular &amp; supply papers</h3>
            <p className="study-meta">Filtered by exam type, month, and year with readable titles.</p>
          </div>
          <div className="space-y-1.5">
            <FileText className="w-5 h-5 text-accent" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-primary">Unit-wise notes</h3>
            <p className="study-meta">Sorted from Unit 1 to Unit 5 with verified file sizes before opening.</p>
          </div>
          <div className="space-y-1.5">
            <BookOpen className="w-5 h-5 text-accent" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-primary">Flexible semester browsing</h3>
            <p className="study-meta">Revisit older semester material without changing your saved term.</p>
          </div>
          <div className="space-y-1.5">
            <Bot className="w-5 h-5 text-accent" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-primary">JARVIS study assistant</h3>
            <p className="study-meta">Ask questions scoped to your current subject and see source citations.</p>
          </div>
        </div>
      </section>
    </div>
  );
}
