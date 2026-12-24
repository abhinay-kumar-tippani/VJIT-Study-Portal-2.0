'use client';

import { AlertCircle, Clock, FolderOpen, RefreshCw } from 'lucide-react';
import type { CoverageStatus } from '@/lib/subjects';
import Link from 'next/link';

export function CoverageBadge({
  status,
  label,
}: {
  status: CoverageStatus | 'empty';
  label?: string;
}) {
  if (status === 'available') {
    return (
      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[13px] font-medium bg-success/10 text-success border border-success/25 whitespace-nowrap">
        {label ?? 'Available'}
      </span>
    );
  }
  if (status === 'partial') {
    return (
      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[13px] font-medium bg-warning/10 text-warning border border-warning/30 whitespace-nowrap">
        {label ?? 'Partial'}
      </span>
    );
  }
  if (status === 'empty') {
    return (
      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[13px] font-medium bg-surface-hover text-secondary border border-border whitespace-nowrap">
        {label ?? 'No files yet'}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[13px] font-medium bg-surface-hover text-secondary border border-border whitespace-nowrap">
      <Clock className="w-3.5 h-3.5" aria-hidden="true" />
      {label ?? 'Coming soon'}
    </span>
  );
}

export function StudyStatePanel({
  variant,
  title,
  description,
  primaryAction,
  secondaryAction,
}: {
  variant: 'empty' | 'not_published' | 'error';
  title: string;
  description: string;
  primaryAction?: { label: string; onClick?: () => void; href?: string };
  secondaryAction?: { label: string; onClick?: () => void; href?: string };
}) {
  const Icon =
    variant === 'error' ? AlertCircle : variant === 'not_published' ? Clock : FolderOpen;
  const iconClass =
    variant === 'error'
      ? 'text-danger bg-danger/10 border-danger/25'
      : variant === 'not_published'
        ? 'text-warning bg-warning/10 border-warning/25'
        : 'text-accent bg-accent/10 border-accent/20';

  const renderBtn = (
    cfg: { label: string; onClick?: () => void; href?: string },
    primary: boolean
  ) => {
    const cls = primary ? 'study-action' : 'study-action-secondary';
    if (cfg.href) {
      return (
        <Link href={cfg.href} className={cls}>
          {cfg.label}
        </Link>
      );
    }
    return (
      <button type="button" onClick={cfg.onClick} className={cls}>
        {variant === 'error' && primary && <RefreshCw className="w-4 h-4" aria-hidden="true" />}
        {cfg.label}
      </button>
    );
  };

  return (
    <div
      className="study-surface p-6 sm:p-8 text-center max-w-lg mx-auto"
      role={variant === 'error' ? 'alert' : 'status'}
    >
      <div className={`w-12 h-12 rounded-xl border flex items-center justify-center mx-auto mb-4 ${iconClass}`}>
        <Icon className="w-5 h-5" aria-hidden="true" />
      </div>
      <h3 className="text-base font-semibold text-primary mb-1.5">{title}</h3>
      <p className="study-meta text-sm leading-relaxed max-w-md mx-auto mb-5">{description}</p>
      {(primaryAction || secondaryAction) && (
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2.5">
          {primaryAction && renderBtn(primaryAction, true)}
          {secondaryAction && renderBtn(secondaryAction, false)}
        </div>
      )}
    </div>
  );
}
