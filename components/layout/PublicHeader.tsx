'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BookOpen, Menu, X, Search } from 'lucide-react';
import { ThemeToggle } from './ThemeToggle';
import { usePreferences, useStudyContext } from '@/components/providers/AppProviders';
import { useFocusTrap } from '@/lib/hooks/useFocusTrap';

const PUBLIC_PATHS = ['/', '/login', '/signup'];

export function PublicHeader() {
  const pathname = usePathname();
  const { session, sessionLoaded } = usePreferences();
  const { openSearch } = useStudyContext();
  const [menuOpen, setMenuOpen] = useState(false);
  const drawerRef = useRef<HTMLDivElement>(null);

  useFocusTrap(drawerRef, menuOpen);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  if (!PUBLIC_PATHS.includes(pathname)) return null;

  return (
    <>
      <header className="fixed top-0 left-0 right-0 h-16 bg-surface border-b border-border z-40">
        <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-3">
          <Link
            href="/"
            className="flex items-center gap-2.5 min-h-[44px] pr-2 rounded-study focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <div className="w-8 h-8 rounded-lg bg-accent text-on-accent flex items-center justify-center flex-shrink-0">
              <BookOpen className="w-4 h-4" aria-hidden="true" />
            </div>
            <span className="font-semibold text-[15px] text-primary whitespace-nowrap">
              VJIT Study Portal
            </span>
          </Link>

          {/* Desktop actions */}
          <nav aria-label="Primary" className="hidden md:flex items-center gap-2">
            <button
              type="button"
              onClick={openSearch}
              className="study-action-secondary h-[44px] px-3.5 text-sm font-medium"
            >
              <Search className="w-4 h-4 text-secondary" aria-hidden="true" />
              <span>Search</span>
            </button>

            <ThemeToggle compact />

            {sessionLoaded && session ? (
              <>
                <Link href="/library" className="study-action-secondary">
                  Library
                </Link>
                <Link href="/dashboard" className="study-action">
                  Continue studying
                </Link>
              </>
            ) : sessionLoaded ? (
              <>
                <Link href="/signup" className="study-action-secondary">
                  Create account
                </Link>
                <Link href="/login" className="study-action">
                  Sign in
                </Link>
              </>
            ) : (
              <div className="w-36 h-[44px] skeleton rounded-study" aria-hidden="true" />
            )}
          </nav>

          {/* Mobile controls */}
          <div className="flex md:hidden items-center gap-1">
            <button
              type="button"
              onClick={openSearch}
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-study text-secondary hover:text-primary hover:bg-surface-hover transition-colors"
              aria-label="Search study portal"
            >
              <Search className="w-5 h-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setMenuOpen((o) => !o)}
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-study text-primary hover:bg-surface-hover transition-colors"
              aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={menuOpen}
              aria-controls="public-mobile-drawer"
            >
              {menuOpen ? <X className="w-5 h-5" aria-hidden="true" /> : <Menu className="w-5 h-5" aria-hidden="true" />}
            </button>
          </div>
        </div>
      </header>

      {/* Real working mobile drawer */}
      {menuOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div
            className="absolute inset-0 bg-primary/40"
            onClick={() => setMenuOpen(false)}
            aria-hidden="true"
          />
          <div
            id="public-mobile-drawer"
            ref={drawerRef}
            role="dialog"
            aria-modal="true"
            aria-label="Navigation menu"
            className="absolute right-0 top-0 bottom-0 w-72 max-w-[85vw] bg-surface border-l border-border p-4 flex flex-col gap-3 shadow-elevated"
          >
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <span className="font-semibold text-base text-primary">Menu</span>
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-study text-secondary hover:text-primary hover:bg-surface-hover"
                aria-label="Close navigation menu"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <nav aria-label="Mobile" className="flex flex-col gap-2">
              <Link href="/" className="min-h-[44px] px-3 flex items-center rounded-study text-sm font-medium text-primary hover:bg-surface-hover">
                Home
              </Link>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  openSearch();
                }}
                className="min-h-[44px] px-3 flex items-center gap-2 rounded-study text-sm font-medium text-primary hover:bg-surface-hover text-left"
              >
                <Search className="w-4 h-4 text-secondary" aria-hidden="true" />
                Search subjects &amp; papers
              </button>

              {sessionLoaded && session ? (
                <>
                  <Link href="/dashboard" className="study-action w-full mt-2">
                    Continue studying
                  </Link>
                  <Link href="/library" className="study-action-secondary w-full">
                    Browse library
                  </Link>
                </>
              ) : (
                <>
                  <Link href="/login" className="study-action w-full mt-2">
                    Sign in
                  </Link>
                  <Link href="/signup" className="study-action-secondary w-full">
                    Create account
                  </Link>
                </>
              )}
            </nav>

            <div className="mt-auto pt-3 border-t border-border">
              <ThemeToggle />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
