import { useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { motion } from 'framer-motion';
import {
  Button,
  Card,
  CardBody,
  CardFooter,
  CardHeader,
  Chip,
  Divider,
  Drawer,
  DrawerBody,
  DrawerContent,
  DrawerFooter,
  DrawerHeader,
  Input,
  Link,
  Pagination,
  Progress,
  Select,
  SelectItem,
  Spinner,
  Tab,
  Tabs,
  Tooltip,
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
  MapPin,
  Plus,
  RefreshCw,
  Search,
  Star,
  SlidersHorizontal,
  Upload,
  X
} from 'lucide-react';
import {
  ApiClientError,
  createApplication,
  getMatchReport,
  rerunMatch,
  syncDomesticJobPool,
  trackJobPoolItem
} from '../api/client';
import type {
  ApplicationStage,
  ApplicationSummaryResponse,
  ApplicationType,
  AsyncJobType,
  ExperienceCardResponse,
  MatchReportResponse
} from '../api/types';
import { syncRadar, trackRadarJob, type RadarFilters, type RadarJob } from '../api/radar';
import { useJobFeed, type FeedJob } from '../hooks/useJobFeed';
import { RecruitmentCalendar } from '../components/RecruitmentCalendar';
import { JobAdvisor } from '../components/JobAdvisor';
import { RadarControls } from '../components/RadarControls';
import { EmptyState } from '../components/EmptyState';
import { AiModeBadge } from '../components/AiModeBadge';
import { ExperienceEditor } from '../components/ExperienceEditor';
import { ResumeImportModal } from '../components/ResumeImportModal';
import { reveal } from '../lib/motion';
import { useApplicationData } from '../hooks/useApplicationData';
import type { TrackJob } from '../hooks/useJobPoller';
import { AlertBanner } from '../components/AlertBanner';
import {
  ALL_APPLICATION_TYPES,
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

const sources = [
  { key: 'JOB_RADAR', label: 'Job Radar' },
  { key: 'DIRECT', label: '企业直连' },
  { key: 'V2EX_LIVE', label: 'V2EX' },
  { key: 'RUBYCHINA_LIVE', label: 'Ruby China' },
  { key: 'CURATED_CHINA_CAMPUS', label: '内置示例' },
  { key: 'ALL', label: '其他来源汇总' }
] as const;

export interface JobView {
  readonly applicationId: number | null;
  readonly detailOpen: boolean;
}

interface JdMatchPageProps {
  readonly active: boolean;
  readonly applicationsLoading: boolean;
  readonly applications: readonly ApplicationSummaryResponse[];
  readonly experiences: readonly ExperienceCardResponse[] | null | undefined;
  readonly pendingJob?: AsyncJobType;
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
  active,
  applicationsLoading,
  applications,
  experiences,
  pendingJob,
  refreshToken,
  view,
  onViewChange,
  onCreated,
  syncPending,
  onOpenInPipeline,
  onTrackJob,
  onDataChanged
}: JdMatchPageProps) {
  const {
    recommendations, setRecommendations, radar, loading, offlineMode, applied,
    sourceFilter, catalogMode, changeSource, filters, changeFilters, starred, toggleStar,
    clearFilters, refreshFeed
  } = useJobFeed(refreshToken, active);
  const direct = sourceFilter === 'DIRECT';
  const cityFilter = filters.city?.[0] ?? 'All';
  const queryFilter = filters.query ?? '';
  const listBodyRef = useRef<HTMLDivElement>(null);
  const { applicationId, detailOpen } = view;
  const listRef = useRef<HTMLElement>(null);
  const detailRef = useRef<HTMLDivElement>(null);
  const listScroll = useRef(0);
  const titleFlight = useRef<ViewTransition | null>(null);
  const [poolId, setPoolId] = useState<number | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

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
  const match = useApplicationData(application?.id ?? null, refreshToken, getMatchReport);
  const tracked = applicationId !== null;
  const filtered = cityFilter !== 'All' || queryFilter.trim() !== '' || Boolean(
    filters.category || filters.degree || filters.applicationType || filters.graduateYear ||
    filters.companies || filters.includeStale || (filters.sort && filters.sort !== 'recommended')
  );
  const syncing = syncingPool || (catalogMode ? radar?.syncing : syncPending);
  const syncHint = radar
    ? [
        direct ? '企业直连每 30 分钟检查' : 'Job Radar 每小时检查',
        `上次检查 ${radar.checkedAt ? formatTimestamp(radar.checkedAt) : '暂无'}`,
        `数据版本 ${radar.asOf ? formatTimestamp(radar.asOf) : '暂无'}`
      ].join(' · ')
    : '同步岗位';
  const personalized = selectedJob && isCatalogJob(selectedJob)
    ? selectedJob.personalized
    : Boolean(experiences?.length) || recommendations.some((job) => job.matchScore > 0);

  useLayoutEffect(() => {
    setPoolId(null);
    listScroll.current = 0;
    if (listBodyRef.current) listBodyRef.current.scrollTop = 0;
    if (detailRef.current) detailRef.current.scrollTop = 0;
  }, [applied]);

  useLayoutEffect(() => {
    const detail = detailRef.current;
    if (!detail || !listRef.current) return;
    if (window.matchMedia('(max-width: 767px)').matches) {
      window.scrollTo(0, detailOpen ? 0 : listScroll.current);
      const target = detailOpen
        ? detail.querySelector('h2')
        : listRef.current.querySelector<HTMLElement>('[aria-current="true"]');
      target?.focus({ preventScroll: true });
      return;
    }
    detail.scrollTop = 0;
  }, [view]);

  useLayoutEffect(() => {
    if (!active) titleFlight.current?.skipTransition();
  }, [active]);

  const switchDetail = (next: JobView, jobId?: number) => {
    const mobile = window.matchMedia('(max-width: 767px)').matches;
    if (mobile && next.detailOpen) listScroll.current = window.scrollY;
    const update = () => {
      if (jobId !== undefined) setPoolId(jobId);
      onViewChange(next);
    };

    if (!mobile || !document.startViewTransition || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      update();
      reveal(mobile && !next.detailOpen ? listRef.current : detailRef.current);
      return;
    }

    titleFlight.current?.skipTransition();
    const id = jobId ?? next.applicationId ?? selectedJob?.id;
    const title = listRef.current?.querySelector<HTMLElement>(`[data-job-id="${id}"] .job-title`);
    if (title) title.style.viewTransitionName = 'job-title';
    const flight = document.startViewTransition(() => {
      flushSync(update);
      const content = next.detailOpen ? detailRef.current?.querySelector('article') : listRef.current;
      content?.animate([{ opacity: 0.45 }, { opacity: 0.45, offset: 0.32 }, { opacity: 1 }], {
        duration: 265
      });
    });
    titleFlight.current = flight;
    void flight.finished.then(() => {
      title?.style.removeProperty('view-transition-name');
      if (titleFlight.current === flight) titleFlight.current = null;
    });
  };

  const handleSyncDomesticPool = async () => {
    setSyncingPool(true);
    setActionError(null);
    try {
      if (catalogMode) {
        await syncRadar(direct);
        refreshFeed();
        return;
      }
      const accepted = await syncDomesticJobPool(sourceFilter !== 'CURATED_CHINA_CAMPUS');
      onTrackJob(accepted.jobId, accepted.jobType, '同步国内技术岗');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : '同步岗位失败，请先启动后端服务。');
    } finally {
      setSyncingPool(false);
    }
  };

  const handleTrackPoolItem = async (item: FeedJob) => {
    setTrackingPoolId(item.id);
    setActionError(null);
    try {
      const created = isCatalogJob(item)
        ? await trackRadarJob(item.id)
        : await trackJobPoolItem(item.id, { initialStage: 'SAVED', topN: 3 });
      setRecommendations((jobs) => jobs.map((job) =>
        job.id === item.id && job.source === item.source ? { ...job, alreadyTrackedApplicationId: created.application.id } : job
      ));
      onCreated(created.application);
      onTrackJob(
        created.matchJobId,
        'JD_MATCH',
        `${created.application.organization} · 岗位匹配`,
        { targetId: created.application.id }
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
        `匹配 ${created.application.organization} · ${created.application.targetTitle}`,
        { targetId: created.application.id }
      );
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : '创建岗位失败。');
    } finally {
      setCreating(false);
    }
  };

  const browse = () => {
    listScroll.current = 0;
    onViewChange({ applicationId: null, detailOpen: false });
  };

  const statusLabel = tracked ? '投递进度'
    : radar && applied.sort === 'deadline' ? '截止日期'
    : radar && applied.sort === 'latest' ? '发现日期'
    : personalized ? '匹配度' : '类型';
  const showDetail = detailOpen && (tracked || selectedJob !== undefined);
  const firstApp = applications[0];

  return (
    <div className="space-y-5">
      <div className={showDetail ? 'hidden space-y-5 md:block' : 'space-y-5'}>
        {!tracked && (
          <Card shadow="sm" className="flight">
            <CardBody className="gap-7 p-4 sm:p-8 md:gap-5">
              <div className="flex items-center gap-2">
                <h1 className="page-title">国内技术岗</h1>
                {filtered && (
                  <Button size="sm" className="h-7" variant="light" color="primary"
                    startContent={<X size={14} />} onPress={clearFilters}>
                    清除全部筛选
                  </Button>
                )}
              </div>
              <div className="flex w-full min-w-0 gap-2 md:w-[55%] lg:max-w-[550px]">
                <Input
                  aria-label="搜索岗位、公司或技能"
                  maxLength={200}
                  isClearable
                  className="min-w-0 flex-1"
                  placeholder="搜索岗位"
                  startContent={<Search size={17} className="shrink-0 text-default-500" />}
                  value={queryFilter}
                  onValueChange={(query) => changeFilters({ query })}
                />
                <Select
                  aria-label="筛选岗位来源"
                  className="w-32 lg:w-40"
                  startContent={<SlidersHorizontal size={15} className="hidden shrink-0 text-default-500 lg:block" />}
                  selectedKeys={[sourceFilter]}
                  disallowEmptySelection
                  onSelectionChange={(keys) => {
                    if (keys !== 'all') {
                      const option = sources.find(({ key }) => keys.has(key));
                      if (option) {
                        setActionError(null);
                        changeSource(option.key);
                      }
                    }
                  }}
                >
                  {sources.map((opt) => (
                    <SelectItem key={opt.key}>{opt.label}</SelectItem>
                  ))}
                </Select>
              </div>
            </CardBody>
          </Card>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3">
          {tracked ? (
            <h1 className="page-title">已跟进岗位</h1>
          ) : catalogMode ? (
            <RadarControls page={radar} direct={direct} filters={filters} starred={starred}
              onChange={changeFilters} onClear={clearFilters} />
          ) : (
            <Tabs
              aria-label="意向城市"
              color="primary"
              variant="light"
              radius="full"
              fullWidth
              className="max-w-full md:max-w-[52%] lg:max-w-[435px]"
              classNames={{ tabList: 'gap-0', tab: 'px-0' }}
              selectedKey={cityFilter}
              onSelectionChange={(key) => changeFilters({ city: key === 'All' ? [] : [String(key)] })}
            >
              {DOMESTIC_CITY_CHIPS.map((city) => <Tab key={city.value} title={city.label} />)}
            </Tabs>
          )}
          <div className="ml-auto flex items-center gap-2 max-md:w-full max-md:justify-end">
            {tracked ? (
              <Button color="primary" variant="light" className="mr-auto" startContent={<ArrowLeft size={16} />} onPress={browse}>
                推荐岗位
              </Button>
            ) : firstApp && (
              <Button
                variant="light"
                className="mr-auto min-w-0 px-2"
                startContent={<Bookmark size={16} className="shrink-0" />}
                onPress={() => {
                  listScroll.current = 0;
                  onViewChange({ applicationId: firstApp.id, detailOpen: false });
                }}
              >
                <span className="truncate">已跟进 {applications.length}</span>
              </Button>
            )}
            {!tracked && sourceFilter === 'JOB_RADAR' && <RecruitmentCalendar />}
            {!tracked && !offlineMode && (direct || filtered || recommendations.length > 0 || Boolean(radar?.generation)) && (
              <Tooltip content={syncHint}>
                <Button
                  isIconOnly
                  variant="flat"
                  isLoading={syncing}
                  onPress={() => void handleSyncDomesticPool()}
                  aria-label="同步岗位"
                >
                  <RefreshCw size={16} />
                </Button>
              </Tooltip>
            )}
            <Button color="primary" startContent={<Plus size={17} />}
              onPress={() => { setCreateError(null); setCustomModalOpen(true); }}>
              添加岗位
            </Button>
          </div>
        </div>
      </div>

      {!tracked && !offlineMode && !syncing && radar?.generation && radar.syncError && (
        <AlertBanner tone="warning" message="上次同步失败，已保留之前的岗位。"
          actionLabel="重试" onAction={handleSyncDomesticPool} />
      )}
      {!tracked && offlineMode && selectedJob && (
        <AlertBanner tone="error" message="未能更新岗位，已保留上次结果。" actionLabel="重新连接" onAction={onDataChanged} />
      )}
      {actionError && (
        <AlertBanner tone="error" message={actionError} onDismiss={() => setActionError(null)} />
      )}

      {tracked && applicationsLoading ? (
        <div className="flex h-64 items-center justify-center"><Spinner className="deferred-loading" aria-label="读取投递" /></div>
      ) : tracked && !application ? (
        <EmptyState title="暂时找不到这条投递记录" action="返回推荐" onAction={browse} />
      ) : !tracked && !selectedJob ? (
        offlineMode && direct ? (
          <EmptyState title="企业直连暂不可用" action="查看 Job Radar" onAction={() => changeSource('JOB_RADAR')} />
        ) : offlineMode ? (
          <EmptyState title="暂时无法获取推荐岗位" action="重新连接" onAction={onDataChanged} />
        ) : loading || (syncing && (!filtered || !radar?.generation)) ? (
          <div className="flex h-64 items-center justify-center"><Spinner className="deferred-loading" aria-label="加载岗位" /></div>
        ) : radar?.syncError && !radar.generation ? (
          <EmptyState title="岗位同步失败" action="重试" onAction={handleSyncDomesticPool} />
        ) : filters.companies?.length === 0 ? (
          <EmptyState title="还没有关注企业" action="查看全部企业" onAction={() => changeFilters({ companies: undefined })} />
        ) : filtered ? (
          <EmptyState title="没有符合筛选条件的岗位" action="清除筛选" onAction={clearFilters} />
        ) : direct ? (
          <EmptyState title="暂无企业直连岗位" action="查看 Job Radar" onAction={() => changeSource('JOB_RADAR')} />
        ) : radar?.generation ? (
          <EmptyState
            title="近 48 小时未发现符合条件的岗位"
            action="包含待核实岗位"
            onAction={() => changeFilters({ includeStale: true })}
          />
        ) : (
          <EmptyState title="还没有推荐岗位" action="同步国内技术岗" onAction={handleSyncDomesticPool} />
        )
      ) : (
        <div data-page-body className="grid items-start gap-5 md:grid-cols-[minmax(295px,35%)_minmax(0,1fr)]">
          <section
            ref={listRef}
            aria-label={tracked ? '已跟进岗位' : '岗位列表'}
            aria-busy={loading}
            className={`min-w-0 scroll-mt-20 md:sticky md:top-[88px] ${showDetail ? 'hidden md:block' : ''}`}
          >
            <Card shadow="sm">
              <CardHeader className="justify-between px-5 text-small text-default-500">
                <span>{(tracked ? applications.length : radar?.total ?? recommendations.length).toLocaleString('zh-CN')} 个岗位</span>
                {!tracked && catalogMode && (
                  <JobAdvisor
                    key={refreshToken}
                    jobs={recommendations.filter(isCatalogJob)}
                    onSelect={id => switchDetail({ applicationId: null, detailOpen: true }, id)}
                  />
                )}
                <span className="relative">
                  {loading && !tracked && <Spinner className="deferred-loading absolute -left-7" size="sm" />}
                  {statusLabel}
                </span>
              </CardHeader>
              <Divider />
              <CardBody ref={listBodyRef} className="gap-1 p-2 md:max-h-[calc(100dvh-256px)]">
                {tracked ? applications.map((app, index) => (
                  <JobRow
                    key={`application-${app.id}`}
                    id={app.id}
                    index={index}
                    selected={app.id === applicationId}
                    title={app.targetTitle}
                    summary={app.organization}
                    status={STAGE_PRESENTATION[app.stage].label}
                    onClick={() => switchDetail({ applicationId: app.id, detailOpen: true })}
                  />
                )) : recommendations.map((job, index) => (
                  <JobRow
                    key={`${job.source}-${job.id}`}
                    id={job.id}
                    index={index}
                    selected={job.id === selectedJob?.id}
                    title={job.title}
                    summary={[job.organization, jobCities(job), job.salaryRange].filter(Boolean).join(' · ')}
                    status={jobStatus(job, personalized, applied.sort)}
                    saved={job.alreadyTrackedApplicationId !== null}
                    onClick={() => switchDetail({ applicationId: null, detailOpen: true }, job.id)}
                  />
                ))}
              </CardBody>
              {!tracked && radar && radar.total > radar.size && (
                <CardFooter className="justify-center pt-1">
                  <Pagination
                    aria-label="岗位分页"
                    isCompact
                    showControls
                    size="sm"
                    siblings={0}
                    page={radar.page}
                    total={Math.ceil(radar.total / radar.size)}
                    onChange={(page) => {
                      changeFilters({ page });
                      if (window.matchMedia('(max-width: 767px)').matches) {
                        listRef.current?.scrollIntoView({ block: 'start' });
                      }
                    }}
                  />
                </CardFooter>
              )}
            </Card>
          </section>

          <div ref={detailRef} className={`job-panel min-w-0 md:-m-2 md:max-h-[calc(100dvh-160px)] md:overflow-y-auto md:p-2 ${showDetail ? '' : 'hidden md:block'}`}>
            <button onClick={() => switchDetail({ applicationId, detailOpen: false })} className="mb-4 flex items-center gap-2 text-sm text-primary md:hidden">
              <ArrowLeft size={16} /> 返回列表
            </button>
            {application ? (
              <MatchReport
                key={application.id}
                application={application}
                experiences={experiences}
                pendingJob={pendingJob}
                onDataChanged={onDataChanged}
                report={match?.data}
                error={match?.error}
                onOpenInPipeline={onOpenInPipeline}
                onTrackJob={onTrackJob}
              />
            ) : selectedJob && (
              <Card as="article" shadow="sm">
                <CardBody className="gap-6 p-5 sm:p-7">
                  <div className="flex flex-col items-start gap-4 lg:flex-row lg:justify-between">
                    <div className="min-w-0 lg:flex-1">
                      <h2
                        tabIndex={-1}
                        className="w-fit text-xl font-semibold tracking-tight outline-none sm:text-2xl"
                      >
                        {selectedJob.title}
                      </h2>
                      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-small text-default-500">
                        <span className="inline-flex max-w-full items-center gap-1 font-medium text-foreground">
                          {selectedJob.organization}
                          {isCatalogJob(selectedJob) && (
                            <CompanyStar
                              company={selectedJob.organization}
                              starred={starred.includes(selectedJob.organization)}
                              onToggle={toggleStar}
                            />
                          )}
                        </span>
                        <span className="flex items-center gap-1"><MapPin size={14} className="shrink-0" />{jobCities(selectedJob)}</span>
                        <span>{jobType(selectedJob, false)}</span>
                        {selectedJob.salaryRange && <span className="font-medium text-primary">{selectedJob.salaryRange}</span>}
                      </div>
                    </div>
                    {selectedJob.alreadyTrackedApplicationId === null ? (
                      <Button
                        color="primary"
                        variant="flat"
                        className="min-w-48"
                        isLoading={trackingPoolId === selectedJob.id}
                        startContent={trackingPoolId !== selectedJob.id && <Bookmark size={16} />}
                        onPress={() => void handleTrackPoolItem(selectedJob)}
                      >
                        {experiences?.length ? '加入看板并生成简历' : '加入看板并匹配'}
                      </Button>
                    ) : (
                      <Button color="primary" variant="flat" className="min-w-48" endContent={<ArrowRight size={16} />}
                        onPress={() => onViewChange({ applicationId: selectedJob.alreadyTrackedApplicationId, detailOpen: true })}>
                        查看匹配报告
                      </Button>
                    )}
                  </div>
                  {isCatalogJob(selectedJob) && <RadarMetadata job={selectedJob} />}
                  {personalized ? <SkillSummary match={selectedJob} /> : selectedJob.skills.length > 0 && (
                    <dl><SkillRow label="岗位技能" skills={selectedJob.skills} color="primary" /></dl>
                  )}
                  <Divider />
                  <div>
                    <h3 className="mb-3 font-semibold">岗位描述</h3>
                    <p className="whitespace-pre-wrap text-[15px] leading-[1.9] text-default-600">{selectedJob.description}</p>
                  </div>
                  {!isCatalogJob(selectedJob) && (
                    <div className="flex flex-wrap items-center gap-3 text-small text-default-500">
                      {selectedJob.sourceUrl ? (
                        <Link isExternal href={selectedJob.sourceUrl} size="sm" className="gap-1">
                          {JOB_SOURCE_LABELS[selectedJob.source]} <ArrowUpRight size={14} />
                        </Link>
                      ) : selectedJob.source === 'CURATED_CHINA_CAMPUS' ? '内置示例' : JOB_SOURCE_LABELS[selectedJob.source]}
                      <span>{formatTimestamp(selectedJob.fetchedAt)} 同步</span>
                    </div>
                  )}
                </CardBody>
              </Card>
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
                    placeholder="Java 后端开发实习生"
                    value={targetTitle}
                    onValueChange={setTargetTitle}
                  />
                  <Input
                    isRequired
                    label="公司或院校"
                    labelPlacement="outside"
                    placeholder="公司或学校名称"
                    value={organization}
                    onValueChange={setOrganization}
                  />
                </div>

                <Input
                  type="number"
                  label="最多选用经历数（1–10）"
                  labelPlacement="outside"
                  value={topNText}
                  onValueChange={setTopNText}
                />

                <Textarea
                  isRequired
                  label="岗位描述或招生要求"
                  labelPlacement="outside"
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

const shortType = { JOB: '校招', INTERNSHIP: '实习', GRAD_SCHOOL: '申研' };

function isCatalogJob(job: FeedJob): job is RadarJob {
  return job.source === 'JOB_RADAR' || job.source === 'DIRECT';
}

function jobType(job: FeedJob, short: boolean) {
  if (job.source === 'DIRECT' && job.applicationType === 'JOB') return '全职';
  return (short ? shortType : APPLICATION_TYPE_LABELS)[job.applicationType];
}

function jobStatus(job: FeedJob, personalized: boolean, sort?: RadarFilters['sort']) {
  if (isCatalogJob(job)) {
    if (!job.recent) return '待核实';
    if (sort === 'deadline' && job.deadline) return job.deadline.slice(5, 10);
    if (sort === 'latest') {
      return new Date(job.firstSeenAt).toLocaleDateString('zh-CN', { month: '2-digit', day: '2-digit' });
    }
  }
  return personalized ? `${job.matchScore}%` : jobType(job, true);
}

function jobCities(job: FeedJob) {
  return isCatalogJob(job) && job.cities.length
    ? job.cities.map(cityName).join('、')
    : cityName(job.city);
}

function CompanyStar({ company, starred, onToggle }: {
  company: string;
  starred: boolean;
  onToggle: (company: string) => void;
}) {
  const label = starred ? '取消关注' : '关注企业';
  return (
    <Tooltip content={label}>
      <Button
        isIconOnly
        size="sm"
        variant="light"
        color={starred ? 'warning' : 'default'}
        aria-pressed={starred}
        aria-label={`${label} ${company}`}
        onPress={() => onToggle(company)}
      >
        <Star size={17} fill={starred ? 'currentColor' : 'none'} />
      </Button>
    </Tooltip>
  );
}

function RadarMetadata({ job }: { job: RadarJob }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-small text-default-500">
      {job.source === 'DIRECT' && <Chip size="sm" color="primary" variant="flat">企业直连</Chip>}
      {job.sourceUrl && (
        <Link isExternal href={job.sourceUrl} size="sm" className="gap-1">
          招聘原文 <ArrowUpRight size={14} />
        </Link>
      )}
      {!job.recent && <Chip size="sm" variant="flat" color="warning">待核实</Chip>}
      {job.category && <span>{job.category}</span>}
      {job.degree && <span>{job.degree}</span>}
      {job.graduateYear && <span>{job.graduateYear} 届</span>}
      {job.publishedAt && <span>发布 {job.publishedAt.slice(0, 10)}</span>}
      <span>首次发现 {formatTimestamp(job.firstSeenAt)}</span>
      <span>最近观测 {formatTimestamp(job.lastSeenAt)}</span>
      {job.deadline && <span className="text-foreground">截止 {job.deadline.slice(0, 10)}</span>}
    </div>
  );
}

function cityName(city: string) {
  return DOMESTIC_CITY_CHIPS.find((option) => option.value === city)?.label ?? city;
}

interface JobRowProps {
  readonly id: number;
  readonly index: number;
  readonly selected: boolean;
  readonly title: string;
  readonly summary: string;
  readonly status: string;
  readonly saved?: boolean;
  readonly onClick: () => void;
}

function JobRow({ id, index, selected, title, summary, status, saved, onClick }: JobRowProps) {
  return (
    <motion.div
      className="shrink-0"
      layout="position"
      layoutDependency={index}
      transition={{ duration: 0.22, ease: [0.22, 0.75, 0.16, 1] }}
    >
      <Card
        isPressable
        shadow="none"
        onPress={onClick}
        aria-current={selected}
        data-job-id={id}
        className={`w-full ${selected ? 'md:bg-primary-50' : ''}`}
      >
        <CardBody className="flex-row items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="job-title truncate text-[15px] font-semibold">{title}</span>
              {saved && <Bookmark size={14} aria-label="已跟进" fill="currentColor" className="shrink-0 text-primary" />}
            </div>
            <p className="mt-1 truncate text-small text-default-500">{summary}</p>
          </div>
          <Chip size="sm" variant="flat" color={selected ? 'primary' : 'default'}>{status}</Chip>
        </CardBody>
      </Card>
    </motion.div>
  );
}

function SkillSummary({ match }: { readonly match: FeedJob | MatchReportResponse }) {
  return (
    <div className="space-y-4">
      <Progress label="岗位匹配度" showValueLabel value={match.matchScore} size="sm" color="primary" />
      <dl className="space-y-3 text-sm">
        <SkillRow label="已匹配" skills={match.matchedSkills} color="primary" />
        <SkillRow label="待补充" skills={match.missingSkills} color="warning" />
      </dl>
    </div>
  );
}

interface SkillRowProps {
  readonly label: string;
  readonly skills: readonly string[];
  readonly color: 'primary' | 'warning';
}

function SkillRow({ label, skills, color }: SkillRowProps) {
  return (
    <div className="flex items-start gap-5">
      <dt className="shrink-0 leading-6 text-default-500">{label}</dt>
      <dd className="flex flex-wrap gap-2">
        {skills.length === 0 ? '—' : skills.map((skill) => (
          <Chip key={skill} variant="flat" color={color} size="sm">{skill}</Chip>
        ))}
      </dd>
    </div>
  );
}

interface ReportProps extends Pick<JdMatchPageProps, 'experiences' | 'onOpenInPipeline' | 'onTrackJob' | 'pendingJob' | 'onDataChanged'> {
  readonly application: ApplicationSummaryResponse;
  readonly report?: MatchReportResponse;
  readonly error: unknown;
}

function MatchReport({
  application, experiences, report, error, onOpenInPipeline, onTrackJob, pendingJob, onDataChanged
}: ReportProps) {
  const [editor, setEditor] = useState<'import' | 'manual' | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [topN, setTopN] = useState(String(application.topN));
  const [rerunning, setRerunning] = useState(false);
  const [copied, setCopied] = useState(false);
  const mode = report?.aiMode ?? application.latestMatchAiMode;
  const busy = rerunning || Boolean(pendingJob);
  const loading = !report && !error;
  const hasResume = Boolean(report?.selectedCardIds.length);
  const canGenerate = Boolean(experiences?.length);
  const notFound = error instanceof ApiClientError && error.status === 404;

  const rematch = async () => {
    setRerunning(true);
    setNotice(null);
    try {
      const accepted = await rerunMatch(application.id, Number(topN));
      onTrackJob(accepted.jobId, accepted.jobType, `${application.organization} · 岗位匹配`, { targetId: application.id });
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
    <Card
      as="article"
      shadow="sm"
      aria-busy={loading || busy}
      className={`p-5 sm:p-7 ${loading ? 'min-h-[calc(100dvh-11rem)]' : ''}`}
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="flex min-h-6 items-center gap-2 text-sm text-default-600">
            {application.organization} · {STAGE_PRESENTATION[application.stage].label}
            {mode && <AiModeBadge mode={mode} />}
          </div>
          <h2
            tabIndex={-1}
            className="mt-2 w-fit text-xl font-semibold tracking-tight outline-none sm:text-2xl"
          >
            {application.targetTitle}
          </h2>
          <button className="mt-3 flex items-center gap-1 text-sm text-primary" onClick={() => onOpenInPipeline(application.id)}>
            查看投递进度 <ArrowRight size={14} />
          </button>
        </div>
      </div>
      {notice && <AlertBanner tone="error" message={notice} onDismiss={() => setNotice(null)} />}
      {loading || busy ? (
        <div role="status" className="flex min-h-36 items-center justify-center gap-3 text-small text-default-600">
          <Spinner size="sm" />
          {pendingJob === 'RESUME_PARSE' ? '正在提取经历' :
            busy ? (canGenerate ? '正在生成简历' : '正在匹配岗位') : '正在读取报告'}
        </div>
      ) : error ? (
        <div className="mt-5">
          <AlertBanner
            tone="warning"
            message={notFound ? '尚未获得匹配报告。' : '暂时无法读取匹配报告。'}
            actionLabel={notFound ? '重新匹配' : '重新加载'}
            onAction={notFound ? rematch : onDataChanged}
          />
        </div>
      ) : report && (
        <>
          {canGenerate && (
            <div className="my-5 flex flex-wrap items-center gap-2">
              <Select
                aria-label="精选经历段数"
                className="w-44"
                size="sm"
                disallowEmptySelection
                selectedKeys={[topN]}
                onChange={(event) => setTopN(event.target.value)}
              >
                {Array.from({ length: 10 }, (_, i) => (
                  <SelectItem key={String(i + 1)}>{`最多选用 ${i + 1} 段经历`}</SelectItem>
                ))}
              </Select>
              <Button size="sm" color="primary" variant={hasResume ? 'flat' : 'solid'} onPress={rematch}>
                {hasResume ? '重新生成' : '生成定制简历'}
              </Button>
            </div>
          )}
          {hasResume ? (
            <>
              <SkillSummary match={report} />
              <details className="border-b border-default-200 py-4 text-sm">
                <summary className="cursor-pointer text-default-600">对照经历原文（{report.selectedCardIds.length}）</summary>
                {report.selectedCardIds.map(id => {
                  const source = experiences?.find(card => card.id === id);
                  return source ? (
                    <div key={id} className="mt-3 space-y-1 leading-6">
                      <p className="font-semibold">{source.title}</p>
                      <p className="whitespace-pre-line">{source.summary}</p>
                      {source.highlights.map((highlight, index) => <p key={index}>· {highlight}</p>)}
                    </div>
                  ) : <p key={id} className="mt-2">经历已移除</p>;
                })}
              </details>
              <div className="my-5 flex flex-wrap items-center justify-between gap-3">
                <h3 className="font-semibold">{report.aiMode === 'LLM' ? 'AI 定制简历草稿' : '定制简历'}</h3>
                <div className="flex gap-2">
                  <Button size="sm" variant="flat" startContent={copied ? <Check size={14} /> : <Copy size={14} />}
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
          ) : (
            <div className="mt-5 space-y-6">
              {experiences === null ? (
                <AlertBanner tone="warning" message="暂时无法读取经历库。" actionLabel="重新加载" onAction={onDataChanged} />
              ) : experiences === undefined ? (
                <Spinner size="sm" aria-label="正在读取经历" />
              ) : !canGenerate && (
                <section className="space-y-3 rounded-medium bg-default-50 p-5">
                  <h3 className="font-semibold">添加经历后即可生成简历</h3>
                  <div className="flex flex-wrap gap-2">
                    <Button color="primary" startContent={<Upload size={16} />} onPress={() => setEditor('import')}>
                      导入简历并生成
                    </Button>
                    <Button variant="flat" onPress={() => setEditor('manual')}>手动添加经历</Button>
                  </div>
                </section>
              )}
              {report.missingSkills.length > 0 && (
                <dl><SkillRow label="岗位技能" skills={report.missingSkills} color="primary" /></dl>
              )}
            </div>
          )}
        </>
      )}
      {editor === 'manual' && (
        <ExperienceEditor
          submitLabel="保存并生成"
          onClose={() => setEditor(null)}
          onSaved={() => {
            setEditor(null);
            onDataChanged();
            void rematch();
          }}
        />
      )}
      <ResumeImportModal
        open={editor === 'import'}
        targetTitle={application.targetTitle}
        onClose={() => setEditor(null)}
        onTrackJob={(id, type, label) => onTrackJob(id, type, label, {
          targetId: application.id,
          onComplete: result => {
            if (result.createdCount) void rematch();
            else setNotice('没有提取到经历，请检查简历内容。');
          }
        })}
      />
    </Card>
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
        if (line.startsWith('**Skills:** ')) {
          return <p key={index}><strong>Skills</strong> · {line.slice('**Skills:** '.length)}</p>;
        }
        if (/^\*[^*]+\*$/.test(line)) {
          return <p key={index} className="italic text-default-500">{line.slice(1, -1)}</p>;
        }
        if (/^[-*] /.test(line)) {
          return <p key={index} className="pl-4 -indent-3">• {line.slice(2)}</p>;
        }
        return line && <p key={index}>{line}</p>;
      })}
    </div>
  );
}
