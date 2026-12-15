import { useCallback, useEffect, useState } from 'react';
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
  Progress,
  Select,
  SelectItem,
  Spinner,
  Textarea
} from '@heroui/react';
import {
  ArrowRight,
  Briefcase,
  Check,
  Copy,
  Download,
  Plus,
  RefreshCw,
  Search,
  Sparkles
} from 'lucide-react';
import {
  ApiClientError,
  createApplication,
  getMatchReport,
  listApplications,
  listExperiences,
  listJobRecommendations,
  rerunMatch,
  syncDomesticJobPool,
  trackJobPoolItem
} from '../api/client';
import type {
  ApplicationStage,
  ApplicationSummaryResponse,
  ApplicationType,
  AsyncJobResponse,
  AsyncJobType,
  ExperienceCardResponse,
  JobPoolRecommendationResponse,
  JobPoolSource,
  MatchReportResponse
} from '../api/types';
import { AiModeBadge } from '../components/AiModeBadge';
import { AlertBanner } from '../components/AlertBanner';
import {
  ALL_APPLICATION_TYPES,
  ALL_JOB_SOURCES,
  ALL_STAGES,
  APPLICATION_TYPE_LABELS,
  DOMESTIC_CITY_CHIPS,
  JOB_SOURCE_LABELS,
  STAGE_PRESENTATION,
  downloadMarkdownFile,
  formatTimestamp,
  validateApplicationInput
} from '../lib/validation';

interface JdMatchPageProps {
  readonly refreshToken: number;
  readonly selectedApplicationId: number | null;
  readonly onSelectApplication: (id: number | null) => void;
  readonly onOpenInPipeline: (id: number) => void;
  readonly onTrackJob: (
    jobId: string,
    jobType: AsyncJobType,
    label: string,
    onTerminal?: (result: AsyncJobResponse) => void
  ) => void;
  readonly onDataChanged: () => void;
}

type StudioFocus =
  | { readonly kind: 'none' }
  | { readonly kind: 'pool'; readonly poolId: number }
  | { readonly kind: 'application'; readonly applicationId: number };

