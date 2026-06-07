'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Header } from '@/components/Header';
import { SummaryBanner } from '@/components/SummaryBanner';
import { BattlePlanCard } from '@/components/BattlePlanCard';
import { ContextDrawer } from '@/components/ContextDrawer';
import { ToastContainer, ToastMessage, ToastType } from '@/components/Toast';
import {
  fetchBattlePlan,
  startIssue,
  markIssueDone,
  fetchIntegrationStatus,
  fetchSlackStatus,
  fetchTicketContext,
} from '@/services/api';
import {
  DashboardData,
  BattlePlanItem,
  IntegrationStatus,
  TicketContext,
} from '@/types';

export default function Dashboard() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [busyTaskKey, setBusyTaskKey] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [hoveredTaskKey, setHoveredTaskKey] = useState<string | null>(null);
  const [integrationStatus, setIntegrationStatus] = useState<IntegrationStatus | null>(null);
  const [slackConnected, setSlackConnected] = useState(false);

  const [contextDrawerOpen, setContextDrawerOpen] = useState(false);
  const [contextLoading, setContextLoading] = useState(false);
  const [activeContext, setActiveContext] = useState<TicketContext | null>(null);

  useEffect(() => {
    fetchSlackStatus()
      .then((s) => setSlackConnected(s.status === 'connected'))
      .catch(() => {});
    fetchIntegrationStatus()
      .then(setIntegrationStatus)
      .catch(() => {});
  }, []);

  const showToast = useCallback((message: string, type: ToastType = 'info') => {
    const id = Date.now().toString();
    setToasts((prev) => [...prev, { id, message, type }]);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const result = await fetchBattlePlan();
      setData(result);
      if (result.notice) showToast(result.notice, 'info');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to connect to backend';
      showToast(msg, 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  const handleAction = useCallback(
    async (action: 'start' | 'open' | 'done', task: BattlePlanItem) => {
      if (action === 'open') {
        const base = data?.jiraBaseUrl || 'https://atlassian.net';
        window.open(`${base}/browse/${task.key}`, '_blank');
        return;
      }
      setBusyTaskKey(task.key);
      setBusyAction(action);
      try {
        const fn = action === 'start' ? startIssue : markIssueDone;
        const result = await fn(task.key);
        if (result.changed) {
          showToast(result.message, 'success');
          await loadData();
        } else {
          showToast(result.message, 'info');
        }
      } catch (err: unknown) {
        showToast(err instanceof Error ? err.message : 'Action failed', 'error');
      } finally {
        setBusyTaskKey(null);
        setBusyAction(null);
      }
    },
    [data, loadData, showToast]
  );

  const handleViewContext = useCallback(
    async (issueKey: string) => {
      setContextDrawerOpen(true);
      setContextLoading(true);
      setActiveContext(null);
      try {
        const ctx = await fetchTicketContext(issueKey);
        setActiveContext(ctx);
      } catch (err: unknown) {
        showToast(err instanceof Error ? err.message : 'Failed to load context', 'error');
        setContextDrawerOpen(false);
      } finally {
        setContextLoading(false);
      }
    },
    [showToast]
  );

  const handleCloseContext = useCallback(() => {
    setContextDrawerOpen(false);
    setActiveContext(null);
  }, []);

  const jiraConnected = integrationStatus?.jira.status === 'connected';
  const githubConnected = integrationStatus?.github.status === 'connected';

  return (
    <div className="min-h-screen bg-[#f6f8fc]">
      <div className="max-w-[1200px] mx-auto px-5 py-8">
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />

        {/* Context Drawer */}
        {contextDrawerOpen && (
          <ContextDrawer
            context={activeContext}
            loading={contextLoading}
            onClose={handleCloseContext}
          />
        )}

        <Header
          lastSync={data?.summary.lastSync || '--:--'}
          onRefresh={loadData}
          disabled={loading}
          jiraConnected={jiraConnected}
          githubConnected={githubConnected}
          slackConnected={slackConnected}
          jenkinsConnected={integrationStatus?.jenkins?.configured}
        />

        {/* ── EMPTY STATE ─────────────────────────────────────────────── */}
        {!data && !loading && (
          <section className="mt-8 bg-white rounded-2xl border border-gray-200 p-10 shadow-sm flex flex-col gap-5 max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700 w-fit">
              AI RECOMMENDED
            </div>
            <div>
              <h1 className="text-3xl font-bold tracking-tight text-slate-900 mb-2">
                Start your day with clarity
              </h1>
              <p className="text-sm text-slate-500 leading-7">
                DevPulse Agent OS analyzes your Jira backlog and GitHub activity, then tells you
                exactly what to work on first — and why. Commits are auto-linked to Jira tickets.
                Slack discussions are correlated in real time by the local SLM.
              </p>
            </div>
            <button
              onClick={loadData}
              className="w-fit inline-flex items-center justify-center rounded-full bg-blue-600 px-6 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-blue-700"
            >
              Generate Battle Plan
            </button>

            <div className="mt-2 p-4 bg-slate-50 border border-slate-200 rounded-xl">
              <p className="text-xs font-bold text-slate-500 uppercase tracking-wide mb-3">
                Core Correlation Flow
              </p>
              <div className="flex items-center gap-2 flex-wrap text-xs text-slate-600 font-mono">
                {[
                  'GitHub Commit',
                  '→',
                  'Webhook',
                  '→',
                  'Extract DEV-101',
                  '→',
                  'Match Jira',
                  '→',
                  'Slack SLM',
                  '→',
                  'Dashboard',
                ].map((step, i) => (
                  <span
                    key={i}
                    className={
                      step === '→'
                        ? 'text-slate-300'
                        : 'bg-white border border-slate-200 px-2 py-0.5 rounded'
                    }
                  >
                    {step}
                  </span>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* Loading */}
        {loading && !data && (
          <div className="mt-16 text-center p-10 text-gray-500 font-semibold animate-pulse">
            Syncing with Jira…
          </div>
        )}

        {/* ── BATTLE PLAN VIEW ────────────────────────────────────────── */}
        {data && (
          <div className="mt-6 flex flex-col gap-6">
            <SummaryBanner summary={data.summary} user={data.user} />

            <section className="flex flex-col gap-4">
              <h3 className="text-xs font-bold text-gray-700 border-b border-gray-200 pb-2 uppercase tracking-wide">
                Optimal Work Sequence
              </h3>

              {data.battlePlan.length === 0 ? (
                <div className="p-10 text-center text-gray-400 text-sm border-2 border-dashed border-gray-200 rounded-xl bg-gray-50">
                  No active tasks. Time to pick up something new!
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  {data.battlePlan.map((task) => (
                    <BattlePlanCard
                      key={task.id}
                      task={task}
                      onAction={handleAction}
                      onViewContext={handleViewContext}
                      busyTaskKey={busyTaskKey}
                      busyAction={busyAction}
                      isHovered={hoveredTaskKey === task.key}
                      onHover={setHoveredTaskKey}
                    />
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {/* Footer */}
        <footer className="flex justify-between items-center border-t border-gray-200 pt-5 mt-8 text-xs text-gray-400">
          <div>DevPulse Agent OS · Enterprise Developer Workflow Intelligence</div>
          <div className="flex items-center gap-3">
            <span className="bg-emerald-50 text-emerald-600 border border-emerald-200 px-2.5 py-1 rounded-full font-medium">
              Systems Nominal
            </span>
            {slackConnected && (
              <span className="bg-purple-50 text-purple-600 border border-purple-200 px-2.5 py-1 rounded-full font-medium">
                Slack Active
              </span>
            )}
            <a href="/docs" target="_blank" className="text-blue-400 hover:text-blue-600 transition-colors">
              API Docs ↗
            </a>
          </div>
        </footer>
      </div>
    </div>
  );
}
