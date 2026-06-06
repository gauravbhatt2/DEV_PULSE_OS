'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { EventCounter } from '@/components/EventCounter';
import { LinkedActivityPanel } from '@/components/LinkedActivityPanel';
import { SlackCorrelationFeed } from '@/components/SlackCorrelationFeed';
import { JiraBacklogTable } from '@/components/JiraBacklogTable';
import { ActivityTimeline } from '@/components/ActivityTimeline';
import { ToastContainer, ToastMessage, ToastType } from '@/components/Toast';
import {
  fetchEventCounts,
  fetchLinkedActivity,
  triggerCorrelation,
  fetchSlackMessages,
  fetchSlackStatus,
  fetchSlackChannels,
} from '@/services/api';
import {
  ActivityEvent,
  LinkedActivityRecord,
  EventCounts,
  SlackMessage,
  SlackCorrelation,
} from '@/types';

const FALLBACK_CHANNEL =
  (typeof process !== 'undefined' && process.env.NEXT_PUBLIC_SLACK_DEFAULT_CHANNEL) ||
  'development';

export default function EventPipelinePage() {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [activities, setActivities] = useState<ActivityEvent[]>([]);
  const [linkedRecords, setLinkedRecords] = useState<LinkedActivityRecord[]>([]);
  const [linkedLoading, setLinkedLoading] = useState(false);
  const [eventCounts, setEventCounts] = useState<EventCounts | null>(null);

  const [slackConnected, setSlackConnected] = useState(false);
  const [slackMessages, setSlackMessages] = useState<SlackMessage[]>([]);
  const [slackCorrelations, setSlackCorrelations] = useState<SlackCorrelation[]>([]);
  const [slackLoading, setSlackLoading] = useState(false);
  const [slackSyncing, setSlackSyncing] = useState(false);
  const [lastSlackSync, setLastSlackSync] = useState<string>('—');

  const showToast = useCallback((message: string, type: ToastType = 'info') => {
    const id = Date.now().toString();
    setToasts((prev) => [...prev, { id, message, type }]);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Load activities from localStorage
  useEffect(() => {
    try {
      const saved = localStorage.getItem('devpulse_activities');
      if (saved) setActivities(JSON.parse(saved));
    } catch {}
  }, []);

  // Load event counts & linked activity
  useEffect(() => {
    fetchSlackStatus()
      .then((s) => setSlackConnected(s.status === 'connected'))
      .catch(() => {});

    Promise.allSettled([fetchEventCounts(), fetchLinkedActivity(0, 20)]).then(([counts, linked]) => {
      if (counts.status === 'fulfilled') setEventCounts(counts.value);
      if (linked.status === 'fulfilled') setLinkedRecords(linked.value);
    });
  }, []);

  // Sync Slack messages
  const syncSlackMessages = useCallback(async (silent = false) => {
    if (!silent) setSlackLoading(true);
    else setSlackSyncing(true);
    try {
      let memberChannels: string[] = [];
      try {
        const allChannels = await fetchSlackChannels();
        memberChannels = allChannels.filter((ch) => ch.is_member).map((ch) => ch.name);
      } catch {
        memberChannels = [FALLBACK_CHANNEL];
      }
      if (memberChannels.length === 0) memberChannels = [FALLBACK_CHANNEL];

      const results = await Promise.allSettled(memberChannels.map((ch) => fetchSlackMessages(ch, 30)));
      const allMessages: SlackMessage[] = [];
      for (const result of results) {
        if (result.status === 'fulfilled') allMessages.push(...result.value.messages);
      }

      setSlackMessages(allMessages);
      setSlackConnected(true);
      setLastSlackSync(
        new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      );

      const seen = new Set<string>();
      const derived: SlackCorrelation[] = [];
      for (const msg of allMessages) {
        const { tickets, pull_requests, commit_shas } = msg.ticket_indicators;
        if (tickets.length === 0) continue;
        const gitRef =
          pull_requests.length > 0
            ? `PR #${pull_requests[0]}`
            : commit_shas.length > 0
            ? commit_shas[0].slice(0, 7)
            : '—';
        for (const ticketId of tickets) {
          const dedupeKey = `${ticketId}::${msg.timestamp}`;
          if (seen.has(dedupeKey)) continue;
          seen.add(dedupeKey);
          derived.push({
            ticket_id: ticketId,
            git_ref: gitRef,
            slack_snippet: msg.message_text.slice(0, 140),
            slack_user: msg.developer_id,
            slack_ts: msg.timestamp,
          });
        }
      }
      derived.sort((a, b) => new Date(b.slack_ts).getTime() - new Date(a.slack_ts).getTime());
      setSlackCorrelations(derived);
    } catch {
    } finally {
      setSlackLoading(false);
      setSlackSyncing(false);
    }
  }, []);

  useEffect(() => {
    void syncSlackMessages();
    const id = setInterval(() => syncSlackMessages(true), 15_000);
    return () => clearInterval(id);
  }, [syncSlackMessages]);

  const handleCorrelate = useCallback(async () => {
    setLinkedLoading(true);
    try {
      const result = await triggerCorrelation();
      showToast(
        `Correlation pass: ${result.links_created} new links created (${result.events_processed} events scanned)`,
        result.links_created > 0 ? 'success' : 'info'
      );
      const linked = await fetchLinkedActivity(0, 20);
      setLinkedRecords(linked);
      void syncSlackMessages();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Correlation failed', 'error');
    } finally {
      setLinkedLoading(false);
    }
  }, [showToast, syncSlackMessages]);

  return (
    <div className="min-h-screen bg-[#f6f8fc]">
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      <div className="max-w-[1200px] mx-auto px-6 py-8">
        {/* Page Header */}
        <div className="mb-6">
          <div className="flex items-center gap-3 mb-1">
            <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center">
              <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
              </svg>
            </div>
            <h1 className="text-xl font-bold text-gray-900">Event Pipeline</h1>
          </div>
          <p className="text-sm text-gray-500 ml-11">
            Real-time GitHub ↔ Jira correlation events and Slack intelligence feed.
          </p>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-[1fr_380px] gap-6">
          {/* Left column */}
          <div className="flex flex-col gap-5">
            <EventCounter counts={eventCounts} slackMessages={slackMessages.length} />
            <LinkedActivityPanel
              records={linkedRecords}
              loading={linkedLoading}
              onCorrelate={handleCorrelate}
            />
          </div>

          {/* Right column */}
          <div className="flex flex-col gap-5">
            {(slackLoading || slackCorrelations.length > 0 || slackConnected) && (
              <SlackCorrelationFeed
                correlations={slackCorrelations}
                loading={slackLoading}
                syncing={slackSyncing}
                lastSyncedAt={lastSlackSync}
              />
            )}

            <div className="bg-white border border-gray-200 rounded-2xl p-5 shadow-sm">
              <h3 className="text-xs font-bold text-gray-600 uppercase tracking-wide mb-3">
                Recent Activity
              </h3>
              <ActivityTimeline activities={activities} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
