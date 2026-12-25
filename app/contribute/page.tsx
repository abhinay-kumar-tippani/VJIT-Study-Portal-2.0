'use client';

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useDropzone, type FileRejection } from 'react-dropzone';
import Link from 'next/link';
import {
  Upload, CloudUpload, CheckCircle2, AlertCircle,
  FileText, FileImage, FileType2, X, Loader2, RefreshCw, Send,
} from 'lucide-react';
import {
  BRANCHES,
  REQUESTABLE_BRANCHES,
  RESOURCE_CATEGORIES,
  getSemesterMeta,
  groupBranchSubjects,
} from '@/lib/subjects';
import { isValidCatalogBranch } from '@/lib/branch';
import { suggestTitleFromFilename } from '@/lib/resourceMeta';
import { usePreferences } from '@/components/providers/AppProviders';
import { toast } from '@/components/ui/toaster';

interface QueuedFile {
  id: string;
  file: File;
  suggestedTitle: string;
  status: 'pending' | 'uploading' | 'submitted' | 'failed';
  errorMessage?: string;
}

const ACCEPTED_MIME = {
  'application/pdf': ['.pdf'],
  'image/*': ['.jpg', '.jpeg', '.png', '.webp'],
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'],
};

const MAX_BYTES = 50 * 1024 * 1024;

function getFileIcon(mime: string) {
  if (mime.includes('pdf')) return FileText;
  if (mime.includes('image')) return FileImage;
  if (mime.includes('word') || mime.includes('document')) return FileType2;
  return FileText;
}

function getFileType(mime: string): 'pdf' | 'image' | 'docx' | 'other' {
  if (mime.includes('pdf')) return 'pdf';
  if (mime.includes('image')) return 'image';
  if (mime.includes('word') || mime.includes('document')) return 'docx';
  return 'other';
}

function formatRejection(rej: FileRejection): string {
  const reasons = rej.errors.map((e) => {
    if (e.code === 'file-too-large') return 'exceeds the 50 MB size limit';
    if (e.code === 'file-invalid-type') return 'unsupported file type (use PDF, JPG, PNG, WebP, or DOCX)';
    return e.message;
  });
  return `${rej.file.name}: ${reasons.join(', ')}`;
}

