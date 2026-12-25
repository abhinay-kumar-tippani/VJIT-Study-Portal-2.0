'use client';

import { Suspense, useState, useRef, useEffect, useMemo } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  Bot, Send, Settings, Loader2, Globe, CheckCircle2,
  Menu, Clock, Trash2, X, ThumbsUp, ThumbsDown,
  FileText, ExternalLink, AlertCircle, ShieldCheck,
  Plus, ChevronDown, ChevronUp, BookOpen,
} from 'lucide-react';
import { usePreferences, useStudyContext } from '@/components/providers/AppProviders';
import {
  BRANCHES,
  getSemesterMeta,
  groupBranchSubjects,
} from '@/lib/subjects';
import { toast } from '@/components/ui/toaster';

interface Citation {
  fileName: string;
  pageNumber?: number | null;
  webViewLink: string;
  subject?: string;
}

interface Message {
  role: 'user' | 'assistant';
  content: string;
  grounded?: boolean;
  citations?: Citation[];
  queryLogId?: string | null;
  feedback?: 'up' | 'down' | null;
  isError?: boolean;
}

interface ChatSession {
  id: string;
  title: string;
  messages: Message[];
  history: any[];
  timestamp: number;
  scope?: { branch: string; semester: number; subject: string };
}

type ConnectionState = 'setup_required' | 'ready_to_test' | 'connecting' | 'connected' | 'failed';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderSafeMarkdown(text: string): string {
  if (!text) return '';
  const escaped = escapeHtml(text);
  const lines = escaped.split('\n');
  const htmlParts: string[] = [];
  let inList = false;

  const formatInline = (s: string) =>
    s
      .replace(/`([^`]+)`/g, '<code class="px-1 py-0.5 rounded bg-background border border-border font-mono text-[13px]">$1</code>')
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*(.+?)\*/g, '<em>$1</em>');

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (/^[-*]\s+/.test(line)) {
      if (!inList) {
        htmlParts.push('<ul class="list-disc pl-5 space-y-1">');
        inList = true;
      }
      htmlParts.push(`<li>${formatInline(line.replace(/^[-*]\s+/, ''))}</li>`);
      continue;
    }
    if (inList) {
      htmlParts.push('</ul>');
      inList = false;
    }
    if (!line) {
      htmlParts.push('<div class="h-2"></div>');
    } else if (line.startsWith('### ')) {
      htmlParts.push(`<h4 class="font-semibold text-primary mt-2">${formatInline(line.slice(4))}</h4>`);
    } else if (line.startsWith('## ')) {
      htmlParts.push(`<h3 class="font-semibold text-base text-primary mt-2">${formatInline(line.slice(3))}</h3>`);
    } else if (line.startsWith('# ')) {
      htmlParts.push(`<h3 class="font-bold text-base text-primary mt-2">${formatInline(line.slice(2))}</h3>`);
    } else {
      htmlParts.push(`<p>${formatInline(line)}</p>`);
    }
  }
  if (inList) htmlParts.push('</ul>');
  return htmlParts.join('');
}

function AIPageContent() {
  const searchParams = useSearchParams();
  const { session, preferences, prefsLoaded } = usePreferences();
  const { setStudyContext } = useStudyContext();

  // Context-aware scope (reads URL first, falls back to student's saved academic term — NEVER hardcoded Sem 4!)
  const paramBranch = searchParams.get('branch');
  const paramSem = Number(searchParams.get('semester'));
  const paramSubject = searchParams.get('subject') || '';
  const paramUnit = searchParams.get('unit') || '';
  const paramFile = searchParams.get('file') || '';

  const [scopeBranch, setScopeBranch] = useState<string>(paramBranch || 'CSE-AIML');
  const [scopeSemester, setScopeSemester] = useState<number>(
    Number.isFinite(paramSem) && paramSem >= 1 && paramSem <= 8 ? paramSem : preferences.academicSemester
  );
  const [scopeSubject, setScopeSubject] = useState<string>(paramSubject);
  const [searchAll, setSearchAll] = useState<boolean>(false);
  const [scopeInitialized, setScopeInitialized] = useState(false);

  // Sync saved preferences when arriving without explicit URL params
  useEffect(() => {
    if (!prefsLoaded || scopeInitialized) return;
    setScopeBranch(paramBranch || preferences.academicBranch);
    setScopeSemester(
      Number.isFinite(paramSem) && paramSem >= 1 && paramSem <= 8
        ? paramSem
        : preferences.academicSemester
    );
    setScopeSubject(paramSubject);
    setScopeInitialized(true);
  }, [prefsLoaded, scopeInitialized, paramBranch, paramSem, paramSubject, preferences.academicBranch, preferences.academicSemester]);

  useEffect(() => {
    setStudyContext({
      branch: scopeBranch,
      semester: scopeSemester,
      subjectId: scopeSubject || undefined,
      fileName: paramFile || undefined,
    });
  }, [scopeBranch, scopeSemester, scopeSubject, paramFile, setStudyContext]);

  const scopeSubjectsList = useMemo(() => {
    const g = groupBranchSubjects(scopeBranch, scopeSemester);
    if (!g) return [];
    return [...g.theory, ...g.pe, ...g.oe, ...g.lab];
  }, [scopeBranch, scopeSemester]);

  const activeSubjectLabel = useMemo(() => {
    if (!scopeSubject) return '';
    return scopeSubjectsList.find((s) => s.id === scopeSubject)?.label || scopeSubject;
  }, [scopeSubject, scopeSubjectsList]);

  // Namespaced localStorage history per user (prevents shared-PC cross-account exposure!)
  const userRollKey = session?.rollNumber || 'guest';
  const sessionsStorageKey = `vjit_ai_sessions:${userRollKey}`;
  const apiKeyStorageKey = `vjit_gemini_key:${userRollKey}`;

  const [messages, setMessages] = useState<Message[]>([]);
  const [history, setHistory] = useState<any[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);

  // Honest connection state machine
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [savedKey, setSavedKey] = useState('');
  const [connectionState, setConnectionState] = useState<ConnectionState>('setup_required');
  const [connectionError, setConnectionError] = useState('');
  const [showAdvancedKey, setShowAdvancedKey] = useState(false);
  const [showScopeEditor, setShowScopeEditor] = useState(false);

  // History sidebar / mobile drawer (closed by default so JARVIS keeps full readable width above the fold)
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [mobileHistoryOpen, setMobileHistoryOpen] = useState(false);
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [currentSessionId, setCurrentSessionId] = useState('');

  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Load namespaced key (never auto-claim Connected until verified!)
    const storedKey = localStorage.getItem(apiKeyStorageKey) || '';
    if (storedKey) {
      setSavedKey(storedKey);
      setApiKeyInput(storedKey);
      setConnectionState('ready_to_test');
    } else {
      setSavedKey('');
      setApiKeyInput('');
      setConnectionState('setup_required');
    }

    // Load namespaced chat history
    try {
      const raw = localStorage.getItem(sessionsStorageKey);
      if (raw) {
        const parsed: ChatSession[] = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setSessions(parsed);
          setCurrentSessionId(parsed[0].id);
          setMessages(parsed[0].messages || []);
          setHistory(parsed[0].history || []);
          return;
        }
      }
    } catch {
      // ignore corrupted local storage
    }
    setSessions([]);
    startNewChat();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionsStorageKey, apiKeyStorageKey]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const startNewChat = () => {
    setCurrentSessionId(String(Date.now()));
    setMessages([]);
    setHistory([]);
    setMobileHistoryOpen(false);
  };

  const persistSession = (id: string, msgs: Message[], hist: any[]) => {
    if (msgs.length === 0) return;
    const firstUser = msgs.find((m) => m.role === 'user')?.content || 'New study chat';
    const title = firstUser.length > 42 ? `${firstUser.slice(0, 42)}…` : firstUser;
    const nextSession: ChatSession = {
      id,
      title,
      messages: msgs,
      history: hist,
      timestamp: Date.now(),
      scope: { branch: scopeBranch, semester: scopeSemester, subject: scopeSubject },
    };
    const updated = [nextSession, ...sessions.filter((s) => s.id !== id)]
      .sort((a, b) => b.timestamp - a.timestamp)
      .slice(0, 20);
    setSessions(updated);
    try {
      localStorage.setItem(sessionsStorageKey, JSON.stringify(updated));
    } catch {
      // ignore quota
    }
  };

  const deleteSession = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const updated = sessions.filter((s) => s.id !== id);
    setSessions(updated);
    try {
      localStorage.setItem(sessionsStorageKey, JSON.stringify(updated));
    } catch {}
    if (currentSessionId === id) {
      if (updated.length > 0) {
        setCurrentSessionId(updated[0].id);
        setMessages(updated[0].messages);
        setHistory(updated[0].history || []);
      } else {
        startNewChat();
      }
    }
  };

  const clearAllLocalData = () => {
    try {
      localStorage.removeItem(sessionsStorageKey);
      localStorage.removeItem(apiKeyStorageKey);
      localStorage.removeItem('gemini_api_key');
      localStorage.removeItem('vjit_ai_sessions');
    } catch {}
    setSessions([]);
    setSavedKey('');
    setApiKeyInput('');
    setConnectionState('setup_required');
    setConnectionError('');
    startNewChat();
    toast({ variant: 'success', title: 'Local JARVIS data cleared for this device' });
  };

  const verifyAndConnectKey = async () => {
    const candidate = apiKeyInput.trim();
    if (!candidate) {
      setConnectionError('Paste your Gemini API key first.');
      setConnectionState('setup_required');
      return;
    }

    setConnectionState('connecting');
    setConnectionError('');

    try {
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          apiKey: candidate,
          contents: [{ role: 'user', parts: [{ text: 'Reply with the single word OK.' }] }],
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setConnectionState('failed');
        setConnectionError(data.error || 'Could not verify this key with Gemini.');
        return;
      }
      localStorage.setItem(apiKeyStorageKey, candidate);
      setSavedKey(candidate);
      setConnectionState('connected');
      setShowAdvancedKey(false);
      toast({ variant: 'success', title: 'JARVIS connected', description: 'API key verified successfully.' });
    } catch {
      setConnectionState('failed');
      setConnectionError('Network error while verifying key.');
    }
  };

  const removeApiKey = () => {
    localStorage.removeItem(apiKeyStorageKey);
    setSavedKey('');
    setApiKeyInput('');
    setConnectionState('setup_required');
    setConnectionError('');
  };

  const handleFeedback = async (msgIdx: number, queryLogId: string | null | undefined, verdict: 'up' | 'down') => {
    if (!queryLogId) return;
    setMessages((prev) => prev.map((m, i) => (i === msgIdx ? { ...m, feedback: verdict } : m)));
    try {
      await fetch('/api/ai/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ queryLogId, verdict }),
      });
      toast({ variant: 'success', title: verdict === 'up' ? 'Feedback saved' : 'Thanks — logged for review' });
    } catch {}
  };

  const sendMessage = async (overrideText?: string) => {
    const queryText = (overrideText ?? input).trim();
    if (!queryText || loading) return;

    if (!savedKey && connectionState === 'setup_required') {
      setShowAdvancedKey(true);
      setConnectionError('Add and verify a Gemini API key under API key settings before asking live questions.');
      return;
    }

    const userMsg: Message = { role: 'user', content: queryText };
    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    setInput('');
    setLoading(true);

    try {
      const ctxRes = await fetch('/api/ai/get-context', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: queryText,
          searchAll,
          ...(searchAll
            ? {}
            : {
                branch: scopeBranch,
                semester: scopeSemester,
                subject: scopeSubject || undefined,
              }),
        }),
      });

      const ctxData = ctxRes.ok ? await ctxRes.json() : { chunks: [], grounded: false, queryLogId: null };
      const chunks: Citation[] = Array.isArray(ctxData.chunks) ? ctxData.chunks : [];
      const grounded = Boolean(ctxData.grounded && chunks.length > 0);
      const queryLogId = ctxData.queryLogId ?? null;

      let contextText = '';
      if (grounded) {
        contextText = `Context from uploaded VJIT study materials:\n${chunks
          .map((c: any) => {
            const pageTag = c.pageNumber != null ? ` (Page ${c.pageNumber})` : '';
            return `[Source: ${c.fileName}${pageTag}]:\n${c.text}`;
          })
          .join('\n\n')}`;
      } else {
        contextText =
          'No matching VJIT course materials were found above the relevance threshold. Answer clearly from general academic knowledge and start by noting that no uploaded course source matched.';
      }

      const scopeNote = activeSubjectLabel
        ? `Subject focus: ${activeSubjectLabel} (${scopeBranch}, Semester ${scopeSemester}).`
        : `Scope: ${scopeBranch}, Semester ${scopeSemester}.`;

      const prompt = `You are JARVIS, an academic study assistant for VJIT engineering students.\n${scopeNote}\n\n${contextText}\n\nStudent question: ${queryText}`;
      const nextHistory = [...history, { role: 'user', parts: [{ text: prompt }] }];

      const chatRes = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: nextHistory,
          apiKey: savedKey || undefined,
        }),
      });

      const chatData = await chatRes.json();
      if (!chatRes.ok) {
        if (/(invalid|api.?key|auth|quota|restricted)/i.test(chatData.error || '')) {
          setConnectionState('failed');
          setConnectionError(chatData.error || 'Connection failed. Check your API key.');
        }
        throw new Error(chatData.error || 'JARVIS could not generate a response.');
      }

      setConnectionState('connected');
      setConnectionError('');

      const uniqueCitations: Citation[] = [];
      const seenCit = new Set<string>();
      for (const c of chunks) {
        const k = `${c.fileName}:${c.pageNumber ?? ''}`;
        if (!seenCit.has(k)) {
          seenCit.add(k);
          uniqueCitations.push({
            fileName: c.fileName,
            pageNumber: c.pageNumber,
            webViewLink: c.webViewLink,
            subject: c.subject,
          });
        }
      }

      const assistantMsg: Message = {
        role: 'assistant',
        content: chatData.text,
        grounded,
        citations: grounded ? uniqueCitations : [],
        queryLogId,
      };
      const finalMessages = [...nextMessages, assistantMsg];
      const finalHistory = [...nextHistory, { role: 'model', parts: [{ text: chatData.text }] }];
      setMessages(finalMessages);
      setHistory(finalHistory);
      persistSession(currentSessionId, finalMessages, finalHistory);
    } catch (err: any) {
      const msgText = err?.message || 'Unable to generate an answer right now.';
      const errMessages = [
        ...nextMessages,
        { role: 'assistant' as const, content: msgText, isError: true },
      ];
      setMessages(errMessages);
      persistSession(currentSessionId, errMessages, history);
    } finally {
      setLoading(false);
    }
  };

  const statusConfig: Record<ConnectionState, { label: string; cls: string }> = {
    setup_required: { label: 'Setup needed', cls: 'bg-warning/10 border-warning/30 text-warning' },
    ready_to_test: { label: 'Ready to test', cls: 'bg-surface-hover border-border text-primary' },
    connecting: { label: 'Connecting...', cls: 'bg-accent/10 border-accent/30 text-accent' },
    connected: { label: 'Connected', cls: 'bg-success/10 border-success/30 text-success' },
    failed: { label: 'Connection failed', cls: 'bg-danger/10 border-danger/30 text-danger' },
  };

  const badge = statusConfig[connectionState];
  const semMeta = getSemesterMeta(scopeSemester);
  const scopeSummary = searchAll
    ? 'Searching all semesters and branches'
    : activeSubjectLabel
      ? `Searching ${activeSubjectLabel} · ${scopeBranch} · ${semMeta.shortLabel}`
      : `Searching ${scopeBranch} · ${semMeta.shortLabel}`;

  const suggestedPrompts = activeSubjectLabel
    ? [
        `Explain ${paramUnit ? `Unit ${paramUnit} of ` : ''}${activeSubjectLabel} in simple words`,
        `Generate a 10-mark answer from ${activeSubjectLabel}`,
        `Summarize ${paramUnit ? `Unit ${paramUnit}` : 'key exam topics'} in ${activeSubjectLabel}`,
        `Create revision questions for ${activeSubjectLabel}`,
        `Explain an important concept with an example`,
        `Quiz me on ${activeSubjectLabel}`,
      ]
    : [
        'Explain this topic in simple words',
        'Generate a 10-mark answer',
        'Summarize this unit',
        'Create revision questions',
        'Explain with an example',
        'Quiz me on this topic',
      ];

  const renderHistoryList = () => (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between pb-3 border-b border-border mb-3">
        <div className="flex items-center gap-2">
          <Clock className="w-4 h-4 text-accent" aria-hidden="true" />
          <span className="text-sm font-semibold text-primary">Chat history</span>
        </div>
        <button
          type="button"
          onClick={() => {
            setSidebarOpen(false);
            setMobileHistoryOpen(false);
          }}
          className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-study text-secondary hover:text-primary hover:bg-surface-hover"
          aria-label="Close history"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      <button type="button" onClick={startNewChat} className="study-action w-full mb-3">
        <Plus className="w-4 h-4" aria-hidden="true" />
        <span>New chat</span>
      </button>

      <div className="flex-1 overflow-y-auto space-y-1">
        {sessions.length === 0 ? (
          <p className="study-meta text-center py-6">No previous chats on this device.</p>
        ) : (
          sessions.map((s) => {
            const active = s.id === currentSessionId;
            return (
              <div
                key={s.id}
                onClick={() => {
                  setCurrentSessionId(s.id);
                  setMessages(s.messages || []);
                  setHistory(s.history || []);
                  setMobileHistoryOpen(false);
                }}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setCurrentSessionId(s.id);
                    setMessages(s.messages || []);
                    setHistory(s.history || []);
                    setMobileHistoryOpen(false);
                  }
                }}
                className={`group flex items-center justify-between gap-2 px-3 py-2 min-h-[44px] rounded-study text-sm cursor-pointer border transition-colors ${
                  active
                    ? 'bg-surface-hover border-border text-accent font-medium'
                    : 'border-transparent text-secondary hover:text-primary hover:bg-surface-hover/70'
                }`}
              >
                <span className="truncate">{s.title}</span>
                <button
                  type="button"
                  onClick={(e) => deleteSession(s.id, e)}
                  className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg text-secondary hover:text-danger opacity-70 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100"
                  aria-label={`Delete chat ${s.title}`}
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            );
          })
        )}
      </div>

      {/* Shared-Device Privacy Control */}
      <div className="pt-3 mt-3 border-t border-border space-y-2">
        <p className="study-meta text-[12px] flex items-start gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 flex-shrink-0 mt-0.5 text-secondary" aria-hidden="true" />
          <span>Saved only on this browser for your account. Clear it on shared lab PCs.</span>
        </p>
        <button
          type="button"
          onClick={clearAllLocalData}
          className="w-full min-h-[40px] px-3 rounded-study border border-border text-[13px] font-medium text-danger hover:bg-danger/10 transition-colors cursor-pointer"
        >
          Clear local data
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex flex-1 min-h-0 h-[calc(100dvh-120px)] md:h-[100dvh] max-w-6xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-3 sm:py-4 gap-4 overflow-hidden relative">
      {/* Desktop History Sidebar */}
      {sidebarOpen && (
        <aside className="hidden md:flex w-64 flex-col bg-surface border border-border rounded-study p-3.5 flex-shrink-0 overflow-hidden">
          {renderHistoryList()}
        </aside>
      )}

      {/* Mobile History Drawer */}
      {mobileHistoryOpen && (
        <div className="fixed inset-0 z-[60] md:hidden">
          <div
            className="absolute inset-0 bg-black/55"
            onClick={() => setMobileHistoryOpen(false)}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Chat history"
            className="absolute left-0 top-0 bottom-0 w-72 max-w-[85vw] bg-surface border-r border-border p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-elevated"
          >
            {renderHistoryList()}
          </div>
        </div>
      )}

      {/* Main Chat Container */}
      <div className="flex-1 flex flex-col min-w-0 bg-surface border border-border rounded-study overflow-hidden">
        {/* Header — single crisp row on both desktop and mobile */}
        <header className="px-3 sm:px-4 py-2.5 border-b border-border flex items-center justify-between gap-2 flex-nowrap">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => {
                if (window.innerWidth < 768) setMobileHistoryOpen(true);
                else setSidebarOpen((o) => !o);
              }}
              className="min-w-[44px] min-h-[44px] px-2.5 flex items-center justify-center gap-1.5 rounded-study border border-border text-secondary hover:text-primary hover:bg-surface-hover flex-shrink-0 cursor-pointer text-sm font-medium"
              aria-label="Toggle chat history"
            >
              <Menu className="w-4 h-4" aria-hidden="true" />
              <span className="hidden lg:inline">History</span>
            </button>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-nowrap">
                <h1 className="text-base font-semibold text-primary whitespace-nowrap">JARVIS</h1>
                <span className={`px-2 py-0.5 rounded-full border text-[12px] font-medium whitespace-nowrap ${badge.cls}`}>
                  {badge.label}
                </span>
              </div>
              <p className="study-meta truncate hidden sm:block">Study assistant with course citations</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowAdvancedKey((v) => !v)}
            aria-expanded={showAdvancedKey}
            aria-label="API key settings"
            className="study-action-secondary h-[44px] px-3 flex-shrink-0 whitespace-nowrap"
          >
            <Settings className="w-4 h-4" aria-hidden="true" />
            <span className="hidden sm:inline">API key</span>
          </button>
        </header>

        {/* Collapsible Advanced API Key Panel */}
        {showAdvancedKey && (
          <section
            aria-label="API key settings"
            className="px-4 py-4 border-b border-border bg-background space-y-3"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-primary">API key settings (Advanced)</h2>
                <p className="study-meta mt-0.5">
                  Bring your own Gemini API key stored only in this browser. The key is verified before JARVIS shows Connected.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAdvancedKey(false)}
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-study text-secondary hover:text-primary"
                aria-label="Close API key settings"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <label htmlFor="jarvis-api-key" className="sr-only">Gemini API key</label>
              <input
                id="jarvis-api-key"
                type="password"
                value={apiKeyInput}
                onChange={(e) => {
                  setApiKeyInput(e.target.value);
                  setConnectionError('');
                  if (e.target.value.trim() && connectionState === 'setup_required') {
                    setConnectionState('ready_to_test');
                  }
                }}
                placeholder="Paste your Gemini API key..."
                autoComplete="off"
                className="study-input flex-1 font-mono text-sm"
              />
              <button
                type="button"
                onClick={verifyAndConnectKey}
                disabled={connectionState === 'connecting'}
                className="study-action flex-shrink-0"
              >
                {connectionState === 'connecting' ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>Testing...</span>
                  </>
                ) : (
                  'Verify & connect'
                )}
              </button>
              {savedKey && (
                <button
                  type="button"
                  onClick={removeApiKey}
                  className="study-action-secondary text-danger hover:border-danger flex-shrink-0"
                >
                  Remove
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 study-meta">
              <a
                href="https://aistudio.google.com/app/apikey"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-accent hover:underline font-medium"
              >
                Get a free key from Google AI Studio
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              </a>
              <Link href="/library" className="text-secondary hover:text-primary underline">
                Continue browsing materials without AI
              </Link>
            </div>

            {connectionError && (
              <div role="alert" className="flex items-start gap-2 p-2.5 rounded-study bg-danger/10 border border-danger/30 text-danger text-sm">
                <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" aria-hidden="true" />
                <span>{connectionError}</span>
              </div>
            )}
          </section>
        )}

        {/* Messages / Welcome View */}
        <div className="flex-1 overflow-y-auto px-4 py-5 space-y-4">
          {messages.length === 0 ? (
            <div className="max-w-2xl mx-auto space-y-6">
              <div className="text-center space-y-2 pt-2">
                <div className="w-12 h-12 rounded-xl bg-accent/10 border border-accent/20 text-accent flex items-center justify-center mx-auto">
                  <Bot className="w-6 h-6" aria-hidden="true" />
                </div>
                <h2 className="study-section-title">
                  {activeSubjectLabel ? `Ask about ${activeSubjectLabel}` : 'What are you studying today?'}
                </h2>
                <p className="study-meta text-sm">
                  Answers pull from uploaded course materials first and clearly show when general knowledge is used.
                </p>
              </div>

              {/* Contextual Prompt Suggestions */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {suggestedPrompts.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => sendMessage(prompt)}
                    className="study-surface-interactive px-3 py-2.5 text-left text-[13px] leading-snug font-medium text-primary min-h-[44px] cursor-pointer"
                  >
                    {prompt}
                  </button>
                ))}
              </div>

              {/* Clearly Labeled Sample Q&A Preview (Expo-ready, honest — NOT fake live AI!) */}
              <div className="rounded-study bg-background border border-border p-4 space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-[12px] font-semibold text-secondary">
                    Sample preview — example format only (not a live AI response)
                  </span>
                  {connectionState === 'setup_required' && (
                    <button
                      type="button"
                      onClick={() => setShowAdvancedKey(true)}
                      className="text-[13px] font-medium text-accent hover:underline cursor-pointer"
                    >
                      Connect API key to ask live
                    </button>
                  )}
                </div>

                <div className="space-y-2.5 text-sm">
                  <div className="flex justify-end">
                    <div className="px-3.5 py-2 rounded-study bg-accent text-on-accent font-medium max-w-[90%]">
                      Explain normalization in 2 lines for my DBMS exam.
                    </div>
                  </div>
                  <div className="p-3.5 rounded-study bg-surface border border-border space-y-2">
                    <p className="text-primary leading-relaxed">
                      Normalization organizes database tables to reduce duplicate data and prevent update, insert, and delete anomalies by splitting related data into well-structured tables (1NF, 2NF, 3NF, BCNF).
                    </p>
                    <div className="pt-2 border-t border-border flex flex-wrap items-center gap-2 study-meta">
                      <span className="inline-flex items-center gap-1 font-medium text-success">
                        <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                        Course source example:
                      </span>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-background border border-border">
                        <FileText className="w-3 h-3" aria-hidden="true" />
                        DBMS Unit 3 · Normalization (Page 1)
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="max-w-3xl mx-auto space-y-4">
              {messages.map((msg, i) => (
                <div
                  key={i}
                  className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[92%] sm:max-w-[82%] px-4 py-3 rounded-study text-sm leading-relaxed ${
                      msg.role === 'user'
                        ? 'bg-accent text-on-accent font-medium'
                        : msg.isError
                          ? 'bg-danger/10 border border-danger/30 text-danger'
                          : 'bg-background border border-border text-primary'
                    }`}
                  >
                    {msg.role === 'assistant' ? (
                      <div className="space-y-3">
                        {!msg.isError && msg.grounded === false && (
                          <p className="text-[12px] font-medium text-warning pb-2 border-b border-border">
                            General AI answer — no matching uploaded course material was found for this question.
                          </p>
                        )}
                        {!msg.isError && msg.grounded && (
                          <p className="text-[12px] font-medium text-success pb-2 border-b border-border inline-flex items-center gap-1.5">
                            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                            Grounded in uploaded course materials
                          </p>
                        )}

                        <div
                          className="space-y-1.5 break-words"
                          dangerouslySetInnerHTML={{ __html: renderSafeMarkdown(msg.content) }}
                        />

                        {msg.citations && msg.citations.length > 0 && (
                          <div className="pt-2.5 border-t border-border space-y-1.5">
                            <p className="study-meta font-medium text-primary">Sources used</p>
                            <div className="flex flex-wrap gap-1.5">
                              {msg.citations.map((cit, ci) => (
                                <a
                                  key={`${cit.fileName}-${ci}`}
                                  href={cit.webViewLink}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-surface border border-border hover:border-accent study-meta text-primary transition-colors"
                                >
                                  <FileText className="w-3.5 h-3.5 text-accent" aria-hidden="true" />
                                  <span className="truncate max-w-[200px]">{cit.fileName}</span>
                                  {cit.pageNumber != null && (
                                    <span className="text-secondary">p. {cit.pageNumber}</span>
                                  )}
                                  <ExternalLink className="w-3 h-3 text-secondary" aria-hidden="true" />
                                </a>
                              ))}
                            </div>
                          </div>
                        )}

                        {msg.queryLogId && !msg.isError && (
                          <div className="pt-2 border-t border-border flex items-center gap-2 study-meta">
                            <span>Helpful?</span>
                            <button
                              type="button"
                              onClick={() => handleFeedback(i, msg.queryLogId, 'up')}
                              aria-label="Mark response as helpful"
                              aria-pressed={msg.feedback === 'up'}
                              className={`min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg border cursor-pointer ${
                                msg.feedback === 'up'
                                  ? 'border-success text-success bg-success/10'
                                  : 'border-border text-secondary hover:text-primary'
                              }`}
                            >
                              <ThumbsUp className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleFeedback(i, msg.queryLogId, 'down')}
                              aria-label="Mark response as not helpful"
                              aria-pressed={msg.feedback === 'down'}
                              className={`min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg border cursor-pointer ${
                                msg.feedback === 'down'
                                  ? 'border-danger text-danger bg-danger/10'
                                  : 'border-border text-secondary hover:text-primary'
                              }`}
                            >
                              <ThumbsDown className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        )}
                      </div>
                    ) : (
                      <span className="whitespace-pre-wrap break-words">{msg.content}</span>
                    )}
                  </div>
                </div>
              ))}

              {loading && (
                <div className="flex justify-start">
                  <div className="px-4 py-3 rounded-study bg-background border border-border text-sm text-secondary inline-flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin text-accent" aria-hidden="true" />
                    <span>Checking course notes and preparing answer…</span>
                  </div>
                </div>
              )}
              <div ref={bottomRef} />
            </div>
          )}
        </div>

        {/* Editable Scope Bar + Composer */}
        <div className="border-t border-border bg-surface px-4 py-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setShowScopeEditor((v) => !v)}
              aria-expanded={showScopeEditor}
              className="inline-flex items-center gap-1.5 text-[13px] font-medium text-accent hover:underline cursor-pointer"
            >
              <span>{scopeSummary}</span>
              {showScopeEditor ? (
                <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
              )}
            </button>

            <label
              htmlFor="jarvis-search-all"
              className="inline-flex items-center gap-2 text-[13px] font-medium text-secondary hover:text-primary cursor-pointer min-h-[32px]"
            >
              <input
                id="jarvis-search-all"
                type="checkbox"
                checked={searchAll}
                onChange={(e) => setSearchAll(e.target.checked)}
                className="w-4 h-4 rounded border-control-border accent-accent cursor-pointer"
              />
              <Globe className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Search all semesters and branches</span>
            </label>
          </div>

          {showScopeEditor && !searchAll && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
              <select
                aria-label="JARVIS branch scope"
                value={scopeBranch}
                onChange={(e) => {
                  setScopeBranch(e.target.value);
                  setScopeSubject('');
                }}
                className="study-select min-h-[40px]"
              >
                {BRANCHES.map((b) => (
                  <option key={b.id} value={b.id}>{b.short}</option>
                ))}
              </select>

              <select
                aria-label="JARVIS semester scope"
                value={String(scopeSemester)}
                onChange={(e) => {
                  setScopeSemester(Number(e.target.value));
                  setScopeSubject('');
                }}
                className="study-select min-h-[40px]"
              >
                {[1, 2, 3, 4, 5, 6, 7, 8].map((sem) => (
                  <option key={sem} value={String(sem)}>{getSemesterMeta(sem).fullLabel}</option>
                ))}
              </select>

              <select
                aria-label="JARVIS subject scope"
                value={scopeSubject}
                onChange={(e) => setScopeSubject(e.target.value)}
                className="study-select min-h-[40px]"
              >
                <option value="">All subjects in term</option>
                {scopeSubjectsList.map((s) => (
                  <option key={s.id} value={s.id}>{s.label}</option>
                ))}
              </select>
            </div>
          )}

          <div className="flex items-center gap-2">
            <label htmlFor="jarvis-composer" className="sr-only">
              Ask JARVIS a question
            </label>
            <input
              id="jarvis-composer"
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && sendMessage()}
              placeholder={
                activeSubjectLabel
                  ? `Ask about ${activeSubjectLabel}...`
                  : 'Ask a question about your syllabus or notes...'
              }
              className="study-input flex-1"
            />
            <button
              type="button"
              onClick={() => sendMessage()}
              disabled={!input.trim() || loading}
              className="study-action flex-shrink-0"
              aria-label="Send question to JARVIS"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <Send className="w-4 h-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function AIPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-5xl mx-auto w-full px-4 py-8 space-y-4">
          <div className="skeleton h-12 w-full rounded-study" />
          <div className="skeleton h-80 w-full rounded-study" />
        </div>
      }
    >
      <AIPageContent />
    </Suspense>
  );
}
