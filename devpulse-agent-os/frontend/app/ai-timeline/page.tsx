'use client';

import React from 'react';
import { UnifiedTimeline } from '@/components/UnifiedTimeline';

export default function AITimelinePage() {
  return (
    <div className="min-h-screen bg-[#f6f8fc]">
      <div className="max-w-[900px] mx-auto px-6 py-8">
        {/* Page Header */}
        <div className="mb-6">
          <div className="flex items-center gap-3 mb-1">
            <div className="w-8 h-8 rounded-lg bg-purple-600 flex items-center justify-center">
              <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
            <h1 className="text-xl font-bold text-gray-900">AI Timeline</h1>
            <span className="text-[10px] bg-indigo-50 text-indigo-600 border border-indigo-200 px-2 py-0.5 rounded-full font-semibold uppercase tracking-wider">
              ✦ AI Powered
            </span>
          </div>
          <p className="text-sm text-gray-500 ml-11">
            Unified cross-source event feed with AI risk analysis across GitHub, Jira, and Slack.
          </p>
        </div>

        <div className="bg-white border border-gray-200 rounded-2xl shadow-sm p-6">
          <UnifiedTimeline />
        </div>
      </div>
    </div>
  );
}
