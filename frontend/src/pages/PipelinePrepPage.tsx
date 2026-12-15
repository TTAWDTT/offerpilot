import { useCallback, useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Clock,
  MessageSquarePlus,
  Sparkles,
  Trash2
} from 'lucide-react';
import {
  ApiClientError,
  createInterviewNote,
  deleteApplication,
  getApplicationDetail,
  listApplications,
  updateApplicationStage
} from '../api/client';
import type {
  ApplicationDetailResponse,
  ApplicationStage,
  ApplicationSummaryResponse,
  AsyncJobResponse,
  AsyncJobType
} from '../api/types';
import { AiModeBadge } from '../components/AiModeBadge';
import { AlertBanner } from '../components/AlertBanner';
import {
  ALL_STAGES,
  APPLICATION_TYPE_LABELS,
  STAGE_PRESENTATION,
  formatTimestamp,
  parseTagList,
  validateInterviewNoteInput
} from '../lib/validation';

interface PipelinePrepPageProps {
  readonly refreshToken: number;
  readonly selectedApplicationId: number | null;
  readonly onSelectApplication: (id: number | null) => void;
  readonly onOpenInMatch: (id: number) => void;
  readonly onTrackJob: (
    jobId: string,
    jobType: AsyncJobType,
    label: string,
    onTerminal?: (result: AsyncJobResponse) => void
  ) => void;
  readonly onDataChanged: () => void;
}

type ConflictState =
  | { readonly kind: 'idle' }
  | { readonly kind: 'conflict'; readonly message: string };

