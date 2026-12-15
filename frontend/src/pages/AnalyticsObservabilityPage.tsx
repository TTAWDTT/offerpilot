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
        `Funnel metrics unavailable (${funnelRes.reason instanceof Error ? funnelRes.reason.message : 'request failed'})`
      );
    }

    if (obsRes.status === 'fulfilled') {
      setObservability(obsRes.value);
    } else {
      setObservability(null);
      collectedErrors.push(
        `Runtime summary unavailable (${obsRes.reason instanceof Error ? obsRes.reason.message : 'request failed'})`
      );
    }

    if (jobsRes.status === 'fulfilled') {
      setJobs(jobsRes.value);
    } else {
      setJobs([]);
      collectedErrors.push(
        `Background jobs feed unavailable (${jobsRes.reason instanceof Error ? jobsRes.reason.message : 'request failed'})`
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
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-editorial text-[22px] font-semibold leading-tight text-[#171613]">
            Funnel Insights &amp; System Health
          </h2>
          <p className="mt-1 text-xs text-[#6a5e52]">
            Tracks stage conversion rates, recurring weak interview topics, and background worker status.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadAll()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[rgba(38,33,24,0.14)] bg-[#fcfbf8] px-3 py-1.5 text-xs font-medium text-[#3f3b34] hover:border-[#c96442]/50 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh Metrics</span>
        </button>
      </div>

      {errors.length > 0 && (
        <AlertBanner
          tone="warning"
          title="Backend metrics temporarily unavailable"
          message="Start the OfferPilot backend on port 8080 and click Refresh Metrics to inspect live conversion rates and queue health."
          details={errors}
        />
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="paper-card p-4">
          <p className="text-xs font-medium text-[#6a5e52]">Total Applications</p>
          <p className="mt-1 font-editorial text-2xl font-bold text-[#171613]">
            {funnel ? funnel.totalApplications : '--'}
          </p>
        </div>
        <div className="paper-card p-4">
          <p className="text-xs font-medium text-[#6a5e52]">Average Match Score</p>
          <p className="mt-1 font-editorial text-2xl font-bold text-[#266341]">
            {funnel ? `${funnel.averageMatchScore.toFixed(1)}%` : '--'}
          </p>
        </div>
        <div className="paper-card p-4">
          <p className="text-xs font-medium text-[#6a5e52]">AI Engine Mode</p>
          <div className="mt-2">
            {observability ? (
              <AiModeBadge mode={observability.configuredAiMode} />
            ) : (
              <span className="text-sm text-[#857e72]">--</span>
            )}
          </div>
        </div>
        <div className="paper-card p-4">
          <p className="text-xs font-medium text-[#6a5e52]">Background Jobs (Done / Failed)</p>
          <p className="mt-1 font-editorial text-2xl font-bold text-[#171613]">
            {observability ? `${observability.jobsCompleted} / ${observability.jobsFailed}` : '--'}
          </p>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        <section className="paper-card p-5 lg:col-span-7">
          <h3 className="font-editorial text-base font-semibold text-[#171613]">
            Pipeline Stage Funnel
          </h3>
          <p className="mt-0.5 text-xs text-[#6a5e52]">
            Cumulative roles reaching each stage compared with current stage count.
          </p>
          {funnelChartData.length === 0 || (funnel && funnel.totalApplications === 0) ? (
            <div className="mt-5 rounded-lg border border-dashed border-[rgba(38,33,24,0.16)] p-10 text-center text-xs text-[#6a5e52]">
              No application metrics yet. Track roles or click Load Demo to view your funnel.
            </div>
          ) : (
            <div className="mt-4 h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={funnelChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e6e1d7" />
                  <XAxis dataKey="stage" tick={{ fontSize: 12, fill: '#575249' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#575249' }} />
                  <Tooltip />
                  <Bar dataKey="reached" name="Cumulative Reached" fill="#22201c" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="current" name="Currently In Stage" fill="#c96442" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}

          {funnel && funnel.stages.length > 0 && (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[rgba(38,33,24,0.12)] text-[#6a5e52]">
                  <tr>
                    <th className="py-2 pr-3 font-medium">Stage</th>
                    <th className="py-2 pr-3 font-medium">Reached</th>
                    <th className="py-2 pr-3 font-medium">Current</th>
                    <th className="py-2 font-medium">Stage Conversion</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[rgba(38,33,24,0.08)]">
                  {funnel.stages.map((row) => (
                    <tr key={row.stage}>
                      <td className="py-2 pr-3 font-medium text-[#171613]">
                        {STAGE_PRESENTATION[row.stage].label}
                      </td>
                      <td className="py-2 pr-3 text-[#3f3b34]">{row.reachedCount}</td>
                      <td className="py-2 pr-3 text-[#3f3b34]">{row.currentCount}</td>
                      <td className="py-2 font-mono text-[#171613]">
                        {row.stageConversionRate.toFixed(1)}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="space-y-5 lg:col-span-5">
          <div className="paper-card p-5">
            <h3 className="font-editorial text-base font-semibold text-[#171613]">
              Top Recurring Weak Topics
            </h3>
            {weakTopicData.length === 0 ? (
              <p className="mt-4 text-xs text-[#6a5e52]">
                Log interview retrospectives with weak topic tags to highlight recurring gaps.
              </p>
            ) : (
              <div className="mt-4 h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={weakTopicData} layout="vertical" margin={{ left: 16 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e6e1d7" />
                    <XAxis type="number" allowDecimals={false} tick={{ fontSize: 12, fill: '#575249' }} />
                    <YAxis
                      type="category"
                      dataKey="topic"
                      width={110}
                      tick={{ fontSize: 11, fill: '#3f3b34' }}
                    />
                    <Tooltip />
                    <Bar dataKey="count" name="Occurrences" fill="#b8743b" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <div className="paper-card space-y-3 p-5">
            <h3 className="font-editorial text-base font-semibold text-[#171613]">
              Runtime Profile &amp; Endpoints
            </h3>
            {observability ? (
              <dl className="grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-lg bg-[rgba(38,33,24,0.04)] p-2.5">
                  <dt className="text-[#6a5e52]">Spring Profile</dt>
                  <dd className="mt-0.5 font-mono font-semibold text-[#171613]">
                    {observability.activeProfile}
                  </dd>
                </div>
                <div className="rounded-lg bg-[rgba(38,33,24,0.04)] p-2.5">
                  <dt className="text-[#6a5e52]">Database Engine</dt>
                  <dd className="mt-0.5 font-mono font-semibold text-[#171613]">
                    {observability.databaseEngine}
                  </dd>
                </div>
                <div className="rounded-lg bg-[rgba(38,33,24,0.04)] p-2.5">
                  <dt className="text-[#6a5e52]">Queue Broker</dt>
                  <dd className="mt-0.5 font-mono font-semibold text-[#171613]">
                    {observability.jmsMode}
                  </dd>
                </div>
                <div className="rounded-lg bg-[rgba(38,33,24,0.04)] p-2.5">
                  <dt className="text-[#6a5e52]">Queue Load</dt>
                  <dd className="mt-0.5 font-mono font-semibold text-[#171613]">
                    {observability.jobsQueued} queued / {observability.jobsProcessing} active
                  </dd>
                </div>
              </dl>
            ) : (
              <p className="text-xs text-[#6a5e52]">Runtime summary not yet available.</p>
            )}

            <div className="flex flex-wrap gap-2 pt-1 text-xs">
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
                  className="inline-flex items-center gap-1 rounded-md border border-[rgba(38,33,24,0.14)] bg-[#fcfbf8] px-2.5 py-1 font-medium text-[#3f3b34] hover:border-[#c96442]/50 hover:text-[#171613]"
                >
                  <span>{link.label}</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              ))}
            </div>
          </div>
        </section>
      </div>

      <section className="paper-card p-5">
        <h3 className="font-editorial text-base font-semibold text-[#171613]">
          Recent Background Jobs ({jobs.length})
        </h3>
        {jobs.length === 0 ? (
          <p className="mt-3 text-xs text-[#6a5e52]">No background jobs recorded yet.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[rgba(38,33,24,0.12)] text-[#6a5e52]">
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
              <tbody className="divide-y divide-[rgba(38,33,24,0.08)]">
                {jobs.map((job) => (
                  <tr key={job.jobId}>
                    <td className="py-2 pr-3 font-mono text-[#575249]">{job.jobId.slice(0, 8)}</td>
                    <td className="py-2 pr-3 font-medium text-[#171613]">{job.jobType}</td>
                    <td className="py-2 pr-3">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                          job.status === 'COMPLETED'
                            ? 'bg-[#e2f0e8] text-[#266341]'
                            : job.status === 'FAILED'
                              ? 'bg-[#fbf0eb] text-[#9c4724]'
                              : 'bg-[#fbf4ea] text-[#8f531f]'
                        }`}
                      >
                        {job.status}
                      </span>
                    </td>
                    <td className="py-2 pr-3 font-mono text-[#3f3b34]">{job.attemptCount}</td>
                    <td className="py-2 pr-3">
                      {job.aiMode ? <AiModeBadge mode={job.aiMode} /> : <span className="text-[#857e72]">--</span>}
                    </td>
                    <td className="py-2 pr-3 text-[#9c4724]">{job.errorSummary ?? '--'}</td>
                    <td className="py-2 text-[#857e72]">{formatTimestamp(job.updatedAt)}</td>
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
