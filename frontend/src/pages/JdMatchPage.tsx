import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  Button,
  CircularProgress,
  Drawer,
  DrawerBody,
  DrawerContent,
  DrawerFooter,
  DrawerHeader,
  Input,
  Link,
  Select,
  SelectItem,
  Spinner,
  Textarea
} from '@heroui/react';
import {
  ArrowRight,
  ArrowLeft,
  ArrowUpRight,
  Bookmark,
  Check,
  Copy,
  Download,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal
} from 'lucide-react';
import {
  ApiClientError,
  createApplication,
  getMatchReport,
  listJobRecommendations,
  rerunMatch,
  syncDomesticJobPool,
  trackJobPoolItem
} from '../api/client';
import type {
  ApplicationStage,
  ApplicationSummaryResponse,
  ApplicationType,
  ExperienceCardResponse,
  JobPoolRecommendationResponse,
  JobPoolSource,
  MatchReportResponse
} from '../api/types';
import { EmptyState } from '../components/EmptyState';
import { AiModeBadge } from '../components/AiModeBadge';
import type { TrackJob } from '../hooks/useJobPoller';
import { AlertBanner } from '../components/AlertBanner';
import {
  ALL_APPLICATION_TYPES,
  ALL_JOB_SOURCES,
  ALL_STAGES,
  APPLICATION_TYPE_LABELS,
  DOMESTIC_CITY_CHIPS,
  JOB_SOURCE_LABELS,
  STAGE_PRESENTATION,
  countCodePoints,
  downloadMarkdownFile,
  formatTimestamp,
  validateApplicationInput
} from '../lib/validation';

export interface JobView {
  readonly applicationId: number | null;
  readonly detailOpen: boolean;
}

interface JdMatchPageProps {
  readonly applications: readonly ApplicationSummaryResponse[];
  readonly experiences: readonly ExperienceCardResponse[];
  readonly refreshToken: number;
  readonly view: JobView;
  readonly onViewChange: (view: JobView) => void;
  readonly onCreated: (application: ApplicationSummaryResponse) => void;
  readonly syncPending: boolean;
  readonly onOpenInPipeline: (id: number) => void;
  readonly onTrackJob: TrackJob;
  readonly onDataChanged: () => void;
}

