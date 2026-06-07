'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

interface HeaderProps {
  lastSync: string;
  onRefresh: () => void;
  disabled?: boolean;
  jiraConnected?: boolean;
  githubConnected?: boolean;
  slackConnected?: boolean;
  jenkinsConnected?: boolean;
}

export function Header({ lastSync, onRefresh, disabled, jiraConnected, githubConnected, slackConnected, jenkinsConnected }: HeaderProps) {
  const pathname = usePathname();

  return (
    <header className="flex justify-between items-center pb-5 border-b border-gray-200">
      <div className="flex items-center gap-4">
        <div className="flex items-center gap-3">
          <div className="w-2 h-2 bg-blue-500 rounded-full animate-pulse" />
          <h1 className="text-lg font-extrabold tracking-wide text-gray-900">DEVPULSE</h1>
          <span className="px-2.5 py-1 bg-blue-50 text-blue-600 border border-blue-200 rounded-full text-[10px] font-semibold uppercase tracking-wide">
            Agent OS
          </span>
        </div>


      </div>

      <div className="flex items-center gap-2 flex-wrap">
        {/* GitHub status */}
        <div className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border text-xs font-medium ${
          githubConnected
            ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
            : 'bg-gray-50 border-gray-200 text-gray-400'
        }`}>
          <span className={`w-1.5 h-1.5 rounded-full ${githubConnected ? 'bg-emerald-500' : 'bg-gray-300'}`} />
          GitHub {githubConnected ? 'Connected' : 'Not Configured'}
        </div>

        {/* Jira status */}
        <div className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border text-xs font-medium ${
          jiraConnected
            ? 'bg-blue-50 border-blue-200 text-blue-700'
            : 'bg-gray-50 border-gray-200 text-gray-400'
        }`}>
          <span className={`w-1.5 h-1.5 rounded-full ${jiraConnected ? 'bg-blue-500' : 'bg-gray-300'}`} />
          Jira {jiraConnected ? 'Connected' : 'Not Configured'}
        </div>

        {/* Jenkins status */}
        <div className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border text-xs font-medium ${
          jenkinsConnected
            ? 'bg-orange-50 border-orange-200 text-orange-700'
            : 'bg-gray-50 border-gray-200 text-gray-400'
        }`}>
          <span className={`w-1.5 h-1.5 rounded-full ${jenkinsConnected ? 'bg-orange-500' : 'bg-gray-300'}`} />
          Jenkins {jenkinsConnected ? 'Connected' : 'Not Configured'}
        </div>

        {/* Slack status — purple badge, only visible when token resolves */}
        <div
          id="slack-status-badge"
          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border text-xs font-medium transition-all duration-300 ${
            slackConnected
              ? 'bg-purple-50 border-purple-200 text-purple-700'
              : 'bg-gray-50 border-gray-200 text-gray-400'
          }`}
        >
          {/* Chat-bubble icon */}
          <svg
            className={`w-3 h-3 flex-shrink-0 ${
              slackConnected ? 'text-purple-500' : 'text-gray-300'
            }`}
            fill="currentColor"
            viewBox="0 0 20 20"
          >
            <path
              fillRule="evenodd"
              d="M18 10c0 3.866-3.582 7-8 7a8.841 8.841 0 01-4.083-.98L2 17l1.338-3.123C2.493 12.767 2 11.434 2 10c0-3.866 3.582-7 8-7s8 3.134 8 7zM7 9H5v2h2V9zm8 0h-2v2h2V9zM9 9h2v2H9V9z"
              clipRule="evenodd"
            />
          </svg>
          <span className={slackConnected ? 'text-purple-600 font-semibold' : ''}>
            {slackConnected ? '• Slack Connected' : 'Slack Not Configured'}
          </span>
        </div>

        {/* Last sync + refresh */}
        <div className="flex items-center gap-2 bg-white px-3 py-1.5 rounded-full border border-gray-200 shadow-sm">
          <span className="text-xs text-gray-500 font-medium">Last Sync: {lastSync}</span>
          <button
            onClick={onRefresh}
            disabled={disabled}
            className="ml-1 bg-gray-50 border border-gray-200 text-gray-500 px-2.5 py-1 rounded-full text-[11px] font-semibold transition-colors hover:bg-gray-200 disabled:opacity-50"
          >
            ⟳ Refresh
          </button>
        </div>
      </div>
    </header>
  );
}