function ContributeContent() {
  const searchParams = useSearchParams();
  const { session, preferences, prefsLoaded } = usePreferences();

  const paramBranch = searchParams.get('branch');
  const paramSem = searchParams.get('semester');
  const paramSubject = searchParams.get('subject');
  const paramType = searchParams.get('type');

  const [mode, setMode] = useState<'upload' | 'request'>('upload');
  const [initialized, setInitialized] = useState(false);

  const [form, setForm] = useState({
    branch: 'CSE-AIML',
    semester: '5',
    subject: '',
    customSubject: '',
    type: 'notes',
    title: '',
    unit: '',
    examType: 'unknown',
    examMonth: '',
    examYear: '',
    regulation: '',
    creditMode: 'name' as 'name' | 'anonymous',
    youtubeUrl: '',
  });

  // Separate request-form state for non-catalog branches / subjects
  const [reqBranch, setReqBranch] = useState('ECE');
  const [reqBranchCustom, setReqBranchCustom] = useState('');
  const [reqSem, setReqSem] = useState('5');
  const [reqSubject, setReqSubject] = useState('');
  const [reqDetails, setReqDetails] = useState('');
  const [reqSubmitting, setReqSubmitting] = useState(false);
  const [reqStatus, setReqStatus] = useState<'idle' | 'done' | 'error'>('idle');
  const [reqMessage, setReqMessage] = useState('');

  const [files, setFiles] = useState<QueuedFile[]>([]);
  const [rejectedErrors, setRejectedErrors] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [summaryMsg, setSummaryMsg] = useState('');
  const [summaryVariant, setSummaryVariant] = useState<'success' | 'warning' | 'error'>('success');

  // Prefill from URL context first, then saved academic term
  useEffect(() => {
    if (!prefsLoaded || initialized) return;
    const validBranch = isValidCatalogBranch(paramBranch)
      ? paramBranch
      : preferences.academicBranch;
    const validSem =
      paramSem && Number(paramSem) >= 1 && Number(paramSem) <= 8
        ? String(Number(paramSem))
        : String(preferences.academicSemester);
    const validType = RESOURCE_CATEGORIES.some((c) => c.dbType === paramType)
      ? String(paramType)
      : 'notes';

    setForm((f) => ({
      ...f,
      branch: validBranch,
      semester: validSem,
      subject: paramSubject || '',
      type: validType,
      creditMode: preferences.showNameInCredits ? 'name' : 'anonymous',
    }));
    setInitialized(true);
  }, [prefsLoaded, initialized, paramBranch, paramSem, paramSubject, paramType, preferences]);

  const activeSubjects = useMemo(() => {
    const g = groupBranchSubjects(form.branch, Number(form.semester));
    if (!g) return [];
    return [...g.theory, ...g.pe, ...g.oe, ...g.lab];
  }, [form.branch, form.semester]);

  const selectedSubjectMeta = activeSubjects.find((s) => s.id === form.subject);
  const selectedCategoryMeta = RESOURCE_CATEGORIES.find((c) => c.dbType === form.type) ?? RESOURCE_CATEGORIES[0];
  const currentBranchMeta = BRANCHES.find((b) => b.id === form.branch);
  const semMeta = getSemesterMeta(Number(form.semester));

  // Clear subject only when user explicitly changes branch/sem and the subject isn't offered there
  useEffect(() => {
    if (!initialized || !form.subject || form.subject === '__CUSTOM__') return;
    if (activeSubjects.length > 0 && !activeSubjects.some((s) => s.id === form.subject)) {
      setForm((f) => ({ ...f, subject: '' }));
    }
  }, [activeSubjects, form.subject, initialized]);

  const onDrop = useCallback(
    (accepted: File[], rejections: FileRejection[]) => {
      if (rejections.length > 0) {
        setRejectedErrors(rejections.map(formatRejection));
      } else {
        setRejectedErrors([]);
      }

      if (accepted.length > 0) {
        const added: QueuedFile[] = accepted.map((file, i) => ({
          id: `${Date.now()}-${i}-${file.name}`,
          file,
          suggestedTitle: suggestTitleFromFilename(file.name, selectedCategoryMeta.tab),
          status: 'pending',
        }));
        setFiles((prev) => [...prev, ...added]);
        if (!form.title && added[0].suggestedTitle && added.length === 1) {
          setForm((f) => ({ ...f, title: added[0].suggestedTitle }));
        }
      }
    },
    [selectedCategoryMeta.tab, form.title]
  );

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: ACCEPTED_MIME,
    maxSize: MAX_BYTES,
  });

  const removeFile = (id: string) => {
    setFiles((prev) => prev.filter((item) => item.id !== id));
  };

  const uploadQueuedFiles = async (targetIds?: string[]) => {
    const finalSubject = form.subject === '__CUSTOM__' ? form.customSubject.trim() : form.subject;
    if (!finalSubject) {
      setFormError('Please select a subject before uploading.');
      return;
    }

    const toProcess = files.filter((f) =>
      targetIds ? targetIds.includes(f.id) : f.status !== 'submitted'
    );
    if (toProcess.length === 0) {
      setFormError('Add at least one file to submit.');
      return;
    }

    setSubmitting(true);
    setFormError('');
    setSummaryMsg('');

    let okCount = 0;
    let failCount = 0;

    for (const item of toProcess) {
      setFiles((prev) =>
        prev.map((f) => (f.id === item.id ? { ...f, status: 'uploading', errorMessage: undefined } : f))
      );

      try {
        // Step 1: Upload binary to storage
        const fd = new FormData();
        fd.append('file', item.file);
        const upRes = await fetch('/api/upload/gcs', { method: 'POST', body: fd });
        const upData = await upRes.json().catch(() => ({}));
        if (!upRes.ok || !upData.viewUrl) {
          throw new Error(upData.error || 'File upload failed.');
        }

        // Step 2: Save resource metadata — MUST check res.ok!
        const finalTitle =
          (toProcess.length === 1 && form.title.trim()) ||
          item.suggestedTitle.trim() ||
          item.file.name.replace(/\.[^.]+$/, '');

        const metaRes = await fetch('/api/resources', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: finalTitle,
            type: form.type,
            branch: form.branch,
            semester: Number(form.semester),
            subject: finalSubject,
            url: upData.viewUrl,
            fileType: getFileType(item.file.type),
            unit: form.unit ? Number(form.unit) : null,
            examType: form.type === 'pyq' ? form.examType : 'unknown',
            examMonth: form.type === 'pyq' ? form.examMonth.trim() : '',
            examYear: form.type === 'pyq' && form.examYear ? Number(form.examYear) : null,
            regulation: form.type === 'pyq' ? form.regulation.trim() : '',
            creditMode: form.creditMode,
          }),
        });
        const metaData = await metaRes.json().catch(() => ({}));
        if (!metaRes.ok) {
          throw new Error(metaData.error || 'Could not save file details.');
        }

        okCount++;
        setFiles((prev) =>
          prev.map((f) => (f.id === item.id ? { ...f, status: 'submitted', errorMessage: undefined } : f))
        );
      } catch (err: unknown) {
        failCount++;
        setFiles((prev) =>
          prev.map((f) =>
            f.id === item.id
              ? { ...f, status: 'failed', errorMessage: err instanceof Error ? err.message : 'Upload failed.' }
              : f
          )
        );
      }
    }

    setSubmitting(false);

    if (okCount > 0 && failCount === 0) {
      setSummaryVariant('success');
      setSummaryMsg(
        `${okCount} file${okCount !== 1 ? 's' : ''} uploaded — pending admin approval before appearing publicly.`
      );
      toast({ variant: 'success', title: `${okCount} uploaded`, description: 'Pending admin approval.' });
    } else if (okCount > 0 && failCount > 0) {
      setSummaryVariant('warning');
      setSummaryMsg(`${okCount} submitted, ${failCount} need${failCount === 1 ? 's' : ''} attention. Fix or retry failed items below.`);
    } else {
      setSummaryVariant('error');
      setSummaryMsg(`${failCount} file${failCount !== 1 ? 's' : ''} failed to save. Review the errors below and retry.`);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session) {
      setFormError('Please sign in to upload study materials.');
      return;
    }

    const finalSubject = form.subject === '__CUSTOM__' ? form.customSubject.trim() : form.subject;
    if (!finalSubject) {
      setFormError('Please select or enter a subject.');
      return;
    }

    if (form.type === 'youtube') {
      if (!form.youtubeUrl.trim()) {
        setFormError('Please paste a valid YouTube link.');
        return;
      }
      setSubmitting(true);
      setFormError('');
      setSummaryMsg('');
      try {
        const res = await fetch('/api/resources', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: form.title.trim() || `${selectedSubjectMeta?.label || finalSubject} — Video playlist`,
            type: 'youtube',
            branch: form.branch,
            semester: Number(form.semester),
            subject: finalSubject,
            url: form.youtubeUrl.trim(),
            fileType: 'youtube',
            creditMode: form.creditMode,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.error || 'Could not save the video link.');
        }
        setSummaryVariant('success');
        setSummaryMsg('Video link submitted — pending admin approval before appearing publicly.');
        setForm((f) => ({ ...f, youtubeUrl: '', title: '' }));
        toast({ variant: 'success', title: 'Video link submitted', description: 'Pending admin approval.' });
      } catch (err: unknown) {
        setSummaryVariant('error');
        setSummaryMsg(err instanceof Error ? err.message : 'Submission failed.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    await uploadQueuedFiles();
  };

  const handleRequestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session) {
      setReqStatus('error');
      setReqMessage('Please sign in to submit a branch or subject request.');
      return;
    }
    const targetBranch = reqBranch === 'OTHER' ? reqBranchCustom.trim() : reqBranch;
    if (!targetBranch || !reqSubject.trim()) {
      setReqStatus('error');
      setReqMessage('Please enter both the branch and subject name.');
      return;
    }
    setReqSubmitting(true);
    setReqStatus('idle');
    setReqMessage('');
    try {
      const res = await fetch('/api/issues', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          issueType: 'Missing Study Material',
          branch: targetBranch,
          requestedBranch: targetBranch,
          semester: reqSem,
          subject: reqSubject.trim(),
          description: reqDetails.trim() || `Requesting catalog support for ${targetBranch} Sem ${reqSem} — ${reqSubject.trim()}.`,
          pageUrl: typeof window !== 'undefined' ? window.location.href : '',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Request could not be submitted.');
      setReqStatus('done');
      setReqMessage('Request received. The admin team will review adding this branch/subject.');
      setReqSubject('');
      setReqDetails('');
    } catch (err: unknown) {
      setReqStatus('error');
      setReqMessage(err instanceof Error ? err.message : 'Could not submit request.');
    } finally {
      setReqSubmitting(false);
    }
  };

  const failedFiles = files.filter((f) => f.status === 'failed');
  const destinationLabel = `${form.branch} · ${semMeta.fullLabel} · ${selectedSubjectMeta?.label || (form.subject === '__CUSTOM__' ? form.customSubject || 'Custom subject' : 'Select subject')} · ${selectedCategoryMeta.label}`;

  return (
    <div className="max-w-3xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-5 sm:py-8 space-y-6">
      <div>
        <h1 className="study-title">Contribute resources</h1>
        <p className="study-meta text-sm mt-1">
          Share notes, past papers, question banks, syllabus PDFs, textbooks, or video links with your classmates.
        </p>
      </div>

      {!session && (
        <div className="study-surface p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-sm text-primary">Sign in to upload materials or request missing subjects.</p>
          <Link href="/login?next=/contribute" className="study-action flex-shrink-0">
            Sign in
          </Link>
        </div>
      )}

      {/* Upload vs Request Tabs */}
      <div role="tablist" aria-label="Contribution mode" className="flex items-center gap-2 border-b border-border">
        <button
          role="tab"
          type="button"
          aria-selected={mode === 'upload'}
          onClick={() => setMode('upload')}
          className={`min-h-[44px] px-4 text-sm font-medium border-b-2 -mb-px cursor-pointer transition-colors ${
            mode === 'upload'
              ? 'border-accent text-accent font-semibold'
              : 'border-transparent text-secondary hover:text-primary'
          }`}
        >
          Upload to catalog
        </button>
        <button
          role="tab"
          type="button"
          aria-selected={mode === 'request'}
          onClick={() => setMode('request')}
          className={`min-h-[44px] px-4 text-sm font-medium border-b-2 -mb-px cursor-pointer transition-colors ${
            mode === 'request'
              ? 'border-accent text-accent font-semibold'
              : 'border-transparent text-secondary hover:text-primary'
          }`}
        >
          Request another branch / subject
        </button>
      </div>

      {mode === 'request' ? (
        <form onSubmit={handleRequestSubmit} className="study-surface p-5 sm:p-6 space-y-4">
          <p className="study-meta text-sm">
            Direct uploads currently support CSE, CSE-AIML, CSE-DS, and IT. Use this form to request ECE, EEE, Civil, Mechanical, or unlisted subjects.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="req-branch" className="block text-sm font-medium text-primary mb-1.5">
                Branch
              </label>
              <select
                id="req-branch"
                value={reqBranch}
                onChange={(e) => setReqBranch(e.target.value)}
                className="study-select w-full h-[44px]"
              >
                {REQUESTABLE_BRANCHES.map((b) => (
                  <option key={b.value} value={b.value}>{b.value === 'OTHER' ? 'Other' : b.value}</option>
                ))}
              </select>
              <p className="study-meta mt-1 truncate">
                {REQUESTABLE_BRANCHES.find((b) => b.value === reqBranch)?.label}
              </p>
            </div>

            <div>
              <label htmlFor="req-sem" className="block text-sm font-medium text-primary mb-1.5">
                Semester
              </label>
              <select
                id="req-sem"
                value={reqSem}
                onChange={(e) => setReqSem(e.target.value)}
                className="study-select w-full"
              >
                {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                  <option key={s} value={String(s)}>{getSemesterMeta(s).fullLabel}</option>
                ))}
              </select>
            </div>
          </div>

          {reqBranch === 'OTHER' && (
            <div>
              <label htmlFor="req-branch-custom" className="block text-sm font-medium text-primary mb-1.5">
                Branch name
              </label>
              <input
                id="req-branch-custom"
                type="text"
                required
                value={reqBranchCustom}
                onChange={(e) => setReqBranchCustom(e.target.value)}
                placeholder="e.g. Biomedical Engineering"
                className="study-input"
              />
            </div>
          )}

          <div>
            <label htmlFor="req-subject" className="block text-sm font-medium text-primary mb-1.5">
              Subject name
            </label>
            <input
              id="req-subject"
              type="text"
              required
              value={reqSubject}
              onChange={(e) => setReqSubject(e.target.value)}
              placeholder="e.g. Digital Signal Processing"
              className="study-input"
            />
          </div>

          <div>
            <label htmlFor="req-details" className="block text-sm font-medium text-primary mb-1.5">
              Notes (optional)
            </label>
            <textarea
              id="req-details"
              rows={3}
              value={reqDetails}
              onChange={(e) => setReqDetails(e.target.value)}
              placeholder="Share which regulation, notes, or papers you need..."
              className="study-input resize-y min-h-[88px]"
            />
          </div>

          {reqMessage && (
            <div
              role={reqStatus === 'error' ? 'alert' : 'status'}
              className={`p-3 rounded-study border text-sm flex items-center gap-2 ${
                reqStatus === 'error'
                  ? 'bg-danger/10 border-danger/30 text-danger'
                  : 'bg-success/10 border-success/30 text-success'
              }`}
            >
              {reqStatus === 'error' ? <AlertCircle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
              <span>{reqMessage}</span>
            </div>
          )}

          <button type="submit" disabled={reqSubmitting} className="study-action w-full">
            {reqSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            <span>{reqSubmitting ? 'Sending request...' : 'Submit request'}</span>
          </button>
        </form>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Academic Destination Fields */}
          <div className="study-surface p-5 sm:p-6 space-y-4">
            <h2 className="text-base font-semibold text-primary">Resource details</h2>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="contrib-branch" className="block text-sm font-medium text-primary mb-1.5">
                  Branch
                </label>
                <select
                  id="contrib-branch"
                  value={form.branch}
                  onChange={(e) => setForm((f) => ({ ...f, branch: e.target.value }))}
                  className="study-select w-full"
                >
                  {BRANCHES.map((b) => (
                    <option key={b.id} value={b.id}>{b.short}</option>
                  ))}
                </select>
                {currentBranchMeta && (
                  <p className="study-meta mt-1 truncate">{currentBranchMeta.label}</p>
                )}
              </div>

              <div>
                <label htmlFor="contrib-sem" className="block text-sm font-medium text-primary mb-1.5">
                  Semester
                </label>
                <select
                  id="contrib-sem"
                  value={form.semester}
                  onChange={(e) => setForm((f) => ({ ...f, semester: e.target.value }))}
                  className="study-select w-full"
                >
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                    <option key={s} value={String(s)}>{getSemesterMeta(s).shortLabel}</option>
                  ))}
                </select>
                <p className="study-meta mt-1">Year {semMeta.year}</p>
              </div>

              <div>
                <label htmlFor="contrib-type" className="block text-sm font-medium text-primary mb-1.5">
                  Category
                </label>
                <select
                  id="contrib-type"
                  value={form.type}
                  onChange={(e) => setForm((f) => ({ ...f, type: e.target.value }))}
                  className="study-select w-full h-[44px]"
                >
                  {RESOURCE_CATEGORIES.map((c) => (
                    <option key={c.slug} value={c.dbType}>{c.shortLabel}</option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="contrib-subject" className="block text-sm font-medium text-primary mb-1.5">
                Subject
              </label>
              <select
                id="contrib-subject"
                required
                value={form.subject}
                onChange={(e) => setForm((f) => ({ ...f, subject: e.target.value }))}
                className="study-select w-full"
              >
                <option value="">Select a subject...</option>
                {activeSubjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label} ({s.short})
                  </option>
                ))}
                <option value="__CUSTOM__">Other subject in this semester…</option>
              </select>
            </div>

            {form.subject === '__CUSTOM__' && (
              <div>
                <label htmlFor="contrib-custom-subject" className="block text-sm font-medium text-primary mb-1.5">
                  Subject name
                </label>
                <input
                  id="contrib-custom-subject"
                  type="text"
                  required
                  value={form.customSubject}
                  onChange={(e) => setForm((f) => ({ ...f, customSubject: e.target.value }))}
                  placeholder="Enter the exact subject name"
                  className="study-input"
                />
              </div>
            )}

            {/* Editable Title Preview */}
            <div>
              <label htmlFor="contrib-title" className="block text-sm font-medium text-primary mb-1.5">
                Display title {form.type === 'pyq' ? '(e.g. July 2024 · Supplementary)' : '(recommended)'}
              </label>
              <input
                id="contrib-title"
                type="text"
                value={form.title}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                placeholder={
                  form.type === 'pyq'
                    ? 'e.g. July 2024 · Supplementary'
                    : form.type === 'notes'
                      ? 'e.g. Unit 3 · Normalization'
                      : 'Readable title shown to students'
                }
                className="study-input"
              />
              <p className="study-meta mt-1">
                Avoid uploading raw numeric filenames. A clear title helps classmates pick the right file without opening it.
              </p>
            </div>

            {/* Conditional Metadata: Unit for Notes/Q-Bank */}
            {(form.type === 'notes' || form.type === 'qbank') && (
              <div className="max-w-xs">
                <label htmlFor="contrib-unit" className="block text-sm font-medium text-primary mb-1.5">
                  Unit number (optional)
                </label>
                <select
                  id="contrib-unit"
                  value={form.unit}
                  onChange={(e) => setForm((f) => ({ ...f, unit: e.target.value }))}
                  className="study-select w-full"
                >
                  <option value="">All / multiple units</option>
                  {[1, 2, 3, 4, 5].map((u) => (
                    <option key={u} value={String(u)}>Unit {u}</option>
                  ))}
                </select>
              </div>
            )}

            {/* Conditional Metadata: Exam Session for PYQs */}
            {form.type === 'pyq' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
                <div>
                  <label htmlFor="contrib-exam-type" className="block text-sm font-medium text-primary mb-1.5">
                    Exam type
                  </label>
                  <select
                    id="contrib-exam-type"
                    value={form.examType}
                    onChange={(e) => setForm((f) => ({ ...f, examType: e.target.value }))}
                    className="study-select w-full"
                  >
                    <option value="unknown">Unspecified</option>
                    <option value="regular">Regular</option>
                    <option value="supply">Supplementary</option>
                    <option value="mid1">Mid 1</option>
                    <option value="mid2">Mid 2</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="contrib-exam-month" className="block text-sm font-medium text-primary mb-1.5">
                    Exam month
                  </label>
                  <input
                    id="contrib-exam-month"
                    type="text"
                    placeholder="e.g. July"
                    value={form.examMonth}
                    onChange={(e) => setForm((f) => ({ ...f, examMonth: e.target.value }))}
                    className="study-input"
                  />
                </div>
                <div>
                  <label htmlFor="contrib-exam-year" className="block text-sm font-medium text-primary mb-1.5">
                    Exam year
                  </label>
                  <input
                    id="contrib-exam-year"
                    type="number"
                    min={2015}
                    max={2035}
                    placeholder="e.g. 2024"
                    value={form.examYear}
                    onChange={(e) => setForm((f) => ({ ...f, examYear: e.target.value }))}
                    className="study-input"
                  />
                </div>
                <div>
                  <label htmlFor="contrib-reg" className="block text-sm font-medium text-primary mb-1.5">
                    Regulation
                  </label>
                  <input
                    id="contrib-reg"
                    type="text"
                    placeholder="e.g. R22"
                    value={form.regulation}
                    onChange={(e) => setForm((f) => ({ ...f, regulation: e.target.value }))}
                    className="study-input uppercase placeholder:normal-case"
                  />
                </div>
              </div>
            )}

            {form.type === 'youtube' && (
              <div>
                <label htmlFor="contrib-yt" className="block text-sm font-medium text-primary mb-1.5">
                  YouTube URL
                </label>
                <input
                  id="contrib-yt"
                  type="url"
                  required
                  value={form.youtubeUrl}
                  onChange={(e) => setForm((f) => ({ ...f, youtubeUrl: e.target.value }))}
                  placeholder="https://www.youtube.com/playlist?list=..."
                  className="study-input"
                />
              </div>
            )}

            {/* Credit Visibility Option (Finding #30) */}
            <div className="pt-2 border-t border-border flex flex-wrap items-center justify-between gap-2">
              <span className="study-meta">How should we credit this upload publicly?</span>
              <div className="flex items-center gap-3 text-sm">
                <label className="inline-flex items-center gap-1.5 cursor-pointer text-primary">
                  <input
                    type="radio"
                    name="creditMode"
                    value="name"
                    checked={form.creditMode === 'name'}
                    onChange={() => setForm((f) => ({ ...f, creditMode: 'name' }))}
                    className="accent-accent"
                  />
                  <span>Show my name</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer text-primary">
                  <input
                    type="radio"
                    name="creditMode"
                    value="anonymous"
                    checked={form.creditMode === 'anonymous'}
                    onChange={() => setForm((f) => ({ ...f, creditMode: 'anonymous' }))}
                    className="accent-accent"
                  />
                  <span>Anonymous</span>
                </label>
              </div>
            </div>
          </div>

          {/* Drop Zone */}
          {form.type !== 'youtube' && (
            <div className="study-surface p-5 sm:p-6 space-y-4">
              <h2 className="text-base font-semibold text-primary">Files</h2>
              <div
                {...getRootProps()}
                className={`border-2 border-dashed rounded-study p-6 sm:p-8 text-center cursor-pointer transition-colors ${
                  isDragActive
                    ? 'border-accent bg-surface-hover'
                    : 'border-control-border/60 hover:border-accent hover:bg-surface-hover/60'
                }`}
              >
                <input {...getInputProps()} aria-label="Choose files to upload" />
                <CloudUpload className="w-8 h-8 text-accent mx-auto mb-2" aria-hidden="true" />
                <p className="text-sm font-semibold text-primary">
                  {isDragActive ? 'Drop files to add' : 'Drag and drop files here, or click to browse'}
                </p>
                <p className="study-meta mt-1">PDF, JPG, PNG, WebP, or DOCX · Maximum 50 MB per file</p>
              </div>

              {rejectedErrors.length > 0 && (
                <div role="alert" className="p-3 rounded-study bg-danger/10 border border-danger/30 text-danger text-sm space-y-1">
                  <p className="font-semibold">Some files were skipped:</p>
                  {rejectedErrors.map((err) => (
                    <p key={err} className="study-meta text-danger">{err}</p>
                  ))}
                </div>
              )}

              {files.length > 0 && (
                <div className="space-y-2">
                  {files.map((item) => {
                    const Icon = getFileIcon(item.file.type);
                    return (
                      <div
                        key={item.id}
                        className="p-3 rounded-study bg-background border border-border flex flex-col gap-2"
                      >
                        <div className="flex items-center gap-3">
                          <Icon className="w-4 h-4 text-accent flex-shrink-0" aria-hidden="true" />
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-primary truncate">{item.file.name}</p>
                            <p className="study-meta tabular-nums">
                              {(item.file.size / 1024 / 1024).toFixed(2)} MB
                              {item.status === 'submitted' && ' · Uploaded — pending admin review'}
                              {item.status === 'uploading' && ' · Uploading…'}
                              {item.status === 'failed' && ' · Needs attention'}
                            </p>
                          </div>

                          {item.status === 'uploading' && (
                            <Loader2 className="w-4 h-4 animate-spin text-accent flex-shrink-0" aria-hidden="true" />
                          )}
                          {item.status === 'submitted' && (
                            <CheckCircle2 className="w-4 h-4 text-success flex-shrink-0" aria-hidden="true" />
                          )}
                          {item.status === 'failed' && (
                            <button
                              type="button"
                              onClick={() => uploadQueuedFiles([item.id])}
                              className="study-action-secondary px-3 text-[13px]"
                            >
                              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                              Retry
                            </button>
                          )}
                          {(item.status === 'pending' || item.status === 'failed') && (
                            <button
                              type="button"
                              onClick={() => removeFile(item.id)}
                              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-study text-secondary hover:text-danger"
                              aria-label={`Remove ${item.file.name}`}
                            >
                              <X className="w-4 h-4" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                        {item.errorMessage && (
                          <p className="study-meta text-danger pl-7">{item.errorMessage}</p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Confirmed Destination Summary right above Submit */}
          <div className="p-3.5 rounded-study bg-background border border-border study-meta">
            <span className="font-semibold text-primary">Destination: </span>
            <span>{destinationLabel}</span>
          </div>

          {formError && (
            <div role="alert" className="flex items-start gap-2 p-3 rounded-study bg-danger/10 border border-danger/30 text-danger text-sm">
              <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" aria-hidden="true" />
              <span>{formError}</span>
            </div>
          )}

          {summaryMsg && (
            <div
              role={summaryVariant === 'error' ? 'alert' : 'status'}
              className={`flex items-start gap-2 p-3 rounded-study border text-sm ${
                summaryVariant === 'success'
                  ? 'bg-success/10 border-success/30 text-success'
                  : summaryVariant === 'warning'
                    ? 'bg-warning/10 border-warning/30 text-warning'
                    : 'bg-danger/10 border-danger/30 text-danger'
              }`}
            >
              {summaryVariant === 'success' ? (
                <CheckCircle2 className="w-4 h-4 flex-shrink-0 mt-0.5" aria-hidden="true" />
              ) : (
                <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" aria-hidden="true" />
              )}
              <span>{summaryMsg}</span>
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-2.5">
            <button type="submit" disabled={submitting} className="study-action flex-1">
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <Upload className="w-4 h-4" aria-hidden="true" />
              )}
              <span>
                {submitting
                  ? 'Submitting...'
                  : form.type === 'youtube'
                    ? 'Submit video link'
                    : 'Submit upload'}
              </span>
            </button>

            {failedFiles.length > 0 && (
              <button
                type="button"
                disabled={submitting}
                onClick={() => uploadQueuedFiles(failedFiles.map((f) => f.id))}
                className="study-action-secondary"
              >
                <RefreshCw className="w-4 h-4" aria-hidden="true" />
                <span>Retry failed ({failedFiles.length})</span>
              </button>
            )}
          </div>
        </form>
      )}
    </div>
  );
}

export default function ContributePage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-3xl mx-auto w-full px-4 py-8 space-y-4">
          <div className="skeleton h-9 w-56" />
          <div className="skeleton h-64 w-full rounded-study" />
        </div>
      }
    >
      <ContributeContent />
    </Suspense>
  );
}
