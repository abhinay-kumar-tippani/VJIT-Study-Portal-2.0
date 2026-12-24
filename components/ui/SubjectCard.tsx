'use client';

import Link from 'next/link';
import { ArrowRight, Pin, FlaskConical } from 'lucide-react';
import { getSemesterMeta, SUBJECT_TYPE_LABELS, type SubjectGroupType } from '@/lib/subjects';

export type SubjectType = SubjectGroupType;

interface SubjectCardProps {
  id: string;
  label: string;
  short: string;
  branch: string;
  semester: number;
  type: SubjectType;
  showSemester?: boolean;
  showBranch?: boolean;
  pinned?: boolean;
  onTogglePin?: () => void;
  compact?: boolean;
}

export function SubjectCardSkeleton() {
  return (
    <div className="study-surface p-4 flex flex-col gap-2.5">
      <div className="skeleton h-5 w-3/4" />
      <div className="flex items-center gap-2">
        <div className="skeleton h-4 w-16" />
        <div className="skeleton h-4 w-20" />
      </div>
    </div>
  );
}

/**
 * Clean academic subject card: full subject name strongest, short code secondary,
 * no decorative per-group numbering, single Lucide icon style, 44px pin target.
 */
export function SubjectCard({
  id,
  label,
  short,
  branch,
  semester,
  type,
  showSemester = false,
  showBranch = false,
  pinned = false,
  onTogglePin,
  compact = false,
}: SubjectCardProps) {
  const semMeta = getSemesterMeta(semester);
  const href = `/subject/${encodeURIComponent(id)}?branch=${encodeURIComponent(branch)}&semester=${semester}`;

  return (
    <div className="study-surface-interactive group relative flex items-stretch justify-between">
      <Link
        href={href}
        className={`flex-1 min-w-0 flex flex-col justify-between gap-2 ${
          compact ? 'p-3.5' : 'p-4'
        } focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-inset rounded-study`}
      >
        <div className="flex items-start gap-2.5">
          {type === 'lab' && (
            <FlaskConical
              className="w-4 h-4 text-accent mt-1 flex-shrink-0"
              aria-hidden="true"
            />
          )}
          <div className="min-w-0 flex-1">
            <h4 className="study-file-title line-clamp-2 group-hover:text-accent transition-colors">
              {label}
            </h4>
            <div className="study-meta mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
              <span className="font-mono font-medium text-primary/80">{short}</span>
              <span aria-hidden="true">·</span>
              <span>{SUBJECT_TYPE_LABELS[type]}</span>
              {showBranch && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{branch}</span>
                </>
              )}
              {showSemester && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{semMeta.shortLabel}</span>
                </>
              )}
            </div>
          </div>
          {!onTogglePin && (
            <ArrowRight
              className="w-4 h-4 text-secondary group-hover:text-accent group-hover:translate-x-0.5 transition-all flex-shrink-0 mt-1"
              aria-hidden="true"
            />
          )}
        </div>
      </Link>

      {onTogglePin && (
        <div className="flex items-center pr-1.5">
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onTogglePin();
            }}
            aria-pressed={pinned}
            aria-label={pinned ? `Unpin ${label} from Also studying` : `Pin ${label} to Also studying`}
            title={pinned ? 'Pinned to Also studying' : 'Pin to Also studying'}
            className={`min-w-[44px] min-h-[44px] flex items-center justify-center rounded-study transition-colors ${
              pinned
                ? 'text-accent bg-accent/10 hover:bg-accent/15'
                : 'text-secondary hover:text-accent hover:bg-surface-hover'
            }`}
          >
            <Pin className={`w-4 h-4 ${pinned ? 'fill-current' : ''}`} aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
