import type { Metadata } from 'next';
import './globals.css';
import { AppProviders } from '@/components/providers/AppProviders';
import { PublicHeader } from '@/components/layout/PublicHeader';
import { Sidebar } from '@/components/layout/Sidebar';
import { MobileHeader } from '@/components/layout/MobileHeader';
import { BottomNav } from '@/components/layout/BottomNav';
import { MainWrapper } from '@/components/layout/MainWrapper';
import { Toaster } from '@/components/ui/toaster';
import { CommandPalette } from '@/components/ui/CommandPalette';
import { ActiveUserTracker } from '@/components/layout/ActiveUserTracker';

export const metadata: Metadata = {
  title: { default: 'VJIT Study Portal', template: '%s | VJIT Study Portal' },
  description: 'Find your notes, previous papers, lab manuals, and study materials at VJIT.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
      </head>
      <body className="antialiased bg-background text-primary">
        <AppProviders>
          <a
            href="#main-content"
            className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[200] study-action"
          >
            Skip to main content
          </a>
          <ActiveUserTracker />
          <div className="flex flex-col md:flex-row min-h-screen">
            <PublicHeader />
            <MobileHeader />
            <Sidebar />
            <MainWrapper>{children}</MainWrapper>
            <BottomNav />
          </div>
          <Toaster />
          <CommandPalette />
        </AppProviders>
      </body>
    </html>
  );
}
