'use client';

import { useEffect, useState } from 'react';
import {
  Activity, CheckCircle2, AlertTriangle, ThumbsDown,
  Layers, RefreshCw, Loader2, ArrowLeft, ShieldAlert,
} from 'lucide-react';
import Link from 'next/link';

interface MetricsData {
  totalQueries: number;
  queriesPerDay: number;
  groundedRatePct: number;
  avgLatencyMs: number;
  p95LatencyMs: number;
  thumbsUpRatePct: number;
  fallbackCount: number;
  topUngroundedQueries: Array<{ query: string; count: number; lastAsked: string }>;
  topThumbsDownQueries: Array<{
    feedbackId: string;
    query: string;
    userBranch: string;
    topScore: number;
    optionalComment?: string;
    createdAt: string;
  }>;
  scoreHistogram: Record<string, number>;
  sourceSplit: { native: number; ocr: number };
}

export default function AdminRagDashboardPage() {
  const [data, setData] = useState<MetricsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchMetrics = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/admin/rag-metrics');
      if (!res.ok) {
        if (res.status === 403) throw new Error('Forbidden: Admin access required');
        throw new Error('Failed to load metrics');
      }
      const json = await res.json();
      setData(json);
    } catch (err: any) {
      setError(err.message || 'Error fetching metrics');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMetrics();
  }, []);

  if (loading) {
    return (
      <div className="min-h-[70vh] bg-background flex flex-col items-center justify-center text-primary">
        <Loader2 className="w-7 h-7 animate-spin text-accent mb-3" />
        <p className="text-sm text-secondary">Loading RAG observability metrics…</p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-[70vh] bg-background flex flex-col items-center justify-center p-6 text-center gap-3">
        <ShieldAlert className="w-10 h-10 text-danger" />
        <h1 className="study-section-title">Access restricted</h1>
        <p className="study-meta text-sm">{error}</p>
        <Link href="/admin" className="study-action">
          Return to admin panel
        </Link>
      </div>
    );
  }

  const totalSourceChunks = (data.sourceSplit.native || 0) + (data.sourceSplit.ocr || 0);
  const nativePct = totalSourceChunks > 0 ? ((data.sourceSplit.native / totalSourceChunks) * 100).toFixed(1) : '100.0';
  const ocrPct = totalSourceChunks > 0 ? ((data.sourceSplit.ocr / totalSourceChunks) * 100).toFixed(1) : '0.0';

  return (
    <div className="min-h-screen bg-background text-primary p-4 sm:p-6 md:p-8 space-y-6 max-w-7xl mx-auto w-full">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
        <div className="flex items-center gap-3">
          <Link
            href="/admin"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-study border border-border bg-surface text-secondary hover:text-primary hover:bg-surface-hover"
            aria-label="Back to admin panel"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <h1 className="study-title flex items-center gap-2">
              <Activity className="w-5 h-5 text-accent" /> RAG observability
            </h1>
            <p className="study-meta">Production query metrics, grounding accuracy, and student feedback</p>
          </div>
        </div>

        <button type="button" onClick={fetchMetrics} className="study-action-secondary">
          <RefreshCw className="w-4 h-4" /> Refresh metrics
        </button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="study-surface p-4 space-y-1">
          <span className="study-meta">Queries / day</span>
          <p className="text-xl font-bold text-primary tabular-nums">{data.queriesPerDay}</p>
          <span className="study-meta">Total: {data.totalQueries}</span>
        </div>

        <div className="study-surface p-4 space-y-1">
          <span className="study-meta">Grounded rate</span>
          <p className="text-xl font-bold text-success tabular-nums">{data.groundedRatePct}%</p>
          <span className="study-meta">Score ≥ 0.6</span>
        </div>

        <div className="study-surface p-4 space-y-1">
          <span className="study-meta">Avg latency</span>
          <p className="text-xl font-bold text-accent tabular-nums">{data.avgLatencyMs} ms</p>
          <span className="study-meta">End-to-end</span>
        </div>

        <div className="study-surface p-4 space-y-1">
          <span className="study-meta">P95 latency</span>
          <p className="text-xl font-bold text-accent tabular-nums">{data.p95LatencyMs} ms</p>
          <span className="study-meta">95th percentile</span>
        </div>

        <div className="study-surface p-4 space-y-1">
          <span className="study-meta">Thumbs up rate</span>
          <p className="text-xl font-bold text-success tabular-nums">{data.thumbsUpRatePct}%</p>
          <span className="study-meta">Student verdicts</span>
        </div>

        <div className="study-surface p-4 space-y-1">
          <span className="study-meta">3s fallbacks</span>
          <p className={`text-xl font-bold tabular-nums ${data.fallbackCount > 0 ? 'text-warning' : 'text-secondary'}`}>
            {data.fallbackCount}
          </p>
          <span className="study-meta">Vector fallback</span>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="study-surface p-5 space-y-4">
          <h2 className="text-base font-semibold text-primary flex items-center gap-2">
            <Layers className="w-4 h-4 text-accent" /> Retrieval score distribution
          </h2>
          <div className="space-y-3">
            {Object.entries(data.scoreHistogram).map(([range, count]) => {
              const maxVal = Math.max(1, ...Object.values(data.scoreHistogram));
              const barWidth = Math.round((count / maxVal) * 100);
              return (
                <div key={range} className="space-y-1">
                  <div className="flex justify-between study-meta tabular-nums">
                    <span>Score {range}</span>
                    <span className="font-mono">{count} queries</span>
                  </div>
                  <div className="w-full bg-background rounded-full h-2 overflow-hidden border border-border">
                    <div className="bg-accent h-2 rounded-full" style={{ width: `${barWidth}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="study-surface p-5 space-y-4">
          <h2 className="text-base font-semibold text-primary flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-success" /> Native vs OCR chunk usage
          </h2>
          <p className="study-meta text-sm">
            Breakdown of retrieved chunks served during RAG generation.
          </p>
          <div className="grid grid-cols-2 gap-4 text-center">
            <div className="p-4 rounded-study bg-background border border-border">
              <span className="study-meta font-medium">Native extracted</span>
              <p className="text-2xl font-bold text-accent mt-1 tabular-nums">{data.sourceSplit.native}</p>
              <span className="study-meta">{nativePct}%</span>
            </div>
            <div className="p-4 rounded-study bg-background border border-border">
              <span className="study-meta font-medium">OCR transcribed</span>
              <p className="text-2xl font-bold text-success mt-1 tabular-nums">{data.sourceSplit.ocr}</p>
              <span className="study-meta">{ocrPct}%</span>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="study-surface p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-primary flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-warning" /> Top ungrounded queries
            </h2>
            <span className="study-meta">{data.topUngroundedQueries.length} items</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="study-meta border-b border-border bg-background">
                <tr>
                  <th className="py-2 px-3 font-medium">Query</th>
                  <th className="py-2 px-3 text-right font-medium">Count</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.topUngroundedQueries.length === 0 ? (
                  <tr>
                    <td colSpan={2} className="py-6 text-center study-meta">
                      No ungrounded queries recorded yet.
                    </td>
                  </tr>
                ) : (
                  data.topUngroundedQueries.map((item, idx) => (
                    <tr key={idx} className="hover:bg-surface-hover">
                      <td className="py-2.5 px-3 font-medium text-primary max-w-xs truncate">{item.query}</td>
                      <td className="py-2.5 px-3 text-right font-mono text-warning tabular-nums">{item.count}×</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="study-surface p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-primary flex items-center gap-2">
              <ThumbsDown className="w-4 h-4 text-danger" /> Top thumbs-down queries
            </h2>
            <span className="study-meta">{data.topThumbsDownQueries.length} items</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="study-meta border-b border-border bg-background">
                <tr>
                  <th className="py-2 px-3 font-medium">Query</th>
                  <th className="py-2 px-3 font-medium">Branch</th>
                  <th className="py-2 px-3 text-right font-medium">Top score</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.topThumbsDownQueries.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="py-6 text-center study-meta">
                      No thumbs-down feedback recorded yet.
                    </td>
                  </tr>
                ) : (
                  data.topThumbsDownQueries.map((item) => (
                    <tr key={item.feedbackId} className="hover:bg-surface-hover">
                      <td className="py-2.5 px-3 font-medium text-primary max-w-xs truncate">{item.query}</td>
                      <td className="py-2.5 px-3 study-meta">{item.userBranch}</td>
                      <td className="py-2.5 px-3 text-right font-mono text-danger tabular-nums">{item.topScore.toFixed(3)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
