import { useEffect, useState } from 'react';
import { Button, Card, CardBody, Link, Spinner } from '@heroui/react';
import { ChevronDown, RefreshCw } from 'lucide-react';
import { getAnalyticsFunnel, getObservabilitySummary, listAsyncJobs } from '../api/client';
import type {
  AnalyticsFunnelResponse,
  AsyncJobResponse,
  ObservabilitySummaryResponse
} from '../api/types';
import { AiModeBadge } from '../components/AiModeBadge';
import { EmptyState } from '../components/EmptyState';
import { STAGE_PRESENTATION, formatTimestamp } from '../lib/validation';

interface AnalyticsObservabilityPageProps {
  readonly refreshToken: number;
  readonly onDataChanged: () => void;
  readonly onBrowseJobs: () => void;
}

interface AnalyticsSnapshot {
  readonly funnel: AnalyticsFunnelResponse | null;
  readonly observability: ObservabilitySummaryResponse | null;
  readonly jobs: readonly AsyncJobResponse[] | null;
}

const JOB_TYPE_LABELS: Readonly<Record<AsyncJobResponse['jobType'], string>> = {
  RESUME_PARSE: '简历拆解',
  JD_MATCH: '岗位匹配',
  INTERVIEW_PREP: '面试题生成',
  JOB_FEED_SYNC: '岗位同步'
};

const JOB_STATUS_LABELS: Readonly<Record<AsyncJobResponse['status'], string>> = {
  QUEUED: '排队中',
  PROCESSING: '处理中',
  COMPLETED: '已完成',
  FAILED: '失败'
};