export function JdMatchPage({
  applications,
  experiences,
  refreshToken,
  view,
  onViewChange,
  onCreated,
  syncPending,
  onOpenInPipeline,
  onTrackJob,
  onDataChanged
}: JdMatchPageProps) {
  const [recommendations, setRecommendations] = useState<readonly JobPoolRecommendationResponse[]>([]);
  const { applicationId, detailOpen } = view;
  const listRef = useRef<HTMLElement>(null);
  const [poolId, setPoolId] = useState<number | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [offlineMode, setOfflineMode] = useState<boolean>(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const [cityFilter, setCityFilter] = useState<string>('All');
  const [sourceFilter, setSourceFilter] = useState<JobPoolSource | 'ALL'>('ALL');
  const [queryFilter, setQueryFilter] = useState<string>('');
  const [syncingPool, setSyncingPool] = useState<boolean>(false);
  const [trackingPoolId, setTrackingPoolId] = useState<number | null>(null);

  const [customModalOpen, setCustomModalOpen] = useState<boolean>(false);
  const [applicationType, setApplicationType] = useState<ApplicationType>('INTERNSHIP');
  const [targetTitle, setTargetTitle] = useState<string>('');
  const [organization, setOrganization] = useState<string>('');
  const [description, setDescription] = useState<string>('');
  const [initialStage, setInitialStage] = useState<ApplicationStage>('SAVED');
  const [topNText, setTopNText] = useState<string>('3');
  const [creating, setCreating] = useState<boolean>(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const selectedJob = recommendations.find((job) => job.id === poolId) ?? recommendations[0];
  const application = applications.find((app) => app.id === applicationId);
  const tracked = applicationId !== null;
  const filtered = cityFilter !== 'All' || sourceFilter !== 'ALL' || queryFilter.trim() !== '';

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      setLoading(true);
      void listJobRecommendations({ city: cityFilter, source: sourceFilter, query: queryFilter })
        .then((items) => {
          if (!active) return;
          setRecommendations(items);
          setOfflineMode(false);
        })
        .catch(() => {
          if (!active) return;
          setRecommendations([]);
          setOfflineMode(true);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, queryFilter ? 250 : 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [cityFilter, sourceFilter, queryFilter, refreshToken]);

  useLayoutEffect(() => {
    if (detailOpen) {
      window.scrollTo(0, 0);
    } else {
      listRef.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'nearest' });
    }
  }, [view]);

  const handleSyncDomesticPool = async () => {
    setSyncingPool(true);
    setActionError(null);
    try {
      const accepted = await syncDomesticJobPool(true);
      onTrackJob(accepted.jobId, accepted.jobType, '同步国内技术岗');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : '同步岗位失败，请先启动后端服务。');
    } finally {
      setSyncingPool(false);
    }
  };

  const handleTrackPoolItem = async (item: JobPoolRecommendationResponse) => {
    setTrackingPoolId(item.id);
    setActionError(null);
    try {
      const created = await trackJobPoolItem(item.id, { initialStage: 'SAVED', topN: 3 });
      setRecommendations((jobs) => jobs.map((job) =>
        job.id === item.id ? { ...job, alreadyTrackedApplicationId: created.application.id } : job
      ));
      onCreated(created.application);
      onTrackJob(
        created.matchJobId,
        'JD_MATCH',
        `${created.application.organization} · 生成定制简历`
      );
    } catch (err) {
      setActionError(err instanceof Error ? err.message : '加入看板失败。');
    } finally {
      setTrackingPoolId(null);
    }
  };

  const handleCreateCustomApplication = async () => {
    const parsedTopN = Number(topNText);
    const validationError = validateApplicationInput({
      targetTitle,
      organization,
      description,
      topN: parsedTopN
    });
    if (validationError) {
      setCreateError(validationError);
      return;
    }

    setCreating(true);
    setCreateError(null);
    try {
      const created = await createApplication({
        applicationType,
        targetTitle: targetTitle.trim(),
        organization: organization.trim(),
        description: description.trim(),
        initialStage,
        topN: parsedTopN
      });
      setTargetTitle('');
      setOrganization('');
      setDescription('');
      setCustomModalOpen(false);
      onCreated(created.application);

      onTrackJob(
        created.matchJobId,
        'JD_MATCH',
        `匹配 ${created.application.organization} · ${created.application.targetTitle}`
      );
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : '创建岗位失败。');
    } finally {
      setCreating(false);
    }
  };

  const clearFilters = () => {
    setQueryFilter('');
    setCityFilter('All');
    setSourceFilter('ALL');
  };

  const browse = () => {
    onViewChange({ applicationId: null, detailOpen: false });
  };

  const showDetail = detailOpen && (tracked || selectedJob !== undefined);
  const firstApp = applications[0];

  return (
    <div className="space-y-5">
      <div className={showDetail ? 'hidden space-y-5 md:block' : 'space-y-5'}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 sm:gap-5">
            <h1 className="page-title">{tracked ? '已跟进' : '国内技术岗'}</h1>
            {tracked ? (
              <button onClick={browse} className="flex items-center gap-1 text-sm text-primary">
                <ArrowLeft size={15} /> 推荐岗位
              </button>
            ) : firstApp && (
              <button
                onClick={() => onViewChange({ applicationId: firstApp.id, detailOpen: false })}
                className="flex items-center gap-1.5 text-sm text-default-500 hover:text-primary"
                aria-label={`已跟进 ${applications.length}`}
              >
                <Bookmark size={15} /> <span className="hidden min-[385px]:inline">已跟进</span>{applications.length}
              </button>
            )}
          </div>
          <div className="flex items-center gap-1.5 sm:gap-3">
            {!tracked && !offlineMode && (filtered || recommendations.length > 0) && (
              <Button
                variant="light"
                className="h-9 min-w-0 gap-1.5 px-2 text-default-600"
                isLoading={syncingPool || syncPending}
                startContent={!syncingPool && !syncPending && <RefreshCw size={15} />}
                onPress={() => void handleSyncDomesticPool()}
                aria-label="同步岗位"
              >
                <span className="hidden sm:inline">同步岗位</span>
              </Button>
            )}
            <Button
              color="primary"
              aria-label="添加岗位"
              className="h-9 min-w-0 gap-1.5 px-2.5 min-[350px]:px-3.5 sm:h-10"
              startContent={<Plus size={17} />}
              onPress={() => { setCreateError(null); setCustomModalOpen(true); }}
            >
              <span className="hidden min-[350px]:inline">添加岗位</span>
            </Button>
          </div>
        </div>
        {!tracked && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex max-w-full items-center gap-0.5 overflow-x-auto" role="group" aria-label="意向城市">
              {DOMESTIC_CITY_CHIPS.map((city) => (
                <button
                  key={city.value}
                  className="filter-option"
                  aria-pressed={cityFilter === city.value}
                  onClick={() => setCityFilter(city.value)}
                >
                  {city.label}
                </button>
              ))}
            </div>
            <div className="flex w-full min-w-0 gap-2 sm:w-auto">
              <Input
                aria-label="搜索岗位、公司或技能"
                size="sm"
                variant="bordered"
                isClearable
                className="min-w-0 flex-1 sm:w-60 sm:flex-none"
                classNames={{ inputWrapper: 'h-9 px-3 border-default-200', input: 'text-sm' }}
                placeholder="搜岗位或技能"
                startContent={<Search size={16} className="mr-1 shrink-0 text-default-500" />}
                value={queryFilter}
                onValueChange={setQueryFilter}
              />
              <Select
                aria-label="筛选岗位来源"
                size="sm"
                variant="bordered"
                className="w-[120px] sm:w-40"
                classNames={{ trigger: 'h-9 border-default-200', value: 'text-sm' }}
                startContent={<SlidersHorizontal size={15} className="hidden shrink-0 text-default-500 sm:block" />}
                selectedKeys={[sourceFilter]}
                disallowEmptySelection
                onSelectionChange={(keys) => {
                  if (keys === 'all') return;
                  setSourceFilter(ALL_JOB_SOURCES.find((src) => keys.has(src)) ?? 'ALL');
                }}
              >
                {[
                  { key: 'ALL', label: '全部来源' },
                  ...ALL_JOB_SOURCES.map((source) => ({ key: source, label: JOB_SOURCE_LABELS[source] }))
                ].map((opt) => (
                  <SelectItem key={opt.key}>{opt.label}</SelectItem>
                ))}
              </Select>
            </div>
          </div>
        )}
      </div>

      {actionError && (
        <AlertBanner tone="error" message={actionError} onDismiss={() => setActionError(null)} />
      )}

      {tracked && !application ? (
        <EmptyState title="暂时找不到这条投递记录" action="返回推荐" onAction={browse} />
      ) : !tracked && !selectedJob ? (
        loading || (!filtered && (syncingPool || syncPending)) ? (
          <div className="flex h-64 items-center justify-center"><Spinner aria-label="加载岗位" /></div>
        ) : offlineMode ? (
          <EmptyState title="暂时无法获取推荐岗位" action="重新连接" onAction={onDataChanged} />
        ) : filtered ? (
          <EmptyState title="没有符合筛选条件的岗位" action="清除筛选" onAction={clearFilters} />
        ) : (
          <EmptyState title="还没有推荐岗位" action="同步国内技术岗" onAction={handleSyncDomesticPool} />
        )
      ) : (
        <div className="grid items-start gap-5 md:grid-cols-[minmax(295px,35%)_minmax(0,1fr)]">
          <section
            ref={listRef}
            aria-label={tracked ? '已跟进岗位' : '岗位列表'}
            aria-busy={loading}
            className={`overflow-hidden rounded-large border border-default-200 bg-white md:sticky md:top-[88px] ${showDetail ? 'hidden md:block' : ''}`}
          >
            <div className="flex items-center justify-between border-b border-default-200 px-5 py-3 text-[13px] text-default-500">
              <span>{tracked ? applications.length : recommendations.length} 个岗位</span>
              {loading ? <Spinner size="sm" /> : <span>{tracked ? '投递进度' : '匹配度'}</span>}
            </div>
            <div className="divide-y divide-default-200/80 md:max-h-[calc(100dvh-155px)] md:overflow-y-auto">
              {tracked ? applications.map((app) => (
                <JobRow
                  key={app.id}
                  selected={app.id === applicationId}
                  title={app.targetTitle}
                  summary={app.organization}
                  status={STAGE_PRESENTATION[app.stage].label}
                  onClick={() => onViewChange({ applicationId: app.id, detailOpen: true })}
                />
              )) : recommendations.map((job) => (
                <JobRow
                  key={job.id}
                  selected={job.id === selectedJob?.id}
                  title={job.title}
                  summary={[job.organization, cityName(job.city), job.salaryRange].filter(Boolean).join(' · ')}
                  status={`${job.matchScore}%`}
                  saved={job.alreadyTrackedApplicationId !== null}
                  onClick={() => {
                    setPoolId(job.id);
                    onViewChange({ applicationId: null, detailOpen: true });
                  }}
                />
              ))}
            </div>
          </section>

          <div className={`min-w-0 ${showDetail ? '' : 'hidden md:block'}`}>
            <button onClick={() => onViewChange({ applicationId, detailOpen: false })} className="mb-4 flex items-center gap-2 text-sm text-primary md:hidden">
              <ArrowLeft size={16} /> 返回列表
            </button>
            {application ? (
              <MatchReport
                key={application.id}
                application={application}
                experiences={experiences}
                refreshToken={refreshToken}
                onOpenInPipeline={onOpenInPipeline}
                onTrackJob={onTrackJob}
              />
            ) : selectedJob && (
              <article className="rounded-large border border-default-200 bg-white px-5 sm:px-8">
                <div className="flex items-start justify-between gap-4 py-6 sm:py-8">
                  <div className="min-w-0">
                    <p className="mb-2 text-sm font-medium text-default-600">{selectedJob.organization}</p>
                    <h2 className="text-xl font-semibold tracking-tight sm:text-2xl">{selectedJob.title}</h2>
                    <div className="mt-3 text-sm leading-6 text-default-600">
                      {cityName(selectedJob.city)} · {APPLICATION_TYPE_LABELS[selectedJob.applicationType]}
                      {selectedJob.salaryRange && (
                        <span className="block font-medium text-foreground sm:inline">
                          <span className="hidden sm:inline"> · </span>{selectedJob.salaryRange}
                        </span>
                      )}
                    </div>
                  </div>
                  <Score value={selectedJob.matchScore} />
                </div>
                <SkillSummary match={selectedJob} />
                <div className="py-6">
                  <h3 className="mb-3 font-semibold">岗位描述</h3>
                  <p className="whitespace-pre-wrap text-[15px] leading-[1.9] text-default-700">{selectedJob.description}</p>
                  <div className="mt-5 flex flex-wrap items-center gap-3 text-[13px] text-default-500">
                    {selectedJob.sourceUrl ? (
                      <Link isExternal href={selectedJob.sourceUrl} className="gap-1 text-[13px]">
                        {JOB_SOURCE_LABELS[selectedJob.source]} <ArrowUpRight size={14} />
                      </Link>
                    ) : JOB_SOURCE_LABELS[selectedJob.source]}
                    <span>{formatTimestamp(selectedJob.fetchedAt)} 同步</span>
                  </div>
                </div>
                <div className="sticky bottom-0 flex justify-end border-t border-default-200 bg-white py-4 sm:py-5">
                  {selectedJob.alreadyTrackedApplicationId === null ? (
                    <Button
                      color="primary"
                      className="w-full sm:w-auto"
                      isLoading={trackingPoolId === selectedJob.id}
                      startContent={trackingPoolId !== selectedJob.id && <Bookmark size={16} />}
                      onPress={() => void handleTrackPoolItem(selectedJob)}
                    >
                      加入看板并生成简历
                    </Button>
                  ) : (
                    <Button color="primary" className="w-full sm:w-auto" endContent={<ArrowRight size={16} />}
                      onPress={() => onViewChange({ applicationId: selectedJob.alreadyTrackedApplicationId, detailOpen: true })}>
                      查看定制简历
                    </Button>
                  )}
                </div>
              </article>
            )}
          </div>
        </div>
      )}
      <Drawer
        isOpen={customModalOpen}
        onOpenChange={(isOpen) => {
          if (!isOpen) {
            setCustomModalOpen(false);
          }
        }}
        placement="right"
        size="lg"
      >
        <DrawerContent>
          {(closeModal) => (
            <>
              <DrawerHeader className="flex flex-col gap-1 border-b border-default-200">
                添加岗位
              </DrawerHeader>
              <DrawerBody className="gap-4 py-5">
                <div className="grid gap-3 sm:grid-cols-2">
                  <Select
                    label="投递类型"
                    labelPlacement="outside"
                    variant="bordered"
                    selectedKeys={[applicationType]}
                    onSelectionChange={(keys) => {
                      if (keys === 'all') {
                        return;
                      }
                      const first = Array.from(keys)[0];
                      const next = ALL_APPLICATION_TYPES.find((item) => item === String(first));
                      if (next) {
                        setApplicationType(next);
                      }
                    }}
                  >
                    {ALL_APPLICATION_TYPES.map((type) => (
                      <SelectItem key={type}>{APPLICATION_TYPE_LABELS[type]}</SelectItem>
                    ))}
                  </Select>

                  <Select
                    label="初始状态"
                    labelPlacement="outside"
                    variant="bordered"
                    selectedKeys={[initialStage]}
                    onSelectionChange={(keys) => {
                      if (keys === 'all') {
                        return;
                      }
                      const first = Array.from(keys)[0];
                      const next = ALL_STAGES.find((item) => item === String(first));
                      if (next) {
                        setInitialStage(next);
                      }
                    }}
                  >
                    {ALL_STAGES.map((stage) => (
                      <SelectItem key={stage}>{STAGE_PRESENTATION[stage].label}</SelectItem>
                    ))}
                  </Select>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <Input
                    isRequired
                    label="岗位或项目名称"
                    labelPlacement="outside"
                    variant="bordered"
                    placeholder="Java 后端开发实习生"
                    value={targetTitle}
                    onValueChange={setTargetTitle}
                  />
                  <Input
                    isRequired
                    label="公司或院校"
                    labelPlacement="outside"
                    variant="bordered"
                    placeholder="公司或学校名称"
                    value={organization}
                    onValueChange={setOrganization}
                  />
                </div>

                <Input
                  type="number"
                  label="简历选用经历数（1–10）"
                  labelPlacement="outside"
                  variant="bordered"
                  value={topNText}
                  onValueChange={setTopNText}
                />

                <Textarea
                  isRequired
                  label="岗位描述或招生要求"
                  labelPlacement="outside"
                  variant="bordered"
                  minRows={7}
                  description={`至少 20 字 · ${countCodePoints(description)} / 20,000`}
                  placeholder="粘贴岗位要求或申研条件..."
                  value={description}
                  onValueChange={setDescription}
                />
              </DrawerBody>
              <DrawerFooter className="flex-wrap border-t border-default-200">
                {createError && <AlertBanner tone="error" message={createError} />}
                <Button variant="flat" onPress={closeModal}>
                  取消
                </Button>
                <Button
                  color="primary"
                  isLoading={creating}
                  startContent={!creating ? <Plus className="h-4 w-4" /> : undefined}
                  onPress={() => void handleCreateCustomApplication()}
                >
                  保存并匹配
                </Button>
              </DrawerFooter>
            </>
          )}
        </DrawerContent>
      </Drawer>
    </div>
  );
}

