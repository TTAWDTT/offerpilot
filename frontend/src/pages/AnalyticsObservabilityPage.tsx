import { useEffect, useState } from 'react';
import {
  Accordion,
  AccordionItem,
  Button,
  Card,
  CardBody,
  CardHeader,
  Chip,
  CircularProgress,
  Link,
  Progress,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableColumn,
  TableHeader,
  TableRow
} from '@heroui/react';
import { Bookmark, RefreshCw } from 'lucide-react';
import { getAnalyticsFunnel, getObservabilitySummary, listAsyncJobs } from '../api/client';
import type {
  AnalyticsFunnelResponse,
  AsyncJobResponse,
  ObservabilitySummaryResponse
} from '../api/types';
import { CareerReviewButton } from '../components/CareerReviewButton';
import { AiModeBadge } from '../components/AiModeBadge';
import { EmptyState } from '../components/EmptyState';
import { STAGE_PRESENTATION, formatTimestamp } from '../lib/validation';

interface AnalyticsObservabilityPageProps {
  readonly active: boolean;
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
  active,
  refreshToken,
  onDataChanged,
  onBrowseJobs
}: AnalyticsObservabilityPageProps) {
  const [snapshot, setSnapshot] = useState<AnalyticsSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Warm the first view once, then fetch updates only while the page is visible.
  const shouldLoad = active || snapshot === null;
  useEffect(() => {
    if (!shouldLoad) return;
    let cancelled = false;
    setLoading(true);
    void Promise.allSettled([
      getAnalyticsFunnel(),
      getObservabilitySummary(),
      listAsyncJobs(20)
    ]).then(([funnel, observability, jobs]) => {
      if (cancelled) return;
      setSnapshot({
        funnel: funnel.status === 'fulfilled' ? funnel.value : null,
        observability: observability.status === 'fulfilled' ? observability.value : null,
        jobs: jobs.status === 'fulfilled' ? jobs.value : null
      });
      setLoading(false);
      setRefreshing(false);
    });
    return () => {
      cancelled = true;
    };
  }, [shouldLoad, refreshToken]);

  const funnel = snapshot?.funnel;
  const offline = !funnel && !snapshot?.observability && !snapshot?.jobs;

  return (
    <div className="space-y-6" aria-busy={loading}>
      <div className="flex min-h-10 flex-wrap items-center justify-between gap-3">
        <h1 className="page-title">数据复盘</h1>
        <div className="flex items-center gap-2">
          {funnel && funnel.totalApplications > 0 && <CareerReviewButton />}
          {(!snapshot || !offline) && (
            <Button
              size="sm"
              variant="flat"
              color="primary"
              isLoading={refreshing}
              startContent={!refreshing && <RefreshCw size={15} />}
              onPress={() => {
                setRefreshing(true);
                onDataChanged();
              }}
            >
              刷新
            </Button>
          )}
        </div>
      </div>

      {loading && offline ? (
        <div data-page-body className="grid gap-5 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
          <Skeleton disableAnimation className="h-[450px] rounded-large" />
          <Skeleton disableAnimation className="h-[380px] rounded-large lg:h-auto" />
        </div>
      ) : !funnel ? (
        <EmptyState title="暂时无法加载复盘数据" action="重新连接" onAction={onDataChanged} />
      ) : funnel.totalApplications === 0 ? (
        <EmptyState title="还没有投递记录" action="浏览岗位" onAction={onBrowseJobs} />
      ) : (
        <div data-page-body className="grid gap-5 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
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
    <Card shadow="sm">
      <CardHeader className="flex-wrap justify-between gap-2 px-3 pt-5 sm:px-6">
        <div className="flex items-center gap-2">
          <h2 className="text-lg font-semibold">投递进展</h2>
          <Chip size="sm" color="primary" variant="flat">{funnel.totalApplications} 个岗位</Chip>
        </div>
        <div className="flex items-center gap-2">
          <CircularProgress size="sm" aria-label="平均匹配度" value={funnel.averageMatchScore} />
          <div className="flex flex-col">
            <span className="text-tiny text-default-500">平均匹配度</span>
            <span className="font-semibold tabular-nums">{funnel.averageMatchScore.toFixed(1)}%</span>
          </div>
        </div>
      </CardHeader>
      <CardBody className="px-3 pb-4 sm:px-6">
        <Table
          removeWrapper
          aria-label="阶段转化统计"
          classNames={{ th: 'px-1 sm:px-3', td: 'px-1 py-3 tabular-nums sm:px-3' }}
        >
          <TableHeader>
            <TableColumn>阶段</TableColumn>
            <TableColumn className="w-16 text-right sm:w-24">
              <span className="mr-1 inline-block h-2 w-2 rounded-full bg-primary-200" />
              累计到达
            </TableColumn>
            <TableColumn className="w-16 text-right sm:w-24">
              <span className="mr-1 inline-block h-2 w-2 rounded-full bg-primary" />
              当前停留
            </TableColumn>
            <TableColumn className="w-16 text-right sm:w-24">转化率</TableColumn>
          </TableHeader>
          <TableBody emptyContent="暂无阶段记录">
            {funnel.stages.map((row) => (
              <TableRow key={row.stage}>
                <TableCell>
                  <div className="flex items-center gap-1.5 sm:gap-4">
                    <span className="w-11 shrink-0">{STAGE_PRESENTATION[row.stage].shortLabel}</span>
                    <div aria-hidden="true" className="hidden flex-1 min-[375px]:grid">
                      <Progress
                        aria-label="累计到达"
                        value={row.reachedCount}
                        maxValue={funnel.totalApplications}
                        className="col-start-1 row-start-1"
                        classNames={{ indicator: 'bg-primary-200' }}
                      />
                      <Progress
                        aria-label="当前停留"
                        value={row.currentCount}
                        maxValue={funnel.totalApplications}
                        className="col-start-1 row-start-1"
                        classNames={{ track: 'bg-transparent' }}
                      />
                    </div>
                  </div>
                </TableCell>
                <TableCell className="text-right">{row.reachedCount}</TableCell>
                <TableCell className="text-right font-semibold text-primary">{row.currentCount}</TableCell>
                <TableCell className="text-right">{row.stageConversionRate.toFixed(1)}%</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardBody>
    </Card>
  );
}

function ReviewTopics({ topics }: { readonly topics: AnalyticsFunnelResponse['topWeakTopics'] }) {
  const peak = topics[0]?.count || 1;
  return (
    <Card shadow="sm">
      <CardHeader className="gap-2 px-4 pt-5 sm:px-6">
        <Bookmark size={20} fill="currentColor" className="text-warning" aria-hidden="true" />
        <h2 className="text-lg font-semibold">优先复习</h2>
      </CardHeader>
      <CardBody className="gap-6 px-4 pb-6 sm:px-6">
        {topics.length === 0 ? (
          <p className="text-small text-default-500">还没有在面试复盘中记录薄弱知识点</p>
        ) : (
          topics.slice(0, 8).map(({ topic, count }) => (
            <Progress
              key={topic}
              label={topic}
              value={count}
              maxValue={peak}
              valueLabel={`${count} 次`}
              showValueLabel
              color="secondary"
              size="sm"
              classNames={{
                label: 'font-medium [overflow-wrap:anywhere]',
                value: 'ml-3 shrink-0 tabular-nums text-default-500',
                track: 'bg-secondary-100'
              }}
            />
          ))
        )}
      </CardBody>
    </Card>
  );
}

function SystemActivity({ observability, jobs }: Pick<AnalyticsSnapshot, 'observability' | 'jobs'>) {
  return (
    <Accordion>
      <AccordionItem
        key="system"
        title="系统运行与后台任务"
        classNames={{ title: 'text-small text-default-600' }}
      >
        <div className="space-y-5 pb-4 text-small">
          {observability ? (
            <dl className="flex flex-wrap items-center gap-x-8 gap-y-3">
              {[
                ['运行环境', observability.activeProfile],
                ['数据库', observability.databaseEngine],
                ['消息队列', observability.jmsMode]
              ].map(([label, value]) => (
                <div key={label} className="flex flex-wrap items-baseline gap-2">
                  <dt className="text-default-500">{label}</dt>
                  <dd className="[overflow-wrap:anywhere]">{value}</dd>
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
                  <Chip size="sm" variant="flat" color={job.status === 'FAILED' ? 'danger' : 'primary'}>
                    {JOB_STATUS_LABELS[job.status]}
                  </Chip>
                  {job.aiMode && <AiModeBadge mode={job.aiMode} />}
                  <div className="flex w-full flex-wrap gap-x-4 gap-y-1 text-tiny text-default-600 sm:ml-auto sm:w-auto">
                    <span>#{job.jobId.slice(0, 8)}</span>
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
      </AccordionItem>
    </Accordion>
  );
}
