'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { usePreferences } from '@/components/providers/AppProviders';

export default function BranchIndexPage() {
  const router = useRouter();
  const { preferences, sessionLoaded } = usePreferences();

  useEffect(() => {
    if (!sessionLoaded) return;
    router.replace(
      `/branch/${encodeURIComponent(preferences.academicBranch)}/semester/${preferences.academicSemester}`
    );
  }, [router, preferences.academicBranch, preferences.academicSemester, sessionLoaded]);

  return (
    <div className="min-h-[60vh] flex items-center justify-center px-4">
      <p className="study-meta text-sm">Opening your subjects…</p>
    </div>
  );
}
