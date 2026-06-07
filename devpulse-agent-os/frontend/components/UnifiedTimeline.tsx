'use client';

import React, { useState, useEffect, useCallback } from 'react';

// ─── Types ───────────────────────────────────────────────────────────────────

interface RiskAnalysis {
  change_summary: string;
  technical_breakdown: string;
  risk_level: 'low' | 'medium' | 'high';
  risk_justification: string;
  impact_scope: string[];
  _fallback?: boolean;
}

interface TimelineEvent {
  id: string;
  source: 'github' | 'jira' | 'slack' | 'jenkins';
  event_type: string;
  timestamp: string | null;
  ticket_id: string | null;
  title: string;
  description: string;
  metadata: Record<string, unknown>;
  risk_level: string | null;
  risk_summary: string | null;
  risk_color: 'red' | 'amber' | 'green' | null;
  ai_analysis: RiskAnalysis | null;
}

interface TimelineResponse {
  ticket_filter: string | null;
  total_events: number;
  source_counts: { github: number; jira: number; slack: number; jenkins: number };
  events: TimelineEvent[];
  generated_at: string;
}

// ─── Props ────────────────────────────────────────────────────────────────────

interface UnifiedTimelineProps {
  /** Jira ticket key to pre-filter the feed (e.g. "SCRUM-4") */
  ticketId?: string;
  /** Compact mode: shown inside the ContextDrawer. Full mode: standalone section */
  compact?: boolean;
  /** Called when the component wants the parent to close/collapse it */
  onClose?: () => void;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatTime(iso: string | null): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

function timeAgo(iso: string | null): string {
  if (!iso) return '';
  try {
    const diff = Date.now() - new Date(iso).getTime();
    const minutes = Math.floor(diff / 60_000);
    if (minutes < 1) return 'just now';
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    return `${days}d ago`;
  } catch {
    return '';
  }
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function SourceIcon({ source }: { source: string }) {
  if (source === 'github') {
    return (
      <svg
        className="w-3.5 h-3.5 text-gray-700"
        viewBox="0 0 24 24"
        fill="currentColor"
      >
        <path d="M12 2C6.477 2 2 6.477 2 12c0 4.42 2.865 8.17 6.839 9.49.5.092.682-.217.682-.482 0-.237-.008-.866-.013-1.7-2.782.603-3.369-1.34-3.369-1.34-.454-1.156-1.11-1.462-1.11-1.462-.908-.62.069-.608.069-.608 1.003.07 1.531 1.03 1.531 1.03.892 1.529 2.341 1.087 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.11-4.555-4.943 0-1.091.39-1.984 1.029-2.683-.103-.253-.446-1.27.098-2.647 0 0 .84-.269 2.75 1.025A9.578 9.578 0 0112 6.836c.85.004 1.705.114 2.504.336 1.909-1.294 2.747-1.025 2.747-1.025.546 1.377.203 2.394.1 2.647.64.699 1.028 1.592 1.028 2.683 0 3.842-2.339 4.687-4.566 4.935.359.309.678.919.678 1.852 0 1.336-.012 2.415-.012 2.743 0 .267.18.578.688.48C19.138 20.167 22 16.418 22 12c0-5.523-4.477-10-10-10z" />
      </svg>
    );
  }
  if (source === 'jira') {
    return (
      <div className="w-3.5 h-3.5 bg-blue-500 rounded-sm flex items-center justify-center shrink-0">
        <span className="text-white font-black" style={{ fontSize: 7 }}>J</span>
      </div>
    );
  }
  if (source === 'jenkins') {
    return (
      <svg className="w-3.5 h-3.5 text-orange-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z" />
      </svg>
    );
  }
  // Slack
  return (
    <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none">
      <path d="M5.042 15.165a2.528 2.528 0 01-2.52 2.523A2.528 2.528 0 010 15.165a2.527 2.527 0 012.522-2.52h2.52v2.52zm1.271 0a2.527 2.527 0 012.521-2.52 2.527 2.527 0 012.521 2.52v6.313A2.528 2.528 0 018.834 24a2.528 2.528 0 01-2.521-2.522v-6.313zM8.834 5.042a2.528 2.528 0 01-2.521-2.52A2.528 2.528 0 018.834 0a2.527 2.527 0 012.521 2.522v2.52H8.834zm0 1.271a2.527 2.527 0 012.521 2.521 2.527 2.527 0 01-2.521 2.521H2.522A2.528 2.528 0 010 8.834a2.528 2.528 0 012.522-2.521h6.312zm10.122 2.521a2.528 2.528 0 012.522-2.521A2.528 2.528 0 0124 8.834a2.527 2.527 0 01-2.522 2.521h-2.522V8.834zm-1.268 0a2.527 2.527 0 01-2.523 2.521 2.526 2.526 0 01-2.52-2.521V2.522A2.527 2.527 0 0115.165 0a2.528 2.528 0 012.523 2.522v6.312zm-2.523 10.122a2.528 2.528 0 012.523 2.522A2.528 2.528 0 0115.165 24a2.527 2.527 0 01-2.52-2.522v-2.522h2.52zm0-1.268a2.527 2.527 0 01-2.52-2.523 2.526 2.526 0 012.52-2.52h6.313A2.527 2.527 0 0124 15.165a2.528 2.528 0 01-2.522 2.523h-6.313z" fill="#E01E5A" />
    </svg>
  );
}

function RiskBadge({ level, compact }: { level: string; compact?: boolean }) {
  const l = level.toLowerCase();
  const cls =
    l === 'high'
      ? 'bg-red-50 text-red-600 border-red-200'
      : l === 'medium'
      ? 'bg-amber-50 text-amber-700 border-amber-200'
      : 'bg-emerald-50 text-emerald-600 border-emerald-200';
  return (
    <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded border uppercase tracking-wider shrink-0 ${cls}`}>
      {compact ? l.slice(0, 3) : `${l} risk`}
    </span>
  );
}

function SourceBadge({ source, eventType }: { source: string; eventType: string }) {
  const isPR = eventType === 'pull_request';
  if (source === 'github') {
    return (
      <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded border uppercase tracking-wider ${
        isPR ? 'bg-purple-50 text-purple-600 border-purple-200' : 'bg-slate-100 text-slate-600 border-slate-200'
      }`}>
        {isPR ? 'PR' : 'Push'}
      </span>
    );
  }
  if (source === 'jira') {
    return (
      <span className="text-[9px] font-bold px-1.5 py-0.5 rounded border uppercase tracking-wider bg-blue-50 text-blue-600 border-blue-200">
        Jira
      </span>
    );
  }
  if (source === 'jenkins') {
    return (
      <span className="text-[9px] font-bold px-1.5 py-0.5 rounded border uppercase tracking-wider bg-orange-50 text-orange-600 border-orange-200">
        Jenkins
      </span>
    );
  }
  return (
    <span className="text-[9px] font-bold px-1.5 py-0.5 rounded border uppercase tracking-wider bg-fuchsia-50 text-fuchsia-600 border-fuchsia-200">
      Slack
    </span>
  );
}

