'use client';

import { BRANCHES, SEMESTER_META, getSemesterCoverage } from '@/lib/subjects';

interface BranchSelectProps {
  value: string;
  onChange: (branch: string) => void;
  id?: string;
  label?: string;
  showFullLabelBelow?: boolean;
  className?: string;
}

export function BranchSelect({
  value,
  onChange,
  id = 'branch-select',
  label = 'Branch',
  showFullLabelBelow = false,
  className = '',
}: BranchSelectProps) {
  const current = BRANCHES.find((b) => b.id === value);
  return (
    <div className={className}>
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="study-select w-full"
        aria-label={label}
      >
        {BRANCHES.map((b) => (
          <option key={b.id} value={b.id}>
            {b.short}
          </option>
        ))}
      </select>
      {showFullLabelBelow && current && (
        <p className="study-meta mt-1 truncate">{current.label}</p>
      )}
    </div>
  );
}

interface SemesterSelectProps {
  branch: string;
  value: number;
  onChange: (semester: number) => void;
  id?: string;
  label?: string;
  includeStatus?: boolean;
  className?: string;
}

export function SemesterSelect({
  branch,
  value,
  onChange,
  id = 'semester-select',
  label = 'Semester',
  includeStatus = true,
  className = '',
}: SemesterSelectProps) {
  return (
    <div className={className}>
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <select
        id={id}
        value={String(value)}
        onChange={(e) => onChange(Number(e.target.value))}
        className="study-select w-full"
        aria-label={label}
      >
        {[1, 2, 3, 4, 5, 6, 7, 8].map((sem) => {
          const meta = SEMESTER_META[sem];
          const cov = getSemesterCoverage(branch, sem);
          const suffix = includeStatus
            ? cov.status === 'coming_soon'
              ? ' — Coming soon'
              : cov.status === 'partial'
                ? ' — Partial'
                : ''
            : '';
          return (
            <option key={sem} value={String(sem)}>
              {meta.fullLabel}{suffix}
            </option>
          );
        })}
      </select>
    </div>
  );
}
