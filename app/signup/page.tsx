'use client';

import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  BookOpen, Eye, EyeOff, Loader2, AlertCircle, CheckCircle2, Info,
} from 'lucide-react';
import { evaluateRollEligibility, SUPPORTED_COHORTS_SUMMARY } from '@/lib/branch';
import { sanitizeRedirect } from '@/lib/safeRedirect';
import { usePreferences } from '@/components/providers/AppProviders';

function SignupFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { refreshSession } = usePreferences();
  const nextPath = sanitizeRedirect(searchParams.get('next'), '/dashboard');

  const [form, setForm] = useState({ rollNumber: '', name: '', password: '', confirm: '' });
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [errorReason, setErrorReason] = useState<'format' | 'unsupported_cohort' | null>(null);

  const rollCheck = form.rollNumber.trim().length >= 8
    ? evaluateRollEligibility(form.rollNumber)
    : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setErrorReason(null);

    const check = evaluateRollEligibility(form.rollNumber);
    if (!check.supported) {
      setError(check.message ?? 'This roll number is not eligible for self-signup yet.');
      setErrorReason(check.reason ?? null);
      return;
    }
    if (!form.name.trim()) {
      setError('Please enter your full name.');
      return;
    }
    if (form.password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (form.password !== form.confirm) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rollNumber: check.normalized,
          name: form.name.trim(),
          password: form.password,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? 'Could not create account.');
        if (data.reason) setErrorReason(data.reason);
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

  const passwordsMatch = Boolean(form.confirm) && form.password === form.confirm;

  return (
    <div className="flex-1 flex items-center justify-center px-4 py-8 sm:py-12">
      <div className="w-full max-w-md study-surface p-6 sm:p-8 shadow-quiet">
        <div className="flex flex-col items-center text-center mb-5">
          <div className="w-11 h-11 rounded-xl bg-accent text-on-accent flex items-center justify-center mb-3">
            <BookOpen className="w-5 h-5" aria-hidden="true" />
          </div>
          <h1 className="study-title">Create account</h1>
          <p className="study-meta text-sm mt-1">Join VJIT Study Portal</p>
        </div>

        {/* Cohort Eligibility Info BEFORE the form (Finding #22) */}
        <div className="mb-5 p-3.5 rounded-study bg-background border border-border flex items-start gap-2.5 study-meta">
          <Info className="w-4 h-4 text-accent flex-shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <p className="font-medium text-primary">Who can sign up right now?</p>
            <p className="mt-0.5">{SUPPORTED_COHORTS_SUMMARY}</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="signup-roll" className="block text-sm font-medium text-primary mb-1.5">
              College roll number
            </label>
            <input
              id="signup-roll"
              name="rollNumber"
              type="text"
              placeholder="e.g. 24911A66J6"
              value={form.rollNumber}
              onChange={(e) => {
                setForm((f) => ({ ...f, rollNumber: e.target.value }));
                setError('');
                setErrorReason(null);
              }}
              required
              autoComplete="username"
              autoCapitalize="characters"
              spellCheck={false}
              aria-invalid={Boolean(rollCheck && !rollCheck.supported) || errorReason === 'format' || errorReason === 'unsupported_cohort'}
              aria-describedby="signup-roll-hint"
              className="study-input font-mono uppercase placeholder:normal-case"
            />
            <p id="signup-roll-hint" className="study-meta mt-1">
              {rollCheck?.supported
                ? `Eligible: ${rollCheck.branch} (${rollCheck.cohort})`
                : rollCheck?.reason === 'unsupported_cohort'
                  ? 'Valid format, but this batch is not yet enabled for self-signup.'
                  : '10-character VJIT roll number.'}
            </p>
          </div>

          <div>
            <label htmlFor="signup-name" className="block text-sm font-medium text-primary mb-1.5">
              Full name
            </label>
            <input
              id="signup-name"
              name="name"
              type="text"
              placeholder="Your display name"
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              required
              autoComplete="name"
              className="study-input"
            />
            <p className="study-meta mt-1">
              Shown in Community and contributor credits instead of your roll number.
            </p>
          </div>

          <div>
            <label htmlFor="signup-password" className="block text-sm font-medium text-primary mb-1.5">
              Password
            </label>
            <div className="relative">
              <input
                id="signup-password"
                name="password"
                type={showPw ? 'text' : 'password'}
                placeholder="At least 6 characters"
                value={form.password}
                onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                required
                minLength={6}
                autoComplete="new-password"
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

          <div>
            <label htmlFor="signup-confirm" className="block text-sm font-medium text-primary mb-1.5">
              Confirm password
            </label>
            <div className="relative">
              <input
                id="signup-confirm"
                name="confirmPassword"
                type={showPw ? 'text' : 'password'}
                placeholder="Repeat your password"
                value={form.confirm}
                onChange={(e) => setForm((f) => ({ ...f, confirm: e.target.value }))}
                required
                autoComplete="new-password"
                aria-invalid={Boolean(form.confirm && !passwordsMatch)}
                className="study-input pr-11"
              />
              {form.confirm && (
                <span className="absolute right-3 top-1/2 -translate-y-1/2" aria-hidden="true">
                  {passwordsMatch ? (
                    <CheckCircle2 className="w-4 h-4 text-success" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-danger" />
                  )}
                </span>
              )}
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="p-3.5 rounded-study bg-danger/10 border border-danger/30 text-danger text-sm space-y-1.5"
            >
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" aria-hidden="true" />
                <span>{error}</span>
              </div>
              {errorReason === 'unsupported_cohort' && (
                <p className="study-meta text-primary pl-6">
                  To request access for your batch or branch, contact the VJIT Study Portal admin team with your batch and department name.
                </p>
              )}
            </div>
          )}

          <button type="submit" disabled={loading} className="study-action w-full mt-2">
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>Creating account...</span>
              </>
            ) : (
              'Create account'
            )}
          </button>
        </form>

        <p className="text-center text-sm text-secondary mt-6">
          Already have an account?{' '}
          <Link
            href={nextPath !== '/dashboard' ? `/login?next=${encodeURIComponent(nextPath)}` : '/login'}
            className="text-accent font-medium hover:underline"
          >
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}

export default function SignupPage() {
  return (
    <Suspense
      fallback={
        <div className="flex-1 flex items-center justify-center px-4 py-12">
          <div className="w-full max-w-md h-96 skeleton rounded-study" />
        </div>
      }
    >
      <SignupFormContent />
    </Suspense>
  );
}
