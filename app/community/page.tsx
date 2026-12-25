'use client';

import { useEffect, useState, useRef, useCallback, useMemo } from 'react';
import {
  Send, Loader2, Reply, X, Trash2, ChevronUp,
  Search, CheckCircle2, Eye, MessageCircle, ShieldCheck,
} from 'lucide-react';
import { COMMUNITY_CONFIG } from '@/lib/community';
import { getSemesterMeta, groupBranchSubjects } from '@/lib/subjects';
import { usePreferences } from '@/components/providers/AppProviders';
import { useFocusTrap } from '@/lib/hooks/useFocusTrap';

interface ReplyRef {
  messageId: string;
  authorName: string;
  snippet: string;
}

interface ViewInfo {
  rollNumber: string;
  name: string;
  viewedAt: string;
}

interface Message {
  _id: string;
  authorKey?: string;
  authorId?: string; // Admin only
  authorName: string;
  authorRole: 'student' | 'admin';
  isOwnMessage?: boolean;
  text: string;
  subjectTag?: string;
  semesterTag?: number | null;
  isResolved?: boolean;
  replyTo?: ReplyRef;
  views?: ViewInfo[];
  createdAt: string;
  status?: 'sending' | 'sent' | 'error';
}

function getInitials(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();
}

function formatTime(iso: string): string {
  const d = new Date(iso);
  const diffMin = Math.floor((Date.now() - d.getTime()) / 60000);
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return d.toLocaleDateString('en-IN', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

export default function CommunityPage() {
  const { session, preferences } = usePreferences();
  const isAdmin = Boolean(session?.isAdmin || session?.isSuperAdmin);

  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [hasOlder, setHasOlder] = useState(false);

  // Filters
  const [searchQ, setSearchQ] = useState('');
  const [filterSubject, setFilterSubject] = useState('');
  const [filterResolved, setFilterResolved] = useState<'all' | 'open' | 'resolved'>('all');

  // Composer
  const [text, setText] = useState('');
  const [tagSubject, setTagSubject] = useState('');
  const [tagSemester, setTagSemester] = useState<string>('');
  const [replyTo, setReplyTo] = useState<ReplyRef | null>(null);
  const [viewingDetails, setViewingDetails] = useState<Message | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const inputRef = useRef<HTMLTextAreaElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const viewersRef = useRef<HTMLDivElement>(null);
  useFocusTrap(viewersRef, Boolean(viewingDetails));

  // Common subject tag options across Sem 4 & Sem 5
  const subjectTagOptions = useMemo(() => {
    const names = new Set<string>();
    for (const sem of [preferences.academicSemester, 4, 5]) {
      const g = groupBranchSubjects(preferences.academicBranch, sem);
      if (g) {
        [...g.theory, ...g.pe, ...g.oe, ...g.lab].forEach((s) => names.add(s.short));
      }
    }
    return Array.from(names).sort();
  }, [preferences.academicBranch, preferences.academicSemester]);

  const buildQueryUrl = useCallback(
    (before?: string) => {
      const p = new URLSearchParams();
      if (before) p.set('before', before);
      if (searchQ.trim()) p.set('q', searchQ.trim());
      if (filterSubject) p.set('subject', filterSubject);
      if (filterResolved === 'resolved') p.set('resolved', 'true');
      if (filterResolved === 'open') p.set('resolved', 'false');
      const qs = p.toString();
      return qs ? `/api/messages?${qs}` : '/api/messages';
    },
    [searchQ, filterSubject, filterResolved]
  );

  const fetchMessages = useCallback(async () => {
    try {
      const res = await fetch(buildQueryUrl());
      if (!res.ok) return;
      const data = await res.json();
      setMessages(data.messages || []);
      setHasOlder(Boolean(data.hasOlder));
    } catch {
      // ignore transient error
    } finally {
      setLoading(false);
    }
  }, [buildQueryUrl]);

  useEffect(() => {
    setLoading(true);
    const t = setTimeout(() => {
      fetchMessages().then(() => {
        if (!searchQ && !filterSubject && filterResolved === 'all') {
          setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'auto' }), 40);
        }
      });
    }, searchQ ? 220 : 0);
    return () => clearTimeout(t);
  }, [fetchMessages, searchQ, filterSubject, filterResolved]);

  useEffect(() => {
    if (searchQ || filterSubject || filterResolved !== 'all') return;
    const interval = setInterval(fetchMessages, COMMUNITY_CONFIG.POLL_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [fetchMessages, searchQ, filterSubject, filterResolved]);

  const loadOlder = async () => {
    if (!messages.length || loadingOlder) return;
    setLoadingOlder(true);
    try {
      const res = await fetch(buildQueryUrl(messages[0].createdAt));
      if (res.ok) {
        const data = await res.json();
        setMessages((prev) => [...(data.messages || []), ...prev]);
        setHasOlder(Boolean(data.hasOlder));
      }
    } finally {
      setLoadingOlder(false);
    }
  };

  const performSend = async (tempId: string, bodyText: string, rep: ReplyRef | null, subTag: string, semTag: string) => {
    try {
      const res = await fetch('/api/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: bodyText,
          replyTo: rep || undefined,
          subjectTag: subTag || undefined,
          semesterTag: semTag ? Number(semTag) : undefined,
        }),
      });
      if (res.ok) {
        await fetchMessages();
      } else {
        setMessages((prev) => prev.map((m) => (m._id === tempId ? { ...m, status: 'error' } : m)));
      }
    } catch {
      setMessages((prev) => prev.map((m) => (m._id === tempId ? { ...m, status: 'error' } : m)));
    }
  };

  const handleSend = async () => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const tempId = `temp-${Date.now()}`;
    const optimistic: Message = {
      _id: tempId,
      authorName: session?.name || 'Student',
      authorRole: isAdmin ? 'admin' : 'student',
      isOwnMessage: true,
      text: trimmed,
      subjectTag: tagSubject,
      semesterTag: tagSemester ? Number(tagSemester) : null,
      replyTo: replyTo || undefined,
      createdAt: new Date().toISOString(),
      status: 'sending',
    };
    const rep = replyTo;
    const sub = tagSubject;
    const sem = tagSemester;

    setMessages((prev) => [...prev, optimistic]);
    setText('');
    setReplyTo(null);
    setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 30);
    await performSend(tempId, trimmed, rep, sub, sem);
  };

  const toggleResolved = async (msg: Message) => {
    const next = !msg.isResolved;
    setMessages((prev) => prev.map((m) => (m._id === msg._id ? { ...m, isResolved: next } : m)));
    const res = await fetch(`/api/messages/${msg._id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isResolved: next }),
    });
    if (!res.ok) {
      setMessages((prev) => prev.map((m) => (m._id === msg._id ? { ...m, isResolved: !next } : m)));
    }
  };

  const handleDelete = async (id: string) => {
    const res = await fetch(`/api/messages/${id}`, { method: 'DELETE' });
    if (res.ok) {
      setMessages((prev) => prev.filter((m) => m._id !== id));
      setConfirmDeleteId(null);
    }
  };

  const homeSemMeta = getSemesterMeta(preferences.academicSemester);
  const prompts = [
    `Where can I find ${homeSemMeta.shortLabel} notes?`,
    'Anyone have July 2024 DBMS supplementary paper?',
    'Tips for upcoming lab record?',
  ];

  return (
    <div className="flex flex-col h-[calc(100dvh-120px)] md:h-[100dvh] min-h-0">
      {/* Header + Search / Subject Filters */}
      <div className="px-4 sm:px-6 pt-4 pb-3 border-b border-border bg-surface flex-shrink-0">
        <div className="max-w-3xl mx-auto space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h1 className="study-title">Community</h1>
              <p className="study-meta">Ask questions, share links, and mark answered topics resolved.</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[180px]">
              <label htmlFor="community-search" className="sr-only">Search community messages</label>
              <Search className="w-4 h-4 text-secondary absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
              <input
                id="community-search"
                type="search"
                value={searchQ}
                onChange={(e) => setSearchQ(e.target.value)}
                placeholder="Search messages or topics..."
                className="study-input pl-9 min-h-[40px] text-sm"
              />
            </div>

            <select
              aria-label="Filter by subject tag"
              value={filterSubject}
              onChange={(e) => setFilterSubject(e.target.value)}
              className="study-select min-h-[40px]"
            >
              <option value="">All subjects</option>
              {subjectTagOptions.map((sub) => (
                <option key={sub} value={sub}>{sub}</option>
              ))}
            </select>

            <select
              aria-label="Filter by resolved status"
              value={filterResolved}
              onChange={(e) => setFilterResolved(e.target.value as 'all' | 'open' | 'resolved')}
              className="study-select min-h-[40px]"
            >
              <option value="all">All posts</option>
              <option value="resolved">Resolved</option>
              <option value="open">Open</option>
            </select>
          </div>
        </div>
      </div>

      {/* Feed */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4">
        <div className="max-w-3xl mx-auto space-y-2.5">
          {hasOlder && (
            <div className="flex justify-center pb-2">
              <button
                type="button"
                onClick={loadOlder}
                disabled={loadingOlder}
                className="study-action-secondary"
              >
                {loadingOlder ? <Loader2 className="w-4 h-4 animate-spin" /> : <ChevronUp className="w-4 h-4" />}
                <span>Load older messages</span>
              </button>
            </div>
          )}

          {loading ? (
            <div className="space-y-3 py-4">
              {[1, 2, 3].map((i) => (
                <div key={i} className="study-surface p-4 flex gap-3">
                  <div className="skeleton w-9 h-9 rounded-full flex-shrink-0" />
                  <div className="flex-1 space-y-2">
                    <div className="skeleton h-4 w-36" />
                    <div className="skeleton h-4 w-3/4" />
                  </div>
                </div>
              ))}
            </div>
          ) : messages.length === 0 ? (
            <div className="study-surface p-8 text-center space-y-3">
              <MessageCircle className="w-8 h-8 text-secondary mx-auto" aria-hidden="true" />
              <h2 className="text-base font-semibold text-primary">
                {searchQ || filterSubject || filterResolved !== 'all'
                  ? 'No messages match these filters'
                  : 'Start the discussion'}
              </h2>
              <p className="study-meta text-sm">
                Ask about notes, exam sessions, or lab records with your classmates.
              </p>
              {!searchQ && !filterSubject && filterResolved === 'all' && (
                <div className="flex flex-wrap justify-center gap-2 pt-2">
                  {prompts.map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => {
                        setText(p);
                        inputRef.current?.focus();
                      }}
                      className="px-3 min-h-[38px] rounded-full border border-border bg-background hover:bg-surface-hover text-[13px] font-medium text-primary cursor-pointer"
                    >
                      {p}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            messages.map((msg) => {
              const canResolve = Boolean(msg.isOwnMessage || isAdmin) && msg.status !== 'sending' && msg.status !== 'error';
              return (
                <article
                  key={msg._id}
                  className={`study-surface p-4 flex items-start gap-3 ${msg.status === 'sending' ? 'opacity-70' : ''}`}
                >
                  <div
                    className="w-9 h-9 rounded-full bg-surface-hover border border-border text-accent flex items-center justify-center text-xs font-semibold flex-shrink-0"
                    aria-hidden="true"
                  >
                    {getInitials(msg.authorName)}
                  </div>

                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-primary">{msg.authorName}</span>
                      {msg.authorRole === 'admin' && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-accent/10 border border-accent/25 text-accent text-[12px] font-medium">
                          <ShieldCheck className="w-3 h-3" aria-hidden="true" /> Admin
                        </span>
                      )}
                      {isAdmin && msg.authorId && (
                        <span className="font-mono text-[12px] text-secondary">{msg.authorId}</span>
                      )}
                      {msg.subjectTag && (
                        <span className="px-2 py-0.5 rounded-full bg-background border border-border text-[12px] font-medium text-primary">
                          {msg.subjectTag}
                          {msg.semesterTag ? ` · Sem ${msg.semesterTag}` : ''}
                        </span>
                      )}
                      {msg.isResolved && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-success/10 border border-success/25 text-success text-[12px] font-medium">
                          <CheckCircle2 className="w-3 h-3" aria-hidden="true" /> Resolved
                        </span>
                      )}
                      <span className="study-meta">
                        {msg.status === 'sending' ? 'Sending…' : formatTime(msg.createdAt)}
                      </span>
                    </div>

                    {msg.replyTo && (
                      <div className="pl-3 py-1 rounded-md bg-background border border-border study-meta">
                        <span className="font-medium text-primary">{msg.replyTo.authorName}:</span>{' '}
                        {msg.replyTo.snippet}
                      </div>
                    )}

                    <p className="text-sm text-primary whitespace-pre-wrap break-words leading-relaxed">
                      {msg.text}
                    </p>

                    {msg.status === 'error' && (
                      <div className="flex items-center gap-3 text-sm text-danger">
                        <span>Failed to send</span>
                        <button
                          type="button"
                          onClick={() => performSend(msg._id, msg.text, msg.replyTo || null, msg.subjectTag || '', msg.semesterTag ? String(msg.semesterTag) : '')}
                          className="font-semibold underline cursor-pointer"
                        >
                          Retry
                        </button>
                      </div>
                    )}

                    {msg.status !== 'sending' && msg.status !== 'error' && (
                      <div className="flex flex-wrap items-center gap-1 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            setReplyTo({
                              messageId: msg._id,
                              authorName: msg.authorName,
                              snippet: msg.text.slice(0, 80),
                            });
                            inputRef.current?.focus();
                          }}
                          className="inline-flex items-center gap-1.5 px-2.5 min-h-[36px] rounded-lg text-[13px] font-medium text-secondary hover:text-accent hover:bg-surface-hover cursor-pointer"
                        >
                          <Reply className="w-3.5 h-3.5" aria-hidden="true" />
                          Reply
                        </button>

                        {canResolve && (
                          <button
                            type="button"
                            onClick={() => toggleResolved(msg)}
                            className="inline-flex items-center gap-1.5 px-2.5 min-h-[36px] rounded-lg text-[13px] font-medium text-secondary hover:text-success hover:bg-success/10 cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                            {msg.isResolved ? 'Reopen' : 'Mark resolved'}
                          </button>
                        )}

                        {isAdmin && msg.views && (
                          <button
                            type="button"
                            onClick={() => setViewingDetails(msg)}
                            className="inline-flex items-center gap-1 px-2.5 min-h-[36px] rounded-lg text-[13px] font-medium text-secondary hover:text-primary hover:bg-surface-hover cursor-pointer tabular-nums"
                          >
                            <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                            {msg.views.length}
                          </button>
                        )}

                        {isAdmin && (
                          confirmDeleteId === msg._id ? (
                            <button
                              type="button"
                              onClick={() => handleDelete(msg._id)}
                              className="inline-flex items-center gap-1 px-2.5 min-h-[36px] rounded-lg text-[13px] font-medium bg-danger/10 text-danger cursor-pointer"
                            >
                              Confirm delete
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(msg._id)}
                              className="inline-flex items-center gap-1 px-2.5 min-h-[36px] rounded-lg text-[13px] font-medium text-secondary hover:text-danger hover:bg-danger/10 cursor-pointer"
                              aria-label="Delete message"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          )
                        )}
                      </div>
                    )}
                  </div>
                </article>
              );
            })
          )}
          <div ref={bottomRef} />
        </div>
      </div>

      {/* Composer */}
      <div className="border-t border-border bg-surface px-4 sm:px-6 py-3 flex-shrink-0">
        <div className="max-w-3xl mx-auto space-y-2">
          {replyTo && (
            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-surface-hover border border-border text-sm">
              <p className="truncate text-primary">
                Replying to <strong>{replyTo.authorName}</strong>: {replyTo.snippet}
              </p>
              <button
                type="button"
                onClick={() => setReplyTo(null)}
                className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded text-secondary hover:text-primary"
                aria-label="Cancel reply"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Tag subject (optional)"
              value={tagSubject}
              onChange={(e) => setTagSubject(e.target.value)}
              className="study-select min-h-[36px] text-[13px]"
            >
              <option value="">Tag subject (optional)</option>
              {subjectTagOptions.map((sub) => (
                <option key={sub} value={sub}>{sub}</option>
              ))}
            </select>
            <select
              aria-label="Tag semester (optional)"
              value={tagSemester}
              onChange={(e) => setTagSemester(e.target.value)}
              className="study-select min-h-[36px] text-[13px]"
            >
              <option value="">Tag semester (optional)</option>
              {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                <option key={s} value={String(s)}>{getSemesterMeta(s).shortLabel}</option>
              ))}
            </select>
          </div>

          <div className="flex items-end gap-2">
            <label htmlFor="community-input" className="sr-only">Write a message</label>
            <textarea
              id="community-input"
              ref={inputRef}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              rows={1}
              placeholder="Ask a question..."
              className="study-input flex-1 resize-none max-h-32 overflow-y-auto py-2.5 leading-normal"
            />
            <button
              type="button"
              onClick={handleSend}
              disabled={!text.trim()}
              className="study-action flex-shrink-0"
              aria-label="Send message"
            >
              <Send className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <p className="study-meta text-[12px]">
            {isAdmin
              ? 'Admin view: student roll numbers are shown for moderation; other students only see display names.'
              : 'Visible to signed-in VJIT students. Your display name is shown; your roll number is hidden from other students.'}
          </p>
        </div>
      </div>

      {/* Admin Viewers Modal */}
      {viewingDetails && isAdmin && (
        <div
          className="fixed inset-0 z-50 bg-primary/45 flex items-center justify-center p-4"
          onClick={() => setViewingDetails(null)}
        >
          <div
            ref={viewersRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="viewers-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-surface rounded-study border border-border shadow-elevated p-5 space-y-3 max-h-[80dvh] flex flex-col"
          >
            <div className="flex items-center justify-between pb-2 border-b border-border">
              <h2 id="viewers-title" className="text-base font-semibold text-primary">
                Message viewers ({viewingDetails.views?.length ?? 0})
              </h2>
              <button
                type="button"
                onClick={() => setViewingDetails(null)}
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-study text-secondary hover:text-primary"
                aria-label="Close viewers dialog"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <div className="overflow-y-auto divide-y divide-border">
              {(viewingDetails.views ?? []).map((v) => (
                <div key={v.rollNumber} className="py-2.5 flex items-center justify-between gap-2 text-sm">
                  <span className="font-medium text-primary">{v.name}</span>
                  <span className="font-mono study-meta">{v.rollNumber}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
