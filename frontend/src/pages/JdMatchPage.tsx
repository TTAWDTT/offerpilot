import { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  Check,
  Copy,
  Download,
  ExternalLink,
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
import { SlideOverModal } from '../components/SlideOverModal';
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
  const [rerunTopN, setRerunTopN] = useState<number>(3);
  const [rerunning, setRerunning] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);

  const [customModalOpen, setCustomModalOpen] = useState<boolean>(false);
  const [applicationType, setApplicationType] = useState<ApplicationType>('INTERNSHIP');
  const [targetTitle, setTargetTitle] = useState<string>('');
  const [organization, setOrganization] = useState<string>('');
  const [description, setDescription] = useState<string>('');
  const [initialStage, setInitialStage] = useState<ApplicationStage>('SAVED');
  const [topN, setTopN] = useState<number>(3);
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
      setRerunTopN(chosen.topN);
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

  const handleCreateCustomApplication = async (event: React.FormEvent) => {
    event.preventDefault();
    const validationError = validateApplicationInput({
      targetTitle,
      organization,
      description,
      topN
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
        topN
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
    setRerunning(true);
    setReportNotice(null);
    try {
      const accepted = await rerunMatch(activeApplicationId, rerunTopN);
      const targetId = activeApplicationId;
      onTrackJob(accepted.jobId, accepted.jobType, `重新匹配 Top ${rerunTopN} 段经历`, (result) => {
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
    <div className="space-y-5">
      <section className="space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-editorial text-xl font-semibold text-[#171613]">国内技术岗推荐</h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleSyncDomesticPool()}
              disabled={syncingPool}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[rgba(38,33,24,0.14)] bg-[#fcfbf8] px-3 py-1.5 text-xs font-medium text-[#3f3b34] transition hover:border-[#c96442]/50 hover:text-[#171613] disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncingPool ? 'animate-spin' : ''}`} />
              <span>{syncingPool ? '同步中...' : '同步岗位'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setCreateError(null);
                setCustomModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#22201c] px-3 py-1.5 text-xs font-medium text-[#f8f6f0] transition hover:bg-[#c96442]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>贴入 JD</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {DOMESTIC_CITY_CHIPS.map((city) => {
              const active = cityFilter === city.value;
              return (
                <button
                  key={city.value}
                  type="button"
                  onClick={() => setCityFilter(city.value)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                    active
                      ? 'bg-[#266341]/15 text-[#266341] ring-1 ring-[#266341]/25'
                      : 'bg-[rgba(38,33,24,0.05)] text-[#575249] hover:bg-[rgba(38,33,24,0.09)] hover:text-[#171613]'
                  }`}
                >
                  {city.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <select
              aria-label="筛选岗位来源"
              value={sourceFilter}
              onChange={(e) => {
                if (e.target.value === 'ALL') {
                  setSourceFilter('ALL');
                  return;
                }
                const next = ALL_JOB_SOURCES.find((src) => src === e.target.value);
                if (next) {
                  setSourceFilter(next);
                }
              }}
              className="paper-input px-2.5 py-1.5 text-xs"
            >
              <option value="ALL">全部来源</option>
              {ALL_JOB_SOURCES.map((source) => (
                <option key={source} value={source}>
                  {JOB_SOURCE_LABELS[source]}
                </option>
              ))}
            </select>

            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[#857e72]" />
              <input
                type="text"
                value={queryFilter}
                onChange={(e) => setQueryFilter(e.target.value)}
                placeholder="搜公司或技能"
                className="paper-input w-40 py-1.5 pl-8 pr-3 text-xs"
              />
            </div>
          </div>
        </div>

        {actionError && (
          <AlertBanner tone="error" message={actionError} onDismiss={() => setActionError(null)} />
        )}

        {loading ? (
          <div className="paper-card py-12 text-center text-xs text-[#857e72]">正在加载岗位...</div>
        ) : recommendations.length === 0 ? (
          <div className="paper-card py-12 text-center">
            <p className="font-editorial text-base font-semibold text-[#171613]">
              {offlineMode ? '后端服务尚未连接' : '暂无符合条件的岗位'}
            </p>
            <p className="mt-1.5 text-xs text-[#6a5e52]">
              {offlineMode
                ? '启动 8080 端口后端后，即可自动同步国内技术岗并生成匹配分析。'
                : '点右上角“同步岗位”拉取 V2EX、RubyChina 与校招岗位，或直接“贴入 JD”。'}
            </p>
            {offlineMode && (
              <button
                type="button"
                onClick={() => void loadWorkspaceData()}
                className="mt-3 text-xs font-medium text-[#9c4724] hover:underline"
              >
                重新连接
              </button>
            )}
          </div>
        ) : (
          <div className="grid gap-3.5 md:grid-cols-2">
            {recommendations.map((item) => {
              const isSelected =
                (studioFocus.kind === 'pool' && studioFocus.poolId === item.id) ||
                (studioFocus.kind === 'application' &&
                  item.alreadyTrackedApplicationId === studioFocus.applicationId);
              const highMatch = item.matchScore >= 80;
              return (
                <article
                  key={item.id}
                  onClick={() => {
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
                  className={`paper-card cursor-pointer p-4 transition duration-150 hover:-translate-y-0.5 ${
                    isSelected
                      ? 'border-[#c96442] ring-1 ring-[#c96442]/30'
                      : 'hover:border-[#c96442]/45'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="truncate text-[15px] font-semibold text-[#171613]">
                        {item.title}
                      </h3>
                      <p className="mt-0.5 truncate text-xs text-[#6a5e52]">
                        {[item.organization, item.city, item.salaryRange].filter(Boolean).join(' · ')}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-bold ${
                        highMatch
                          ? 'bg-[#e2f0e8] text-[#266341]'
                          : 'bg-[#f6eadc] text-[#8f531f]'
                      }`}
                    >
                      {item.matchScore}%
                    </span>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {item.cityMatched && (
                      <span className="rounded bg-[#266341]/10 px-2 py-0.5 text-[11px] font-medium text-[#266341]">
                        同城优先
                      </span>
                    )}
                    {item.matchedSkills.slice(0, 3).map((skill) => (
                      <span
                        key={skill}
                        className="rounded bg-[#e2f0e8] px-2 py-0.5 text-[11px] font-medium text-[#266341]"
                      >
                        {skill}
                      </span>
                    ))}
                    {item.missingSkills.slice(0, 2).map((skill) => (
                      <span
                        key={skill}
                        className="rounded bg-[rgba(201,100,66,0.12)] px-2 py-0.5 text-[11px] font-medium text-[#9c4724]"
                      >
                        缺 {skill}
                      </span>
                    ))}
                  </div>

                  <div className="mt-3 flex items-center justify-between gap-2 border-t border-[rgba(38,33,24,0.08)] pt-2.5 text-xs">
                    <div className="flex items-center gap-1.5 text-[#857e72]">
                      <span>{JOB_SOURCE_LABELS[item.source]}</span>
                      {item.sourceUrl && (
                        <a
                          href={item.sourceUrl}
                          target="_blank"
                          rel="noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="text-[#9c4724] hover:underline"
                          aria-label={`查看 ${item.title} 原帖`}
                        >
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>

                    {item.alreadyTrackedApplicationId !== null ? (
                      <span className="inline-flex items-center gap-1 font-medium text-[#c96442]">
                        <span>查看定制简历</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={trackingPoolId === item.id}
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleTrackPoolItem(item);
                        }}
                        className="font-medium text-[#3f3b34] hover:text-[#c96442] disabled:opacity-50"
                      >
                        {trackingPoolId === item.id ? '加入中...' : '+ 加入看板'}
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {applications.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-xs font-medium text-[#6a5e52]">已跟进岗位（{applications.length}）</h3>
          <div className="flex flex-wrap gap-2">
            {applications.map((app) => {
              const active =
                studioFocus.kind === 'application' && studioFocus.applicationId === app.id;
              return (
                <button
                  key={app.id}
                  type="button"
                  onClick={() => {
                    onSelectApplication(app.id);
                    setStudioFocus({ kind: 'application', applicationId: app.id });
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs transition ${
                    active
                      ? 'border-[#c96442] bg-[#fcfbf8] font-semibold text-[#171613] shadow-sm'
                      : 'border-[rgba(38,33,24,0.12)] bg-[rgba(252,251,248,0.7)] text-[#575249] hover:border-[#c96442]/45'
                  }`}
                >
                  <span>{app.organization}</span>
                  <span className="text-[#857e72]">·</span>
                  <span className="max-w-[160px] truncate">{app.targetTitle}</span>
                  <span className="rounded bg-[rgba(38,33,24,0.06)] px-1.5 py-0.5 font-mono text-[10px]">
                    {app.latestMatchScore === null ? '--' : `${app.latestMatchScore}%`}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {selectedPoolItem && (
        <section className="paper-card p-5">
          <div className="grid gap-5 lg:grid-cols-12">
            <div className="space-y-3 lg:col-span-5">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-editorial text-lg font-semibold text-[#171613]">岗位匹配诊断</h3>
                <span className="rounded-full bg-[rgba(201,100,66,0.12)] px-2 py-0.5 text-[11px] font-medium text-[#9c4724]">
                  {JOB_SOURCE_LABELS[selectedPoolItem.source]}
                </span>
              </div>

              <div>
                <p className="text-sm font-semibold text-[#171613]">{selectedPoolItem.title}</p>
                <p className="text-xs text-[#6a5e52]">
                  {[selectedPoolItem.organization, selectedPoolItem.city, selectedPoolItem.salaryRange]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>

              <div className="rounded-lg bg-[rgba(38,33,24,0.04)] p-3">
                <div className="flex items-baseline justify-between">
                  <span className="text-xs text-[#6a5e52]">当前档案匹配度</span>
                  <span className="text-xl font-bold text-[#266341]">{selectedPoolItem.matchScore}%</span>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[rgba(38,33,24,0.1)]">
                  <div
                    className="h-full rounded-full bg-[#266341]"
                    style={{ width: `${Math.min(100, Math.max(0, selectedPoolItem.matchScore))}%` }}
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  disabled={trackingPoolId === selectedPoolItem.id}
                  onClick={() => void handleTrackPoolItem(selectedPoolItem)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#22201c] px-4 py-2 text-xs font-medium text-[#f8f6f0] transition hover:bg-[#c96442] disabled:opacity-50"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>
                    {trackingPoolId === selectedPoolItem.id ? '生成中...' : '加入看板并生成定制简历'}
                  </span>
                </button>
                {selectedPoolItem.sourceUrl && (
                  <a
                    href={selectedPoolItem.sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-[rgba(38,33,24,0.16)] bg-[#fcfbf8] px-3 py-2 text-xs font-medium text-[#3f3b34] hover:border-[#c96442]/50"
                  >
                    <span>查看原帖</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>
            </div>

            <div className="space-y-3 lg:col-span-7">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-lg border border-[#266341]/20 bg-[#edf6f0]/70 p-3">
                  <p className="text-[11px] font-semibold text-[#266341]">
                    已命中技能（{selectedPoolItem.matchedSkills.length}）
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {selectedPoolItem.matchedSkills.length === 0 ? (
                      <span className="text-xs text-[#6a5e52]">暂未命中，可先补充个人技能。</span>
                    ) : (
                      selectedPoolItem.matchedSkills.map((skill) => (
                        <span
                          key={skill}
                          className="rounded bg-[#fcfbf8] px-2 py-0.5 text-xs font-medium text-[#266341] ring-1 ring-[#266341]/20"
                        >
                          {skill}
                        </span>
                      ))
                    )}
                  </div>
                </div>

                <div className="rounded-lg border border-[#c96442]/25 bg-[#fbf1ec]/80 p-3">
                  <p className="text-[11px] font-semibold text-[#9c4724]">
                    缺失技能（{selectedPoolItem.missingSkills.length}）
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {selectedPoolItem.missingSkills.length === 0 ? (
                      <span className="text-xs text-[#266341]">岗位核心技能已全部覆盖。</span>
                    ) : (
                      selectedPoolItem.missingSkills.map((skill) => (
                        <span
                          key={skill}
                          className="rounded bg-[#fcfbf8] px-2 py-0.5 text-xs font-medium text-[#9c4724] ring-1 ring-[#c96442]/25"
                        >
                          {skill}
                        </span>
                      ))
                    )}
                  </div>
                </div>
              </div>

              <div className="rounded-lg border border-[rgba(38,33,24,0.12)] bg-[#fffefb] p-4">
                <p className="text-[11px] font-semibold text-[#857e72]">岗位描述</p>
                <p className="mt-1.5 whitespace-pre-wrap text-xs leading-relaxed text-[#3f3b34]">
                  {selectedPoolItem.description}
                </p>
              </div>
            </div>
          </div>
        </section>
      )}

      {selectedApplication && (
        <section className="paper-card space-y-5 p-5">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[rgba(38,33,24,0.09)] pb-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-editorial text-xl font-semibold text-[#171613]">
                  {selectedApplication.targetTitle}
                </h3>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${STAGE_PRESENTATION[selectedApplication.stage].badgeClass}`}
                >
                  {STAGE_PRESENTATION[selectedApplication.stage].label}
                </span>
                {matchReport && <AiModeBadge mode={matchReport.aiMode} />}
              </div>
              <p className="mt-1 text-xs text-[#6a5e52]">
                {selectedApplication.organization} · {APPLICATION_TYPE_LABELS[selectedApplication.applicationType]}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-1.5 text-xs text-[#575249]">
                <span>精选</span>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={rerunTopN}
                  onChange={(e) => setRerunTopN(Number(e.target.value))}
                  className="paper-input w-12 px-2 py-1 text-xs"
                />
                <span>段</span>
              </label>
              <button
                type="button"
                onClick={() => void handleRerunMatch()}
                disabled={rerunning}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[rgba(38,33,24,0.16)] bg-[#fcfbf8] px-3 py-1.5 text-xs font-medium text-[#3f3b34] hover:border-[#c96442]/50 disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${rerunning ? 'animate-spin' : ''}`} />
                <span>重新匹配</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenInPipeline(selectedApplication.id)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#22201c] px-3 py-1.5 text-xs font-medium text-[#f8f6f0] hover:bg-[#c96442]"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>去看板推进</span>
              </button>
            </div>
          </div>

          {reportNotice && <AlertBanner tone="info" message={reportNotice} />}

          {loadingReport ? (
            <p className="text-xs text-[#6a5e52]">正在加载定制简历...</p>
          ) : matchReport ? (
            <div className="grid gap-5 lg:grid-cols-12">
              <div className="space-y-4 lg:col-span-5">
                <div className="rounded-xl bg-[#22201c] p-4 text-[#f8f6f0]">
                  <div className="flex items-baseline justify-between">
                    <span className="text-xs text-[#c7c0b3]">综合匹配度</span>
                    <span className="text-[11px] text-[#a79f91]">
                      {formatTimestamp(matchReport.generatedAt)}
                    </span>
                  </div>
                  <p className="mt-1 text-3xl font-bold">{matchReport.matchScore}%</p>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                    <div
                      className="h-full rounded-full bg-[#c96442]"
                      style={{ width: `${Math.min(100, Math.max(0, matchReport.matchScore))}%` }}
                    />
                  </div>
                  <p className="mt-2 text-[11px] text-[#c7c0b3]">
                    已从你的经历库精选 {matchReport.selectedCardIds.length} 段相关经历
                  </p>
                </div>

                <div className="rounded-lg border border-[#266341]/20 bg-[#edf6f0]/75 p-3.5">
                  <h4 className="text-[11px] font-semibold text-[#266341]">
                    已命中技能（{matchReport.matchedSkills.length}）
                  </h4>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {matchReport.matchedSkills.length === 0 ? (
                      <span className="text-xs text-[#6a5e52]">暂无重合技能。</span>
                    ) : (
                      matchReport.matchedSkills.map((skill) => (
                        <span
                          key={skill}
                          className="rounded bg-[#fcfbf8] px-2 py-0.5 text-xs font-medium text-[#266341] ring-1 ring-[#266341]/20"
                        >
                          {skill}
                        </span>
                      ))
                    )}
                  </div>
                </div>

                <div className="rounded-lg border border-[#c96442]/25 bg-[#fbf1ec]/80 p-3.5">
                  <h4 className="text-[11px] font-semibold text-[#9c4724]">
                    缺失技能（{matchReport.missingSkills.length}）
                  </h4>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {matchReport.missingSkills.length === 0 ? (
                      <span className="text-xs text-[#266341]">JD 关键技能已全部覆盖。</span>
                    ) : (
                      matchReport.missingSkills.map((skill) => (
                        <span
                          key={skill}
                          className="rounded bg-[#fcfbf8] px-2 py-0.5 text-xs font-medium text-[#9c4724] ring-1 ring-[#c96442]/25"
                        >
                          {skill}
                        </span>
                      ))
                    )}
                  </div>
                </div>

                {matchReport.selectedCardIds.length > 0 && (
                  <div className="space-y-1.5">
                    <h4 className="text-[11px] font-semibold text-[#6a5e52]">选用的经历卡片</h4>
                    {matchReport.selectedCardIds.map((cardId, index) => {
                      const card = experienceById.get(cardId);
                      return (
                        <div
                          key={cardId}
                          className="flex items-center justify-between gap-2 rounded-lg border border-[rgba(38,33,24,0.1)] bg-[#fffefb] px-3 py-2 text-xs"
                        >
                          <span className="font-medium text-[#171613]">
                            #{index + 1} {card ? card.title : `经历卡片 #${cardId}`}
                          </span>
                          <span className="truncate text-[11px] text-[#857e72]">
                            {card ? card.skills.slice(0, 3).join(' · ') : '已移除'}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="space-y-2.5 lg:col-span-7">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="font-editorial text-base font-semibold text-[#171613]">定制简历预览</h4>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleCopyMarkdown()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[rgba(38,33,24,0.16)] bg-[#fcfbf8] px-2.5 py-1 text-xs font-medium text-[#3f3b34] hover:border-[#c96442]/50"
                    >
                      {copied ? (
                        <Check className="h-3.5 w-3.5 text-[#266341]" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      <span>{copied ? '已复制' : '复制'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        downloadMarkdownFile(
                          `resume-${selectedApplication.organization.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.md`,
                          matchReport.tailoredResumeMarkdown
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#22201c] px-3 py-1 text-xs font-medium text-[#f8f6f0] hover:bg-[#c96442]"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>下载 .md</span>
                    </button>
                  </div>
                </div>
                <pre className="max-h-[420px] overflow-auto whitespace-pre-wrap rounded-lg border border-[rgba(38,33,24,0.12)] bg-[#fffefb] p-4 font-mono text-xs leading-relaxed text-[#2d2924]">
                  {matchReport.tailoredResumeMarkdown}
                </pre>
              </div>
            </div>
          ) : null}
        </section>
      )}

      <SlideOverModal
        open={customModalOpen}
        title="贴入自定义 JD 或申研项目"
        subtitle="保存后自动分析技能差距，并从经历库挑选最契合的经历拼装定制简历。"
        onClose={() => setCustomModalOpen(false)}
      >
        <form onSubmit={handleCreateCustomApplication} className="space-y-4">
          {createError && (
            <AlertBanner tone="error" message={createError} onDismiss={() => setCreateError(null)} />
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[#575249]">投递类型</label>
              <select
                value={applicationType}
                onChange={(e) => {
                  const next = ALL_APPLICATION_TYPES.find((item) => item === e.target.value);
                  if (next) {
                    setApplicationType(next);
                  }
                }}
                className="paper-input mt-1 w-full px-3 py-2 text-sm"
              >
                {ALL_APPLICATION_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {APPLICATION_TYPE_LABELS[type]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#575249]">初始状态</label>
              <select
                value={initialStage}
                onChange={(e) => {
                  const next = ALL_STAGES.find((item) => item === e.target.value);
                  if (next) {
                    setInitialStage(next);
                  }
                }}
                className="paper-input mt-1 w-full px-3 py-2 text-sm"
              >
                {ALL_STAGES.map((stage) => (
                  <option key={stage} value={stage}>
                    {STAGE_PRESENTATION[stage].label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[#575249]">岗位或项目名称 *</label>
              <input
                type="text"
                required
                value={targetTitle}
                onChange={(e) => setTargetTitle(e.target.value)}
                placeholder="Java 后端开发实习生"
                className="paper-input mt-1 w-full px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#575249]">公司或院校 *</label>
              <input
                type="text"
                required
                value={organization}
                onChange={(e) => setOrganization(e.target.value)}
                placeholder="字节跳动 / 蚂蚁集团 / ETH Zurich"
                className="paper-input mt-1 w-full px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label className="block text-xs font-medium text-[#575249]">岗位 JD 或招生要求 *</label>
              <label className="flex items-center gap-1.5 text-xs text-[#6a5e52]">
                <span>精选经历</span>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={topN}
                  onChange={(e) => setTopN(Number(e.target.value))}
                  className="paper-input w-12 px-2 py-0.5 text-xs"
                />
                <span>段</span>
              </label>
            </div>
            <textarea
              required
              rows={7}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="粘贴岗位要求或申研条件（20 至 20,000 字）..."
              className="paper-input mt-1 w-full px-3 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCustomModalOpen(false)}
              className="rounded-lg border border-[rgba(38,33,24,0.16)] px-4 py-2 text-sm font-medium text-[#575249] hover:bg-[rgba(38,33,24,0.05)]"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={creating}
              className="inline-flex items-center gap-2 rounded-lg bg-[#22201c] px-4 py-2 text-sm font-medium text-[#f8f6f0] hover:bg-[#c96442] disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              <span>{creating ? '生成中...' : '保存并运行匹配'}</span>
            </button>
          </div>
        </form>
      </SlideOverModal>
    </div>
  );
}
