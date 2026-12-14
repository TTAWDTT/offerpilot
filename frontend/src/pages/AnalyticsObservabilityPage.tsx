import { useCallback, useEffect, useState } from 'react';
import { ExternalLink, RefreshCw } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import {
  getAnalyticsFunnel,
  getObservabilitySummary,
  listAsyncJobs
} from '../api/client';
import type {
  AnalyticsFunnelResponse,
  AsyncJobResponse,
  ObservabilitySummaryResponse
} from '../api/types';
import { AiModeBadge } from '../components/AiModeBadge';
import { AlertBanner } from '../components/AlertBanner';
import { STAGE_PRESENTATION, formatTimestamp } from '../lib/validation';

interface AnalyticsObservabilityPageProps {
  readonly refreshToken: number;
}

export function AnalyticsObservabilityPage({ refreshToken }: AnalyticsObservabilityPageProps) {
  const [funnel, setFunnel] = useState<AnalyticsFunnelResponse | null>(null);
  const [observability, setObservability] = useState<ObservabilitySummaryResponse | null>(null);
  const [jobs, setJobs] = useState<readonly AsyncJobResponse[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [errors, setErrors] = useState<readonly string[]>([]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    const collectedErrors: string[] = [];

    const [funnelRes, obsRes, jobsRes] = await Promise.allSettled([
      getAnalyticsFunnel(),
      getObservabilitySummary(),
      listAsyncJobs(20)
    ]);

    if (funnelRes.status === 'fulfilled') {
      setFunnel(funnelRes.value);
    } else {
      setFunnel(null);
      collectedErrors.push(
        `Funnel analytics unavailable (${funnelRes.reason instanceof Error ? funnelRes.reason.message : 'request failed'})`
      );
    }

    if (obsRes.status === 'fulfilled') {
      setObservability(obsRes.value);
    } else {
      setObservability(null);
      collectedErrors.push(
        `Observability summary unavailable (${obsRes.reason instanceof Error ? obsRes.reason.message : 'request failed'})`
      );
    }

    if (jobsRes.status === 'fulfilled') {
      setJobs(jobsRes.value);
    } else {
      setJobs([]);
      collectedErrors.push(
        `JMS jobs feed unavailable (${jobsRes.reason instanceof Error ? jobsRes.reason.message : 'request failed'})`
      );
    }

    setErrors(collectedErrors);
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll, refreshToken]);

  const funnelChartData = (funnel?.stages ?? []).map((item) => ({
    stage: STAGE_PRESENTATION[item.stage].shortLabel,
    reached: item.reachedCount,
    current: item.currentCount,
    conversionRate: item.stageConversionRate
  }));

  const weakTopicData = (funnel?.topWeakTopics ?? []).slice(0, 8).map((item) => ({
    topic: item.topic,
    count: item.count
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Conversion Funnel & Runtime Observability
          </h2>
          <p className="text-xs text-slate-500">
            Tracks application progress, recurring interview weak topics, and live ActiveMQ Artemis JMS execution metrics.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadAll()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh Metrics</span>
        </button>
      </div>

      {errors.length > 0 && (
        <AlertBanner
          tone="warning"
          title="Backend metrics temporarily unavailable"
          message="Start the OfferPilot backend server on port 8080 and click Refresh Metrics to load live analytics and JMS queue stats."
          details={errors}
        />
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-medium text-slate-500">Total Applications</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">
            {funnel ? funnel.totalApplications : '--'}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-medium text-slate-500">Average Match Score</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">
            {funnel ? `${funnel.averageMatchScore.toFixed(1)}%` : '--'}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-medium text-slate-500">Configured SE4AI Mode</p>
          <div className="mt-2">
            {observability ? (
              <AiModeBadge mode={observability.configuredAiMode} />
            ) : (
              <span className="text-sm text-slate-400">--</span>
            )}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-medium text-slate-500">JMS Jobs (Done / Failed)</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">
            {observability ? `${observability.jobsCompleted} / ${observability.jobsFailed}` : '--'}
          </p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-7">
          <h3 className="text-sm font-semibold text-slate-900">Pipeline Stage Funnel</h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Cumulative applications reaching each stage vs current stage count.
          </p>
          {funnelChartData.length === 0 || (funnel && funnel.totalApplications === 0) ? (
            <div className="mt-6 rounded-lg border border-dashed border-slate-200 p-10 text-center text-xs text-slate-500">
              No application metrics yet. Seed demo data or create applications to view the funnel.
            </div>
          ) : (
            <div className="mt-4 h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={funnelChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="stage" tick={{ fontSize: 12 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Bar dataKey="reached" name="Cumulative Reached" fill="#0f172a" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="current" name="Currently In Stage" fill="#6366f1" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}

          {funnel && funnel.stages.length > 0 && (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="py-2 pr-3 font-medium">Stage</th>
                    <th className="py-2 pr-3 font-medium">Reached</th>
                    <th className="py-2 pr-3 font-medium">Current</th>
                    <th className="py-2 font-medium">Stage Conversion</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {funnel.stages.map((row) => (
                    <tr key={row.stage}>
                      <td className="py-2 pr-3 font-medium text-slate-900">
                        {STAGE_PRESENTATION[row.stage].label}
                      </td>
                      <td className="py-2 pr-3">{row.reachedCount}</td>
                      <td className="py-2 pr-3">{row.currentCount}</td>
                      <td className="py-2 font-mono">{row.stageConversionRate.toFixed(1)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="space-y-6 lg:col-span-5">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="text-sm font-semibold text-slate-900">Top Recurring Weak Topics</h3>
            {weakTopicData.length === 0 ? (
              <p className="mt-4 text-xs text-slate-500">
                Log interview retrospectives with weak topic tags to identify recurring gaps.
              </p>
            ) : (
              <div className="mt-4 h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={weakTopicData} layout="vertical" margin={{ left: 16 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis type="number" allowDecimals={false} tick={{ fontSize: 12 }} />
                    <YAxis type="category" dataKey="topic" width={110} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="count" name="Occurrences" fill="#d97706" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">Runtime Profile & Endpoints</h3>
            {observability ? (
              <dl className="grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-lg bg-slate-50 p-2.5">
                  <dt className="text-slate-500">Spring Profile</dt>
                  <dd className="mt-0.5 font-mono font-semibold text-slate-900">{observability.activeProfile}</dd>
                </div>
                <div className="rounded-lg bg-slate-50 p-2.5">
                  <dt className="text-slate-500">Database Engine</dt>
                  <dd className="mt-0.5 font-mono font-semibold text-slate-900">{observability.databaseEngine}</dd>
                </div>
                <div className="rounded-lg bg-slate-50 p-2.5">
                  <dt className="text-slate-500">JMS Broker Mode</dt>
                  <dd className="mt-0.5 font-mono font-semibold text-slate-900">{observability.jmsMode}</dd>
                </div>
                <div className="rounded-lg bg-slate-50 p-2.5">
                  <dt className="text-slate-500">Active Queue Load</dt>
                  <dd className="mt-0.5 font-mono font-semibold text-slate-900">
                    {observability.jobsQueued} queued / {observability.jobsProcessing} active
                  </dd>
                </div>
              </dl>
            ) : (
              <p className="text-xs text-slate-500">Observability summary not yet available.</p>
            )}

            <div className="flex flex-wrap gap-2 pt-2 text-xs">
              {[
                { label: 'Swagger UI', href: '/swagger-ui.html' },
                { label: 'OpenAPI JSON', href: '/v3/api-docs' },
                { label: 'Actuator Health', href: '/actuator/health' },
                { label: 'Prometheus Metrics', href: '/actuator/prometheus' }
              ].map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50"
                >
                  <span>{link.label}</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              ))}
            </div>
          </div>
        </section>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="text-sm font-semibold text-slate-900">Recent Async JMS Jobs ({jobs.length})</h3>
        {jobs.length === 0 ? (
          <p className="mt-3 text-xs text-slate-500">No JMS jobs recorded yet.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2 pr-3 font-medium">Job ID</th>
                  <th className="py-2 pr-3 font-medium">Type</th>
                  <th className="py-2 pr-3 font-medium">Status</th>
                  <th className="py-2 pr-3 font-medium">Attempts</th>
                  <th className="py-2 pr-3 font-medium">AI Mode</th>
                  <th className="py-2 pr-3 font-medium">Error Summary</th>
                  <th className="py-2 font-medium">Updated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {jobs.map((job) => (
                  <tr key={job.jobId}>
                    <td className="py-2 pr-3 font-mono text-slate-700">{job.jobId.slice(0, 8)}</td>
                    <td className="py-2 pr-3 font-medium text-slate-900">{job.jobType}</td>
                    <td className="py-2 pr-3">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                          job.status === 'COMPLETED'
                            ? 'bg-emerald-50 text-emerald-700'
                            : job.status === 'FAILED'
                              ? 'bg-rose-50 text-rose-700'
                              : 'bg-sky-50 text-sky-700'
                        }`}
                      >
                        {job.status}
                      </span>
                    </td>
                    <td className="py-2 pr-3 font-mono">{job.attemptCount}</td>
                    <td className="py-2 pr-3">
                      {job.aiMode ? <AiModeBadge mode={job.aiMode} /> : <span className="text-slate-400">--</span>}
                    </td>
                    <td className="py-2 pr-3 text-rose-700">{job.errorSummary ?? '--'}</td>
                    <td className="py-2 text-slate-400">{formatTimestamp(job.updatedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
