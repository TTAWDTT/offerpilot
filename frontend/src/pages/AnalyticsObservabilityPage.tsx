import { useCallback, useEffect, useState } from 'react';
import {
  Button,
  Card,
  CardBody,
  CardHeader,
  Chip,
  Link,
  Spinner,
  Table,
  TableBody,
  TableCell,
  TableColumn,
  TableHeader,
  TableRow
} from '@heroui/react';
import { BarChart3, RefreshCw } from 'lucide-react';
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
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-foreground">数据复盘</h2>
        <Button
          size="sm"
          variant="flat"
          isLoading={loading}
          startContent={!loading ? <RefreshCw className="h-3.5 w-3.5" /> : undefined}
          onPress={() => void loadAll()}
        >
          刷新
        </Button>
      </div>

      {loading && offlineMode ? (
        <Card shadow="sm" className="border border-default-200/80">
          <CardBody className="flex flex-row items-center justify-center gap-3 py-12">
            <Spinner size="sm" />
            <span className="text-small text-default-500">正在加载指标...</span>
          </CardBody>
        </Card>
      ) : offlineMode ? (
        <Card shadow="sm" className="border border-default-200/80">
          <CardBody className="items-center gap-2 py-12 text-center">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-default-100 text-default-500">
              <BarChart3 className="h-5 w-5" />
            </div>
            <p className="text-medium font-semibold text-foreground">后端服务尚未连接</p>
            <p className="max-w-xl text-small text-default-500">
              启动 8080 端口后端后，即可查看投递转化漏斗、高频薄弱知识点和后台任务记录。
            </p>
            <Button
              size="sm"
              color="primary"
              variant="flat"
              className="mt-2"
              onPress={() => void loadAll()}
            >
              重新连接
            </Button>
          </CardBody>
        </Card>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card shadow="sm" className="border border-default-200/80">
              <CardBody className="p-4">
                <p className="text-tiny text-default-500">总投递数</p>
                <p className="mt-1 text-2xl font-bold text-foreground">
                  {funnel ? funnel.totalApplications : '--'}
                </p>
              </CardBody>
            </Card>
            <Card shadow="sm" className="border border-default-200/80">
              <CardBody className="p-4">
                <p className="text-tiny text-default-500">平均匹配度</p>
                <p className="mt-1 text-2xl font-bold text-success">
                  {funnel ? `${funnel.averageMatchScore.toFixed(1)}%` : '--'}
                </p>
              </CardBody>
            </Card>
            <Card shadow="sm" className="border border-default-200/80">
              <CardBody className="p-4">
                <p className="text-tiny text-default-500">生成引擎</p>
                <div className="mt-2">
                  {observability ? (
                    <AiModeBadge mode={observability.configuredAiMode} />
                  ) : (
                    <span className="text-small text-default-400">--</span>
                  )}
                </div>
              </CardBody>
            </Card>
            <Card shadow="sm" className="border border-default-200/80">
              <CardBody className="p-4">
                <p className="text-tiny text-default-500">后台任务（完成 / 失败）</p>
                <p className="mt-1 text-2xl font-bold text-foreground">
                  {observability ? `${observability.jobsCompleted} / ${observability.jobsFailed}` : '--'}
                </p>
              </CardBody>
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-12">
            <Card shadow="sm" className="border border-default-200/80 lg:col-span-7">
              <CardHeader className="px-5 pt-5">
                <h3 className="text-medium font-semibold text-foreground">投递转化漏斗</h3>
              </CardHeader>
              <CardBody className="space-y-4 px-5 pb-5">
                {funnelChartData.length === 0 || (funnel && funnel.totalApplications === 0) ? (
                  <p className="py-8 text-center text-small text-default-400">暂无投递记录。</p>
                ) : (
                  <div className="h-60 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={funnelChartData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e4e4e7" />
                        <XAxis dataKey="stage" tick={{ fontSize: 12, fill: '#71717a' }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#71717a' }} />
                        <Tooltip />
                        <Bar dataKey="reached" name="累计到达" fill="#006FEE" radius={[6, 6, 0, 0]} />
                        <Bar dataKey="current" name="当前停留" fill="#17C964" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}

                {funnel && funnel.stages.length > 0 && (
                  <Table removeWrapper aria-label="阶段转化统计">
                    <TableHeader>
                      <TableColumn>阶段</TableColumn>
                      <TableColumn>累计到达</TableColumn>
                      <TableColumn>当前停留</TableColumn>
                      <TableColumn>转化率</TableColumn>
                    </TableHeader>
                    <TableBody>
                      {funnel.stages.map((row) => (
                        <TableRow key={row.stage}>
                          <TableCell className="font-medium">
                            {STAGE_PRESENTATION[row.stage].label}
                          </TableCell>
                          <TableCell>{row.reachedCount}</TableCell>
                          <TableCell>{row.currentCount}</TableCell>
                          <TableCell className="font-mono">{row.stageConversionRate.toFixed(1)}%</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardBody>
            </Card>

            <div className="space-y-6 lg:col-span-5">
              <Card shadow="sm" className="border border-default-200/80">
                <CardHeader className="px-5 pt-5">
                  <h3 className="text-medium font-semibold text-foreground">高频薄弱知识点</h3>
                </CardHeader>
                <CardBody className="px-5 pb-5">
                  {weakTopicData.length === 0 ? (
                    <p className="text-small text-default-400">
                      记录面试复盘后，这里会汇总最常卡壳的知识点。
                    </p>
                  ) : (
                    <div className="h-52 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={weakTopicData} layout="vertical" margin={{ left: 12 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#e4e4e7" />
                          <XAxis type="number" allowDecimals={false} tick={{ fontSize: 12, fill: '#71717a' }} />
                          <YAxis
                            type="category"
                            dataKey="topic"
                            width={96}
                            tick={{ fontSize: 11, fill: '#3f3f46' }}
                          />
                          <Tooltip />
                          <Bar dataKey="count" name="出现次数" fill="#F5A524" radius={[0, 6, 6, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </CardBody>
              </Card>

              <Card shadow="sm" className="border border-default-200/80">
                <CardHeader className="px-5 pt-5">
                  <h3 className="text-medium font-semibold text-foreground">运行环境与接口</h3>
                </CardHeader>
                <CardBody className="space-y-3 px-5 pb-5">
                  {observability ? (
                    <dl className="grid grid-cols-2 gap-2 text-tiny">
                      <div className="rounded-xl bg-default-100/80 p-2.5">
                        <dt className="text-default-500">配置环境</dt>
                        <dd className="mt-0.5 font-mono font-semibold text-foreground">
                          {observability.activeProfile}
                        </dd>
                      </div>
                      <div className="rounded-xl bg-default-100/80 p-2.5">
                        <dt className="text-default-500">数据库</dt>
                        <dd className="mt-0.5 font-mono font-semibold text-foreground">
                          {observability.databaseEngine}
                        </dd>
                      </div>
                      <div className="rounded-xl bg-default-100/80 p-2.5">
                        <dt className="text-default-500">消息队列</dt>
                        <dd className="mt-0.5 font-mono font-semibold text-foreground">
                          {observability.jmsMode}
                        </dd>
                      </div>
                      <div className="rounded-xl bg-default-100/80 p-2.5">
                        <dt className="text-default-500">队列负载</dt>
                        <dd className="mt-0.5 font-mono font-semibold text-foreground">
                          {observability.jobsQueued} 排队 / {observability.jobsProcessing} 运行
                        </dd>
                      </div>
                    </dl>
                  ) : (
                    <p className="text-tiny text-default-400">暂无运行状态。</p>
                  )}

                  <div className="flex flex-wrap gap-3 pt-1">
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
                </CardBody>
              </Card>
            </div>
          </div>

          {jobs.length > 0 && (
            <Card shadow="sm" className="border border-default-200/80">
              <CardHeader className="px-5 pt-5">
                <h3 className="text-medium font-semibold text-foreground">
                  最近后台任务（{jobs.length}）
                </h3>
              </CardHeader>
              <CardBody className="px-5 pb-5">
                <Table removeWrapper aria-label="最近后台任务">
                  <TableHeader>
                    <TableColumn>任务 ID</TableColumn>
                    <TableColumn>类型</TableColumn>
                    <TableColumn>状态</TableColumn>
                    <TableColumn>重试</TableColumn>
                    <TableColumn>引擎</TableColumn>
                    <TableColumn>异常信息</TableColumn>
                    <TableColumn>更新时间</TableColumn>
                  </TableHeader>
                  <TableBody>
                    {jobs.map((job) => (
                      <TableRow key={job.jobId}>
                        <TableCell className="font-mono text-tiny">{job.jobId.slice(0, 8)}</TableCell>
                        <TableCell className="font-medium">{JOB_TYPE_LABELS[job.jobType]}</TableCell>
                        <TableCell>
                          <Chip
                            size="sm"
                            variant="flat"
                            color={
                              job.status === 'COMPLETED'
                                ? 'success'
                                : job.status === 'FAILED'
                                  ? 'danger'
                                  : 'warning'
                            }
                          >
                            {JOB_STATUS_LABELS[job.status]}
                          </Chip>
                        </TableCell>
                        <TableCell className="font-mono">{job.attemptCount}</TableCell>
                        <TableCell>
                          {job.aiMode ? <AiModeBadge mode={job.aiMode} /> : '--'}
                        </TableCell>
                        <TableCell className="text-danger">{job.errorSummary ?? '--'}</TableCell>
                        <TableCell className="text-tiny text-default-400">
                          {formatTimestamp(job.updatedAt)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardBody>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
