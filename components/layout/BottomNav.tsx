'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, Library, Search, Bookmark, Bot } from 'lucide-react';
import { useStudyContext } from '@/components/providers/AppProviders';

const HIDDEN_ON = ['/', '/login', '/signup'];

export function BottomNav() {
  const pathname = usePathname();
  const { studyContext, openSearch } = useStudyContext();

  if (HIDDEN_ON.includes(pathname)) return null;

  const aiParams = new URLSearchParams();
  if (studyContext.branch) aiParams.set('branch', studyContext.branch);
  if (studyContext.semester) aiParams.set('semester', String(studyContext.semester));
  if (studyContext.subjectId) aiParams.set('subject', studyContext.subjectId);
  if (studyContext.fileName) aiParams.set('file', studyContext.fileName);
  const aiHref = aiParams.toString() ? `/ai?${aiParams.toString()}` : '/ai';

  const isHome = pathname === '/dashboard';
  const isLibrary =
    pathname.startsWith('/library') ||
    pathname.startsWith('/branch') ||
    pathname.startsWith('/subject');
  const isSaved = pathname.startsWith('/saved');
  const isAI = pathname.startsWith('/ai');

  const itemCls = (active: boolean) =>
    `flex-1 min-h-[56px] min-w-[44px] flex flex-col items-center justify-center gap-0.5 text-[12px] font-medium transition-colors rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-inset ${
      active ? 'text-accent font-semibold' : 'text-secondary hover:text-primary'
    }`;

  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed bottom-0 left-0 right-0 z-40 bg-surface border-t border-border md:hidden pb-[env(safe-area-inset-bottom)]"
    >
      <div className="flex items-stretch justify-around px-1">
        <Link href="/dashboard" className={itemCls(isHome)} aria-current={isHome ? 'page' : undefined}>
          <Home className="w-5 h-5" aria-hidden="true" />
          <span>Home</span>
        </Link>

        <Link href="/library" className={itemCls(isLibrary)} aria-current={isLibrary ? 'page' : undefined}>
          <Library className="w-5 h-5" aria-hidden="true" />
          <span>Library</span>
        </Link>

        <button type="button" onClick={openSearch} className={itemCls(false)} aria-label="Search study portal">
          <Search className="w-5 h-5" aria-hidden="true" />
          <span>Search</span>
        </button>

        <Link href="/saved" className={itemCls(isSaved)} aria-current={isSaved ? 'page' : undefined}>
          <Bookmark className="w-5 h-5" aria-hidden="true" />
          <span>Saved</span>
        </Link>

        <Link href={aiHref} className={itemCls(isAI)} aria-current={isAI ? 'page' : undefined}>
          <Bot className="w-5 h-5" aria-hidden="true" />
          <span>JARVIS</span>
        </Link>
      </div>
    </nav>
  );
}
