'use client';

import { Menu, BookOpen, Search } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { NotificationBell } from './NotificationBell';
import { useStudyContext } from '@/components/providers/AppProviders';

const HIDDEN_ON = ['/', '/login', '/signup'];

export function MobileHeader() {
  const pathname = usePathname();
  const { openSearch } = useStudyContext();

  if (HIDDEN_ON.includes(pathname)) return null;

  const toggleSidebar = () => {
    window.dispatchEvent(new Event('toggle-sidebar'));
  };

  return (
    <header className="fixed top-0 left-0 right-0 h-16 bg-surface z-40 border-b border-border flex items-center justify-between px-3 md:hidden">
      <div className="flex items-center gap-1.5 min-w-0">
        <button
          type="button"
          onClick={toggleSidebar}
          className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-study text-secondary hover:text-primary hover:bg-surface-hover transition-colors"
          aria-label="Open menu"
        >
          <Menu className="w-5 h-5" aria-hidden="true" />
        </button>
        <Link href="/dashboard" className="flex items-center gap-2 min-h-[44px] pr-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-accent text-on-accent flex items-center justify-center flex-shrink-0">
            <BookOpen className="w-4 h-4" aria-hidden="true" />
          </div>
          <span className="font-semibold text-[15px] text-primary truncate">
            VJIT Study Portal
          </span>
        </Link>
      </div>

      <div className="flex items-center gap-0.5 flex-shrink-0">
        <button
          type="button"
          onClick={openSearch}
          className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-study text-secondary hover:text-primary hover:bg-surface-hover transition-colors"
          aria-label="Search study portal"
        >
          <Search className="w-5 h-5" aria-hidden="true" />
        </button>
        <NotificationBell />
      </div>
    </header>
  );
}
