'use client';

import Link from 'next/link';
import { Bookmark, Clock, Download, ExternalLink, Link2, Pin, Trash2 } from 'lucide-react';
import { usePreferences } from '@/components/providers/AppProviders';
import { getSemesterMeta } from '@/lib/subjects';
import { SubjectCard } from '@/components/ui/SubjectCard';
import { StudyStatePanel } from '@/components/ui/StatusState';
import { toast } from '@/components/ui/toaster';

export default function SavedPage() {
  const { preferences, prefsLoaded, toggleSaved, togglePin, clearRecent } = usePreferences();

  const copyResourceLink = async (item: { subjectId: string; branch: string; semester: number; tab: string }) => {
    const url = `${window.location.origin}/subject/${encodeURIComponent(item.subjectId)}?branch=${encodeURIComponent(item.branch)}&semester=${item.semester}&tab=${encodeURIComponent(item.tab)}`;
    try {
      await navigator.clipboard.writeText(url);
      toast({ variant: 'success', title: 'Link copied' });
    } catch {
      toast({ variant: 'error', title: 'Could not copy link' });
    }
  };

  if (!prefsLoaded) {
    return (
      <div className="max-w-5xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-8 space-y-4">
        <div className="skeleton h-9 w-48" />
        <div className="skeleton h-24 w-full rounded-study" />
        <div className="skeleton h-24 w-full rounded-study" />
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-5 sm:py-8 space-y-8">
      <div>
        <h1 className="study-title">Saved &amp; recent</h1>
        <p className="study-meta text-sm mt-1">
          Your bookmarked files, recently opened documents, and pinned subjects. Links open online and are not stored offline.
        </p>
      </div>

      {/* Saved Files */}
      <section aria-labelledby="saved-files-heading" className="space-y-3">
        <div className="flex items-center gap-2">
          <Bookmark className="w-4 h-4 text-accent" aria-hidden="true" />
          <h2 id="saved-files-heading" className="study-section-title">
            Saved materials ({preferences.savedResources.length})
          </h2>
        </div>

        {preferences.savedResources.length === 0 ? (
          <StudyStatePanel
            variant="empty"
            title="No saved materials yet"
            description="Tap Save on any PDF, past paper, or note inside a subject to bookmark it for quick revision later."
            primaryAction={{ label: 'Browse study library', href: '/library' }}
          />
        ) : (
          <div className="space-y-2.5">
            {preferences.savedResources.map((item) => (
              <div
                key={item.key}
                className="study-surface p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0 flex-1">
                  <p className="study-file-title">{item.title}</p>
                  <p className="study-meta mt-1">
                    {item.subjectLabel} · {item.branch} · {getSemesterMeta(item.semester).shortLabel}
                    {item.size ? ` · ${item.size}` : ''}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
                  <a
                    href={item.viewUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="study-action flex-1 sm:flex-none"
                  >
                    <span>View</span>
                    <ExternalLink className="w-4 h-4" aria-hidden="true" />
                  </a>
                  {item.downloadUrl && (
                    <a
                      href={item.downloadUrl}
                      download
                      className="study-action-secondary"
                      aria-label={`Download ${item.title}`}
                    >
                      <Download className="w-4 h-4" aria-hidden="true" />
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => copyResourceLink(item)}
                    className="study-action-secondary"
                    aria-label={`Copy link for ${item.title}`}
                  >
                    <Link2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleSaved(item)}
                    className="study-action-secondary text-danger hover:border-danger"
                    aria-label={`Remove ${item.title} from saved`}
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Also Studying (Pinned Subjects) */}
      <section aria-labelledby="pinned-heading" className="space-y-3">
        <div className="flex items-center gap-2">
          <Pin className="w-4 h-4 text-accent" aria-hidden="true" />
          <h2 id="pinned-heading" className="study-section-title">
            Also studying ({preferences.pinnedSubjects.length})
          </h2>
        </div>

        {preferences.pinnedSubjects.length === 0 ? (
          <div className="study-surface p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="study-meta text-sm">
              Pin any subject from another semester or branch so it stays easy to reach.
            </p>
            <Link href="/library" className="study-action-secondary flex-shrink-0">
              Explore library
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
                pinned
                onTogglePin={() => togglePin(p)}
              />
            ))}
          </div>
        )}
      </section>

      {/* Recently Opened */}
      <section aria-labelledby="recent-heading" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-accent" aria-hidden="true" />
            <h2 id="recent-heading" className="study-section-title">
              Recently opened ({preferences.recentResources.length})
            </h2>
          </div>
          {preferences.recentResources.length > 0 && (
            <button type="button" onClick={clearRecent} className="study-action-secondary">
              Clear history
            </button>
          )}
        </div>

        {preferences.recentResources.length === 0 ? (
          <div className="study-surface p-4">
            <p className="study-meta text-sm">Files you open will appear here automatically.</p>
          </div>
        ) : (
          <div className="study-surface divide-y divide-border overflow-hidden">
            {preferences.recentResources.map((item) => (
              <a
                key={item.key}
                href={item.viewUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between gap-3 p-4 hover:bg-surface-hover transition-colors"
              >
                <div className="min-w-0 flex-1">
                  <p className="study-file-title">{item.title}</p>
                  <p className="study-meta mt-0.5">
                    {item.subjectLabel} · {item.branch} · {getSemesterMeta(item.semester).shortLabel}
                    {item.size ? ` · ${item.size}` : ''}
                  </p>
                </div>
                <ExternalLink className="w-4 h-4 text-accent flex-shrink-0" aria-hidden="true" />
              </a>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