export function JdMatchPage({
  refreshToken,
  selectedApplicationId,
  onSelectApplication,
  onOpenInPipeline,
  onTrackJob,
  onDataChanged
}: JdMatchPageProps) {
  const [recommendations, setRecommendations] = useState<readonly JobPoolRecommendationResponse[]>([]);
  const [applications, setApplications] = useState<readonly ApplicationSummaryResponse[]>([]);
  const [experiences, setExperiences] = useState<readonly ExperienceCardResponse[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [offlineMode, setOfflineMode] = useState<boolean>(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const [cityFilter, setCityFilter] = useState<string>('All');
  const [sourceFilter, setSourceFilter] = useState<JobPoolSource | 'ALL'>('ALL');
  const [queryFilter, setQueryFilter] = useState<string>('');
  const [syncingPool, setSyncingPool] = useState<boolean>(false);
  const [trackingPoolId, setTrackingPoolId] = useState<number | null>(null);

  const [studioFocus, setStudioFocus] = useState<StudioFocus>(
    selectedApplicationId !== null
      ? { kind: 'application', applicationId: selectedApplicationId }
      : { kind: 'none' }
  );

  const [matchReport, setMatchReport] = useState<MatchReportResponse | null>(null);
  const [loadingReport, setLoadingReport] = useState<boolean>(false);
  const [reportNotice, setReportNotice] = useState<string | null>(null);
  const [rerunTopN, setRerunTopN] = useState<string>('3');
  const [rerunning, setRerunning] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);

  const [customModalOpen, setCustomModalOpen] = useState<boolean>(false);
  const [applicationType, setApplicationType] = useState<ApplicationType>('INTERNSHIP');
  const [targetTitle, setTargetTitle] = useState<string>('');
  const [organization, setOrganization] = useState<string>('');
  const [description, setDescription] = useState<string>('');
  const [initialStage, setInitialStage] = useState<ApplicationStage>('SAVED');
  const [topNText, setTopNText] = useState<string>('3');
  const [creating, setCreating] = useState<boolean>(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const loadWorkspaceData = useCallback(async () => {
    setLoading(true);
    setActionError(null);

    const [recsRes, appsRes, expRes] = await Promise.allSettled([
      listJobRecommendations({
        city: cityFilter,
        source: sourceFilter,
        query: queryFilter
      }),
      listApplications(),
      listExperiences()
    ]);

    const nextRecs = recsRes.status === 'fulfilled' ? recsRes.value : [];
    const nextApps = appsRes.status === 'fulfilled' ? appsRes.value : [];
    const nextCards = expRes.status === 'fulfilled' ? expRes.value : [];

    setRecommendations(nextRecs);
    setApplications(nextApps);
    setExperiences(nextCards);
    setOfflineMode(recsRes.status === 'rejected' && appsRes.status === 'rejected');

    setStudioFocus((prev) => {
      if (prev.kind === 'application' && nextApps.some((a) => a.id === prev.applicationId)) {
        return prev;
      }
      if (prev.kind === 'pool' && nextRecs.some((r) => r.id === prev.poolId)) {
        return prev;
      }
      if (selectedApplicationId !== null && nextApps.some((a) => a.id === selectedApplicationId)) {
        return { kind: 'application', applicationId: selectedApplicationId };
      }
      if (nextRecs[0]) {
        if (nextRecs[0].alreadyTrackedApplicationId !== null) {
          return { kind: 'application', applicationId: nextRecs[0].alreadyTrackedApplicationId };
        }
        return { kind: 'pool', poolId: nextRecs[0].id };
      }
      if (nextApps[0]) {
        return { kind: 'application', applicationId: nextApps[0].id };
      }
      return { kind: 'none' };
    });

    setLoading(false);
  }, [cityFilter, queryFilter, selectedApplicationId, sourceFilter]);

  useEffect(() => {
    void loadWorkspaceData();
  }, [loadWorkspaceData, refreshToken]);

  useEffect(() => {
    if (selectedApplicationId !== null) {
      setStudioFocus({ kind: 'application', applicationId: selectedApplicationId });
    }
  }, [selectedApplicationId]);

  const activeApplicationId =
    studioFocus.kind === 'application' ? studioFocus.applicationId : null;

  const loadReport = useCallback(async (appId: number) => {
    setLoadingReport(true);
    setReportNotice(null);
    try {
      const report = await getMatchReport(appId);
      setMatchReport(report);
    } catch (err) {
      setMatchReport(null);
      if (err instanceof ApiClientError && err.status === 404) {
        setReportNotice('定制简历正在后台生成中，请稍候或点击重新匹配。');
      } else {
        setReportNotice(err instanceof Error ? err.message : '读取匹配报告失败。');
      }
    } finally {
      setLoadingReport(false);
    }
  }, []);

  useEffect(() => {
    if (activeApplicationId === null) {
      setMatchReport(null);
      setReportNotice(null);
      return;
    }
    const chosen = applications.find((item) => item.id === activeApplicationId);
    if (chosen) {
      setRerunTopN(String(chosen.topN));
    }
    void loadReport(activeApplicationId);
  }, [activeApplicationId, applications, loadReport]);

  const handleSyncDomesticPool = async () => {
    setSyncingPool(true);
    setActionError(null);
    try {
      const accepted = await syncDomesticJobPool(true);
      onTrackJob(
        accepted.jobId,
        accepted.jobType,
        '正在同步 V2EX、RubyChina 与国内校招岗位',
        (result) => {
          if (result.status === 'COMPLETED') {
            void loadWorkspaceData();
            onDataChanged();
          }
        }
      );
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
      onSelectApplication(created.application.id);
      setStudioFocus({ kind: 'application', applicationId: created.application.id });
      await loadWorkspaceData();
      onDataChanged();
      onTrackJob(
        created.matchJobId,
        'JD_MATCH',
        `正在为 ${created.application.organization} 生成定制简历`,
        (result) => {
          if (result.status === 'COMPLETED') {
            void loadWorkspaceData();
            void loadReport(created.application.id);
            onDataChanged();
          }
        }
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
      onSelectApplication(created.application.id);
      setStudioFocus({ kind: 'application', applicationId: created.application.id });
      await loadWorkspaceData();
      onDataChanged();

      onTrackJob(
        created.matchJobId,
        'JD_MATCH',
        `正在匹配 ${created.application.organization} · ${created.application.targetTitle}`,
        (result) => {
          if (result.status === 'COMPLETED') {
            void loadWorkspaceData();
            void loadReport(created.application.id);
            onDataChanged();
          }
        }
      );
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : '创建岗位失败。');
    } finally {
      setCreating(false);
    }
  };

  const handleRerunMatch = async () => {
    if (activeApplicationId === null) {
      return;
    }
    const parsedTopN = Math.min(10, Math.max(1, Number(rerunTopN) || 3));
    setRerunning(true);
    setReportNotice(null);
    try {
      const accepted = await rerunMatch(activeApplicationId, parsedTopN);
      const targetId = activeApplicationId;
      onTrackJob(accepted.jobId, accepted.jobType, `重新匹配 Top ${parsedTopN} 段经历`, (result) => {
        if (result.status === 'COMPLETED') {
          void loadWorkspaceData();
          void loadReport(targetId);
          onDataChanged();
        }
      });
    } catch (err) {
      setReportNotice(err instanceof Error ? err.message : '重新匹配失败。');
    } finally {
      setRerunning(false);
    }
  };

  const handleCopyMarkdown = async () => {
    if (!matchReport) {
      return;
    }
    try {
      await navigator.clipboard.writeText(matchReport.tailoredResumeMarkdown);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setReportNotice('无法写入剪贴板，请直接下载 .md 文件。');
    }
  };

  const selectedPoolItem =
    studioFocus.kind === 'pool'
      ? recommendations.find((item) => item.id === studioFocus.poolId) ?? null
      : null;
  const selectedApplication =
    activeApplicationId !== null
      ? applications.find((item) => item.id === activeApplicationId) ?? null
      : null;
  const experienceById = new Map(experiences.map((card) => [card.id, card]));

  return (
    <div className="space-y-6">
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-foreground">国内技术岗推荐</h2>
          </div>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="flat"
              isLoading={syncingPool}
              startContent={!syncingPool ? <RefreshCw className="h-3.5 w-3.5" /> : undefined}
              onPress={() => void handleSyncDomesticPool()}
            >
              同步岗位
            </Button>
            <Button
              size="sm"
              color="primary"
              startContent={<Plus className="h-3.5 w-3.5" />}
              onPress={() => {
                setCreateError(null);
                setCustomModalOpen(true);
              }}
            >
              贴入 JD
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {DOMESTIC_CITY_CHIPS.map((city) => {
              const active = cityFilter === city.value;
              return (
                <Button
                  key={city.value}
                  size="sm"
                  radius="full"
                  color={active ? 'primary' : 'default'}
                  variant={active ? 'solid' : 'flat'}
                  className="h-7 min-w-0 px-3 text-xs"
                  onPress={() => setCityFilter(city.value)}
                >
                  {city.label}
                </Button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Select
              aria-label="筛选岗位来源"
              size="sm"
              variant="bordered"
              className="w-36"
              selectedKeys={[sourceFilter]}
              onSelectionChange={(keys) => {
                if (keys === 'all') {
                  return;
                }
                const first = Array.from(keys)[0];
                const raw = first !== undefined ? String(first) : 'ALL';
                if (raw === 'ALL') {
                  setSourceFilter('ALL');
                  return;
                }
                const matched = ALL_JOB_SOURCES.find((src) => src === raw);
                if (matched) {
                  setSourceFilter(matched);
                }
              }}
            >
              {[
                { key: 'ALL', label: '全部来源' },
                ...ALL_JOB_SOURCES.map((source) => ({
                  key: source,
                  label: JOB_SOURCE_LABELS[source]
                }))
              ].map((opt) => (
                <SelectItem key={opt.key}>{opt.label}</SelectItem>
              ))}
            </Select>

            <Input
              size="sm"
              variant="bordered"
              isClearable
              className="w-48"
              placeholder="搜公司或技能"
              startContent={<Search className="h-3.5 w-3.5 text-default-400" />}
              value={queryFilter}
              onValueChange={setQueryFilter}
            />
          </div>
        </div>

        {actionError && (
          <AlertBanner tone="error" message={actionError} onDismiss={() => setActionError(null)} />
        )}

        {loading ? (
          <Card shadow="sm" className="border border-default-200/80">
            <CardBody className="flex flex-row items-center justify-center gap-3 py-12">
              <Spinner size="sm" />
              <span className="text-small text-default-500">正在加载推荐岗位...</span>
            </CardBody>
          </Card>
        ) : recommendations.length === 0 ? (
          <Card shadow="sm" className="border border-default-200/80">
            <CardBody className="items-center gap-2 py-12 text-center">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-default-100 text-default-500">
                <Briefcase className="h-5 w-5" />
              </div>
              <p className="text-medium font-semibold text-foreground">
                {offlineMode ? '后端服务尚未连接' : '暂无符合条件的岗位'}
              </p>
              <p className="max-w-xl text-small text-default-500">
                {offlineMode
                  ? '启动 8080 端口后端后，即可自动同步国内技术岗并生成技能匹配分析。'
                  : '点击右上角「同步岗位」拉取 V2EX、RubyChina 与国内校招岗位，或直接「贴入 JD」。'}
              </p>
              {offlineMode && (
                <Button
                  size="sm"
                  color="primary"
                  variant="flat"
                  className="mt-2"
                  onPress={() => void loadWorkspaceData()}
                >
                  重新连接
                </Button>
              )}
            </CardBody>
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {recommendations.map((item) => {
              const isSelected =
                (studioFocus.kind === 'pool' && studioFocus.poolId === item.id) ||
                (studioFocus.kind === 'application' &&
                  item.alreadyTrackedApplicationId === studioFocus.applicationId);
              return (
                <Card
                  key={item.id}
                  isPressable
                  shadow="sm"
                  onPress={() => {
                    if (item.alreadyTrackedApplicationId !== null) {
                      onSelectApplication(item.alreadyTrackedApplicationId);
                      setStudioFocus({
                        kind: 'application',
                        applicationId: item.alreadyTrackedApplicationId
                      });
                    } else {
                      setStudioFocus({ kind: 'pool', poolId: item.id });
                    }
                  }}
                  className={`border text-left transition ${
                    isSelected
                      ? 'border-primary ring-2 ring-primary/20'
                      : 'border-default-200/80 hover:border-primary/50'
                  }`}
                >
                  <CardHeader className="flex items-start justify-between gap-3 pb-1">
                    <div className="min-w-0">
                      <h3 className="truncate text-medium font-semibold text-foreground">
                        {item.title}
                      </h3>
                      <p className="truncate text-tiny text-default-500">
                        {[item.organization, item.city, item.salaryRange].filter(Boolean).join(' · ')}
                      </p>
                    </div>
                    <Chip
                      size="sm"
                      variant="flat"
                      color={item.matchScore >= 80 ? 'success' : 'warning'}
                      className="shrink-0 font-semibold"
                    >
                      {item.matchScore}% 匹配
                    </Chip>
                  </CardHeader>

                  <CardBody className="py-2">
                    <div className="flex flex-wrap gap-1.5">
                      {item.cityMatched && (
                        <Chip size="sm" variant="flat" color="primary">
                          同城
                        </Chip>
                      )}
                      {item.matchedSkills.slice(0, 3).map((skill) => (
                        <Chip key={skill} size="sm" variant="flat" color="success">
                          {skill}
                        </Chip>
                      ))}
                      {item.missingSkills.slice(0, 2).map((skill) => (
                        <Chip key={skill} size="sm" variant="flat" color="danger">
                          缺 {skill}
                        </Chip>
                      ))}
                    </div>
                  </CardBody>

                  <Divider />

                  <CardFooter className="flex items-center justify-between gap-2 py-2.5 text-tiny">
                    <div className="flex items-center gap-2 text-default-500">
                      <span>{JOB_SOURCE_LABELS[item.source]}</span>
                      {item.sourceUrl && (
                        <Link
                          isExternal
                          showAnchorIcon
                          href={item.sourceUrl}
                          size="sm"
                          className="text-tiny"
                        >
                          原帖
                        </Link>
                      )}
                    </div>

                    {item.alreadyTrackedApplicationId !== null ? (
                      <span className="inline-flex items-center gap-1 font-medium text-primary">
                        <span>查看定制简历</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </span>
                    ) : (
                      <Button
                        size="sm"
                        variant="light"
                        color="primary"
                        isLoading={trackingPoolId === item.id}
                        className="h-7 px-2 text-tiny font-medium"
                        onPress={() => void handleTrackPoolItem(item)}
                      >
                        + 加入看板
                      </Button>
                    )}
                  </CardFooter>
                </Card>
              );
            })}
          </div>
        )}
      </section>

      {applications.length > 0 && (
        <section className="space-y-2">
          <p className="text-small font-medium text-default-600">
            已跟进岗位（{applications.length}）
          </p>
          <div className="flex flex-wrap gap-2">
            {applications.map((app) => {
              const active =
                studioFocus.kind === 'application' && studioFocus.applicationId === app.id;
              return (
                <Button
                  key={app.id}
                  size="sm"
                  variant={active ? 'solid' : 'bordered'}
                  color={active ? 'primary' : 'default'}
                  onPress={() => {
                    onSelectApplication(app.id);
                    setStudioFocus({ kind: 'application', applicationId: app.id });
                  }}
                >
                  <span>{app.organization}</span>
                  <span className="opacity-60">·</span>
                  <span className="max-w-[160px] truncate">{app.targetTitle}</span>
                  <span className="font-mono text-tiny opacity-80">
                    {app.latestMatchScore === null ? '--' : `${app.latestMatchScore}%`}
                  </span>
                </Button>
              );
            })}
          </div>
        </section>
      )}

      {selectedPoolItem && (
        <Card shadow="sm" className="border border-default-200/80">
          <CardBody className="grid gap-6 p-5 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-5">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-medium font-semibold text-foreground">岗位匹配诊断</h3>
                <Chip size="sm" variant="flat" color="primary">
                  {JOB_SOURCE_LABELS[selectedPoolItem.source]}
                </Chip>
              </div>

              <div>
                <p className="text-medium font-semibold text-foreground">{selectedPoolItem.title}</p>
                <p className="text-small text-default-500">
                  {[selectedPoolItem.organization, selectedPoolItem.city, selectedPoolItem.salaryRange]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>

              <Progress
                label="当前档案匹配度"
                showValueLabel
                value={selectedPoolItem.matchScore}
                color={selectedPoolItem.matchScore >= 80 ? 'success' : 'warning'}
              />

              <div className="flex flex-wrap gap-2">
                <Button
                  color="primary"
                  isLoading={trackingPoolId === selectedPoolItem.id}
                  startContent={
                    trackingPoolId !== selectedPoolItem.id ? (
                      <Sparkles className="h-4 w-4" />
                    ) : undefined
                  }
                  onPress={() => void handleTrackPoolItem(selectedPoolItem)}
                >
                  加入看板并生成定制简历
                </Button>
                {selectedPoolItem.sourceUrl && (
                  <Button
                    as={Link}
                    isExternal
                    showAnchorIcon
                    href={selectedPoolItem.sourceUrl}
                    variant="bordered"
                  >
                    查看原帖
                  </Button>
                )}
              </div>
            </div>

            <div className="space-y-4 lg:col-span-7">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl bg-success-50/70 p-3.5">
                  <p className="text-tiny font-semibold text-success-700">
                    已命中技能（{selectedPoolItem.matchedSkills.length}）
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {selectedPoolItem.matchedSkills.length === 0 ? (
                      <span className="text-tiny text-default-500">暂未命中，可先补充个人技能。</span>
                    ) : (
                      selectedPoolItem.matchedSkills.map((skill) => (
                        <Chip key={skill} size="sm" variant="flat" color="success">
                          {skill}
                        </Chip>
                      ))
                    )}
                  </div>
                </div>

                <div className="rounded-xl bg-danger-50/70 p-3.5">
                  <p className="text-tiny font-semibold text-danger-700">
                    缺失技能（{selectedPoolItem.missingSkills.length}）
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {selectedPoolItem.missingSkills.length === 0 ? (
                      <span className="text-tiny text-success-700">岗位核心技能已全部覆盖。</span>
                    ) : (
                      selectedPoolItem.missingSkills.map((skill) => (
                        <Chip key={skill} size="sm" variant="flat" color="danger">
                          {skill}
                        </Chip>
                      ))
                    )}
                  </div>
                </div>
              </div>

              <div className="rounded-xl bg-default-100/70 p-4">
                <p className="text-tiny font-semibold text-default-500">岗位描述</p>
                <p className="mt-1.5 whitespace-pre-wrap text-small leading-relaxed text-default-700">
                  {selectedPoolItem.description}
                </p>
              </div>
            </div>
          </CardBody>
        </Card>
      )}

      {selectedApplication && (
        <Card shadow="sm" className="border border-default-200/80">
          <CardHeader className="flex flex-wrap items-start justify-between gap-4 px-5 pt-5">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-lg font-semibold text-foreground">
                  {selectedApplication.targetTitle}
                </h3>
                <Chip
                  size="sm"
                  variant="flat"
                  color={STAGE_PRESENTATION[selectedApplication.stage].chipColor}
                >
                  {STAGE_PRESENTATION[selectedApplication.stage].label}
                </Chip>
                {matchReport && <AiModeBadge mode={matchReport.aiMode} />}
              </div>
              <p className="mt-1 text-small text-default-500">
                {selectedApplication.organization} ·{' '}
                {APPLICATION_TYPE_LABELS[selectedApplication.applicationType]}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Input
                type="number"
                size="sm"
                variant="bordered"
                aria-label="精选经历段数"
                className="w-24"
                startContent={<span className="text-tiny text-default-400">Top</span>}
                value={rerunTopN}
                onValueChange={setRerunTopN}
              />
              <Button
                size="sm"
                variant="flat"
                isLoading={rerunning}
                startContent={!rerunning ? <RefreshCw className="h-3.5 w-3.5" /> : undefined}
                onPress={() => void handleRerunMatch()}
              >
                重新匹配
              </Button>
              <Button
                size="sm"
                color="primary"
                startContent={<Sparkles className="h-3.5 w-3.5" />}
                onPress={() => onOpenInPipeline(selectedApplication.id)}
              >
                去看板推进
              </Button>
            </div>
          </CardHeader>

          <Divider />

          <CardBody className="space-y-4 p-5">
            {reportNotice && <AlertBanner tone="info" message={reportNotice} />}

            {loadingReport ? (
              <div className="flex items-center justify-center gap-2 py-8">
                <Spinner size="sm" />
                <span className="text-small text-default-500">正在加载定制简历...</span>
              </div>
            ) : matchReport ? (
              <div className="grid gap-6 lg:grid-cols-12">
                <div className="space-y-4 lg:col-span-5">
                  <div className="rounded-2xl bg-default-100/80 p-4">
                    <div className="flex items-baseline justify-between">
                      <span className="text-small text-default-600">综合匹配度</span>
                      <span className="text-tiny text-default-400">
                        {formatTimestamp(matchReport.generatedAt)}
                      </span>
                    </div>
                    <p className="mt-1 text-3xl font-bold text-primary">{matchReport.matchScore}%</p>
                    <Progress
                      aria-label="匹配度"
                      value={matchReport.matchScore}
                      color={matchReport.matchScore >= 80 ? 'success' : 'primary'}
                      className="mt-2"
                    />
                    <p className="mt-2 text-tiny text-default-500">
                      已从经历库精选 {matchReport.selectedCardIds.length} 段高相关经历
                    </p>
                  </div>

                  <div className="rounded-xl bg-success-50/70 p-3.5">
                    <p className="text-tiny font-semibold text-success-700">
                      已命中技能（{matchReport.matchedSkills.length}）
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {matchReport.matchedSkills.length === 0 ? (
                        <span className="text-tiny text-default-500">暂无重合技能。</span>
                      ) : (
                        matchReport.matchedSkills.map((skill) => (
                          <Chip key={skill} size="sm" variant="flat" color="success">
                            {skill}
                          </Chip>
                        ))
                      )}
                    </div>
                  </div>

                  <div className="rounded-xl bg-danger-50/70 p-3.5">
                    <p className="text-tiny font-semibold text-danger-700">
                      缺失技能（{matchReport.missingSkills.length}）
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {matchReport.missingSkills.length === 0 ? (
                        <span className="text-tiny text-success-700">JD 关键技能已全部覆盖。</span>
                      ) : (
                        matchReport.missingSkills.map((skill) => (
                          <Chip key={skill} size="sm" variant="flat" color="danger">
                            {skill}
                          </Chip>
                        ))
                      )}
                    </div>
                  </div>

                  {matchReport.selectedCardIds.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-tiny font-semibold text-default-500">选用的经历卡片</p>
                      {matchReport.selectedCardIds.map((cardId, index) => {
                        const card = experienceById.get(cardId);
                        return (
                          <div
                            key={cardId}
                            className="flex items-center justify-between gap-2 rounded-xl border border-default-200 px-3 py-2 text-small"
                          >
                            <span className="font-medium text-foreground">
                              #{index + 1} {card ? card.title : `经历卡片 #${cardId}`}
                            </span>
                            <span className="truncate text-tiny text-default-400">
                              {card ? card.skills.slice(0, 3).join(' · ') : '已移除'}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="space-y-3 lg:col-span-7">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-medium font-semibold text-foreground">定制简历预览</h4>
                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        variant="flat"
                        startContent={
                          copied ? (
                            <Check className="h-3.5 w-3.5 text-success" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )
                        }
                        onPress={() => void handleCopyMarkdown()}
                      >
                        {copied ? '已复制' : '复制'}
                      </Button>
                      <Button
                        size="sm"
                        color="primary"
                        startContent={<Download className="h-3.5 w-3.5" />}
                        onPress={() =>
                          downloadMarkdownFile(
                            `resume-${selectedApplication.organization.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.md`,
                            matchReport.tailoredResumeMarkdown
                          )
                        }
                      >
                        下载 .md
                      </Button>
                    </div>
                  </div>
                  <pre className="max-h-[420px] overflow-auto whitespace-pre-wrap rounded-2xl border border-default-200 bg-default-50 p-4 font-mono text-xs leading-relaxed text-default-800">
                    {matchReport.tailoredResumeMarkdown}
                  </pre>
                </div>
              </div>
            ) : null}
          </CardBody>
        </Card>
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
                <span>贴入自定义 JD 或申研项目</span>
                <span className="text-tiny font-normal text-default-500">
                  保存后自动分析技能差距，并从经历库挑选最契合的经历拼装定制简历
                </span>
              </DrawerHeader>
              <DrawerBody className="gap-4 py-5">
                {createError && (
                  <AlertBanner
                    tone="error"
                    message={createError}
                    onDismiss={() => setCreateError(null)}
                  />
                )}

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
                    placeholder="字节跳动 / 蚂蚁集团 / ETH Zurich"
                    value={organization}
                    onValueChange={setOrganization}
                  />
                </div>

                <Input
                  type="number"
                  label="精选经历段数（1-10）"
                  labelPlacement="outside"
                  variant="bordered"
                  value={topNText}
                  onValueChange={setTopNText}
                />

                <Textarea
                  isRequired
                  label="岗位 JD 或招生要求"
                  labelPlacement="outside"
                  variant="bordered"
                  minRows={7}
                  description="支持 20 至 20,000 字"
                  placeholder="粘贴岗位要求或申研条件..."
                  value={description}
                  onValueChange={setDescription}
                />
              </DrawerBody>
              <DrawerFooter className="border-t border-default-200">
                <Button variant="flat" onPress={closeModal}>
                  取消
                </Button>
                <Button
                  color="primary"
                  isLoading={creating}
                  startContent={!creating ? <Plus className="h-4 w-4" /> : undefined}
                  onPress={() => void handleCreateCustomApplication()}
                >
                  保存并运行匹配
                </Button>
              </DrawerFooter>
            </>
          )}
        </DrawerContent>
      </Drawer>
    </div>
  );
}
