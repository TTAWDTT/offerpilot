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
  const [poolNotice, setPoolNotice] = useState<string | null>(null);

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
    setPoolNotice(null);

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

    if (recsRes.status === 'rejected' && appsRes.status === 'rejected') {
      setPoolNotice(
        'Connect the OfferPilot backend on port 8080 to load live domestic tech roles, auto-ranked match scores, and tailored resumes.'
      );
    } else if (recsRes.status === 'rejected') {
      setPoolNotice(
        recsRes.reason instanceof Error
          ? recsRes.reason.message
          : 'Domestic tech job feed is temporarily unavailable.'
      );
    }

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
        setReportNotice(
          'Tailored resume is still generating in the background. Wait a moment or click Re-run Match.'
        );
      } else {
        setReportNotice(err instanceof Error ? err.message : 'Could not fetch match report.');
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
    setPoolNotice(null);
    try {
      const accepted = await syncDomesticJobPool(true);
      onTrackJob(
        accepted.jobId,
        accepted.jobType,
        'Syncing V2EX, RubyChina, and China campus tech roles',
        (result) => {
          if (result.status === 'COMPLETED') {
            void loadWorkspaceData();
            onDataChanged();
          }
        }
      );
    } catch (err) {
      setPoolNotice(err instanceof Error ? err.message : 'Failed to start domestic job sync.');
    } finally {
      setSyncingPool(false);
    }
  };

  const handleTrackPoolItem = async (item: JobPoolRecommendationResponse) => {
    setTrackingPoolId(item.id);
    setPoolNotice(null);
    try {
      const created = await trackJobPoolItem(item.id, { initialStage: 'SAVED', topN: 3 });
      onSelectApplication(created.application.id);
      setStudioFocus({ kind: 'application', applicationId: created.application.id });
      await loadWorkspaceData();
      onDataChanged();
      onTrackJob(
        created.matchJobId,
        'JD_MATCH',
        `Tailoring resume for ${created.application.organization} · ${created.application.targetTitle}`,
        (result) => {
          if (result.status === 'COMPLETED') {
            void loadWorkspaceData();
            void loadReport(created.application.id);
            onDataChanged();
          }
        }
      );
    } catch (err) {
      setPoolNotice(err instanceof Error ? err.message : 'Failed to track domestic job item.');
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
        `Matching ${created.application.targetTitle} (${created.application.organization})`,
        (result) => {
          if (result.status === 'COMPLETED') {
            void loadWorkspaceData();
            void loadReport(created.application.id);
            onDataChanged();
          }
        }
      );
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Failed to create application.');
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
      onTrackJob(accepted.jobId, accepted.jobType, `Re-running match (Top ${rerunTopN})`, (result) => {
        if (result.status === 'COMPLETED') {
          void loadWorkspaceData();
          void loadReport(targetId);
          onDataChanged();
        }
      });
    } catch (err) {
      setReportNotice(err instanceof Error ? err.message : 'Failed to re-run match.');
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
      setReportNotice('Clipboard permission denied. Use Download .md instead.');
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
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-editorial text-[22px] font-semibold leading-tight text-[#171613]">
              Recommended Domestic Tech Roles
            </h2>
            <p className="mt-1 text-xs text-[#6a5e52]">
              Ranked against your bio &amp; {experiences.length} cards · China Campus, V2EX, RubyChina
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleSyncDomesticPool()}
              disabled={syncingPool}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[rgba(38,33,24,0.14)] bg-[#fcfbf8] px-3 py-1.5 text-xs font-medium text-[#3f3b34] transition hover:border-[#c96442]/50 hover:text-[#171613] disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncingPool ? 'animate-spin' : ''}`} />
              <span>{syncingPool ? 'Syncing...' : 'Sync Domestic Jobs'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setCreateError(null);
                setCustomModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#22201c] px-3.5 py-1.5 text-xs font-semibold text-[#f8f6f0] transition hover:bg-[#c96442]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Paste Custom JD</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {DOMESTIC_CITY_CHIPS.map((city) => {
              const active = cityFilter === city;
              return (
                <button
                  key={city}
                  type="button"
                  onClick={() => setCityFilter(city)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                    active
                      ? 'bg-[#266341]/15 text-[#266341] ring-1 ring-[#266341]/25'
                      : 'bg-[rgba(38,33,24,0.055)] text-[#575249] hover:bg-[rgba(38,33,24,0.1)] hover:text-[#171613]'
                  }`}
                >
                  {city}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by job source"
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
              <option value="ALL">All Sources</option>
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
                placeholder="Filter role or skill..."
                className="paper-input py-1.5 pl-8 pr-3 text-xs"
              />
            </div>
          </div>
        </div>

        {poolNotice && <AlertBanner tone="info" message={poolNotice} />}

        {loading ? (
          <div className="paper-card p-8 text-center text-sm text-[#6a5e52]">
            Loading domestic tech recommendations...
          </div>
        ) : recommendations.length === 0 ? (
          <div className="paper-card border-dashed p-8 text-center">
            <p className="font-editorial text-base font-semibold text-[#171613]">
              No matching domestic tech roles yet
            </p>
            <p className="mt-1.5 text-xs text-[#6a5e52]">
              Click Sync Domestic Jobs to fetch live V2EX, RubyChina, and China campus postings, or paste any custom JD directly.
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={() => void handleSyncDomesticPool()}
                disabled={syncingPool}
                className="rounded-lg bg-[#22201c] px-3.5 py-1.5 text-xs font-medium text-[#f8f6f0] hover:bg-[#c96442]"
              >
                Sync Domestic Jobs
              </button>
              <button
                type="button"
                onClick={() => setCustomModalOpen(true)}
                className="rounded-lg border border-[rgba(38,33,24,0.16)] bg-[#fcfbf8] px-3.5 py-1.5 text-xs font-medium text-[#3f3b34] hover:border-[#c96442]/50"
              >
                Paste Custom JD
              </button>
            </div>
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
                      className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${
                        highMatch
                          ? 'bg-[#e2f0e8] text-[#266341]'
                          : 'bg-[#f6eadc] text-[#8f531f]'
                      }`}
                    >
                      {item.matchScore}% Match
                    </span>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {item.cityMatched && (
                      <span className="rounded bg-[#266341]/10 px-2 py-0.5 text-[11px] font-medium text-[#266341]">
                        City Match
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
                        Missing: {skill}
                      </span>
                    ))}
                  </div>

                  <div className="mt-3.5 flex items-center justify-between gap-2 border-t border-[rgba(38,33,24,0.08)] pt-2.5 text-xs">
                    <div className="flex items-center gap-2 text-[#857e72]">
                      <span>{JOB_SOURCE_LABELS[item.source]}</span>
                      {item.sourceUrl && (
                        <a
                          href={item.sourceUrl}
                          target="_blank"
                          rel="noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-0.5 text-[#9c4724] hover:underline"
                          aria-label={`Open original posting for ${item.title}`}
                        >
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>

                    {item.alreadyTrackedApplicationId !== null ? (
                      <span className="inline-flex items-center gap-1 font-semibold text-[#c96442]">
                        <span>View Tailored Resume</span>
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
                        {trackingPoolId === item.id ? 'Tracking...' : '+ Add to Pipeline'}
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
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-[#6a5e52]">
              Tracked Roles &amp; Custom JDs ({applications.length})
            </h3>
          </div>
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
                  className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs transition ${
                    active
                      ? 'border-[#c96442] bg-[#fcfbf8] font-semibold text-[#171613] shadow-sm'
                      : 'border-[rgba(38,33,24,0.12)] bg-[rgba(252,251,248,0.7)] text-[#575249] hover:border-[#c96442]/45'
                  }`}
                >
                  <span>{app.organization}</span>
                  <span className="text-[#857e72]">·</span>
                  <span className="max-w-[180px] truncate">{app.targetTitle}</span>
                  <span className="rounded-full bg-[rgba(38,33,24,0.06)] px-1.5 py-0.5 font-mono text-[10px]">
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
                <h3 className="font-editorial text-lg font-semibold text-[#171613]">
                  Selected Role Diagnosis
                </h3>
                <span className="rounded-full bg-[rgba(201,100,66,0.12)] px-2.5 py-0.5 text-[11px] font-medium text-[#9c4724]">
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
                  <span className="text-xs text-[#6a5e52]">Estimated Profile Match</span>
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
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#22201c] px-4 py-2 text-xs font-semibold text-[#f8f6f0] transition hover:bg-[#c96442] disabled:opacity-50"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>
                    {trackingPoolId === selectedPoolItem.id
                      ? 'Adding & Tailoring...'
                      : 'Apply & Generate Tailored Resume'}
                  </span>
                </button>
                {selectedPoolItem.sourceUrl && (
                  <a
                    href={selectedPoolItem.sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-[rgba(38,33,24,0.16)] bg-[#fcfbf8] px-3 py-2 text-xs font-medium text-[#3f3b34] hover:border-[#c96442]/50"
                  >
                    <span>Original Post</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>
            </div>

            <div className="space-y-3 lg:col-span-7">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-lg border border-[#266341]/20 bg-[#edf6f0]/70 p-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[#266341]">
                    Matched Skills ({selectedPoolItem.matchedSkills.length})
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {selectedPoolItem.matchedSkills.length === 0 ? (
                      <span className="text-xs text-[#6a5e52]">Add matching skills to your profile or cards.</span>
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
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[#9c4724]">
                    Missing Hard Skills ({selectedPoolItem.missingSkills.length})
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {selectedPoolItem.missingSkills.length === 0 ? (
                      <span className="text-xs text-[#266341]">All extracted role skills covered.</span>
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
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#857e72]">
                  Role Description Snapshot
                </p>
                <p className="mt-1.5 whitespace-pre-wrap text-xs leading-relaxed text-[#3f3b34]">
                  {selectedPoolItem.description}
                </p>
              </div>
            </div>
          </div>
        </section>
      )}

      {selectedApplication && (
        <section className="paper-card p-5 space-y-5">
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
                <span>Top</span>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={rerunTopN}
                  onChange={(e) => setRerunTopN(Number(e.target.value))}
                  className="paper-input w-14 px-2 py-1 text-xs"
                />
              </label>
              <button
                type="button"
                onClick={() => void handleRerunMatch()}
                disabled={rerunning}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[rgba(38,33,24,0.16)] bg-[#fcfbf8] px-3 py-1.5 text-xs font-medium text-[#3f3b34] hover:border-[#c96442]/50 disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${rerunning ? 'animate-spin' : ''}`} />
                <span>Re-run Match</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenInPipeline(selectedApplication.id)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#22201c] px-3 py-1.5 text-xs font-semibold text-[#f8f6f0] hover:bg-[#c96442]"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Pipeline &amp; Prep</span>
              </button>
            </div>
          </div>

          {reportNotice && <AlertBanner tone="info" message={reportNotice} />}

          {loadingReport ? (
            <p className="text-sm text-[#6a5e52]">Loading match diagnosis and tailored resume...</p>
          ) : matchReport ? (
            <div className="grid gap-5 lg:grid-cols-12">
              <div className="space-y-4 lg:col-span-5">
                <div className="rounded-xl bg-[#22201c] p-4 text-[#f8f6f0]">
                  <div className="flex items-baseline justify-between">
                    <span className="text-xs text-[#c7c0b3]">Skill Overlap Score</span>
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
                    {matchReport.selectedCardIds.length} experience cards selected from your library
                  </p>
                </div>

                <div className="rounded-lg border border-[#266341]/20 bg-[#edf6f0]/75 p-3.5">
                  <h4 className="text-[11px] font-semibold uppercase tracking-wide text-[#266341]">
                    Matched Skills ({matchReport.matchedSkills.length})
                  </h4>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {matchReport.matchedSkills.length === 0 ? (
                      <span className="text-xs text-[#6a5e52]">No overlapping skills detected yet.</span>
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
                  <h4 className="text-[11px] font-semibold uppercase tracking-wide text-[#9c4724]">
                    Missing Hard Skills ({matchReport.missingSkills.length})
                  </h4>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {matchReport.missingSkills.length === 0 ? (
                      <span className="text-xs text-[#266341]">All detected JD skills covered.</span>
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
                    <h4 className="text-[11px] font-semibold uppercase tracking-wide text-[#6a5e52]">
                      Selected Experience Cards
                    </h4>
                    {matchReport.selectedCardIds.map((cardId, index) => {
                      const card = experienceById.get(cardId);
                      return (
                        <div
                          key={cardId}
                          className="flex items-center justify-between gap-2 rounded-lg border border-[rgba(38,33,24,0.1)] bg-[#fffefb] px-3 py-2 text-xs"
                        >
                          <span className="font-medium text-[#171613]">
                            #{index + 1} {card ? card.title : `Experience Card #${cardId}`}
                          </span>
                          <span className="truncate text-[11px] text-[#857e72]">
                            {card ? card.skills.slice(0, 3).join(', ') : 'Removed'}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="space-y-2.5 lg:col-span-7">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="font-editorial text-base font-semibold text-[#171613]">
                    Tailored Resume Preview (Markdown)
                  </h4>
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
                      <span>{copied ? 'Copied' : 'Copy'}</span>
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
                      <span>Download .md</span>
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
        title="Paste Custom JD or Graduate Program"
        subtitle="Creates a tracked application and runs skill gap diagnosis + tailored resume generation automatically."
        onClose={() => setCustomModalOpen(false)}
      >
        <form onSubmit={handleCreateCustomApplication} className="space-y-4">
          {createError && (
            <AlertBanner tone="error" message={createError} onDismiss={() => setCreateError(null)} />
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[#575249]">Type</label>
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
              <label className="block text-xs font-medium text-[#575249]">Initial Stage</label>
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
              <label className="block text-xs font-medium text-[#575249]">Target Title *</label>
              <input
                type="text"
                required
                value={targetTitle}
                onChange={(e) => setTargetTitle(e.target.value)}
                placeholder="Java Backend Intern"
                className="paper-input mt-1 w-full px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#575249]">Organization *</label>
              <input
                type="text"
                required
                value={organization}
                onChange={(e) => setOrganization(e.target.value)}
                placeholder="ByteDance / Ant Group / ETH Zurich"
                className="paper-input mt-1 w-full px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label className="block text-xs font-medium text-[#575249]">
                Job or Program Description *
              </label>
              <label className="flex items-center gap-1.5 text-xs text-[#6a5e52]">
                <span>Top N cards</span>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={topN}
                  onChange={(e) => setTopN(Number(e.target.value))}
                  className="paper-input w-14 px-2 py-0.5 text-xs"
                />
              </label>
            </div>
            <textarea
              required
              rows={7}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Paste the job requirements or graduate admissions criteria (20 to 20,000 characters)..."
              className="paper-input mt-1 w-full px-3 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCustomModalOpen(false)}
              className="rounded-lg border border-[rgba(38,33,24,0.16)] px-4 py-2 text-sm font-medium text-[#575249] hover:bg-[rgba(38,33,24,0.05)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creating}
              className="inline-flex items-center gap-2 rounded-lg bg-[#22201c] px-4 py-2 text-sm font-medium text-[#f8f6f0] hover:bg-[#c96442] disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              <span>{creating ? 'Creating & Matching...' : 'Track & Run Match'}</span>
            </button>
          </div>
        </form>
      </SlideOverModal>
    </div>
  );
}
