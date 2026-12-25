'use client';

import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { MotionConfig } from 'framer-motion';
import { ThemeProvider } from '@/components/layout/ThemeProvider';
import type { PinnedSubject, SavedResourceItem, UserPreferences, Branch } from '@/types';
import { DEFAULT_ACADEMIC_SEM } from '@/lib/subjects';

export interface ActiveStudyContext {
  branch?: string;
  semester?: number;
  subjectId?: string;
  subjectLabel?: string;
  tab?: string;
  fileName?: string;
  pageUrl?: string;
}

interface StudyCtxValue {
  studyContext: ActiveStudyContext;
  setStudyContext: (ctx: ActiveStudyContext) => void;
  clearStudyContext: () => void;
  openReportModal: (override?: Partial<ActiveStudyContext> & { defaultIssueType?: string; defaultDescription?: string }) => void;
  reportRequest: (Partial<ActiveStudyContext> & { defaultIssueType?: string; defaultDescription?: string; nonce: number }) | null;
  clearReportRequest: () => void;
  openSearch: () => void;
}

const StudyContext = createContext<StudyCtxValue | null>(null);

interface SessionInfo {
  userId?: string;
  rollNumber: string;
  name: string;
  branch: Branch;
  academicBranch: Branch;
  academicSemester: number;
  isAdmin: boolean;
  isSuperAdmin: boolean;
}

interface PrefsCtxValue {
  session: SessionInfo | null;
  sessionLoaded: boolean;
  preferences: UserPreferences;
  prefsLoaded: boolean;
  refreshSession: () => Promise<void>;
  updateAcademicTerm: (branch: Branch, semester: number) => Promise<void>;
  updateElectives: (patch: { selectedPE?: string; selectedOE?: string }) => Promise<void>;
  togglePin: (subject: PinnedSubject) => Promise<boolean>;
  isPinned: (id: string, branch: string, semester: number) => boolean;
  toggleSaved: (item: Omit<SavedResourceItem, 'savedAt'>) => Promise<boolean>;
  isSaved: (key: string) => boolean;
  recordRecent: (item: Omit<SavedResourceItem, 'savedAt'>) => Promise<void>;
  clearRecent: () => Promise<void>;
  updateCreditPreference: (showNameInCredits: boolean) => Promise<void>;
}

const DEFAULT_PREFS: UserPreferences = {
  academicBranch: 'CSE-AIML',
  academicSemester: DEFAULT_ACADEMIC_SEM,
  selectedPE: '',
  selectedOE: '',
  pinnedSubjects: [],
  savedResources: [],
  recentResources: [],
  showNameInCredits: true,
};

const PrefsContext = createContext<PrefsCtxValue | null>(null);

