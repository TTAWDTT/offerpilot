import { useCallback, useEffect, useState } from 'react';
import {
  Accordion,
  AccordionItem,
  Button,
  Card,
  CardBody,
  CardHeader,
  Chip,
  Divider,
  Input,
  Select,
  SelectItem,
  Spinner,
  Textarea
} from '@heroui/react';
import { Clock, Kanban, MessageSquarePlus, Sparkles, Trash2 } from 'lucide-react';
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

const RATING_OPTIONS: ReadonlyArray<{ readonly key: string; readonly label: string }> = [
  { key: '5', label: '5 分 · 很好' },
  { key: '4', label: '4 分 · 较好' },
  { key: '3', label: '3 分 · 一般' },
  { key: '2', label: '2 分 · 欠佳' },
  { key: '1', label: '1 分 · 困难' }
];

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

  const handleAddNote = async () => {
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
    <div className="space-y-6">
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

      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold text-foreground">投递看板</h2>
        <span className="text-tiny text-default-500">进入笔试、一面或二面时自动推送专属面试题</span>
      </div>

      {loadingBoard ? (
        <Card shadow="sm" className="border border-default-200/80">
          <CardBody className="flex flex-row items-center justify-center gap-3 py-12">
            <Spinner size="sm" />
            <span className="text-small text-default-500">正在加载看板...</span>
          </CardBody>
        </Card>
      ) : offlineMode ? (
        <Card shadow="sm" className="border border-default-200/80">
          <CardBody className="items-center gap-2 py-12 text-center">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-default-100 text-default-500">
              <Kanban className="h-5 w-5" />
            </div>
            <p className="text-medium font-semibold text-foreground">后端服务尚未连接</p>
            <p className="max-w-md text-small text-default-500">
              启动 8080 端口后端后，即可管理各阶段进度并自动生成面试题包。
            </p>
            <Button
              size="sm"
              color="primary"
              variant="flat"
              className="mt-2"
              onPress={() => void loadBoard()}
            >
              重新连接
            </Button>
          </CardBody>
        </Card>
      ) : (
        <div className="grid gap-3 overflow-x-auto pb-2 md:grid-cols-2 xl:grid-cols-7">
          {ALL_STAGES.map((stage) => {
            const stageApps = applications.filter((app) => app.stage === stage);
            const meta = STAGE_PRESENTATION[stage];
            return (
              <div
                key={stage}
                className="flex min-w-[165px] flex-col rounded-2xl bg-default-100/80 p-2.5"
              >
                <div className="mb-2.5 flex items-center justify-between px-1">
                  <Chip size="sm" variant="flat" color={meta.chipColor}>
                    {meta.shortLabel}
                  </Chip>
                  <span className="text-tiny font-medium text-default-500">{stageApps.length}</span>
                </div>

                <div className="space-y-2">
                  {stageApps.length === 0 ? (
                    <p className="py-6 text-center text-tiny text-default-400">暂无</p>
                  ) : (
                    stageApps.map((app) => {
                      const isSelected = app.id === selectedApplicationId;
                      return (
                        <Card
                          key={app.id}
                          shadow="sm"
                          className={`border ${
                            isSelected ? 'border-primary ring-2 ring-primary/20' : 'border-default-200/70'
                          }`}
                        >
                          <CardBody className="gap-2 p-2.5">
                            <button
                              type="button"
                              onClick={() => onSelectApplication(app.id)}
                              className="w-full text-left"
                            >
                              <p className="text-small font-semibold text-foreground">
                                {app.targetTitle}
                              </p>
                              <p className="text-tiny text-default-500">{app.organization}</p>
                              <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-default-500">
                                <Chip size="sm" variant="flat" className="h-5 px-1 text-[11px]">
                                  {app.latestMatchScore === null ? '--' : `${app.latestMatchScore}%`}
                                </Chip>
                                <span>题 {app.prepPackCount}</span>
                                <span>记 {app.noteCount}</span>
                              </div>
                            </button>

                            <Select
                              aria-label={`调整 ${app.targetTitle} 阶段`}
                              size="sm"
                              variant="bordered"
                              isDisabled={movingId === app.id}
                              selectedKeys={[app.stage]}
                              onSelectionChange={(keys) => {
                                if (keys === 'all') {
                                  return;
                                }
                                const first = Array.from(keys)[0];
                                const next = ALL_STAGES.find((s) => s === String(first));
                                if (next && next !== app.stage) {
                                  void handleStageChange(app, next);
                                }
                              }}
                            >
                              {ALL_STAGES.map((optionStage) => (
                                <SelectItem key={optionStage}>
                                  {STAGE_PRESENTATION[optionStage].label}
                                </SelectItem>
                              ))}
                            </Select>
                          </CardBody>
                        </Card>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {detailError && <AlertBanner tone="error" message={detailError} />}

      {loadingDetail ? (
        <Card shadow="sm" className="border border-default-200/80">
          <CardBody className="flex flex-row items-center justify-center gap-3 py-10">
            <Spinner size="sm" />
            <span className="text-small text-default-500">正在加载岗位详情...</span>
          </CardBody>
        </Card>
      ) : detail ? (
        <div className="grid gap-6 lg:grid-cols-12">
          <Card shadow="sm" className="border border-default-200/80 lg:col-span-7">
            <CardHeader className="flex flex-wrap items-start justify-between gap-3 px-5 pt-5">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-lg font-semibold text-foreground">{detail.targetTitle}</h3>
                  <Chip
                    size="sm"
                    variant="flat"
                    color={STAGE_PRESENTATION[detail.stage].chipColor}
                  >
                    {STAGE_PRESENTATION[detail.stage].label}
                  </Chip>
                </div>
                <p className="mt-1 text-small text-default-500">
                  {detail.organization} · {APPLICATION_TYPE_LABELS[detail.applicationType]}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button size="sm" variant="flat" onPress={() => onOpenInMatch(detail.id)}>
                  查看定制简历
                </Button>
                <Button
                  size="sm"
                  color="danger"
                  variant="flat"
                  startContent={<Trash2 className="h-3.5 w-3.5" />}
                  onPress={() => void handleDeleteApplication(detail.id)}
                >
                  删除
                </Button>
              </div>
            </CardHeader>

            <Divider />

            <CardBody className="space-y-4 p-5">
              {detail.stage === 'REJECTED' && (
                <AlertBanner
                  tone="info"
                  message="已归档复盘，可在右侧记下薄弱知识点供后续复习。"
                />
              )}

              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-primary" />
                <h4 className="text-medium font-semibold text-foreground">
                  专属面试题包（{detail.prepPacks.length}）
                </h4>
              </div>

              {detail.prepPacks.length === 0 ? (
                <p className="rounded-xl bg-default-100/70 p-4 text-small text-default-500">
                  暂未生成面试题。将该岗位移至「笔试」「一面」或「二面」后会自动生成。
                </p>
              ) : (
                <div className="space-y-4">
                  {detail.prepPacks.map((pack) => (
                    <div key={pack.id} className="space-y-2.5 rounded-2xl bg-default-50 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <Chip
                            size="sm"
                            variant="flat"
                            color={STAGE_PRESENTATION[pack.triggerStage].chipColor}
                          >
                            {STAGE_PRESENTATION[pack.triggerStage].label}
                          </Chip>
                          <AiModeBadge mode={pack.aiMode} />
                        </div>
                        <span className="text-tiny text-default-400">
                          {formatTimestamp(pack.generatedAt)}
                        </span>
                      </div>

                      <Accordion variant="splitted" selectionMode="multiple">
                        {pack.questions.map((item, idx) => (
                          <AccordionItem
                            key={`${pack.id}-${idx}`}
                            aria-label={item.question}
                            title={
                              <span className="text-small font-medium text-foreground">
                                {idx + 1}. {item.question}
                              </span>
                            }
                            subtitle={
                              <Chip size="sm" variant="flat" color="primary" className="mt-1">
                                {item.focusTopic}
                              </Chip>
                            }
                          >
                            <div className="space-y-2 pb-2 text-small text-default-600">
                              <p>
                                <span className="font-semibold text-foreground">考察点：</span>
                                {item.rationale}
                              </p>
                              <p>
                                <span className="font-semibold text-foreground">作答思路：</span>
                                {item.suggestedApproach}
                              </p>
                            </div>
                          </AccordionItem>
                        ))}
                      </Accordion>
                    </div>
                  ))}
                </div>
              )}
            </CardBody>
          </Card>

          <div className="space-y-6 lg:col-span-5">
            <Card shadow="sm" className="border border-default-200/80">
              <CardHeader className="gap-2 px-5 pt-5">
                <Clock className="h-4 w-4 text-default-500" />
                <h4 className="text-medium font-semibold text-foreground">进度记录</h4>
              </CardHeader>
              <CardBody className="space-y-2 px-5 pb-5 pt-1">
                {detail.stageHistory.map((entry) => (
                  <div
                    key={entry.id}
                    className="flex items-center justify-between rounded-xl bg-default-100/70 px-3 py-2 text-small"
                  >
                    <span className="font-medium text-foreground">
                      {entry.fromStage ? `${STAGE_PRESENTATION[entry.fromStage].label} → ` : '创建：'}
                      {STAGE_PRESENTATION[entry.toStage].label}
                    </span>
                    <span className="text-tiny text-default-400">
                      {formatTimestamp(entry.changedAt)}
                    </span>
                  </div>
                ))}
              </CardBody>
            </Card>

            <Card shadow="sm" className="border border-default-200/80">
              <CardHeader className="gap-2 px-5 pt-5">
                <MessageSquarePlus className="h-4 w-4 text-default-500" />
                <h4 className="text-medium font-semibold text-foreground">
                  面试复盘（{detail.notes.length}）
                </h4>
              </CardHeader>
              <CardBody className="space-y-4 px-5 pb-5 pt-1">
                {noteError && <AlertBanner tone="error" message={noteError} />}

                <div className="space-y-3">
                  <div className="grid gap-2.5 sm:grid-cols-3">
                    <Input
                      size="sm"
                      variant="bordered"
                      placeholder="轮次（如：技术一面）"
                      className="sm:col-span-2"
                      value={roundName}
                      onValueChange={setRoundName}
                    />
                    <Select
                      aria-label="面试自评"
                      size="sm"
                      variant="bordered"
                      placeholder="自评"
                      selectedKeys={selfRating ? [selfRating] : []}
                      onSelectionChange={(keys) => {
                        if (keys === 'all') {
                          return;
                        }
                        const first = Array.from(keys)[0];
                        setSelfRating(first !== undefined ? String(first) : '');
                      }}
                    >
                      {RATING_OPTIONS.map((opt) => (
                        <SelectItem key={opt.key}>{opt.label}</SelectItem>
                      ))}
                    </Select>
                  </div>
                  <Textarea
                    size="sm"
                    variant="bordered"
                    minRows={3}
                    placeholder="记录面试官追问、卡壳点与后续补强计划..."
                    value={notesText}
                    onValueChange={setNotesText}
                  />
                  <Input
                    size="sm"
                    variant="bordered"
                    placeholder="薄弱知识点（逗号分隔，如：JVM GC，Redis 集群）"
                    value={weakTopicsText}
                    onValueChange={setWeakTopicsText}
                  />
                  <Button
                    size="sm"
                    color="primary"
                    isLoading={savingNote}
                    onPress={() => void handleAddNote()}
                  >
                    保存复盘
                  </Button>
                </div>

                <Divider />

                {detail.notes.length === 0 ? (
                  <p className="text-tiny text-default-400">暂无面试复盘记录。</p>
                ) : (
                  <div className="space-y-3">
                    {detail.notes.map((note) => (
                      <div
                        key={note.id}
                        className="rounded-xl border border-default-200 p-3 text-small"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-foreground">{note.roundName}</span>
                          <span className="text-tiny text-default-400">
                            {note.selfRating !== null ? `自评 ${note.selfRating}/5 · ` : ''}
                            {formatTimestamp(note.createdAt)}
                          </span>
                        </div>
                        <p className="mt-1.5 whitespace-pre-wrap text-small text-default-700">
                          {note.notes}
                        </p>
                        {note.weakTopics.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {note.weakTopics.map((topic) => (
                              <Chip key={topic} size="sm" variant="flat" color="warning">
                                {topic}
                              </Chip>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </CardBody>
            </Card>
          </div>
        </div>
      ) : null}
    </div>
  );
}