function RiskPanel({ analysis }: { analysis: RiskAnalysis }) {
  const [open, setOpen] = useState(false);
  const riskColor =
    analysis.risk_level === 'high'
      ? 'border-red-200 bg-red-50'
      : analysis.risk_level === 'medium'
      ? 'border-amber-200 bg-amber-50'
      : 'border-emerald-200 bg-emerald-50';

  return (
    <div className={`rounded-lg border ${riskColor} p-3 mt-2`}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-[9.5px] font-bold uppercase tracking-wider text-indigo-600 px-1.5 py-0.5 bg-indigo-50 rounded border border-indigo-200">
            ✦ AI Risk
          </span>
          <RiskBadge level={analysis.risk_level} />
          {analysis._fallback && (
            <span className="text-[9px] text-gray-400 font-medium">(offline fallback)</span>
          )}
        </div>
        <button
          onClick={() => setOpen(!open)}
          className="text-[10px] text-indigo-500 hover:text-indigo-700 font-medium transition-colors"
        >
          {open ? 'Hide ▲' : 'Details ▼'}
        </button>
      </div>

      <p className="text-xs text-gray-700 leading-relaxed mt-2">{analysis.change_summary}</p>

      {open && (
        <div className="mt-3 flex flex-col gap-2 border-t border-gray-200 pt-2">
          <div>
            <span className="text-[9.5px] font-bold text-gray-500 uppercase tracking-wide">Technical</span>
            <p className="text-xs text-gray-600 leading-relaxed mt-0.5">{analysis.technical_breakdown}</p>
          </div>
          <div>
            <span className="text-[9.5px] font-bold text-gray-500 uppercase tracking-wide">Why this risk?</span>
            <p className="text-xs text-gray-600 leading-relaxed mt-0.5">{analysis.risk_justification}</p>
          </div>
          {analysis.impact_scope && analysis.impact_scope.length > 0 && (
            <div>
              <span className="text-[9.5px] font-bold text-gray-500 uppercase tracking-wide">Impact scope</span>
              <div className="flex gap-1 flex-wrap mt-1">
                {analysis.impact_scope.map((scope, i) => (
                  <span
                    key={i}
                    className="text-[9px] bg-white border border-gray-200 px-1.5 py-0.5 rounded font-mono text-gray-600"
                  >
                    {scope}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function EventCard({ event, compact }: { event: TimelineEvent; compact?: boolean }) {
  const meta = event.metadata as Record<string, unknown>;

  // Pre-typed extracted values to satisfy TS strict ReactNode check
  const commits = Array.isArray(meta.commits)
    ? (meta.commits as { sha: string; message: string; author: string }[])
    : [];
  const prUrl = typeof meta.pr_url === 'string' ? meta.pr_url : null;
  const jiraStatus = typeof meta.status === 'string' ? meta.status : null;
  const jiraPriority = typeof meta.priority === 'string' ? meta.priority : null;
  const jiraUrl = typeof meta.jira_url === 'string' ? meta.jira_url : null;
  const mentionedTickets = Array.isArray(meta.mentioned_tickets)
    ? (meta.mentioned_tickets as string[])
    : [];

  return (
    <div className="flex gap-3 group">
      <div className="flex flex-col items-center shrink-0 pt-1">
        <div className={`w-6 h-6 rounded-full flex items-center justify-center border-2 ${
          event.source === 'github'
            ? 'border-gray-300 bg-white group-hover:border-gray-400'
            : event.source === 'jira'
            ? 'border-blue-300 bg-blue-50 group-hover:border-blue-500'
            : event.source === 'jenkins'
            ? 'border-orange-300 bg-orange-50 group-hover:border-orange-500'
            : 'border-fuchsia-300 bg-fuchsia-50 group-hover:border-fuchsia-500'
        } transition-colors`}>
          <SourceIcon source={event.source} />
        </div>
        <div className="flex-1 w-px bg-gray-100 mt-1 min-h-[12px]" />
      </div>

      <div className="flex-1 pb-4 min-w-0">
        <div className="bg-white border border-gray-100 rounded-xl p-3 shadow-sm hover:shadow-md transition-shadow">
          <div className="flex items-start gap-2 flex-wrap">
            <SourceBadge source={event.source} eventType={event.event_type} />

            {event.ticket_id && (
              <span className="text-[9px] font-mono font-bold text-blue-600 bg-blue-50 border border-blue-200 px-1.5 py-0.5 rounded">
                {event.ticket_id}
              </span>
            )}

            {event.risk_level && <RiskBadge level={event.risk_level} compact />}

            <span className="ml-auto text-[10px] text-gray-400 shrink-0">
              {timeAgo(event.timestamp)}
            </span>
          </div>

          <div className="text-xs font-semibold text-gray-800 mt-2 leading-snug truncate">
            {event.title}
          </div>

          {event.description && (
            <div className="text-[11px] text-gray-500 mt-0.5 leading-relaxed line-clamp-2">
              {event.description}
            </div>
          )}

          {event.source === 'github' && event.event_type === 'push' && commits.length > 0 && (
            <div className="mt-2 pl-2 border-l-2 border-slate-200 flex flex-col gap-0.5">
              {commits.slice(0, 3).map((c, i) => (
                <div key={i} className="flex items-start gap-2">
                  <span className="font-mono text-[9px] text-slate-400 shrink-0 pt-0.5">{c.sha}</span>
                  <span className="text-[10px] text-gray-600 leading-snug truncate">{c.message}</span>
                </div>
              ))}
            </div>
          )}

          {event.source === 'github' && event.event_type === 'pull_request' && prUrl && (
            <a
              href={prUrl}
              target="_blank"
              rel="noreferrer"
              className="text-[10px] text-blue-500 hover:underline mt-1 inline-block"
            >
              View PR ↗
            </a>
          )}

          {event.source === 'jira' && (
            <div className="flex items-center gap-2 mt-1.5">
              {jiraStatus && (
                <span className="text-[9px] font-medium text-gray-500 bg-gray-100 px-1.5 py-0.5 rounded">
                  {jiraStatus}
                </span>
              )}
              {jiraPriority && (
                <span className="text-[9px] font-medium text-amber-600 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded">
                  {jiraPriority}
                </span>
              )}
              {jiraUrl && (
                <a
                  href={jiraUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[10px] text-blue-500 hover:underline ml-auto"
                >
                  Open ↗
                </a>
              )}
            </div>
          )}

          {event.source === 'slack' && mentionedTickets.length > 0 && (
            <div className="flex gap-1 flex-wrap mt-1.5">
              {mentionedTickets.map((tid) => (
                <span key={tid} className="text-[9px] font-mono text-blue-600 bg-blue-50 border border-blue-200 px-1.5 py-0.5 rounded">
                  {tid}
                </span>
              ))}
            </div>
          )}

          {event.source === 'jenkins' && (
            <div className="flex items-center gap-2 mt-1.5">
              <span className={`text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded border ${
                event.metadata.status === 'SUCCESS' ? 'bg-emerald-50 text-emerald-600 border-emerald-200' :
                event.metadata.status === 'FAILURE' ? 'bg-red-50 text-red-600 border-red-200' :
                event.metadata.status === 'UNSTABLE' ? 'bg-amber-50 text-amber-600 border-amber-200' :
                'bg-blue-50 text-blue-600 border-blue-200'
              }`}>
                {event.metadata.status as string}
              </span>
              {typeof event.metadata.url === 'string' && (
                <a
                  href={event.metadata.url}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[10px] text-blue-500 hover:underline ml-auto"
                >
                  View Build ↗
                </a>
              )}
            </div>
          )}

          {event.ai_analysis && !compact && (
            <RiskPanel analysis={event.ai_analysis} />
          )}

          {event.ai_analysis && compact && (
            <div className="mt-1.5">
              <p className="text-[10px] text-gray-500 leading-snug line-clamp-1">
                {event.ai_analysis.change_summary}
              </p>
            </div>
          )}

          <div className="text-[9.5px] text-gray-300 mt-2">{formatTime(event.timestamp)}</div>
        </div>
      </div>
    </div>
  );
}

function SourceFilterButton({
  label,
  active,
  count,
  onClick,
  color,
}: {
  label: string;
  active: boolean;
  count: number;
  onClick: () => void;
  color: string;
}) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-all border ${
        active
          ? `${color} shadow-sm`
          : 'bg-white border-gray-200 text-gray-500 hover:border-gray-300'
      }`}
    >
      {label}
      <span className={`text-[10px] px-1 rounded font-bold ${active ? 'bg-white/50' : 'bg-gray-100'}`}>
        {count}
      </span>
    </button>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

export function UnifiedTimeline({ ticketId, compact = false, onClose }: UnifiedTimelineProps) {
  const [data, setData] = useState<TimelineResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sourceFilter, setSourceFilter] = useState<'all' | 'github' | 'jira' | 'slack' | 'jenkins'>('all');

  const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

  const fetchTimeline = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ limit: '60' });
      if (ticketId) params.set('ticket_id', ticketId);
      const res = await fetch(`${API_BASE}/api/v1/dashboard/timeline?${params}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json: TimelineResponse = await res.json();
      setData(json);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load timeline');
    } finally {
      setLoading(false);
    }
  }, [ticketId, API_BASE]);

  useEffect(() => {
    void fetchTimeline();
  }, [fetchTimeline]);

  const filteredEvents = (data?.events || []).filter(
    (e) => sourceFilter === 'all' || e.source === sourceFilter,
  );

  // ── Loading ──────────────────────────────────────────────────────────────────
  if (loading) {
    return (
      <div className={`flex flex-col items-center justify-center gap-3 ${compact ? 'py-10' : 'py-20'} text-gray-400`}>
        <div className="w-7 h-7 border-2 border-indigo-200 border-t-indigo-600 rounded-full animate-spin" />
        <span className="text-sm font-medium">Building unified timeline…</span>
      </div>
    );
  }

  // ── Error ────────────────────────────────────────────────────────────────────
  if (error) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-center">
        <p className="text-sm text-red-600 font-medium">Failed to load timeline</p>
        <p className="text-xs text-red-400 mt-1">{error}</p>
        <button
          onClick={fetchTimeline}
          className="mt-3 text-xs text-red-600 border border-red-300 px-3 py-1 rounded-full hover:bg-red-100 transition-colors"
        >
          Retry
        </button>
      </div>
    );
  }

  // ── Empty ────────────────────────────────────────────────────────────────────
  if (!data || data.total_events === 0) {
    return (
      <div className="rounded-xl border-2 border-dashed border-gray-200 p-8 text-center">
        <p className="text-sm text-gray-400">No events yet in the timeline.</p>
        {ticketId && (
          <p className="text-xs text-gray-300 mt-1">
            Push a commit mentioning &quot;{ticketId}&quot; to see activity here.
          </p>
        )}
      </div>
    );
  }

  // ── Full render ───────────────────────────────────────────────────────────────
  return (
    <div className={compact ? '' : 'flex flex-col gap-3'}>
      {/* Header — only in non-compact mode */}
      {!compact && (
        <div className="flex items-center justify-between px-5 pt-5 pb-3 border-b border-gray-100">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded-lg bg-indigo-600 flex items-center justify-center">
              <svg className="w-3.5 h-3.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 10h16M4 14h16M4 18h16" />
              </svg>
            </div>
            <div>
              <span className="text-xs font-bold text-gray-700 uppercase tracking-wide">
                Unified Event Pipeline
              </span>
              {ticketId && (
                <span className="ml-2 text-[10px] font-mono text-blue-600 bg-blue-50 border border-blue-200 px-1.5 py-0.5 rounded">
                  {ticketId}
                </span>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={fetchTimeline}
              className="text-[10px] text-gray-400 hover:text-gray-600 transition-colors px-2 py-1 rounded hover:bg-gray-100"
            >
              ↻ Refresh
            </button>
            {onClose && (
              <button
                onClick={onClose}
                className="text-gray-400 hover:text-gray-600 transition-colors w-6 h-6 flex items-center justify-center rounded hover:bg-gray-100"
              >
                ✕
              </button>
            )}
          </div>
        </div>
      )}

      {/* Source filter pills */}
      <div className="flex gap-1.5 flex-wrap mb-3">
        <SourceFilterButton
          label="All"
          active={sourceFilter === 'all'}
          count={data.total_events}
          onClick={() => setSourceFilter('all')}
          color="bg-indigo-50 border-indigo-300 text-indigo-700"
        />
        <SourceFilterButton
          label="GitHub"
          active={sourceFilter === 'github'}
          count={data.source_counts.github}
          onClick={() => setSourceFilter('github')}
          color="bg-slate-100 border-slate-400 text-slate-700"
        />
        <SourceFilterButton
          label="Jira"
          active={sourceFilter === 'jira'}
          count={data.source_counts.jira}
          onClick={() => setSourceFilter('jira')}
          color="bg-blue-50 border-blue-400 text-blue-700"
        />
        <SourceFilterButton
          label="Slack"
          active={sourceFilter === 'slack'}
          count={data.source_counts.slack}
          onClick={() => setSourceFilter('slack')}
          color="bg-fuchsia-50 border-fuchsia-400 text-fuchsia-700"
        />
        <SourceFilterButton
          label="Jenkins"
          active={sourceFilter === 'jenkins'}
          count={data.source_counts.jenkins || 0}
          onClick={() => setSourceFilter('jenkins')}
          color="bg-orange-50 border-orange-400 text-orange-700"
        />
        <span className="ml-auto text-[10px] text-gray-300 self-center">
          {filteredEvents.length} event{filteredEvents.length !== 1 ? 's' : ''}
        </span>
      </div>

      {/* Timeline list */}
      <div>
        {filteredEvents.length === 0 ? (
          <div className="py-6 text-center text-gray-400 text-sm border-2 border-dashed border-gray-100 rounded-xl">
            No {sourceFilter} events in this timeline.
          </div>
        ) : (
          <div className="flex flex-col">
            {filteredEvents.map((event) => (
              <EventCard key={event.id} event={event} compact={compact} />
            ))}
          </div>
        )}
      </div>

      {/* Footer generated-at */}
      {!compact && (
        <div className="text-[10px] text-gray-300 text-right mt-2">
          Updated {formatTime(data.generated_at)}
        </div>
      )}
    </div>
  );
}