function cityName(city: string) {
  return DOMESTIC_CITY_CHIPS.find((option) => option.value === city)?.label ?? city;
}

interface JobRowProps {
  readonly selected: boolean;
  readonly title: string;
  readonly summary: string;
  readonly status: string;
  readonly saved?: boolean;
  readonly onClick: () => void;
}

function JobRow({ selected, title, summary, status, saved, onClick }: JobRowProps) {
  return (
    <button
      onClick={onClick}
      aria-current={selected}
      className="flex w-full scroll-mt-28 items-start justify-between gap-3 px-5 py-[18px] text-left transition-colors hover:bg-default-50 md:aria-[current=true]:bg-primary-50 md:aria-[current=true]:shadow-[inset_3px_0_0_#14604d]"
    >
      <span className="min-w-0">
        <span className="flex items-center gap-1.5">
          <span className="truncate text-[15px] font-semibold">{title}</span>
          {saved && <Bookmark size={13} aria-label="已跟进" fill="currentColor" className="shrink-0 text-primary" />}
        </span>
        <span className="mt-1.5 block truncate text-[13px] text-default-500">{summary}</span>
      </span>
      <span className="shrink-0 text-sm font-semibold leading-[22px] text-primary">{status}</span>
    </button>
  );
}

function Score({ value }: { readonly value: number }) {
  return (
    <div className="flex shrink-0 flex-col items-center gap-1">
      <CircularProgress
        aria-label="匹配度"
        value={value}
        showValueLabel
        strokeWidth={2.5}
        classNames={{ svg: 'h-16 w-16 sm:h-[76px] sm:w-[76px]', value: 'text-lg font-semibold text-primary', track: 'stroke-primary-100' }}
      />
      <span className="text-xs text-default-500">匹配度</span>
    </div>
  );
}