export function PipelinePrepPage({
  refreshToken,
  selectedApplicationId,
  onSelectApplication,
  onOpenInMatch,
  onTrackJob,
  onDataChanged
}: PipelinePrepPageProps) {
  const [applications, setApplications] = useState<readonly ApplicationSummaryResponse[]>([]);
  const [loadingBoard, setLoadingBoard] = useState<boolean>(true);
  const [offlineMode, setOfflineMode] = useState<boolean>(false);
  const [boardError, setBoardError] = useState<string | null>(null);
  const [conflict, setConflict] = useState<ConflictState>({ kind: 'idle' });
  const [movingId, setMovingId] = useState<number | null>(null);

  const [detail, setDetail] = useState<ApplicationDetailResponse | null>(null);
  const [loadingDetail, setLoadingDetail] = useState<boolean>(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [expandedQuestionKey, setExpandedQuestionKey] = useState<string | null>(null);

  const [roundName, setRoundName] = useState<string>('');
  const [notesText, setNotesText] = useState<string>('');
  const [weakTopicsText, setWeakTopicsText] = useState<string>('');
  const [selfRating, setSelfRating] = useState<string>('');
  const [noteError, setNoteError] = useState<string | null>(null);
  const [savingNote, setSavingNote] = useState<boolean>(false);

  const loadBoard = useCallback(async () => {
    setLoadingBoard(true);
    setBoardError(null);
    try {
      const data = await listApplications();
      setApplications(data);
      setOfflineMode(false);
      if (selectedApplicationId === null && data.length > 0 && data[0]) {
        onSelectApplication(data[0].id);
      }
    } catch {
      setApplications([]);
      setOfflineMode(true);
    } finally {
      setLoadingBoard(false);
    }
  }, [onSelectApplication, selectedApplicationId]);

  const loadDetail = useCallback(async (appId: number) => {
    setLoadingDetail(true);
    setDetailError(null);
    try {
      const data = await getApplicationDetail(appId);
      setDetail(data);
    } catch (err) {
      setDetail(null);
      setDetailError(err instanceof Error ? err.message : '加载岗位详情失败。');
    } finally {
      setLoadingDetail(false);
    }
  }, []);

  useEffect(() => {
    void loadBoard();
  }, [loadBoard, refreshToken]);

  useEffect(() => {
    if (selectedApplicationId === null) {
      setDetail(null);
      return;
    }
    void loadDetail(selectedApplicationId);
  }, [selectedApplicationId, loadDetail, refreshToken]);

  const handleStageChange = async (app: ApplicationSummaryResponse, nextStage: ApplicationStage) => {
    setMovingId(app.id);
    setConflict({ kind: 'idle' });
    setBoardError(null);
    try {
      const result = await updateApplicationStage(app.id, {
        stage: nextStage,
        version: app.version
      });
      await loadBoard();
      if (selectedApplicationId === app.id) {
        await loadDetail(app.id);
      }
      onDataChanged();

      if (result.prepJobId) {
        const targetId = app.id;
        onTrackJob(
          result.prepJobId,
          'INTERVIEW_PREP',
          `正在为 ${app.organization} 生成${STAGE_PRESENTATION[nextStage].label}高频题包`,
          (jobResult) => {
            if (jobResult.status === 'COMPLETED') {
              void loadBoard();
              if (selectedApplicationId === targetId) {
                void loadDetail(targetId);
              }
              onDataChanged();
            }
          }
        );
      }
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 409) {
        setConflict({
          kind: 'conflict',
          message: `${app.targetTitle} 已在其他页面更新（版本 v${app.version} 过期），请刷新后重试。`
        });
      } else {
        setBoardError(err instanceof Error ? err.message : '更新进度失败。');
      }
    } finally {
      setMovingId(null);
    }
  };

  const handleAddNote = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!detail) {
      return;
    }
    const parsedRating = selfRating.trim() === '' ? null : Number(selfRating);
    const validationError = validateInterviewNoteInput({
      roundName,
      notes: notesText,
      selfRating: parsedRating
    });
    if (validationError) {
      setNoteError(validationError);
      return;
    }

    setSavingNote(true);
    setNoteError(null);
    try {
      await createInterviewNote(detail.id, {
        roundName: roundName.trim(),
        notes: notesText.trim(),
        weakTopics: parseTagList(weakTopicsText, 15, 60),
        selfRating: parsedRating
      });
      setRoundName('');
      setNotesText('');
      setWeakTopicsText('');
      setSelfRating('');
      await loadBoard();
      await loadDetail(detail.id);
      onDataChanged();
    } catch (err) {
      setNoteError(err instanceof Error ? err.message : '保存复盘失败。');
    } finally {
      setSavingNote(false);
    }
  };

  const handleDeleteApplication = async (id: number) => {
    try {
      await deleteApplication(id);
      onSelectApplication(null);
      setDetail(null);
      await loadBoard();
      onDataChanged();
    } catch (err) {
      setDetailError(err instanceof Error ? err.message : '删除投递记录失败。');
    }
  };

  return (
    <div className="space-y-5">
      {conflict.kind === 'conflict' && (
        <AlertBanner
          tone="warning"
          title="进度冲突（HTTP 409）"
          message={conflict.message}
          actionLabel="刷新最新状态"
          onAction={() => {
            setConflict({ kind: 'idle' });
            void loadBoard();
            if (selectedApplicationId !== null) {
              void loadDetail(selectedApplicationId);
            }
          }}
        />
      )}

      {boardError && (
        <AlertBanner tone="error" message={boardError} onDismiss={() => setBoardError(null)} />
      )}

      <section className="paper-card p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-editorial text-xl font-semibold text-[#171613]">投递看板</h2>
          <p className="text-xs text-[#857e72]">进入笔试、一面或二面时自动推送专属面试题</p>
        </div>

        {loadingBoard ? (
          <p className="mt-6 text-xs text-[#857e72]">正在加载看板...</p>
        ) : offlineMode ? (
          <div className="py-10 text-center">
            <p className="font-editorial text-base font-semibold text-[#171613]">后端服务尚未连接</p>
            <p className="mt-1.5 text-xs text-[#6a5e52]">
              启动 8080 端口后端后，即可管理各阶段进度并自动生成面试题包。
            </p>
            <button
              type="button"
              onClick={() => void loadBoard()}
              className="mt-3 text-xs font-medium text-[#9c4724] hover:underline"
            >
              重新连接
            </button>
          </div>
        ) : (
          <div className="mt-4 flex gap-3 overflow-x-auto pb-2">
            {ALL_STAGES.map((stage) => {
              const stageApps = applications.filter((app) => app.stage === stage);
              const meta = STAGE_PRESENTATION[stage];
              return (
                <div
                  key={stage}
                  className="flex w-[184px] shrink-0 flex-col rounded-lg border border-[rgba(38,33,24,0.09)] bg-[rgba(38,33,24,0.03)] p-2.5"
                >
                  <div className="mb-2 flex items-center justify-between gap-1">
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${meta.badgeClass}`}>
                      {meta.shortLabel}
                    </span>
                    <span className="text-xs text-[#857e72]">{stageApps.length}</span>
                  </div>

                  <div className="space-y-2">
                    {stageApps.length === 0 ? (
                      <p className="py-5 text-center text-[11px] text-[#857e72]">空</p>
                    ) : (
                      stageApps.map((app) => {
                        const isSelected = app.id === selectedApplicationId;
                        return (
                          <div
                            key={app.id}
                            className={`rounded-lg border bg-[#fcfbf8] p-2.5 text-xs transition ${
                              isSelected
                                ? 'border-[#c96442] ring-1 ring-[#c96442]/30'
                                : 'border-[rgba(38,33,24,0.1)] hover:border-[#c96442]/45'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => onSelectApplication(app.id)}
                              className="w-full text-left"
                            >
                              <p className="font-semibold text-[#171613]">{app.targetTitle}</p>
                              <p className="text-[11px] text-[#6a5e52]">{app.organization}</p>
                              <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px] text-[#575249]">
                                <span className="rounded bg-[rgba(38,33,24,0.06)] px-1.5 py-0.5 font-medium">
                                  匹配 {app.latestMatchScore === null ? '--' : `${app.latestMatchScore}%`}
                                </span>
                                <span>题包 {app.prepPackCount}</span>
                                <span>复盘 {app.noteCount}</span>
                              </div>
                            </button>

                            <div className="mt-2 border-t border-[rgba(38,33,24,0.08)] pt-2">
                              <select
                                aria-label={`调整 ${app.targetTitle} 阶段`}
                                value={app.stage}
                                disabled={movingId === app.id}
                                onChange={(e) => {
                                  const next = ALL_STAGES.find((s) => s === e.target.value);
                                  if (next) {
                                    void handleStageChange(app, next);
                                  }
                                }}
                                className="paper-input w-full px-2 py-1 text-[11px]"
                              >
                                {ALL_STAGES.map((optionStage) => (
                                  <option key={optionStage} value={optionStage}>
                                    移至：{STAGE_PRESENTATION[optionStage].label}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {detailError && <AlertBanner tone="error" message={detailError} />}

      {loadingDetail ? (
        <div className="paper-card py-10 text-center text-xs text-[#857e72]">正在加载岗位详情...</div>
      ) : detail ? (
        <div className="grid gap-5 lg:grid-cols-12">
          <section className="paper-card space-y-4 p-5 lg:col-span-7">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[rgba(38,33,24,0.09)] pb-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-editorial text-xl font-semibold text-[#171613]">
                    {detail.targetTitle}
                  </h3>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${STAGE_PRESENTATION[detail.stage].badgeClass}`}
                  >
                    {STAGE_PRESENTATION[detail.stage].label}
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#6a5e52]">
                  {detail.organization} · {APPLICATION_TYPE_LABELS[detail.applicationType]}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onOpenInMatch(detail.id)}
                  className="rounded-lg border border-[rgba(38,33,24,0.16)] bg-[#fcfbf8] px-3 py-1.5 text-xs font-medium text-[#3f3b34] hover:border-[#c96442]/50"
                >
                  查看定制简历
                </button>
                <button
                  type="button"
                  onClick={() => void handleDeleteApplication(detail.id)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#c96442]/30 px-2.5 py-1.5 text-xs font-medium text-[#9c4724] hover:bg-[#fbf0eb]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>删除</span>
                </button>
              </div>
            </div>

            {detail.stage === 'REJECTED' && (
              <AlertBanner
                tone="info"
                message="已归档复盘，可在右侧记下薄弱知识点供后续复习。"
              />
            )}

            <div>
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[#c96442]" />
                <h4 className="font-editorial text-base font-semibold text-[#171613]">
                  专属面试题包（{detail.prepPacks.length}）
                </h4>
              </div>

              {detail.prepPacks.length === 0 ? (
                <p className="mt-2 rounded-lg border border-dashed border-[rgba(38,33,24,0.16)] p-4 text-xs text-[#6a5e52]">
                  暂未生成面试题。将该岗位移至“笔试”“一面”或“二面”后会自动生成。
                </p>
              ) : (
                <div className="mt-3 space-y-4">
                  {detail.prepPacks.map((pack) => (
                    <div
                      key={pack.id}
                      className="rounded-lg border border-[rgba(38,33,24,0.1)] bg-[rgba(38,33,24,0.03)] p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${STAGE_PRESENTATION[pack.triggerStage].badgeClass}`}
                          >
                            {STAGE_PRESENTATION[pack.triggerStage].label}
                          </span>
                          <AiModeBadge mode={pack.aiMode} />
                        </div>
                        <span className="text-xs text-[#857e72]">{formatTimestamp(pack.generatedAt)}</span>
                      </div>

                      <div className="mt-3 space-y-2">
                        {pack.questions.map((item, idx) => {
                          const key = `${pack.id}-${idx}`;
                          const expanded = expandedQuestionKey === key;
                          return (
                            <div
                              key={key}
                              className="rounded-lg border border-[rgba(38,33,24,0.1)] bg-[#fcfbf8]"
                            >
                              <button
                                type="button"
                                onClick={() => setExpandedQuestionKey(expanded ? null : key)}
                                className="flex w-full items-start justify-between gap-2 px-3 py-2.5 text-left"
                              >
                                <div>
                                  <span className="inline-block rounded bg-[rgba(201,100,66,0.12)] px-1.5 py-0.5 text-[10px] font-semibold text-[#9c4724]">
                                    {item.focusTopic}
                                  </span>
                                  <p className="mt-1 text-sm font-medium text-[#171613]">
                                    {idx + 1}. {item.question}
                                  </p>
                                </div>
                                {expanded ? (
                                  <ChevronDown className="mt-1 h-4 w-4 shrink-0 text-[#857e72]" />
                                ) : (
                                  <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-[#857e72]" />
                                )}
                              </button>
                              {expanded && (
                                <div className="space-y-2 border-t border-[rgba(38,33,24,0.08)] px-3 py-2.5 text-xs text-[#575249]">
                                  <p>
                                    <span className="font-semibold text-[#171613]">考察点：</span>
                                    {item.rationale}
                                  </p>
                                  <p>
                                    <span className="font-semibold text-[#171613]">作答思路：</span>
                                    {item.suggestedApproach}
                                  </p>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          <div className="space-y-5 lg:col-span-5">
            <section className="paper-card p-5">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-[#6a5e52]" />
                <h4 className="font-editorial text-base font-semibold text-[#171613]">进度记录</h4>
              </div>
              <ol className="mt-3 space-y-2 text-xs">
                {detail.stageHistory.map((entry) => (
                  <li
                    key={entry.id}
                    className="flex items-center justify-between rounded-md bg-[rgba(38,33,24,0.04)] px-3 py-2"
                  >
                    <span className="font-medium text-[#171613]">
                      {entry.fromStage ? `${STAGE_PRESENTATION[entry.fromStage].label} → ` : '创建：'}
                      {STAGE_PRESENTATION[entry.toStage].label}
                    </span>
                    <span className="text-[#857e72]">{formatTimestamp(entry.changedAt)}</span>
                  </li>
                ))}
              </ol>
            </section>

            <section className="paper-card space-y-4 p-5">
              <div className="flex items-center gap-2">
                <MessageSquarePlus className="h-4 w-4 text-[#6a5e52]" />
                <h4 className="font-editorial text-base font-semibold text-[#171613]">
                  面试复盘（{detail.notes.length}）
                </h4>
              </div>

              <form
                onSubmit={handleAddNote}
                className="space-y-3 border-b border-[rgba(38,33,24,0.09)] pb-4"
              >
                {noteError && <AlertBanner tone="error" message={noteError} />}
                <div className="grid gap-2.5 sm:grid-cols-3">
                  <input
                    type="text"
                    required
                    value={roundName}
                    onChange={(e) => setRoundName(e.target.value)}
                    placeholder="轮次（如：技术一面）"
                    className="paper-input px-3 py-1.5 text-xs sm:col-span-2"
                  />
                  <select
                    value={selfRating}
                    onChange={(e) => setSelfRating(e.target.value)}
                    className="paper-input px-2 py-1.5 text-xs"
                  >
                    <option value="">自评</option>
                    <option value="5">5 分 · 很好</option>
                    <option value="4">4 分 · 较好</option>
                    <option value="3">3 分 · 一般</option>
                    <option value="2">2 分 · 欠佳</option>
                    <option value="1">1 分 · 困难</option>
                  </select>
                </div>
                <textarea
                  required
                  rows={3}
                  value={notesText}
                  onChange={(e) => setNotesText(e.target.value)}
                  placeholder="记录面试官追问、卡壳点与后续补强计划..."
                  className="paper-input w-full px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  value={weakTopicsText}
                  onChange={(e) => setWeakTopicsText(e.target.value)}
                  placeholder="薄弱知识点（逗号分隔，如：JVM GC，Redis 集群）"
                  className="paper-input w-full px-3 py-1.5 text-xs"
                />
                <button
                  type="submit"
                  disabled={savingNote}
                  className="rounded-lg bg-[#22201c] px-3.5 py-1.5 text-xs font-medium text-[#f8f6f0] hover:bg-[#c96442] disabled:opacity-50"
                >
                  {savingNote ? '保存中...' : '保存复盘'}
                </button>
              </form>

              {detail.notes.length === 0 ? (
                <p className="text-xs text-[#857e72]">暂无面试复盘记录。</p>
              ) : (
                <div className="space-y-3">
                  {detail.notes.map((note) => (
                    <article
                      key={note.id}
                      className="rounded-lg border border-[rgba(38,33,24,0.1)] bg-[#fffefb] p-3 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#171613]">{note.roundName}</span>
                        <span className="text-[#857e72]">
                          {note.selfRating !== null ? `自评 ${note.selfRating}/5 · ` : ''}
                          {formatTimestamp(note.createdAt)}
                        </span>
                      </div>
                      <p className="mt-1.5 whitespace-pre-wrap text-[#3f3b34]">{note.notes}</p>
                      {note.weakTopics.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {note.weakTopics.map((topic) => (
                            <span
                              key={topic}
                              className="rounded bg-[rgba(201,100,66,0.12)] px-2 py-0.5 text-[11px] font-medium text-[#9c4724]"
                            >
                              {topic}
                            </span>
                          ))}
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      ) : null}
    </div>
  );
}