export function AppProviders({ children }: { children: React.ReactNode }) {
  const [studyContext, setStudyContextState] = useState<ActiveStudyContext>({});
  const [reportRequest, setReportRequest] = useState<(Partial<ActiveStudyContext> & { defaultIssueType?: string; defaultDescription?: string; nonce: number }) | null>(null);

  const [session, setSession] = useState<SessionInfo | null>(null);
  const [sessionLoaded, setSessionLoaded] = useState(false);
  const [preferences, setPreferences] = useState<UserPreferences>(DEFAULT_PREFS);
  const [prefsLoaded, setPrefsLoaded] = useState(false);

  const refreshSession = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/me');
      if (res.ok) {
        const data = await res.json();
        setSession(data);
        setPreferences((prev) => ({
          ...prev,
          academicBranch: data.academicBranch || data.branch || prev.academicBranch,
          academicSemester: data.academicSemester || prev.academicSemester,
        }));
      } else {
        setSession(null);
      }
    } catch {
      setSession(null);
    } finally {
      setSessionLoaded(true);
    }
  }, []);

  const refreshPreferences = useCallback(async () => {
    try {
      const res = await fetch('/api/preferences');
      if (res.ok) {
        const data = await res.json();
        if (data?.preferences) setPreferences(data.preferences);
      }
    } catch {
      // ignore
    } finally {
      setPrefsLoaded(true);
    }
  }, []);

  useEffect(() => {
    refreshSession();
  }, [refreshSession]);

  useEffect(() => {
    if (session?.rollNumber) {
      refreshPreferences();
    } else if (sessionLoaded) {
      setPrefsLoaded(true);
    }
  }, [session?.rollNumber, sessionLoaded, refreshPreferences]);

  const patchPreferences = useCallback(async (payload: Record<string, unknown>) => {
    if (!session) return null;
    try {
      const res = await fetch('/api/preferences', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.preferences) {
          setPreferences(data.preferences);
          return data.preferences as UserPreferences;
        }
      }
    } catch (err) {
      console.error('[Preferences PATCH]', err);
    }
    return null;
  }, [session]);

  const updateAcademicTerm = useCallback(async (branch: Branch, semester: number) => {
    setPreferences((prev) => ({ ...prev, academicBranch: branch, academicSemester: semester }));
    setSession((prev) => (prev ? { ...prev, academicBranch: branch, academicSemester: semester, branch } : prev));
    await patchPreferences({ academicBranch: branch, academicSemester: semester });
  }, [patchPreferences]);

  const updateElectives = useCallback(async (patch: { selectedPE?: string; selectedOE?: string }) => {
    setPreferences((prev) => ({ ...prev, ...patch }));
    await patchPreferences(patch);
  }, [patchPreferences]);

  const isPinned = useCallback(
    (id: string, branch: string, semester: number) =>
      preferences.pinnedSubjects.some(
        (p) => p.id === id && p.branch === branch && Number(p.semester) === Number(semester)
      ),
    [preferences.pinnedSubjects]
  );

  const togglePin = useCallback(
    async (subject: PinnedSubject) => {
      const currently = isPinned(subject.id, subject.branch, subject.semester);
      // Optimistic update
      setPreferences((prev) => ({
        ...prev,
        pinnedSubjects: currently
          ? prev.pinnedSubjects.filter(
              (p) => !(p.id === subject.id && p.branch === subject.branch && Number(p.semester) === Number(subject.semester))
            )
          : [subject, ...prev.pinnedSubjects].slice(0, 20),
      }));
      await patchPreferences({ togglePin: subject });
      return !currently;
    },
    [isPinned, patchPreferences]
  );

  const isSaved = useCallback(
    (key: string) => preferences.savedResources.some((r) => r.key === key),
    [preferences.savedResources]
  );

  const toggleSaved = useCallback(
    async (item: Omit<SavedResourceItem, 'savedAt'>) => {
      const currently = isSaved(item.key);
      const entry: SavedResourceItem = { ...item, savedAt: new Date().toISOString() };
      setPreferences((prev) => ({
        ...prev,
        savedResources: currently
          ? prev.savedResources.filter((r) => r.key !== item.key)
          : [entry, ...prev.savedResources].slice(0, 60),
      }));
      await patchPreferences({ toggleSaved: item });
      return !currently;
    },
    [isSaved, patchPreferences]
  );

  const recordRecent = useCallback(
    async (item: Omit<SavedResourceItem, 'savedAt'>) => {
      const entry: SavedResourceItem = { ...item, savedAt: new Date().toISOString() };
      setPreferences((prev) => ({
        ...prev,
        recentResources: [entry, ...prev.recentResources.filter((r) => r.key !== item.key)].slice(0, 20),
      }));
      await patchPreferences({ recordRecent: item });
    },
    [patchPreferences]
  );

  const clearRecent = useCallback(async () => {
    setPreferences((prev) => ({ ...prev, recentResources: [] }));
    await patchPreferences({ clearRecent: true });
  }, [patchPreferences]);

  const updateCreditPreference = useCallback(
    async (showNameInCredits: boolean) => {
      setPreferences((prev) => ({ ...prev, showNameInCredits }));
      await patchPreferences({ showNameInCredits });
    },
    [patchPreferences]
  );

  const setStudyContext = useCallback((ctx: ActiveStudyContext) => {
    setStudyContextState((prev) => {
      if (
        prev.branch === ctx.branch &&
        prev.semester === ctx.semester &&
        prev.subjectId === ctx.subjectId &&
        prev.subjectLabel === ctx.subjectLabel &&
        prev.tab === ctx.tab &&
        prev.fileName === ctx.fileName &&
        prev.pageUrl === ctx.pageUrl
      ) {
        return prev;
      }
      return ctx;
    });
  }, []);

  const clearStudyContext = useCallback(() => {
    setStudyContextState({});
  }, []);

  const openReportModal = useCallback(
    (override?: Partial<ActiveStudyContext> & { defaultIssueType?: string; defaultDescription?: string }) => {
      setReportRequest({ ...override, nonce: Date.now() });
    },
    []
  );

  const clearReportRequest = useCallback(() => {
    setReportRequest(null);
  }, []);

  const openSearch = useCallback(() => {
    window.dispatchEvent(new Event('open-command-palette'));
  }, []);

  return (
    <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false}>
      <MotionConfig reducedMotion="user">
        <PrefsContext.Provider
          value={{
            session,
            sessionLoaded,
            preferences,
            prefsLoaded,
            refreshSession,
            updateAcademicTerm,
            updateElectives,
            togglePin,
            isPinned,
            toggleSaved,
            isSaved,
            recordRecent,
            clearRecent,
            updateCreditPreference,
          }}
        >
          <StudyContext.Provider
            value={{
              studyContext,
              setStudyContext,
              clearStudyContext,
              openReportModal,
              reportRequest,
              clearReportRequest,
              openSearch,
            }}
          >
            {children}
          </StudyContext.Provider>
        </PrefsContext.Provider>
      </MotionConfig>
    </ThemeProvider>
  );
}

export function useStudyContext() {
  const ctx = useContext(StudyContext);
  if (!ctx) {
    return {
      studyContext: {},
      setStudyContext: () => {},
      clearStudyContext: () => {},
      openReportModal: () => {},
      reportRequest: null,
      clearReportRequest: () => {},
      openSearch: () => window.dispatchEvent(new Event('open-command-palette')),
    };
  }
  return ctx;
}

export function usePreferences() {
  const ctx = useContext(PrefsContext);
  if (!ctx) {
    throw new Error('usePreferences must be used inside AppProviders');
  }
  return ctx;
}
