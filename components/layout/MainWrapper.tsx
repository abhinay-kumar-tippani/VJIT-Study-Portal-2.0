'use client';

import { usePathname } from 'next/navigation';

const PUBLIC_PATHS = ['/', '/login', '/signup'];

export function MainWrapper({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isPublic = PUBLIC_PATHS.includes(pathname);
  const isFullHeightChat = pathname === '/community' || pathname === '/ai';

  return (
    <main
      id="main-content"
      className={`flex-1 min-h-screen min-w-0 overflow-x-clip flex flex-col ${
        isPublic
          ? 'ml-0 pt-16'
          : isFullHeightChat
            ? 'ml-0 md:ml-64 pt-16 md:pt-0 pb-[calc(56px+env(safe-area-inset-bottom))] md:pb-0'
            : 'ml-0 md:ml-64 pt-16 md:pt-0 pb-[calc(72px+env(safe-area-inset-bottom))] md:pb-8'
      }`}
    >
      <div className="flex-1 w-full flex flex-col min-w-0">{children}</div>

      {pathname === '/' && (
        <footer className="w-full py-6 border-t border-border bg-surface text-center mt-auto">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-2 study-meta">
            <p>
              VJIT Study Portal · Vidya Jyothi Institute of Technology
            </p>
            <p>
              Built by{' '}
              <a
                href="https://www.linkedin.com/in/abhinay-kumar-tippani/"
                target="_blank"
                rel="noopener noreferrer"
                className="text-accent hover:underline font-medium"
              >
                Abhinay Kumar
              </a>{' '}
              · CSE-AIML
            </p>
          </div>
        </footer>
      )}
    </main>
  );
}
