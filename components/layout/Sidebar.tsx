'use client';

import { useEffect, useState, useRef } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard, BookOpen, Library, Bookmark, Bot,
  ShieldCheck, LogOut, User, AlertCircle, Upload, Loader2,
  CheckCircle2, Image as ImageIcon, X, MessageCircle,
} from 'lucide-react';
import { ThemeToggle } from './ThemeToggle';
import { NotificationBell } from './NotificationBell';
import { CommandPaletteTrigger } from '@/components/ui/CommandPalette';
import { useFocusTrap } from '@/lib/hooks/useFocusTrap';
import { usePreferences, useStudyContext } from '@/components/providers/AppProviders';
import { getSemesterMeta } from '@/lib/subjects';

const PUBLIC_PATHS = ['/', '/login', '/signup'];

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { session, sessionLoaded, preferences, refreshSession } = usePreferences();
  const { studyContext, reportRequest, clearReportRequest } = useStudyContext();

  const [isOpenMobile, setIsOpenMobile] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  // Report Issue Modal state
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [issueType, setIssueType] = useState('');
  const [formBranch, setFormBranch] = useState('');
  const [formSemester, setFormSemester] = useState('');
  const [formSubject, setFormSubject] = useState('');
  const [formTab, setFormTab] = useState('');
  const [formFileName, setFormFileName] = useState('');
  const [formPageUrl, setFormPageUrl] = useState('');
  const [description, setDescription] = useState('');
  const [screenshot, setScreenshot] = useState('');
  const [screenshotName, setScreenshotName] = useState('');
  const [screenshotSize, setScreenshotSize] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [reportError, setReportError] = useState('');
  const [reportSuccess, setReportSuccess] = useState(false);

  const reportModalRef = useRef<HTMLDivElement>(null);
  const drawerRef = useRef<HTMLElement>(null);

  useFocusTrap(reportModalRef, isReportModalOpen);

  useEffect(() => {
    if (!session) return;
    const fetchUnreadCount = async () => {
      try {
        const res = await fetch('/api/messages/unread-count');
        if (res.ok) {
          const data = await res.json();
          setUnreadCount(data.count || 0);
        }
      } catch {
        // silent
      }
    };
    fetchUnreadCount();
    const interval = setInterval(fetchUnreadCount, 12000);
    return () => clearInterval(interval);
  }, [session, pathname]);

  const displayUnread = pathname === '/community' ? 0 : unreadCount;

  useEffect(() => {
    const handleToggle = () => setIsOpenMobile((open) => !open);
    window.addEventListener('toggle-sidebar', handleToggle);
    return () => window.removeEventListener('toggle-sidebar', handleToggle);
  }, []);

  useEffect(() => {
    setIsOpenMobile(false);
  }, [pathname]);

  const openReportWithContext = (override?: {
    branch?: string;
    semester?: number;
    subjectId?: string;
    subjectLabel?: string;
    tab?: string;
    fileName?: string;
    pageUrl?: string;
    defaultIssueType?: string;
    defaultDescription?: string;
  }) => {
    const branch = override?.branch || studyContext.branch || preferences.academicBranch || session?.branch || 'CSE-AIML';
    const semNum = override?.semester || studyContext.semester || preferences.academicSemester;
    const subject = override?.subjectLabel || override?.subjectId || studyContext.subjectLabel || studyContext.subjectId || '';
    const tab = override?.tab || studyContext.tab || '';
    const fileName = override?.fileName || studyContext.fileName || '';
    const pageUrl = override?.pageUrl || (typeof window !== 'undefined' ? window.location.href : '');

    setFormBranch(branch);
    setFormSemester(semNum ? String(semNum) : '');
    setFormSubject(subject);
    setFormTab(tab);
    setFormFileName(fileName);
    setFormPageUrl(pageUrl);
    if (override?.defaultIssueType) setIssueType(override.defaultIssueType);
    if (override?.defaultDescription) setDescription(override.defaultDescription);
    setReportError('');
    setReportSuccess(false);
    setIsReportModalOpen(true);
    setIsOpenMobile(false);
  };

  // Triggered externally from Subject page / Empty states / Footer CTAs
  useEffect(() => {
    if (reportRequest) {
      openReportWithContext(reportRequest);
      clearReportRequest();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reportRequest]);

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isReportModalOpen) setIsReportModalOpen(false);
        else if (isOpenMobile) setIsOpenMobile(false);
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isReportModalOpen, isOpenMobile]);

  const handleLogout = async () => {
    try {
      // Clear transient per-device UI markers (keep namespaced JARVIS histories optional/clearable inside /ai)
      localStorage.removeItem('seen_approved_resources');
      localStorage.removeItem('vjit_ai_sessions');
      await fetch('/api/auth/logout', { method: 'POST' });
      await refreshSession();
    } finally {
      router.push('/login');
      router.refresh();
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setReportError('Please upload an image file (PNG, JPG, or WebP).');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setReportError('Image size must be under 5 MB.');
      return;
    }
    setReportError('');
    setScreenshotName(file.name);
    setScreenshotSize(file.size);
    const reader = new FileReader();
    reader.onloadend = () => setScreenshot(reader.result as string);
    reader.readAsDataURL(file);
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!issueType || !description.trim()) {
      setReportError('Please select an issue type and add a short description.');
      return;
    }
    setSubmitting(true);
    setReportError('');
    setReportSuccess(false);

    try {
      const res = await fetch('/api/issues', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          issueType,
          subject: formSubject,
          description: description.trim(),
          screenshotUrl: screenshot,
          branch: formBranch,
          semester: formSemester || String(preferences.academicSemester),
          pageUrl: formPageUrl,
          activeTab: formTab,
          fileName: formFileName,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setReportSuccess(true);
        setIssueType('');
        setDescription('');
        setScreenshot('');
        setScreenshotName('');
        setScreenshotSize(0);
        setTimeout(() => {
          setIsReportModalOpen(false);
          setReportSuccess(false);
        }, 1600);
      } else {
        setReportError(data.error || 'Could not submit report. Please try again.');
      }
    } catch {
      setReportError('Network error — check your connection and try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (PUBLIC_PATHS.includes(pathname)) return null;

  const homeBranch = preferences.academicBranch || session?.branch || 'CSE-AIML';
  const homeSem = preferences.academicSemester;
  const homeSemMeta = getSemesterMeta(homeSem);

  const aiParams = new URLSearchParams();
  if (studyContext.branch) aiParams.set('branch', studyContext.branch);
  if (studyContext.semester) aiParams.set('semester', String(studyContext.semester));
  if (studyContext.subjectId) aiParams.set('subject', studyContext.subjectId);
  if (studyContext.fileName) aiParams.set('file', studyContext.fileName);
  const aiHref = aiParams.toString() ? `/ai?${aiParams.toString()}` : '/ai';

  const navItems = [
    { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, active: pathname === '/dashboard' },
    {
      href: `/branch/${encodeURIComponent(homeBranch)}/semester/${homeSem}`,
      label: 'My subjects',
      icon: BookOpen,
      active: pathname.startsWith(`/branch/${homeBranch}/semester/${homeSem}`),
    },
    {
      href: '/library',
      label: 'Study library',
      icon: Library,
      active:
        pathname.startsWith('/library') ||
        (pathname.startsWith('/branch') && !pathname.startsWith(`/branch/${homeBranch}/semester/${homeSem}`)) ||
        pathname.startsWith('/subject'),
    },
    { href: '/saved', label: 'Saved', icon: Bookmark, active: pathname.startsWith('/saved') },
    { href: '/contribute', label: 'Contribute', icon: Upload, active: pathname.startsWith('/contribute') },
    { href: '/community', label: 'Community', icon: MessageCircle, active: pathname.startsWith('/community') },
    { href: aiHref, label: 'Ask JARVIS', icon: Bot, active: pathname.startsWith('/ai') },
  ];

  const reportSemLabel = formSemester ? getSemesterMeta(Number(formSemester)).fullLabel : homeSemMeta.fullLabel;

  return (
    <>
      {isOpenMobile && (
        <div
          onClick={() => setIsOpenMobile(false)}
          className="fixed inset-0 bg-primary/40 z-40 md:hidden"
          aria-hidden="true"
        />
      )}

      <aside
        ref={drawerRef}
        aria-label="Sidebar navigation"
        className={`fixed left-0 top-0 w-64 bg-surface border-r border-border flex flex-col z-50 transition-transform duration-200 ease-out h-[100dvh] ${
          isOpenMobile ? 'translate-x-0 shadow-elevated' : '-translate-x-full md:translate-x-0'
        }`}
      >
        {/* Brand Header */}
        <div className="px-4 py-4 border-b border-border flex items-center justify-between gap-2">
          <Link href="/dashboard" className="flex items-center gap-2.5 min-w-0 min-h-[44px] rounded-study">
            <div className="w-8 h-8 rounded-lg bg-accent text-on-accent flex items-center justify-center flex-shrink-0">
              <BookOpen className="w-4 h-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="font-semibold text-[15px] text-primary leading-tight truncate">
                VJIT Study Portal
              </p>
              <p className="text-[12px] text-secondary truncate">
                {session ? `${homeBranch} · ${homeSemMeta.code}` : 'Notes & past papers'}
              </p>
            </div>
          </Link>

          <div className="flex items-center gap-1 flex-shrink-0">
            <div className="hidden md:block">
              <NotificationBell />
            </div>
            <button
              type="button"
              onClick={() => setIsOpenMobile(false)}
              className="md:hidden min-w-[44px] min-h-[44px] flex items-center justify-center rounded-study text-secondary hover:text-primary hover:bg-surface-hover"
              aria-label="Close menu"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Navigation */}
        <nav className="flex-1 px-3 py-3 space-y-1 overflow-y-auto" aria-label="Main">
          <div className="pb-2">
            <CommandPaletteTrigger />
          </div>

          {navItems.map((item) => (
            <Link
              key={item.label}
              href={item.href}
              aria-current={item.active ? 'page' : undefined}
              className={`flex items-center gap-3 px-3 min-h-[44px] rounded-study text-sm font-medium transition-colors border ${
                item.active
                  ? 'bg-surface-hover text-accent border-border font-semibold'
                  : 'text-secondary hover:text-primary hover:bg-surface-hover border-transparent'
              }`}
            >
              <item.icon className="w-4 h-4 flex-shrink-0" aria-hidden="true" />
              <span className="truncate">{item.label}</span>
              {item.label === 'Community' && displayUnread > 0 && (
                <span className="ml-auto bg-[#B91C1C] text-white text-[11px] font-semibold px-1.5 py-0.5 rounded-full min-w-[20px] text-center tabular-nums">
                  {displayUnread > 99 ? '99+' : displayUnread}
                </span>
              )}
            </Link>
          ))}

          <button
            type="button"
            onClick={() => openReportWithContext()}
            className="w-full flex items-center gap-3 px-3 min-h-[44px] rounded-study text-sm font-medium text-secondary hover:text-primary hover:bg-surface-hover border border-transparent transition-colors cursor-pointer text-left"
          >
            <AlertCircle className="w-4 h-4 flex-shrink-0" aria-hidden="true" />
            <span>Report an issue</span>
          </button>

          {session?.isAdmin && (
            <Link
              href="/admin"
              aria-current={pathname.startsWith('/admin') ? 'page' : undefined}
              className={`flex items-center gap-3 px-3 min-h-[44px] rounded-study text-sm font-medium transition-colors border ${
                pathname.startsWith('/admin')
                  ? 'bg-surface-hover text-accent border-border font-semibold'
                  : 'text-secondary hover:text-primary hover:bg-surface-hover border-transparent'
              }`}
            >
              <ShieldCheck className="w-4 h-4 flex-shrink-0" aria-hidden="true" />
              <span>Admin panel</span>
            </Link>
          )}
        </nav>

        {/* Bottom Controls */}
        <div className="px-3 pb-4 pt-3 border-t border-border space-y-2">
          <ThemeToggle />

          {session && (
            <div className="px-3 py-2.5 rounded-study bg-background border border-border">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-full bg-surface-hover border border-border flex items-center justify-center flex-shrink-0 text-accent">
                  <User className="w-4 h-4" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-primary truncate">{session.name}</p>
                  <p className="text-[12px] text-secondary truncate">
                    {homeBranch} · {homeSemMeta.code}
                  </p>
                  {(session.isSuperAdmin || session.isAdmin) && (
                    <span className="inline-block mt-1 px-1.5 py-0.5 rounded bg-surface-hover border border-border text-[11px] font-medium text-accent leading-none">
                      {session.isSuperAdmin ? 'Super Admin' : 'Admin'}
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}

          {!sessionLoaded ? (
            <div className="skeleton h-[44px] w-full rounded-study" aria-hidden="true" />
          ) : session ? (
            <button
              type="button"
              onClick={handleLogout}
              className="study-action-secondary w-full"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
              <span>Sign out</span>
            </button>
          ) : (
            <Link href="/login" className="study-action w-full">
              Sign in
            </Link>
          )}
        </div>
      </aside>

      {/* Report Issue Modal */}
      {isReportModalOpen && (
        <div
          className="fixed inset-0 bg-primary/45 z-[60] flex items-center justify-center p-4"
          onClick={() => setIsReportModalOpen(false)}
        >
          <div
            ref={reportModalRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="report-modal-title"
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-lg max-h-[90dvh] rounded-study bg-surface border border-border shadow-elevated p-5 sm:p-6 overflow-y-auto"
          >
            <div className="flex items-start justify-between gap-3 mb-4">
              <div>
                <h2 id="report-modal-title" className="text-lg font-semibold text-primary">
                  Report an issue or request material
                </h2>
                <p className="study-meta mt-0.5">
                  Send context straight from this page so the team routes it accurately.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsReportModalOpen(false)}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-study text-secondary hover:text-primary hover:bg-surface-hover flex-shrink-0"
                aria-label="Close report dialog"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            {/* Verified Destination Preview */}
            <div className="mb-4 p-3 rounded-study bg-background border border-border study-meta space-y-0.5">
              <p className="font-medium text-primary">Report destination</p>
              <p>
                {formBranch} · {reportSemLabel}
                {formSubject ? ` · ${formSubject}` : ''}
                {formTab ? ` · ${formTab}` : ''}
              </p>
              {formFileName && <p className="truncate">File: {formFileName}</p>}
            </div>

            <form onSubmit={handleReportSubmit} className="space-y-4">
              <div>
                <label htmlFor="report-issue-type" className="block text-sm font-medium text-primary mb-1.5">
                  Issue type
                </label>
                <select
                  id="report-issue-type"
                  required
                  value={issueType}
                  onChange={(e) => setIssueType(e.target.value)}
                  className="study-select w-full"
                >
                  <option value="">Select an issue type</option>
                  <option value="Missing Study Material">Missing study material</option>
                  <option value="Broken PDF/File">Broken PDF or file</option>
                  <option value="Wrong Subject/Semester">Wrong subject or semester</option>
                  <option value="YouTube Link Not Working">Video link not working</option>
                  <option value="AI Assistant Not Working">JARVIS issue</option>
                  <option value="Login/Signup Problem">Login or signup problem</option>
                  <option value="Other">Other</option>
                </select>
              </div>

              <div>
                <label htmlFor="report-subject" className="block text-sm font-medium text-primary mb-1.5">
                  Subject (optional)
                </label>
                <input
                  id="report-subject"
                  type="text"
                  placeholder="e.g. Database Management Systems"
                  value={formSubject}
                  onChange={(e) => setFormSubject(e.target.value)}
                  className="study-input"
                />
              </div>

              <div>
                <label htmlFor="report-description" className="block text-sm font-medium text-primary mb-1.5">
                  Description
                </label>
                <textarea
                  id="report-description"
                  required
                  rows={4}
                  placeholder="Describe what is missing or broken..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="study-input resize-y min-h-[104px]"
                />
              </div>

              <div>
                <label htmlFor="report-screenshot" className="block text-sm font-medium text-primary mb-1.5">
                  Screenshot (optional, max 5 MB)
                </label>
                {screenshot ? (
                  <div className="flex items-center gap-3 p-3 rounded-study bg-background border border-border">
                    <div className="w-10 h-10 rounded-lg overflow-hidden border border-border flex-shrink-0">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={screenshot} alt="Selected screenshot preview" className="w-full h-full object-cover" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-primary font-medium truncate">{screenshotName}</p>
                      <p className="study-meta tabular-nums">{(screenshotSize / 1024 / 1024).toFixed(2)} MB</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setScreenshot('');
                        setScreenshotName('');
                        setScreenshotSize(0);
                      }}
                      className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-study text-secondary hover:text-danger hover:bg-surface-hover"
                      aria-label="Remove screenshot"
                    >
                      <X className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                ) : (
                  <>
                    <input
                      id="report-screenshot"
                      type="file"
                      accept="image/*"
                      onChange={handleFileChange}
                      className="sr-only"
                    />
                    <label
                      htmlFor="report-screenshot"
                      className="flex items-center justify-center gap-2 w-full min-h-[56px] rounded-study border border-dashed border-control-border hover:border-accent hover:bg-surface-hover cursor-pointer text-sm font-medium text-secondary hover:text-primary transition-colors"
                    >
                      <ImageIcon className="w-4 h-4" aria-hidden="true" />
                      <span>Upload screenshot (image only)</span>
                    </label>
                  </>
                )}
              </div>

              {reportError && (
                <div role="alert" className="flex items-center gap-2 px-3.5 py-2.5 rounded-study bg-danger/10 border border-danger/30 text-danger text-sm">
                  <AlertCircle className="w-4 h-4 flex-shrink-0" aria-hidden="true" />
                  <span>{reportError}</span>
                </div>
              )}

              {reportSuccess && (
                <div role="status" className="flex items-center gap-2 px-3.5 py-2.5 rounded-study bg-success/10 border border-success/30 text-success text-sm">
                  <CheckCircle2 className="w-4 h-4 flex-shrink-0" aria-hidden="true" />
                  <span>Report submitted. Thank you for helping improve the portal.</span>
                </div>
              )}

              <button type="submit" disabled={submitting} className="study-action w-full">
                {submitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Upload className="w-4 h-4" aria-hidden="true" />
                )}
                <span>{submitting ? 'Submitting...' : 'Submit report'}</span>
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
