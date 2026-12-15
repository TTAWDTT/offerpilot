import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { motion } from 'framer-motion';
import {
  Button,
  Card,
  CardBody,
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
  Progress,
  Select,
  SelectItem,
  Skeleton,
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
import { reveal } from '../lib/motion';
import { useApplicationData } from '../hooks/useApplicationData';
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
  readonly active: boolean;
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
  active,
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
  const detailRef = useRef<HTMLDivElement>(null);
  const listScroll = useRef(0);
  const titleFlight = useRef<ViewTransition | null>(null);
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
  const match = useApplicationData(application?.id ?? null, refreshToken, getMatchReport);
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
    listScroll.current = 0;
    onViewChange({ applicationId: null, detailOpen: false });
  };

  const showDetail = detailOpen && (tracked || selectedJob !== undefined);
  const firstApp = applications[0];

  return (
    <div className="space-y-5">
      <div className={showDetail ? 'hidden space-y-5 md:block' : 'space-y-5'}>
        {!tracked && (
          <Card shadow="sm" className="flight">
            <CardBody className="gap-7 p-4 sm:p-8 md:gap-5">
              <h1 className="page-title">国内技术岗</h1>
              <div className="flex w-full min-w-0 gap-2 md:w-[55%] lg:max-w-[550px]">
                <Input
                  aria-label="搜索岗位、公司或技能"
                  isClearable
                  className="min-w-0 flex-1"
                  placeholder="搜索岗位"
                  startContent={<Search size={17} className="shrink-0 text-default-500" />}
                  value={queryFilter}
                  onValueChange={setQueryFilter}
                />
                <Select
                  aria-label="筛选岗位来源"
                  className="w-28 lg:w-40"
                  startContent={<SlidersHorizontal size={15} className="hidden shrink-0 text-default-500 lg:block" />}
                  selectedKeys={[sourceFilter]}
                  disallowEmptySelection
                  onSelectionChange={(keys) => {
                    if (keys !== 'all') setSourceFilter(ALL_JOB_SOURCES.find((src) => keys.has(src)) ?? 'ALL');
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
            </CardBody>
          </Card>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3">
          {tracked ? (
            <h1 className="page-title">已跟进岗位</h1>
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
              onSelectionChange={(key) => setCityFilter(String(key))}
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
                className="mr-auto"
                startContent={<Bookmark size={16} />}
                onPress={() => {
                  listScroll.current = 0;
                  onViewChange({ applicationId: firstApp.id, detailOpen: false });
                }}
              >
                已跟进 {applications.length}
              </Button>
            )}
            {!tracked && !offlineMode && (filtered || recommendations.length > 0) && (
              <Tooltip content="同步岗位">
                <Button
                  isIconOnly
                  variant="flat"
                  isLoading={syncingPool || syncPending}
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
        <div data-page-body className="grid items-start gap-5 md:grid-cols-[minmax(295px,35%)_minmax(0,1fr)]">
          <section
            ref={listRef}
            aria-label={tracked ? '已跟进岗位' : '岗位列表'}
            aria-busy={loading}
            className={`min-w-0 md:sticky md:top-[88px] ${showDetail ? 'hidden md:block' : ''}`}
          >
            <Card shadow="sm">
              <CardHeader className="justify-between px-5 text-small text-default-500">
                <span>{tracked ? applications.length : recommendations.length} 个岗位</span>
                <span className="relative">
                  {loading && !tracked && <Spinner className="deferred-loading absolute -left-7" size="sm" />}
                  {tracked ? '投递进度' : '匹配度'}
                </span>
              </CardHeader>
              <Divider />
              <CardBody className="gap-1 p-2 md:max-h-[calc(100dvh-221px)]">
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
                    key={`pool-${job.id}`}
                    id={job.id}
                    index={index}
                    selected={job.id === selectedJob?.id}
                    title={job.title}
                    summary={[job.organization, cityName(job.city), job.salaryRange].filter(Boolean).join(' · ')}
                    status={`${job.matchScore}%`}
                    saved={job.alreadyTrackedApplicationId !== null}
                    onClick={() => switchDetail({ applicationId: null, detailOpen: true }, job.id)}
                  />
                ))}
              </CardBody>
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
                        <span className="font-medium text-foreground">{selectedJob.organization}</span>
                        <span className="flex items-center gap-1"><MapPin size={14} />{cityName(selectedJob.city)}</span>
                        <span>{APPLICATION_TYPE_LABELS[selectedJob.applicationType]}</span>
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
                        加入看板并生成简历
                      </Button>
                    ) : (
                      <Button color="primary" variant="flat" className="min-w-48" endContent={<ArrowRight size={16} />}
                        onPress={() => onViewChange({ applicationId: selectedJob.alreadyTrackedApplicationId, detailOpen: true })}>
                        查看定制简历
                      </Button>
                    )}
                  </div>
                  <SkillSummary match={selectedJob} />
                  <Divider />
                  <div>
                    <h3 className="mb-3 font-semibold">岗位描述</h3>
                    <p className="whitespace-pre-wrap text-[15px] leading-[1.9] text-default-600">{selectedJob.description}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-small text-default-500">
                    {selectedJob.sourceUrl ? (
                      <Link isExternal href={selectedJob.sourceUrl} size="sm" className="gap-1">
                        {JOB_SOURCE_LABELS[selectedJob.source]} <ArrowUpRight size={14} />
                      </Link>
                    ) : JOB_SOURCE_LABELS[selectedJob.source]}
                    <span>{formatTimestamp(selectedJob.fetchedAt)} 同步</span>
                  </div>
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
                  label="简历选用经历数（1–10）"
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

function SkillSummary({ match }: { readonly match: JobPoolRecommendationResponse | MatchReportResponse }) {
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

interface ReportProps extends Pick<JdMatchPageProps, 'experiences' | 'onOpenInPipeline' | 'onTrackJob'> {
  readonly application: ApplicationSummaryResponse;
  readonly report?: MatchReportResponse;
  readonly error: unknown;
}

function MatchReport({ application, experiences, report, error, onOpenInPipeline, onTrackJob }: ReportProps) {
  const loading = !report && !error;
  const [notice, setNotice] = useState<string | null>(null);
  const [topN, setTopN] = useState(String(application.topN));
  const [rerunning, setRerunning] = useState(false);
  const [copied, setCopied] = useState(false);
  const mode = report?.aiMode ?? application.latestMatchAiMode;
  const reportError = error instanceof ApiClientError && error.status === 404
    ? '简历尚未生成，请稍候或重新匹配。'
    : '暂时无法读取匹配报告。';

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
    <Card
      as="article"
      shadow="sm"
      aria-busy={loading}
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
      <div className="my-5 flex flex-wrap items-center gap-2">
        <Select
          aria-label="精选经历段数"
          className="w-40"
          size="sm"
          disallowEmptySelection
          selectedKeys={[topN]}
          onChange={(event) => setTopN(event.target.value)}
        >
          {Array.from({ length: 10 }, (_, i) => (
            <SelectItem key={String(i + 1)}>{`选用 ${i + 1} 段经历`}</SelectItem>
          ))}
        </Select>
        <Button size="sm" variant="flat" isLoading={rerunning} onPress={() => void rematch()}>
          重新匹配
        </Button>
      </div>
      {(notice || !!error) && <AlertBanner tone="info" message={notice ?? reportError} />}
      {loading ? (
        <div className="space-y-4">
          {application.latestMatchScore !== null && (
            <Progress label="岗位匹配度" showValueLabel value={application.latestMatchScore} size="sm" color="primary" />
          )}
          <Skeleton disableAnimation className="h-6 w-3/4 rounded-medium" />
          <Skeleton disableAnimation className="h-6 w-1/2 rounded-medium" />
        </div>
      ) : report && (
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
      )}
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
        if (/^[-*] /.test(line)) {
          return <p key={index} className="pl-4 -indent-3">• {line.slice(2)}</p>;
        }
        return line && <p key={index}>{line}</p>;
      })}
    </div>
  );
}
