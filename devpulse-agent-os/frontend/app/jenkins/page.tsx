'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { fetchJenkinsJobs, fetchJenkinsBuilds, fetchJenkinsBuildDetail, analyzeJenkinsBuild, syncJenkinsBuilds } from '@/services/api';
import { JenkinsJob, JenkinsBuildInfo, JenkinsBuildAnalysis } from '@/types';

export default function JenkinsIntelligence() {
  const [jobs, setJobs] = useState<JenkinsJob[]>([]);
  const [selectedJob, setSelectedJob] = useState<string | null>(null);
  const [builds, setBuilds] = useState<JenkinsBuildInfo[]>([]);
  const [selectedBuild, setSelectedBuild] = useState<number | null>(null);
  const [buildDetail, setBuildDetail] = useState<any | null>(null);
  
  const [loadingJobs, setLoadingJobs] = useState(true);
  const [loadingBuilds, setLoadingBuilds] = useState(false);
  const [loadingDetail, setLoadingDetail] = useState(false);
  
  const [analyzing, setAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState<JenkinsBuildAnalysis | null>(null);
  
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadJobs = useCallback(async () => {
    try {
      setLoadingJobs(true);
      setError(null);
      const data = await fetchJenkinsJobs();
      setJobs(data.jobs || []);
      if (data.jobs && data.jobs.length > 0 && !selectedJob) {
        setSelectedJob(data.jobs[0].name);
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoadingJobs(false);
    }
  }, [selectedJob]);

  useEffect(() => {
    loadJobs();
  }, [loadJobs]);

  useEffect(() => {
    if (selectedJob) {
      const loadBuilds = async () => {
        setLoadingBuilds(true);
        setBuildDetail(null);
        setSelectedBuild(null);
        setAnalysis(null);
        try {
          const data = await fetchJenkinsBuilds(selectedJob);
          setBuilds(data.builds || []);
        } catch (err) {
          console.error(err);
        } finally {
          setLoadingBuilds(false);
        }
      };
      loadBuilds();
    }
  }, [selectedJob]);

  useEffect(() => {
    if (selectedJob && selectedBuild) {
      const loadDetail = async () => {
        setLoadingDetail(true);
        try {
          const data = await fetchJenkinsBuildDetail(selectedJob, selectedBuild);
          setBuildDetail(data);
          if (data.payload && data.payload.ai_analysis) {
            setAnalysis({
              build_number: selectedBuild,
              job_name: selectedJob,
              result: data.result,
              analysis: data.payload.ai_analysis,
              analyzed_at: new Date().toISOString()
            });
          } else {
            setAnalysis(null);
          }
        } catch (err) {
          console.error(err);
        } finally {
          setLoadingDetail(false);
        }
      };
      loadDetail();
    }
  }, [selectedJob, selectedBuild]);

  const handleSync = async () => {
    setSyncing(true);
    try {
      await syncJenkinsBuilds();
      await loadJobs();
      if (selectedJob) {
        const data = await fetchJenkinsBuilds(selectedJob);
        setBuilds(data.builds || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setSyncing(false);
    }
  };

  const handleAnalyze = async () => {
    if (!selectedJob || !selectedBuild) return;
    setAnalyzing(true);
    try {
      const result = await analyzeJenkinsBuild(selectedJob, selectedBuild);
      setAnalysis({
        build_number: selectedBuild,
        job_name: selectedJob,
        result: buildDetail?.result || 'UNKNOWN',
        analysis: result,
        analyzed_at: new Date().toISOString()
      });
    } catch (err) {
      console.error(err);
    } finally {
      setAnalyzing(false);
    }
  };

  const getStatusColor = (status: string | null) => {
    if (!status) return 'bg-gray-300';
    const s = status.toUpperCase();
    if (s === 'SUCCESS') return 'bg-emerald-500';
    if (s === 'FAILURE') return 'bg-red-500';
    if (s === 'UNSTABLE') return 'bg-yellow-500';
    return 'bg-blue-500'; // In progress / other
  };

  const getStatusBadge = (status: string) => {
    const s = status.toUpperCase();
    if (s === 'SUCCESS') return <span className="px-2 py-0.5 bg-emerald-50 text-emerald-600 border border-emerald-200 rounded text-xs font-bold uppercase">✓ Success</span>;
    if (s === 'FAILURE') return <span className="px-2 py-0.5 bg-red-50 text-red-600 border border-red-200 rounded text-xs font-bold uppercase">✗ Failure</span>;
    if (s === 'UNSTABLE') return <span className="px-2 py-0.5 bg-yellow-50 text-yellow-600 border border-yellow-200 rounded text-xs font-bold uppercase">! Unstable</span>;
    return <span className="px-2 py-0.5 bg-blue-50 text-blue-600 border border-blue-200 rounded text-xs font-bold uppercase">↻ {s}</span>;
  };

  return (
    <div className="h-screen flex flex-col bg-[#f8f9fa] overflow-hidden">
      {/* Header */}
      <div className="bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-orange-500 flex items-center justify-center">
            <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z" />
            </svg>
          </div>
          <div>
            <h1 className="text-xl font-bold text-gray-900">Jenkins CI/CD</h1>
            <p className="text-sm text-gray-500">Continuous Integration Pipeline Intelligence</p>
          </div>
        </div>
        <button
          onClick={handleSync}
          disabled={syncing}
          className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-200 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-50 transition-colors shadow-sm disabled:opacity-50"
        >
          <svg className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
          </svg>
          {syncing ? 'Syncing...' : 'Sync from Jenkins'}
        </button>
      </div>

      <div className="flex-1 flex overflow-hidden">
        {/* Left Sidebar: Jobs */}
        <div className="w-64 bg-white border-r border-gray-200 overflow-y-auto flex flex-col">
          <div className="p-4 border-b border-gray-100 bg-gray-50/50">
            <h2 className="text-xs font-bold text-gray-500 uppercase tracking-wider">Pipelines</h2>
          </div>
          {loadingJobs ? (
            <div className="p-4 text-center text-sm text-gray-400">Loading jobs...</div>
          ) : jobs.length === 0 ? (
            <div className="p-4 text-center text-sm text-gray-400">No jobs found.</div>
          ) : (
            <div className="flex-1 overflow-y-auto p-2">
              {jobs.map((job) => (
                <button
                  key={job.name}
                  onClick={() => setSelectedJob(job.name)}
                  className={`w-full flex items-center justify-between p-3 rounded-lg mb-1 transition-colors ${
                    selectedJob === job.name ? 'bg-orange-50 border border-orange-100' : 'hover:bg-gray-50 border border-transparent'
                  }`}
                >
                  <div className="flex items-center gap-3 overflow-hidden">
                    <span className={`w-2 h-2 rounded-full shrink-0 ${getStatusColor(job.last_build_result)}`} />
                    <span className={`text-sm truncate ${selectedJob === job.name ? 'font-semibold text-orange-900' : 'font-medium text-gray-700'}`}>
                      {job.name}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Center Panel: Builds list */}
        <div className="flex-1 max-w-md bg-gray-50 border-r border-gray-200 flex flex-col">
          <div className="p-4 border-b border-gray-200 bg-white shadow-sm z-10 flex items-center justify-between">
            <h2 className="font-semibold text-gray-800">{selectedJob || 'Select a job'}</h2>
            <span className="text-xs text-gray-500">{builds.length} builds</span>
          </div>
          
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {loadingBuilds ? (
              <div className="text-center text-sm text-gray-400 mt-10">Loading builds...</div>
            ) : builds.length === 0 ? (
              <div className="text-center text-sm text-gray-400 mt-10">No recent builds.</div>
            ) : (
              builds.map((build) => (
                <div
                  key={build.number}
                  onClick={() => setSelectedBuild(build.number)}
                  className={`bg-white border rounded-xl p-4 cursor-pointer transition-all shadow-sm hover:shadow-md ${
                    selectedBuild === build.number ? 'border-orange-400 ring-1 ring-orange-400' : 'border-gray-200'
                  }`}
                >
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-gray-900">#{build.number}</span>
                      {getStatusBadge(build.result)}
                    </div>
                    <span className="text-xs text-gray-400">
                      {build.timestamp ? new Date(build.timestamp).toLocaleString() : ''}
                    </span>
                  </div>
                  
                  <div className="flex items-center justify-between text-xs mt-2 text-gray-500">
                    <div className="flex items-center gap-1.5">
                      <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                      {build.duration_ms ? `${Math.round(build.duration_ms / 1000)}s` : 'Unknown'}
                    </div>
                    
                    {build.jira_ticket && (
                      <span className="font-mono text-[10px] font-bold text-blue-600 bg-blue-50 border border-blue-200 px-1.5 py-0.5 rounded">
                        {build.jira_ticket}
                      </span>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Right Panel: Build Details & AI Analysis */}
        <div className="flex-[1.5] bg-white flex flex-col overflow-hidden">
          {loadingDetail ? (
            <div className="flex-1 flex items-center justify-center text-gray-400">Loading details...</div>
          ) : !buildDetail ? (
            <div className="flex-1 flex items-center justify-center text-gray-400">Select a build to view details</div>
          ) : (
            <>
              {/* Build Detail Header */}
              <div className="p-6 border-b border-gray-100">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-3">
                    <h2 className="text-xl font-bold text-gray-900">Build #{buildDetail.number}</h2>
                    {getStatusBadge(buildDetail.result)}
                  </div>
                  <div className="flex gap-2">
                    {buildDetail.url && (
                      <a href={buildDetail.url} target="_blank" rel="noreferrer" className="px-3 py-1.5 text-xs font-medium text-gray-600 bg-gray-100 hover:bg-gray-200 rounded-md transition-colors">
                        View in Jenkins ↗
                      </a>
                    )}
                  </div>
                </div>
                
                {/* Auto-Analyze prompt for failures */}
                {(buildDetail.result === 'FAILURE' || buildDetail.result === 'UNSTABLE') && !analysis && (
                  <div className="mt-4 p-4 bg-red-50 border border-red-100 rounded-xl flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-bold text-red-800">Build Failed</h3>
                      <p className="text-xs text-red-600 mt-1">Use AI to analyze the console output and identify the root cause.</p>
                    </div>
                    <button
                      onClick={handleAnalyze}
                      disabled={analyzing}
                      className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white text-sm font-bold rounded-lg shadow-sm transition-colors flex items-center gap-2 disabled:opacity-50"
                    >
                      {analyzing ? 'Analyzing...' : '✦ Analyze Failure'}
                    </button>
                  </div>
                )}
                
                {/* Analysis Result */}
                {analysis && (
                  <div className="mt-4 p-5 bg-gradient-to-r from-indigo-50 to-blue-50 border border-indigo-100 rounded-xl shadow-sm">
                    <div className="flex items-center gap-2 mb-3">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-600 px-2 py-1 bg-white rounded border border-indigo-200 shadow-sm">
                        ✦ AI Analysis
                      </span>
                      <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-1 rounded border shadow-sm ${
                        analysis.analysis.risk_level === 'high' ? 'bg-red-50 text-red-600 border-red-200' :
                        analysis.analysis.risk_level === 'medium' ? 'bg-amber-50 text-amber-600 border-amber-200' :
                        'bg-emerald-50 text-emerald-600 border-emerald-200'
                      }`}>
                        {analysis.analysis.risk_level} risk
                      </span>
                    </div>
                    
                    <h3 className="text-sm font-bold text-gray-900 mb-2">{analysis.analysis.summary}</h3>
                    
                    <div className="space-y-3 mt-4">
                      <div>
                        <h4 className="text-[10px] font-bold text-indigo-800 uppercase tracking-wide mb-1">Root Cause</h4>
                        <p className="text-sm text-gray-700 leading-relaxed bg-white/60 p-3 rounded-lg border border-indigo-50">{analysis.analysis.root_cause}</p>
                      </div>
                      <div>
                        <h4 className="text-[10px] font-bold text-indigo-800 uppercase tracking-wide mb-1">Fix Suggestion</h4>
                        <p className="text-sm text-gray-700 leading-relaxed bg-white/60 p-3 rounded-lg border border-indigo-50">{analysis.analysis.fix_suggestion}</p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
              
              {/* Console Output */}
              <div className="flex-1 p-6 bg-gray-50 overflow-hidden flex flex-col">
                <h3 className="text-sm font-bold text-gray-700 mb-3 flex items-center gap-2">
                  <svg className="w-4 h-4 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 9l3 3-3 3m5 0h3M5 20h14a2 2 0 002-2V6a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                  </svg>
                  Console Output
                </h3>
                <div className="flex-1 bg-[#1e1e1e] rounded-xl p-4 overflow-y-auto shadow-inner border border-gray-200">
                  <pre className="font-mono text-[11px] text-gray-300 whitespace-pre-wrap">
                    {buildDetail.console_output || 'No console output available.'}
                  </pre>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
