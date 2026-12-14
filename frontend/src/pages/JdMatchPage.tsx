import { useCallback, useEffect, useState } from 'react';
import { Check, Copy, Download, Plus, RefreshCw, Sparkles } from 'lucide-react';
import {
  ApiClientError,
  createApplication,
  getMatchReport,
  listApplications,
  listExperiences,
  rerunMatch
} from '../api/client';
import type {
  ApplicationStage,
  ApplicationSummaryResponse,
  ApplicationType,
  AsyncJobResponse,
  AsyncJobType,
  ExperienceCardResponse,
  MatchReportResponse
} from '../api/types';
import { AiModeBadge } from '../components/AiModeBadge';
import { AlertBanner } from '../components/AlertBanner';
import {
  ALL_APPLICATION_TYPES,
  ALL_STAGES,
  APPLICATION_TYPE_LABELS,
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

export function JdMatchPage({
  refreshToken,
  selectedApplicationId,
  onSelectApplication,
  onOpenInPipeline,
  onTrackJob,
  onDataChanged
}: JdMatchPageProps) {
  const [applications, setApplications] = useState<readonly ApplicationSummaryResponse[]>([]);
  const [experiences, setExperiences] = useState<readonly ExperienceCardResponse[]>([]);
  const [loadingList, setLoadingList] = useState<boolean>(true);
  const [listError, setListError] = useState<string | null>(null);

  const [matchReport, setMatchReport] = useState<MatchReportResponse | null>(null);
  const [loadingReport, setLoadingReport] = useState<boolean>(false);
  const [reportNotice, setReportNotice] = useState<string | null>(null);

  const [applicationType, setApplicationType] = useState<ApplicationType>('INTERNSHIP');
  const [targetTitle, setTargetTitle] = useState<string>('');
  const [organization, setOrganization] = useState<string>('');
  const [description, setDescription] = useState<string>('');
  const [initialStage, setInitialStage] = useState<ApplicationStage>('SAVED');
  const [topN, setTopN] = useState<number>(3);
  const [creating, setCreating] = useState<boolean>(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const [rerunTopN, setRerunTopN] = useState<number>(3);
  const [rerunning, setRerunning] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);

  const loadBaseData = useCallback(async () => {
    setLoadingList(true);
    setListError(null);
    try {
      const [apps, cards] = await Promise.all([listApplications(), listExperiences()]);
      setApplications(apps);
      setExperiences(cards);
      if (selectedApplicationId === null && apps.length > 0 && apps[0]) {
        onSelectApplication(apps[0].id);
      }
    } catch (err) {
      setListError(err instanceof Error ? err.message : 'Failed to load applications.');
    } finally {
      setLoadingList(false);
    }
  }, [onSelectApplication, selectedApplicationId]);

  const loadReport = useCallback(async (appId: number) => {
    setLoadingReport(true);
    setReportNotice(null);
    try {
      const report = await getMatchReport(appId);
      setMatchReport(report);
    } catch (err) {
      setMatchReport(null);
      if (err instanceof ApiClientError && err.status === 404) {
        setReportNotice('No match report yet. Wait for the async JMS job to finish or click Re-run Match.');
      } else {
        setReportNotice(err instanceof Error ? err.message : 'Could not fetch match report.');
      }
    } finally {
      setLoadingReport(false);
    }
  }, []);

  useEffect(() => {
    void loadBaseData();
  }, [loadBaseData, refreshToken]);

  useEffect(() => {
    if (selectedApplicationId === null) {
      setMatchReport(null);
      return;
    }
    const chosen = applications.find((item) => item.id === selectedApplicationId);
    if (chosen) {
      setRerunTopN(chosen.topN);
    }
    void loadReport(selectedApplicationId);
  }, [selectedApplicationId, applications, loadReport]);

  const handleCreateApplication = async (event: React.FormEvent) => {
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
      onSelectApplication(created.application.id);
      await loadBaseData();
      onDataChanged();

      onTrackJob(
        created.matchJobId,
        'JD_MATCH',
        `Matching ${created.application.targetTitle} (${created.application.organization})`,
        (result) => {
          if (result.status === 'COMPLETED') {
            void loadBaseData();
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
    if (selectedApplicationId === null) {
      return;
    }
    setRerunning(true);
    setReportNotice(null);
    try {
      const accepted = await rerunMatch(selectedApplicationId, rerunTopN);
      const targetId = selectedApplicationId;
      onTrackJob(accepted.jobId, accepted.jobType, `Re-running JD match (Top ${rerunTopN})`, (result) => {
        if (result.status === 'COMPLETED') {
          void loadBaseData();
          void loadReport(targetId);
          onDataChanged();
        }
      });
    } catch (err) {
      setReportNotice(err instanceof Error ? err.message : 'Failed to enqueue match job.');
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

  const selectedApplication = applications.find((item) => item.id === selectedApplicationId) ?? null;
  const experienceById = new Map(experiences.map((card) => [card.id, card]));

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <div className="space-y-6 lg:col-span-5">
        <form
          onSubmit={handleCreateApplication}
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-3"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">New Target Role or Program</h2>
            <span className="text-xs text-slate-400">Auto-matches via JMS</span>
          </div>

          {createError && (
            <AlertBanner tone="error" message={createError} onDismiss={() => setCreateError(null)} />
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">Type</label>
              <select
                value={applicationType}
                onChange={(e) => {
                  const next = ALL_APPLICATION_TYPES.find((item) => item === e.target.value);
                  if (next) {
                    setApplicationType(next);
                  }
                }}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                {ALL_APPLICATION_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {APPLICATION_TYPE_LABELS[type]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Initial Stage</label>
              <select
                value={initialStage}
                onChange={(e) => {
                  const next = ALL_STAGES.find((item) => item === e.target.value);
                  if (next) {
                    setInitialStage(next);
                  }
                }}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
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
              <label className="block text-xs font-medium text-slate-700">Target Title *</label>
              <input
                type="text"
                required
                value={targetTitle}
                onChange={(e) => setTargetTitle(e.target.value)}
                placeholder="Java Backend Intern"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Organization *</label>
              <input
                type="text"
                required
                value={organization}
                onChange={(e) => setOrganization(e.target.value)}
                placeholder="Company or University"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label className="block text-xs font-medium text-slate-700">Job or Program Description *</label>
              <label className="flex items-center gap-1.5 text-xs text-slate-600">
                <span>Top N cards</span>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={topN}
                  onChange={(e) => setTopN(Number(e.target.value))}
                  className="w-14 rounded border border-slate-300 px-2 py-0.5 text-xs"
                />
              </label>
            </div>
            <textarea
              required
              rows={5}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Paste the target job description or graduate program requirements (20 to 20,000 characters)..."
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={creating}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            <span>{creating ? 'Creating & Queuing Match...' : 'Create Application & Run Match'}</span>
          </button>
        </form>

        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="text-sm font-semibold text-slate-900">Tracked Applications ({applications.length})</h3>
          {listError && (
            <div className="mt-3">
              <AlertBanner tone="error" message={listError} actionLabel="Retry" onAction={() => void loadBaseData()} />
            </div>
          )}
          {loadingList ? (
            <p className="mt-4 text-sm text-slate-500">Loading applications...</p>
          ) : applications.length === 0 ? (
            <p className="mt-4 text-xs text-slate-500">No applications yet. Add one above or load demo data.</p>
          ) : (
            <div className="mt-3 space-y-2">
              {applications.map((app) => {
                const isSelected = app.id === selectedApplicationId;
                return (
                  <button
                    key={app.id}
                    type="button"
                    onClick={() => onSelectApplication(app.id)}
                    className={`w-full rounded-lg border p-3 text-left transition ${
                      isSelected
                        ? 'border-slate-900 bg-slate-50'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-slate-900">{app.targetTitle}</p>
                        <p className="text-xs text-slate-500">{app.organization}</p>
                      </div>
                      <span className="rounded-md bg-slate-900 px-2 py-0.5 text-xs font-semibold text-white">
                        {app.latestMatchScore === null ? '--' : `${app.latestMatchScore}%`}
                      </span>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${STAGE_PRESENTATION[app.stage].badgeClass}`}
                      >
                        {STAGE_PRESENTATION[app.stage].label}
                      </span>
                      {app.latestMatchAiMode && <AiModeBadge mode={app.latestMatchAiMode} />}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>

      <div className="space-y-6 lg:col-span-7">
        {!selectedApplication ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center text-sm text-slate-500">
            Select or create an application on the left to inspect its JD skill diagnosis and tailored resume.
          </div>
        ) : (
          <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-semibold text-slate-900">{selectedApplication.targetTitle}</h2>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${STAGE_PRESENTATION[selectedApplication.stage].badgeClass}`}
                  >
                    {STAGE_PRESENTATION[selectedApplication.stage].label}
                  </span>
                </div>
                <p className="mt-1 text-sm text-slate-500">
                  {selectedApplication.organization} · {APPLICATION_TYPE_LABELS[selectedApplication.applicationType]}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="flex items-center gap-1.5 text-xs text-slate-600">
                  <span>Top</span>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={rerunTopN}
                    onChange={(e) => setRerunTopN(Number(e.target.value))}
                    className="w-14 rounded border border-slate-300 px-2 py-1 text-xs"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => void handleRerunMatch()}
                  disabled={rerunning}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${rerunning ? 'animate-spin' : ''}`} />
                  <span>Re-run Match</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenInPipeline(selectedApplication.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Pipeline & Prep</span>
                </button>
              </div>
            </div>

            {reportNotice && <AlertBanner tone="info" message={reportNotice} />}

            {loadingReport ? (
              <p className="text-sm text-slate-500">Loading latest match report...</p>
            ) : matchReport ? (
              <div className="space-y-6">
                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="rounded-xl bg-slate-900 p-4 text-white">
                    <p className="text-xs text-slate-300">Skill Overlap Score</p>
                    <p className="mt-1 text-3xl font-bold">{matchReport.matchScore}%</p>
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-700">
                      <div
                        className="h-full bg-emerald-400"
                        style={{ width: `${Math.min(100, Math.max(0, matchReport.matchScore))}%` }}
                      />
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200 p-4">
                    <p className="text-xs font-medium text-slate-500">Generation Engine</p>
                    <div className="mt-2">
                      <AiModeBadge mode={matchReport.aiMode} />
                    </div>
                    <p className="mt-2 text-xs text-slate-400">
                      Generated {formatTimestamp(matchReport.generatedAt)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 p-4">
                    <p className="text-xs font-medium text-slate-500">Selected Cards</p>
                    <p className="mt-1 text-2xl font-semibold text-slate-900">
                      {matchReport.selectedCardIds.length}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">Grounded strictly in your library</p>
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-4">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-emerald-800">
                      Matched Skills ({matchReport.matchedSkills.length})
                    </h3>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {matchReport.matchedSkills.length === 0 ? (
                        <span className="text-xs text-slate-500">No overlapping skills detected yet.</span>
                      ) : (
                        matchReport.matchedSkills.map((skill) => (
                          <span
                            key={skill}
                            className="rounded-md bg-white px-2 py-0.5 text-xs font-medium text-emerald-800 ring-1 ring-emerald-200"
                          >
                            {skill}
                          </span>
                        ))
                      )}
                    </div>
                  </div>

                  <div className="rounded-lg border border-amber-200 bg-amber-50/50 p-4">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-amber-800">
                      Missing Hard Skills ({matchReport.missingSkills.length})
                    </h3>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {matchReport.missingSkills.length === 0 ? (
                        <span className="text-xs text-emerald-700">All detected JD skills covered.</span>
                      ) : (
                        matchReport.missingSkills.map((skill) => (
                          <span
                            key={skill}
                            className="rounded-md bg-white px-2 py-0.5 text-xs font-medium text-amber-900 ring-1 ring-amber-200"
                          >
                            {skill}
                          </span>
                        ))
                      )}
                    </div>
                  </div>
                </div>

                {matchReport.selectedCardIds.length > 0 && (
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Top Selected Experience Cards
                    </h3>
                    <div className="mt-2 space-y-2">
                      {matchReport.selectedCardIds.map((cardId, index) => {
                        const card = experienceById.get(cardId);
                        return (
                          <div
                            key={cardId}
                            className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-sm"
                          >
                            <span className="font-medium text-slate-900">
                              #{index + 1} {card ? card.title : `Experience Card #${cardId}`}
                            </span>
                            <span className="text-xs text-slate-500">
                              {card ? card.skills.slice(0, 4).join(', ') : 'Deleted from active library'}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-slate-900">Tailored Resume (Markdown)</h3>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleCopyMarkdown()}
                        className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                        <span>{copied ? 'Copied' : 'Copy Markdown'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          downloadMarkdownFile(
                            `resume-${selectedApplication.organization.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.md`,
                            matchReport.tailoredResumeMarkdown
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-2.5 py-1 text-xs font-medium text-white hover:bg-slate-800"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>Download .md</span>
                      </button>
                    </div>
                  </div>
                  <pre className="mt-2 max-h-96 overflow-auto whitespace-pre-wrap rounded-lg border border-slate-200 bg-slate-50 p-4 font-mono text-xs leading-relaxed text-slate-800">
                    {matchReport.tailoredResumeMarkdown}
                  </pre>
                </div>
              </div>
            ) : null}
          </section>
        )}
      </div>
    </div>
  );
}
