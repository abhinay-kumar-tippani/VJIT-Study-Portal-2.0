'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  BookOpen, Eye, EyeOff, Loader2, AlertCircle,
  MessageCircle, X, KeyRound, ExternalLink,
} from 'lucide-react';
import { sanitizeRedirect } from '@/lib/safeRedirect';
import { useFocusTrap } from '@/lib/hooks/useFocusTrap';
import { usePreferences } from '@/components/providers/AppProviders';

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { refreshSession } = usePreferences();
  const nextPath = sanitizeRedirect(searchParams.get('next'), '/dashboard');

  const [form, setForm] = useState({ rollNumber: '', password: '' });
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showHelpModal, setShowHelpModal] = useState(false);

  const modalRef = useRef<HTMLDivElement>(null);
  useFocusTrap(modalRef, showHelpModal);

  useEffect(() => {
    if (!showHelpModal) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowHelpModal(false);
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [showHelpModal]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rollNumber: form.rollNumber.trim().toUpperCase(),
          password: form.password,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? 'Sign in failed. Please check your roll number and password.');
        return;
      }
      await refreshSession();
      router.push(nextPath);
      router.refresh();
    } catch {
      setError('Network error — please check your connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  const adminWhatsApp = process.env.NEXT_PUBLIC_ADMIN_WHATSAPP || '';
  const hasWhatsApp = Boolean(adminWhatsApp && !adminWhatsApp.includes('X'));
  const prefilledMsg = encodeURIComponent(
    `Hi, I need password help for my VJIT Study Portal account.\n\nRoll Number: ${form.rollNumber.trim().toUpperCase() || '[Your Roll Number]'}\n\nPlease help me reset my password without removing my saved materials or contributions.`
  );
  const whatsappUrl = hasWhatsApp
    ? `https://wa.me/${adminWhatsApp}?text=${prefilledMsg}`
    : '';

  return (
    <div className="flex-1 flex items-center justify-center px-4 py-8 sm:py-12">
      <div className="w-full max-w-md study-surface p-6 sm:p-8 shadow-quiet">
        <div className="flex flex-col items-center text-center mb-6">
          <div className="w-11 h-11 rounded-xl bg-accent text-on-accent flex items-center justify-center mb-3">
            <BookOpen className="w-5 h-5" aria-hidden="true" />
          </div>
          <h1 className="study-title">Sign in</h1>
          <p className="study-meta text-sm mt-1">
            {nextPath !== '/dashboard'
              ? 'Sign in to continue to the study material link.'
              : 'Access your VJIT Study Portal account.'}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4" noValidate={false}>
          <div>
            <label htmlFor="login-roll" className="block text-sm font-medium text-primary mb-1.5">
              Roll number
            </label>
            <input
              id="login-roll"
              name="rollNumber"
              type="text"
              placeholder="e.g. 24911A66J6"
              value={form.rollNumber}
              onChange={(e) => setForm((f) => ({ ...f, rollNumber: e.target.value }))}
              required
              autoComplete="username"
              autoCapitalize="characters"
              spellCheck={false}
              aria-invalid={Boolean(error)}
              aria-describedby={error ? 'login-error' : undefined}
              className="study-input font-mono uppercase placeholder:normal-case"
            />
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label htmlFor="login-password" className="block text-sm font-medium text-primary">
                Password
              </label>
              <button
                type="button"
                onClick={() => setShowHelpModal(true)}
                className="text-[13px] font-medium text-accent hover:underline cursor-pointer min-h-[32px]"
              >
                Forgot password?
              </button>
            </div>
            <div className="relative">
              <input
                id="login-password"
                name="password"
                type={showPw ? 'text' : 'password'}
                placeholder="Enter your password"
                value={form.password}
                onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                required
                autoComplete="current-password"
                aria-invalid={Boolean(error)}
                aria-describedby={error ? 'login-error' : undefined}
                className="study-input pr-12"
              />
              <button
                type="button"
                onClick={() => setShowPw((v) => !v)}
                aria-label={showPw ? 'Hide password' : 'Show password'}
                aria-pressed={showPw}
                className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-study text-secondary hover:text-primary cursor-pointer"
              >
                {showPw ? <EyeOff className="w-4 h-4" aria-hidden="true" /> : <Eye className="w-4 h-4" aria-hidden="true" />}
              </button>
            </div>
          </div>

          {error && (
            <div
              id="login-error"
              role="alert"
              className="flex items-start gap-2 px-3.5 py-2.5 rounded-study bg-danger/10 border border-danger/30 text-danger text-sm"
            >
              <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <button type="submit" disabled={loading} className="study-action w-full mt-2">
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>Signing in...</span>
              </>
            ) : (
              'Sign in'
            )}
          </button>
        </form>

        <p className="text-center text-sm text-secondary mt-6">
          New here?{' '}
          <Link
            href={nextPath !== '/dashboard' ? `/signup?next=${encodeURIComponent(nextPath)}` : '/signup'}
            className="text-accent font-medium hover:underline"
          >
            Create an account
          </Link>
        </p>
      </div>

      {/* Password Help Dialog (clear non-destructive language) */}
      {showHelpModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-primary/45"
          onClick={() => setShowHelpModal(false)}
        >
          <div
            ref={modalRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="pw-help-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-surface rounded-study p-6 border border-border shadow-elevated space-y-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-accent/10 border border-accent/25 text-accent flex items-center justify-center flex-shrink-0">
                  <KeyRound className="w-4 h-4" aria-hidden="true" />
                </div>
                <div>
                  <h2 id="pw-help-title" className="text-base font-semibold text-primary">
                    Contact support for password help
                  </h2>
                  <p className="study-meta">Your account stays intact</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowHelpModal(false)}
                className="min-w-[44px] min-h-[44px] -mt-2 -mr-2 flex items-center justify-center rounded-study text-secondary hover:text-primary hover:bg-surface-hover"
                aria-label="Close password help dialog"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <p className="text-sm text-secondary leading-relaxed">
              Self-service email reset is not enabled yet. Contact a portal admin to update your password directly—your saved bookmarks, pinned subjects, and contributions are not deleted.
            </p>

            <div className="space-y-2">
              {hasWhatsApp ? (
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="study-action w-full"
                >
                  <MessageCircle className="w-4 h-4" aria-hidden="true" />
                  <span>Open WhatsApp support</span>
                  <ExternalLink className="w-4 h-4" aria-hidden="true" />
                </a>
              ) : (
                <p className="p-3 rounded-study bg-background border border-border study-meta">
                  Reach out to your class coordinator or portal admin with your roll number to request a password reset.
                </p>
              )}

              <button
                type="button"
                onClick={() => setShowHelpModal(false)}
                className="study-action-secondary w-full"
              >
                Back to sign in
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex-1 flex items-center justify-center px-4 py-12">
          <div className="w-full max-w-md h-80 skeleton rounded-study" />
        </div>
      }
    >
      <LoginFormContent />
    </Suspense>
  );
}
