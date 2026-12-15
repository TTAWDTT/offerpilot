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
import { STAGE_PRESENTATION, formatTimestamp } from '../lib/validation';

interface AnalyticsObservabilityPageProps {
  readonly refreshToken: number;
}

const JOB_TYPE_LABELS: Readonly<Record<AsyncJobResponse['jobType'], string>> = {
  RESUME_PARSE: '简历拆解',
  JD_MATCH: '岗位匹配',
  INTERVIEW_PREP: '面试题生成',
  JOB_FEED_SYNC: '岗位池同步'
};

const JOB_STATUS_LABELS: Readonly<Record<AsyncJobResponse['status'], string>> = {
  QUEUED: '排队中',
  PROCESSING: '处理中',
  COMPLETED: '已完成',
  FAILED: '失败'
};

export function AnalyticsObservabilityPage({ refreshToken }: AnalyticsObservabilityPageProps) {
  const [funnel, setFunnel] = useState<AnalyticsFunnelResponse | null>(null);
  const [observability, setObservability] = useState<ObservabilitySummaryResponse | null>(null);
  const [jobs, setJobs] = useState<readonly AsyncJobResponse[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [offlineMode, setOfflineMode] = useState<boolean>(false);

  const loadAll = useCallback(async () => {
    setLoading(true);

    const [funnelRes, obsRes, jobsRes] = await Promise.allSettled([
      getAnalyticsFunnel(),
      getObservabilitySummary(),
      listAsyncJobs(20)
    ]);

    setFunnel(funnelRes.status === 'fulfilled' ? funnelRes.value : null);
    setObservability(obsRes.status === 'fulfilled' ? obsRes.value : null);
    setJobs(jobsRes.status === 'fulfilled' ? jobsRes.value : []);
    setOfflineMode(
      funnelRes.status === 'rejected' &&
        obsRes.status === 'rejected' &&
        jobsRes.status === 'rejected'
    );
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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-editorial text-xl font-semibold text-[#171613]">数据复盘</h2>
        <button
          type="button"
          onClick={() => void loadAll()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[rgba(38,33,24,0.14)] bg-[#fcfbf8] px-3 py-1.5 text-xs font-medium text-[#3f3b34] hover:border-[#c96442]/50 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>刷新</span>
        </button>
      </div>

      {offlineMode ? (
        <div className="paper-card py-12 text-center">
          <p className="font-editorial text-base font-semibold text-[#171613]">后端服务尚未连接</p>
          <p className="mt-1.5 text-xs text-[#6a5e52]">
            启动 8080 端口后端后，即可查看投递转化漏斗、高频薄弱知识点和后台任务记录。
          </p>
          <button
            type="button"
            onClick={() => void loadAll()}
            className="mt-3 text-xs font-medium text-[#9c4724] hover:underline"
          >
            重新连接
          </button>
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="paper-card p-4">
              <p className="text-xs text-[#6a5e52]">总投递数</p>
              <p className="mt-1 font-editorial text-2xl font-bold text-[#171613]">
                {funnel ? funnel.totalApplications : '--'}
              </p>
            </div>
            <div className="paper-card p-4">
              <p className="text-xs text-[#6a5e52]">平均匹配度</p>
              <p className="mt-1 font-editorial text-2xl font-bold text-[#266341]">
                {funnel ? `${funnel.averageMatchScore.toFixed(1)}%` : '--'}
              </p>
            </div>
            <div className="paper-card p-4">
              <p className="text-xs text-[#6a5e52]">生成引擎</p>
              <div className="mt-2">
                {observability ? (
                  <AiModeBadge mode={observability.configuredAiMode} />
                ) : (
                  <span className="text-sm text-[#857e72]">--</span>
                )}
              </div>
            </div>
            <div className="paper-card p-4">
              <p className="text-xs text-[#6a5e52]">后台任务（完成 / 失败）</p>
              <p className="mt-1 font-editorial text-2xl font-bold text-[#171613]">
                {observability ? `${observability.jobsCompleted} / ${observability.jobsFailed}` : '--'}
              </p>
            </div>
          </div>

          <div className="grid gap-5 lg:grid-cols-12">
            <section className="paper-card p-5 lg:col-span-7">
              <h3 className="font-editorial text-base font-semibold text-[#171613]">投递转化漏斗</h3>
              {funnelChartData.length === 0 || (funnel && funnel.totalApplications === 0) ? (
                <p className="mt-6 text-center text-xs text-[#857e72]">暂无投递记录。</p>
              ) : (
                <div className="mt-4 h-60 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={funnelChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e6e1d7" />
                      <XAxis dataKey="stage" tick={{ fontSize: 12, fill: '#575249' }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#575249' }} />
                      <Tooltip />
                      <Bar dataKey="reached" name="累计到达" fill="#22201c" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="current" name="当前停留" fill="#c96442" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}

              {funnel && funnel.stages.length > 0 && (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[rgba(38,33,24,0.12)] text-[#6a5e52]">
                      <tr>
                        <th className="py-2 pr-3 font-medium">阶段</th>
                        <th className="py-2 pr-3 font-medium">累计到达</th>
                        <th className="py-2 pr-3 font-medium">当前停留</th>
                        <th className="py-2 font-medium">转化率</th>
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
                <h3 className="font-editorial text-base font-semibold text-[#171613]">高频薄弱知识点</h3>
                {weakTopicData.length === 0 ? (
                  <p className="mt-4 text-xs text-[#857e72]">记录面试复盘后，这里会汇总最常卡壳的知识点。</p>
                ) : (
                  <div className="mt-4 h-52 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={weakTopicData} layout="vertical" margin={{ left: 12 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e6e1d7" />
                        <XAxis type="number" allowDecimals={false} tick={{ fontSize: 12, fill: '#575249' }} />
                        <YAxis
                          type="category"
                          dataKey="topic"
                          width={96}
                          tick={{ fontSize: 11, fill: '#3f3b34' }}
                        />
                        <Tooltip />
                        <Bar dataKey="count" name="出现次数" fill="#b8743b" radius={[0, 4, 4, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>

              <div className="paper-card space-y-3 p-5">
                <h3 className="font-editorial text-base font-semibold text-[#171613]">运行环境与接口</h3>
                {observability ? (
                  <dl className="grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded-lg bg-[rgba(38,33,24,0.04)] p-2.5">
                      <dt className="text-[#857e72]">配置环境</dt>
                      <dd className="mt-0.5 font-mono font-semibold text-[#171613]">
                        {observability.activeProfile}
                      </dd>
                    </div>
                    <div className="rounded-lg bg-[rgba(38,33,24,0.04)] p-2.5">
                      <dt className="text-[#857e72]">数据库</dt>
                      <dd className="mt-0.5 font-mono font-semibold text-[#171613]">
                        {observability.databaseEngine}
                      </dd>
                    </div>
                    <div className="rounded-lg bg-[rgba(38,33,24,0.04)] p-2.5">
                      <dt className="text-[#857e72]">消息队列</dt>
                      <dd className="mt-0.5 font-mono font-semibold text-[#171613]">
                        {observability.jmsMode}
                      </dd>
                    </div>
                    <div className="rounded-lg bg-[rgba(38,33,24,0.04)] p-2.5">
                      <dt className="text-[#857e72]">队列负载</dt>
                      <dd className="mt-0.5 font-mono font-semibold text-[#171613]">
                        {observability.jobsQueued} 排队 / {observability.jobsProcessing} 运行
                      </dd>
                    </div>
                  </dl>
                ) : (
                  <p className="text-xs text-[#857e72]">暂无运行状态。</p>
                )}

                <div className="flex flex-wrap gap-2 pt-1 text-xs">
                  {[
                    { label: 'Swagger', href: '/swagger-ui.html' },
                    { label: 'OpenAPI', href: '/v3/api-docs' },
                    { label: '健康检查', href: '/actuator/health' },
                    { label: 'Prometheus', href: '/actuator/prometheus' }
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

          {jobs.length > 0 && (
            <section className="paper-card p-5">
              <h3 className="font-editorial text-base font-semibold text-[#171613]">
                最近后台任务（{jobs.length}）
              </h3>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[rgba(38,33,24,0.12)] text-[#6a5e52]">
                    <tr>
                      <th className="py-2 pr-3 font-medium">任务 ID</th>
                      <th className="py-2 pr-3 font-medium">类型</th>
                      <th className="py-2 pr-3 font-medium">状态</th>
                      <th className="py-2 pr-3 font-medium">重试</th>
                      <th className="py-2 pr-3 font-medium">引擎</th>
                      <th className="py-2 pr-3 font-medium">异常信息</th>
                      <th className="py-2 font-medium">更新时间</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[rgba(38,33,24,0.08)]">
                    {jobs.map((job) => (
                      <tr key={job.jobId}>
                        <td className="py-2 pr-3 font-mono text-[#575249]">{job.jobId.slice(0, 8)}</td>
                        <td className="py-2 pr-3 font-medium text-[#171613]">
                          {JOB_TYPE_LABELS[job.jobType]}
                        </td>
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
                            {JOB_STATUS_LABELS[job.status]}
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
            </section>
          )}
        </>
      )}
    </div>
  );
}