function SkillSummary({ match }: { readonly match: JobPoolRecommendationResponse | MatchReportResponse }) {
  return (
    <dl className="space-y-3 border-y border-default-200 py-5 text-sm">
      {[
        { label: '已匹配', items: match.matchedSkills, color: 'bg-primary-50 text-primary' },
        { label: '待补充', items: match.missingSkills, color: 'bg-[#fcf3e5] text-[#905720]' }
      ].map(({ label, items, color }) => (
        <div key={label} className="flex items-start gap-4 sm:gap-6">
          <dt className="shrink-0 py-1 text-default-500">{label}</dt>
          <dd className="flex flex-wrap gap-2">
            {items.length === 0 ? <span className="py-1">—</span> : items.map((skill) => (
              <span key={skill} className={`rounded-md px-2.5 py-1 text-[13px] font-medium ${color}`}>
                {skill}
              </span>
            ))}
          </dd>
        </div>
      ))}
    </dl>
  );
}

interface ReportProps extends Pick<JdMatchPageProps, 'experiences' | 'refreshToken' | 'onOpenInPipeline' | 'onTrackJob'> {
  readonly application: ApplicationSummaryResponse;
}

function MatchReport({ application, experiences, refreshToken, onOpenInPipeline, onTrackJob }: ReportProps) {
  const [report, setReport] = useState<MatchReportResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [topN, setTopN] = useState(String(application.topN));
  const [rerunning, setRerunning] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    setNotice(null);
    void getMatchReport(application.id)
      .then((data) => { if (active) setReport(data); })
      .catch((err) => {
        if (!active) return;
        setNotice(err instanceof ApiClientError && err.status === 404
          ? '简历尚未生成，请稍候或重新匹配。'
          : '暂时无法读取匹配报告。');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [application.id, refreshToken]);

  const rematch = async () => {
    setRerunning(true);
    setNotice(null);
    try {
      const accepted = await rerunMatch(application.id, Number(topN));
      onTrackJob(accepted.jobId, accepted.jobType, `${application.organization} · 重新匹配`);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : '重新匹配失败。');
    } finally {
      setRerunning(false);
    }
  };

  const copyMarkdown = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setNotice('无法写入剪贴板，请下载 .md 文件。');
    }
  };

  return (
    <article className="rounded-large border border-default-200 bg-white p-5 sm:p-8">
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-sm text-default-600">
            {application.organization} · {STAGE_PRESENTATION[application.stage].label}
            {report && <AiModeBadge mode={report.aiMode} />}
          </div>
          <h2 className="mt-2 text-xl font-semibold tracking-tight sm:text-2xl">{application.targetTitle}</h2>
          <button className="mt-3 flex items-center gap-1 text-sm text-primary" onClick={() => onOpenInPipeline(application.id)}>
            查看投递进度 <ArrowRight size={14} />
          </button>
        </div>
        {report && <Score value={report.matchScore} />}
      </div>
      <div className="my-5 flex flex-wrap items-center gap-2">
        <Select
          aria-label="精选经历段数"
          className="w-40"
          size="sm"
          variant="bordered"
          disallowEmptySelection
          selectedKeys={[topN]}
          onChange={(event) => setTopN(event.target.value)}
        >
          {Array.from({ length: 10 }, (_, i) => (
            <SelectItem key={String(i + 1)}>{`选用 ${i + 1} 段经历`}</SelectItem>
          ))}
        </Select>
        <Button size="sm" variant="bordered" isLoading={rerunning} onPress={() => void rematch()}>
          重新匹配
        </Button>
      </div>
      {notice && <AlertBanner tone="info" message={notice} />}
      {loading ? <Spinner className="w-full py-8" /> : report && (
        <>
          <SkillSummary match={report} />
          {report.selectedCardIds.length > 0 && (
            <details className="border-b border-default-200 py-4 text-sm">
              <summary className="cursor-pointer text-default-600">入选经历（{report.selectedCardIds.length}）</summary>
              {report.selectedCardIds.map((id) => (
                <p key={id} className="mt-2">{experiences.find((card) => card.id === id)?.title ?? '经历已移除'}</p>
              ))}
            </details>
          )}
          <div className="my-5 flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-semibold">定制简历</h3>
            <div className="flex gap-2">
              <Button size="sm" variant="bordered" startContent={copied ? <Check size={14} /> : <Copy size={14} />}
                onPress={() => void copyMarkdown(report.tailoredResumeMarkdown)}>
                {copied ? '已复制' : '复制'}
              </Button>
              <Button size="sm" color="primary" startContent={<Download size={14} />}
                onPress={() => downloadMarkdownFile(`${application.organization}-${application.targetTitle}.md`, report.tailoredResumeMarkdown)}>
                下载 .md
              </Button>
            </div>
          </div>
          <ResumePreview markdown={report.tailoredResumeMarkdown} />
        </>
      )}
    </article>
  );
}

function ResumePreview({ markdown }: { readonly markdown: string }) {
  return (
    <div className="space-y-1 rounded-medium border border-default-200 p-5 text-sm leading-6 text-default-700 sm:p-7">
      {markdown.split(/\r?\n/).map((line, index) => {
        if (line.startsWith('# ')) {
          return <h4 key={index} className="text-xl font-semibold text-foreground">{line.slice(2)}</h4>;
        }
        if (line.startsWith('## ')) {
          return <h5 key={index} className="border-b border-default-200 pb-1 pt-4 font-semibold text-primary">{line.slice(3)}</h5>;
        }
        if (line.startsWith('### ')) {
          return <h6 key={index} className="pt-2 font-semibold text-foreground">{line.slice(4)}</h6>;
        }
        if (/^[-*] /.test(line)) {
          return <p key={index} className="pl-4 -indent-3">• {line.slice(2)}</p>;
        }
        return line && <p key={index}>{line}</p>;
      })}
    </div>
  );
}