export function AnalyticsObservabilityPage({
  refreshToken,
  onDataChanged,
  onBrowseJobs
}: AnalyticsObservabilityPageProps) {
  const [snapshot, setSnapshot] = useState<AnalyticsSnapshot | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    void Promise.allSettled([
      getAnalyticsFunnel(),
      getObservabilitySummary(),
      listAsyncJobs(20)
    ]).then(([funnel, observability, jobs]) => {
      if (!active) return;
      setSnapshot({
        funnel: funnel.status === 'fulfilled' ? funnel.value : null,
        observability: observability.status === 'fulfilled' ? observability.value : null,
        jobs: jobs.status === 'fulfilled' ? jobs.value : null
      });
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [refreshToken]);

  const funnel = snapshot?.funnel;
  const offline = !funnel && !snapshot?.observability && !snapshot?.jobs;

  return (
    <div className="space-y-6" aria-busy={loading}>
      <div className="flex items-center justify-between gap-3">
        <h1 className="page-title">数据复盘</h1>
        {!offline && (
          <Button
            size="sm"
            variant="light"
            isLoading={loading}
            startContent={!loading && <RefreshCw size={15} />}
            onPress={onDataChanged}
          >
            刷新
          </Button>
        )}
      </div>

      {loading && offline ? (
        <div className="flex justify-center py-16">
          <Spinner size="sm" aria-label="正在加载复盘数据" />
        </div>
      ) : !funnel ? (
        <EmptyState title="暂时无法加载复盘数据" action="重新连接" onAction={onDataChanged} />
      ) : funnel.totalApplications === 0 ? (
        <EmptyState title="还没有投递记录" action="浏览岗位" onAction={onBrowseJobs} />
      ) : (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
          <StageBreakdown funnel={funnel} />
          <ReviewTopics topics={funnel.topWeakTopics} />
        </div>
      )}

      {snapshot && !offline && (
        <SystemActivity observability={snapshot.observability} jobs={snapshot.jobs} />
      )}
    </div>
  );
}

function StageBreakdown({ funnel }: { readonly funnel: AnalyticsFunnelResponse }) {
  return (
    <Card shadow="none" className="border border-default-200">
      <CardBody className="gap-5 p-4 sm:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-semibold">投递进展</h2>
          <p className="text-small tabular-nums text-default-600">
            跟进 {funnel.totalApplications} 个岗位 · 平均匹配度 {funnel.averageMatchScore.toFixed(1)}%
          </p>
        </div>

        {funnel.stages.length === 0 ? (
          <p className="text-small text-default-500">暂无阶段记录</p>
        ) : (
          <table aria-label="阶段转化统计" className="w-full text-right text-small tabular-nums">
            <thead className="text-tiny text-default-600 [&_th]:pb-3 [&_th]:font-normal">
              <tr>
                <th scope="col" className="text-left">阶段</th>
                <th scope="col" className="hidden min-[375px]:table-cell" aria-label="占跟进岗位总数的比例" />
                <th scope="col">
                  <span className="mr-1 inline-block h-2 w-2 rounded-sm bg-[#a8cfc1]" />
                  累计到达
                </th>
                <th scope="col">
                  <span className="mr-1 inline-block h-2 w-2 rounded-sm bg-primary" />
                  当前停留
                </th>
                <th scope="col">转化率</th>
              </tr>
            </thead>
            <tbody>
              {funnel.stages.map((row) => (
                <tr key={row.stage} className="border-t border-default-100">
                  <th scope="row" className="w-12 py-3 text-left font-medium sm:w-20">
                    {STAGE_PRESENTATION[row.stage].shortLabel}
                  </th>
                  <td aria-hidden="true" className="hidden px-1 min-[375px]:table-cell sm:px-3">
                    <div className="relative h-2 rounded-sm bg-default-100 sm:h-2.5">
                      <div
                        className="h-full rounded-sm bg-[#a8cfc1]"
                        style={{ width: `${(row.reachedCount / funnel.totalApplications) * 100}%` }}
                      />
                      <div
                        className="absolute inset-y-0 left-0 rounded-sm bg-primary"
                        style={{ width: `${(row.currentCount / funnel.totalApplications) * 100}%` }}
                      />
                    </div>
                  </td>
                  <td className="w-16 sm:w-20">{row.reachedCount}</td>
                  <td className="w-16 font-semibold text-primary sm:w-20">{row.currentCount}</td>
                  <td className="w-[68px] sm:w-24">{row.stageConversionRate.toFixed(1)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </CardBody>
    </Card>
  );
}

function ReviewTopics({ topics }: { readonly topics: AnalyticsFunnelResponse['topWeakTopics'] }) {
  const peak = topics[0]?.count || 1;
  return (
    <Card shadow="none" className="border border-default-200">
      <CardBody className="gap-5 p-4 sm:p-6">
        <h2 className="text-lg font-semibold">优先复习</h2>
        {topics.length === 0 ? (
          <p className="text-small text-default-500">还没有在面试复盘中记录薄弱知识点</p>
        ) : (
          <ol className="space-y-5 text-small">
            {topics.slice(0, 8).map(({ topic, count }) => (
              <li key={topic} className="space-y-2">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="font-medium [overflow-wrap:anywhere]">{topic}</span>
                  <span className="shrink-0 text-tiny tabular-nums text-default-600">出现 {count} 次</span>
                </div>
                <div className="h-1.5 rounded-sm bg-default-100">
                  <div className="h-full rounded-sm bg-primary" style={{ width: `${(count / peak) * 100}%` }} />
                </div>
              </li>
            ))}
          </ol>
        )}
      </CardBody>
    </Card>
  );
}

function SystemActivity({ observability, jobs }: Pick<AnalyticsSnapshot, 'observability' | 'jobs'>) {
  return (
    <details className="group text-small">
      <summary className="flex cursor-pointer list-none items-center gap-2 py-2 text-default-600 hover:text-foreground [&::-webkit-details-marker]:hidden">
        <ChevronDown size={16} className="transition-transform group-open:rotate-180" />
        系统运行与后台任务
      </summary>
      <div className="mt-2 space-y-5 rounded-xl border border-default-200 bg-content1 p-4 sm:p-6">
        {observability ? (
          <dl className="flex flex-wrap items-center gap-x-8 gap-y-3">
            {[
              ['运行环境', observability.activeProfile],
              ['数据库', observability.databaseEngine],
              ['消息队列', observability.jmsMode]
            ].map(([label, value]) => (
              <div key={label} className="flex flex-wrap items-baseline gap-2">
                <dt className="text-default-500">{label}</dt>
                <dd className="font-mono [overflow-wrap:anywhere]">{value}</dd>
              </div>
            ))}
            <div className="flex items-center gap-2">
              <dt className="text-default-500">生成引擎</dt>
              <dd><AiModeBadge mode={observability.configuredAiMode} /></dd>
            </div>
          </dl>
        ) : (
          <p className="text-default-500">暂时无法加载运行状态</p>
        )}
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          {[
            { label: 'Swagger', href: '/swagger-ui.html' },
            { label: 'OpenAPI', href: '/v3/api-docs' },
            { label: '健康检查', href: '/actuator/health' },
            { label: 'Prometheus', href: '/actuator/prometheus' }
          ].map((item) => (
            <Link key={item.href} isExternal showAnchorIcon href={item.href} size="sm">
              {item.label}
            </Link>
          ))}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-default-200 pt-5">
          <h2 className="font-semibold">最近后台任务</h2>
          {observability && (
            <p className="text-tiny tabular-nums text-default-600">
              排队 {observability.jobsQueued} · 处理中 {observability.jobsProcessing} · 已完成{' '}
              {observability.jobsCompleted} · 失败 {observability.jobsFailed}
            </p>
          )}
        </div>
        {!jobs ? (
          <p className="text-default-500">暂时无法加载任务记录</p>
        ) : jobs.length === 0 ? (
          <p className="text-default-500">暂无任务记录</p>
        ) : (
          <ul className="divide-y divide-default-100">
            {jobs.map((job) => (
              <li key={job.jobId} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3 first:pt-0 last:pb-0">
                <span className="w-20 font-medium">{JOB_TYPE_LABELS[job.jobType]}</span>
                <span className={job.status === 'FAILED' ? 'text-danger' : 'text-primary'}>
                  {JOB_STATUS_LABELS[job.status]}
                </span>
                {job.aiMode && <AiModeBadge mode={job.aiMode} />}
                <div className="flex w-full flex-wrap gap-x-4 gap-y-1 text-tiny text-default-600 sm:ml-auto sm:w-auto">
                  <span className="font-mono">#{job.jobId.slice(0, 8)}</span>
                  <span>尝试 {job.attemptCount} 次</span>
                  <time dateTime={job.updatedAt}>{formatTimestamp(job.updatedAt)}</time>
                </div>
                {job.errorSummary && (
                  <p className="w-full text-danger [overflow-wrap:anywhere]">{job.errorSummary}</p>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </details>
  );
}
