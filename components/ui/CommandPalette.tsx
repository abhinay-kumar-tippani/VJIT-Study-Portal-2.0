'use client';

import { useEffect, useState, useRef, useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { Search, X, ArrowRight, FileText, FlaskConical, Clock, Sparkles } from 'lucide-react';
import {
  searchCatalog,
  buildEmptySearchSuggestions,
  type SearchSuggestion,
} from '@/lib/search';
import { useFocusTrap } from '@/lib/hooks/useFocusTrap';
import { usePreferences } from '@/components/providers/AppProviders';

const RECENT_SEARCHES_PREFIX = 'vjit_recent_searches:';

export function CommandPalette() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [remoteFiles, setRemoteFiles] = useState<SearchSuggestion[]>([]);
  const [loadingRemote, setLoadingRemote] = useState(false);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [shortcutLabel, setShortcutLabel] = useState('Ctrl+K');

  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const modalRef = useRef<HTMLDivElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const pointerMovedRef = useRef(false);
  const router = useRouter();
  const { session, preferences } = usePreferences();

  useFocusTrap(modalRef, open);

  const storageKey = `${RECENT_SEARCHES_PREFIX}${session?.rollNumber ?? 'guest'}`;

  useEffect(() => {
    const isMac = typeof navigator !== 'undefined' && /mac|iphone|ipad/i.test(navigator.platform);
    setShortcutLabel(isMac ? '⌘K' : 'Ctrl+K');
  }, []);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) setRecentSearches(arr.slice(0, 5));
      }
    } catch {
      setRecentSearches([]);
    }
  }, [storageKey, open]);

  const personalization = useMemo(
    () => ({
      homeBranch: preferences.academicBranch,
      homeSemester: preferences.academicSemester,
      pinnedKeys: preferences.pinnedSubjects.map((p) => `${p.branch}:${p.semester}:${p.id}`),
      recentKeys: preferences.recentResources.map((r) => `${r.branch}:${r.semester}:${r.subjectId}`),
    }),
    [preferences.academicBranch, preferences.academicSemester, preferences.pinnedSubjects, preferences.recentResources]
  );

  const { parsed, smartActions, subjects } = useMemo(
    () => searchCatalog(query, personalization),
    [query, personalization]
  );

  // Debounced DB/indexed-file metadata search (zero AI API calls)
  useEffect(() => {
    const q = query.trim();
    if (!open || !session || q.length < 2) {
      setRemoteFiles([]);
      setLoadingRemote(false);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoadingRemote(true);
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`, {
          signal: controller.signal,
        });
        if (res.ok) {
          const data = await res.json();
          setRemoteFiles(Array.isArray(data.files) ? data.files : []);
        }
      } catch (err: unknown) {
        if ((err as { name?: string })?.name !== 'AbortError') setRemoteFiles([]);
      } finally {
        if (!controller.signal.aborted) setLoadingRemote(false);
      }
    }, 180);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, open, session]);

  const combined = useMemo(
    () => [...smartActions, ...remoteFiles, ...subjects],
    [smartActions, remoteFiles, subjects]
  );

  const emptySuggestions = useMemo(
    () =>
      buildEmptySearchSuggestions(
        query,
        parsed,
        preferences.academicBranch,
        preferences.academicSemester
      ),
    [query, parsed, preferences.academicBranch, preferences.academicSemester]
  );

  useEffect(() => setSelectedIndex(0), [query, combined.length]);

  // Global keyboard & custom open events
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (!open) openerRef.current = document.activeElement as HTMLElement | null;
        setOpen((o) => !o);
      } else if (e.key === 'Escape' && open) {
        e.preventDefault();
        setOpen(false);
      }
    };
    const onOpenEvent = () => {
      openerRef.current = document.activeElement as HTMLElement | null;
      setOpen(true);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('open-command-palette', onOpenEvent);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('open-command-palette', onOpenEvent);
    };
  }, [open]);

  // Focus management + restore opener on close
  useEffect(() => {
    if (open) {
      setQuery('');
      setRemoteFiles([]);
      setSelectedIndex(0);
      pointerMovedRef.current = false;
      setTimeout(() => inputRef.current?.focus(), 40);
    } else if (openerRef.current && typeof openerRef.current.focus === 'function') {
      openerRef.current.focus();
      openerRef.current = null;
    }
  }, [open]);

  useEffect(() => {
    if (!listRef.current) return;
    const active = listRef.current.querySelector(`[data-idx="${selectedIndex}"]`) as HTMLElement | null;
    active?.scrollIntoView({ block: 'nearest' });
  }, [selectedIndex]);

  const saveRecentSearch = (term: string) => {
    const clean = term.trim();
    if (!clean || clean.length < 2) return;
    const next = [clean, ...recentSearches.filter((s) => s.toLowerCase() !== clean.toLowerCase())].slice(0, 5);
    setRecentSearches(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
  };

  const navigate = useCallback(
    (result: SearchSuggestion) => {
      if (query.trim()) saveRecentSearch(query);
      setOpen(false);
      router.push(result.href);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [router, query, storageKey, recentSearches]
  );

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((i) => Math.min(i + 1, Math.max(0, combined.length - 1)));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter' && combined[selectedIndex]) {
      e.preventDefault();
      navigate(combined[selectedIndex]);
    } else if (e.key === 'Home') {
      setSelectedIndex(0);
    } else if (e.key === 'End' && combined.length > 0) {
      setSelectedIndex(combined.length - 1);
    }
  };

  if (!open) return null;

  let runningIdx = 0;

  const renderGroup = (
    heading: string,
    items: SearchSuggestion[],
    groupKey: string
  ) => {
    if (items.length === 0) return null;
    return (
      <div key={groupKey} role="group" aria-label={heading} className="py-1.5">
        <div className="px-4 py-1.5 text-[12px] font-semibold text-secondary">
          {heading}
        </div>
        {items.map((result) => {
          const idx = runningIdx++;
          const selected = idx === selectedIndex;
          const isLab = result.typeLabel === 'Lab';
          const isFile = result.kind === 'file';
          const isSmart = result.kind === 'smart';

          return (
            <button
              key={result.key}
              id={`search-opt-${idx}`}
              data-idx={idx}
              role="option"
              aria-selected={selected}
              type="button"
              onClick={() => navigate(result)}
              onMouseMove={() => {
                pointerMovedRef.current = true;
                if (selectedIndex !== idx) setSelectedIndex(idx);
              }}
              onMouseEnter={() => {
                if (pointerMovedRef.current) setSelectedIndex(idx);
              }}
              className={`w-full flex items-center gap-3 px-4 py-2.5 min-h-[52px] text-left transition-colors cursor-pointer ${
                selected ? 'bg-surface-hover' : 'hover:bg-surface-hover/60'
              }`}
            >
              <div
                className={`min-w-[54px] px-2 h-8 rounded-lg border flex items-center justify-center gap-1 font-mono text-[12px] font-semibold flex-shrink-0 ${
                  isSmart
                    ? 'bg-accent text-on-accent border-accent'
                    : 'bg-background text-primary border-border'
                }`}
              >
                {isFile ? (
                  <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                ) : isLab ? (
                  <FlaskConical className="w-3.5 h-3.5" aria-hidden="true" />
                ) : isSmart ? (
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                ) : null}
                <span>{result.shortCode}</span>
              </div>

              <div className="flex-1 min-w-0">
                <div className="text-[15px] font-semibold text-primary leading-snug line-clamp-2">
                  {result.title}
                </div>
                <div className="study-meta mt-0.5 truncate">
                  {result.subtitle}
                  {result.isPinned ? ' · Pinned' : ''}
                </div>
              </div>

              <ArrowRight
                className={`w-4 h-4 flex-shrink-0 ${selected ? 'text-accent opacity-100' : 'opacity-0'}`}
                aria-hidden="true"
              />
            </button>
          );
        })}
      </div>
    );
  };

  const quickExamples = ['DBMS PYQs', 'DM', 'CN Unit 2', 'Java lab record', '2-2 DBMS'];

  return (
    <div
      className="fixed inset-0 bg-primary/45 z-[100] flex items-start justify-center pt-[4vh] sm:pt-[10vh] px-3 sm:px-4"
      onClick={() => setOpen(false)}
    >
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-label="Search study portal"
        className="w-full max-w-2xl rounded-study bg-surface border border-border shadow-elevated overflow-hidden max-h-[86dvh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search Input */}
        <div className="flex items-center gap-3 px-4 py-3 border-b border-border">
          <Search className="w-5 h-5 text-secondary flex-shrink-0" aria-hidden="true" />
          <input
            ref={inputRef}
            type="search"
            role="combobox"
            aria-expanded="true"
            aria-controls="portal-search-listbox"
            aria-activedescendant={combined[selectedIndex] ? `search-opt-${selectedIndex}` : undefined}
            aria-label="Search subjects, past papers, notes, or labs"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Try DBMS PYQs, CN Unit 2, Java lab, or DM..."
            className="flex-1 min-w-0 bg-transparent text-base text-primary placeholder:text-secondary/80 outline-none"
          />
          <kbd className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-md bg-background border border-border text-[12px] font-mono text-secondary">
            Esc
          </kbd>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-study text-secondary hover:text-primary hover:bg-surface-hover flex-shrink-0"
            aria-label="Close search"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Result Count Live Region */}
        <div className="sr-only" aria-live="polite">
          {combined.length === 0
            ? `No results for ${query}`
            : `${combined.length} results available${loadingRemote ? ', searching files' : ''}`}
        </div>

        {/* Recent searches & quick chips when input is empty */}
        {!query.trim() && (
          <div className="px-4 py-3 border-b border-border space-y-2.5 bg-background/50">
            {recentSearches.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="study-meta mr-1 inline-flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" aria-hidden="true" /> Recent:
                </span>
                {recentSearches.map((term) => (
                  <button
                    key={term}
                    type="button"
                    onClick={() => setQuery(term)}
                    className="px-2.5 min-h-[34px] rounded-full bg-surface border border-border hover:border-accent hover:text-accent text-[13px] text-primary transition-colors cursor-pointer"
                  >
                    {term}
                  </button>
                ))}
              </div>
            )}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="study-meta mr-1">Try:</span>
              {quickExamples.map((ex) => (
                <button
                  key={ex}
                  type="button"
                  onClick={() => setQuery(ex)}
                  className="px-2.5 min-h-[34px] rounded-full bg-surface border border-border hover:border-accent hover:text-accent text-[13px] text-secondary transition-colors cursor-pointer"
                >
                  {ex}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Results */}
        <div
          id="portal-search-listbox"
          role="listbox"
          aria-label="Search results"
          ref={listRef}
          className="flex-1 min-h-0 overflow-y-auto divide-y divide-border"
        >
          {combined.length === 0 ? (
            <div className="px-5 py-8 text-center space-y-4">
              <p className="text-base font-medium text-primary">
                No exact match for &ldquo;{query}&rdquo;
              </p>
              <p className="study-meta text-sm">
                Try a shorter abbreviation or jump directly to a semester.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                {emptySuggestions.map((s) => (
                  <button
                    key={s.label}
                    type="button"
                    onClick={() => {
                      if (s.action === 'search') {
                        setQuery(s.value);
                      } else {
                        setOpen(false);
                        router.push(s.value);
                      }
                    }}
                    className="study-action-secondary"
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <>
              {renderGroup('Direct matches', smartActions, 'smart')}
              {renderGroup('Matching files', remoteFiles, 'files')}
              {renderGroup(
                query.trim() ? 'Subjects' : 'Your subjects & pinned',
                subjects,
                'subjects'
              )}
              {loadingRemote && (
                <div className="px-4 py-2.5 study-meta">Checking approved files…</div>
              )}
            </>
          )}
        </div>

        {/* Footer Hints */}
        <div className="hidden sm:flex px-4 py-2.5 border-t border-border bg-background/50 items-center justify-between study-meta flex-shrink-0">
          <div className="flex items-center gap-4">
            <span>↑↓ Navigate</span>
            <span>Enter Open</span>
            <span>Esc Close</span>
          </div>
          <span className="font-mono">{shortcutLabel}</span>
        </div>
      </div>
    </div>
  );
}

/** Trigger button for the desktop sidebar. */
export function CommandPaletteTrigger() {
  const [shortcutLabel, setShortcutLabel] = useState('Ctrl+K');

  useEffect(() => {
    const isMac = typeof navigator !== 'undefined' && /mac|iphone|ipad/i.test(navigator.platform);
    setShortcutLabel(isMac ? '⌘K' : 'Ctrl+K');
  }, []);

  const handleClick = () => {
    window.dispatchEvent(new Event('open-command-palette'));
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      className="w-full flex items-center gap-3 px-3 min-h-[44px] rounded-study text-sm font-medium text-secondary hover:text-primary bg-background border border-border hover:border-control-border transition-colors cursor-pointer"
    >
      <Search className="w-4 h-4 flex-shrink-0" aria-hidden="true" />
      <span>Search</span>
      <kbd className="ml-auto hidden sm:inline-flex items-center px-1.5 py-0.5 rounded bg-surface border border-border text-[11px] font-mono text-secondary">
        {shortcutLabel}
      </kbd>
    </button>
  );
}
