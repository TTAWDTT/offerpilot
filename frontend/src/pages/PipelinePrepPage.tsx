import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  Accordion,
  AccordionItem,
  Button,
  Card,
  CardBody,
  CardFooter,
  CardHeader,
  Chip,
  Divider,
  Input,
  Select,
  SelectItem,
  Spinner,
  Tab,
  Tabs,
  Textarea
} from '@heroui/react';
import { ArrowUpRight, BookOpen, NotebookPen, Trash2 } from 'lucide-react';
import {
  ApiClientError,
  createInterviewNote,
  deleteApplication,
  getApplicationDetail,
  updateApplicationStage
} from '../api/client';
import type {
  ApplicationDetailResponse,
  ApplicationStage,
  ApplicationSummaryResponse
} from '../api/types';
import { AiModeBadge } from '../components/AiModeBadge';
import type { TrackJob } from '../hooks/useJobPoller';
import { AlertBanner } from '../components/AlertBanner';
import { EmptyState } from '../components/EmptyState';
import {
  ALL_STAGES,
  APPLICATION_TYPE_LABELS,
  STAGE_PRESENTATION,
  formatAiModeLabel,
  formatTimestamp,
  parseTagList,
  validateInterviewNoteInput
} from '../lib/validation';

interface PipelinePrepPageProps {
  readonly applications: readonly ApplicationSummaryResponse[] | null | undefined;
  readonly refreshToken: number;
  readonly selectedApplicationId: number | null;
  readonly onSelectApplication: (id: number | null) => void;
  readonly onOpenInMatch: (id: number) => void;
  readonly onBrowseJobs: () => void;
  readonly onTrackJob: TrackJob;
  readonly onDataChanged: () => void;
}

interface NoteDraft {
  readonly roundName: string;
  readonly notes: string;
  readonly weakTopics: string;
  readonly selfRating: string;
}

const EMPTY_DRAFT: NoteDraft = { roundName: '', notes: '', weakTopics: '', selfRating: '' };

function stageColor(stage: ApplicationStage) {
  return stage === 'OFFER' ? 'primary' : STAGE_PRESENTATION[stage].chipColor;
}

export function PipelinePrepPage({
  applications,
  refreshToken,
  selectedApplicationId,
  onSelectApplication,
  onOpenInMatch,
  onBrowseJobs,
  onTrackJob,
  onDataChanged
}: PipelinePrepPageProps) {
  const [boardError, setBoardError] = useState<string | null>(null);
  const [conflict, setConflict] = useState<string | null>(null);
  const [movingId, setMovingId] = useState<number | null>(null);
  const [drafts, setDrafts] = useState<Record<number, NoteDraft>>({});
  const boardRef = useRef<HTMLDivElement>(null);
  const selectedCard = useRef<HTMLDivElement>(null);
  const selected = applications?.find((app) => app.id === selectedApplicationId) ?? applications?.[0];

  useLayoutEffect(() => {
    const board = boardRef.current;
    const card = selectedCard.current;
    if (!board || !card) return;
    const viewport = board.getBoundingClientRect();
    const item = card.getBoundingClientRect();
    // Native scrollIntoView also scrolls the document when the board is partly offscreen.
    board.scrollBy({
      left: Math.min(0, item.left - viewport.left) + Math.max(0, item.right - viewport.right),
      top: Math.min(0, item.top - viewport.top) + Math.max(0, item.bottom - viewport.bottom)
    });
  }, [selected?.id, selected?.stage]);

  const handleStageChange = async (app: ApplicationSummaryResponse, nextStage: ApplicationStage) => {
    setMovingId(app.id);
    setConflict(null);
    setBoardError(null);
    try {
      const result = await updateApplicationStage(app.id, {
        stage: nextStage,
        version: app.version
      });
      onSelectApplication(app.id);
      onDataChanged();

      if (result.prepJobId) {
        onTrackJob(
          result.prepJobId,
          'INTERVIEW_PREP',
          `${app.organization} · 生成${STAGE_PRESENTATION[nextStage].label}练习题`
        );
      }
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 409) {
        setConflict(`${app.organization}的${app.targetTitle}进度已有更新，请刷新后重试。`);
      } else {
        setBoardError(err instanceof Error ? err.message : '更新进度失败。');
      }
    } finally {
      setMovingId(null);
    }
  };

  const handleDeleteApplication = async (app: ApplicationSummaryResponse) => {
    if (!window.confirm(`删除「${app.organization} · ${app.targetTitle}」的投递记录？相关简历、练习题和复盘也将删除。`)) {
      return;
    }
    try {
      await deleteApplication(app.id);
      onSelectApplication(null);
      onDataChanged();
    } catch (err) {
      setBoardError(err instanceof Error ? err.message : '删除投递记录失败。');
    }
  };

  return (
    <div className="min-w-0 space-y-5">
      <div className="flex items-baseline justify-between gap-3">
        <h1 className="page-title">投递看板</h1>
        {applications && applications.length > 0 && (
          <span className="text-sm tabular-nums text-default-500">共 {applications.length} 个岗位</span>
        )}
      </div>

      {conflict && (
        <AlertBanner
          tone="warning"
          message={conflict}
          actionLabel="刷新进度"
          onAction={() => {
            setConflict(null);
            onDataChanged();
          }}
        />
      )}
      {boardError && (
        <AlertBanner tone="error" message={boardError} onDismiss={() => setBoardError(null)} />
      )}

      {applications === null ? (
        <EmptyState title="暂时无法加载投递记录" action="重新连接" onAction={onDataChanged} />
      ) : !applications ? (
        <div className="flex justify-center py-12">
          <Spinner size="sm" aria-label="正在加载投递记录" />
        </div>
      ) : !selected ? (
        <EmptyState title="还没有投递记录" action="浏览岗位" onAction={onBrowseJobs} />
      ) : (
        <>
          <Tabs
            aria-label="选择投递阶段"
            fullWidth
            className="sm:hidden"
            classNames={{ tabList: 'gap-0', tab: 'px-0' }}
            size="sm"
            selectedKey={selected.stage}
            onSelectionChange={(key) => {
              const first = applications.find((app) => app.stage === key);
              if (first) onSelectApplication(first.id);
            }}
          >
            {ALL_STAGES.filter((stage) => applications.some((app) => app.stage === stage)).map((stage) => (
              <Tab key={stage} title={STAGE_PRESENTATION[stage].shortLabel} />
            ))}
          </Tabs>

          <div
            ref={boardRef}
            aria-label="投递阶段"
            className="grid max-h-64 grid-cols-1 gap-3 overflow-auto p-1 pb-3 sm:max-h-96 sm:snap-x sm:auto-cols-[minmax(10rem,1fr)] sm:grid-flow-col sm:grid-cols-none xl:auto-cols-fr"
          >
            {ALL_STAGES.map((stage) => {
              const items = applications.filter((app) => app.stage === stage);
              // Mobile stages share one grid cell so the tallest column sets a stable height.
              return (
                <section
                  key={stage}
                  className={`min-w-0 snap-start space-y-3 max-sm:col-start-1 max-sm:row-start-1 ${
                    !items.length ? 'hidden xl:block' : stage !== selected.stage
                      ? 'max-sm:invisible max-sm:max-h-60 max-sm:overflow-hidden'
                      : ''
                  }`}
                >
                  <h2 className="hidden items-center justify-between gap-2 pr-1 sm:flex">
                    <Chip size="sm" variant="flat" color={stageColor(stage)}>
                      {STAGE_PRESENTATION[stage].shortLabel}
                    </Chip>
                    <span className="text-small tabular-nums text-default-500">{items.length}</span>
                  </h2>
                  {items.map((app) => {
                    const current = app.id === selected.id;
                    return (
                      <Card
                        key={app.id}
                        ref={current ? selectedCard : null}
                        shadow="sm"
                        className={`flex-row items-center sm:flex-col sm:items-stretch ${current ? 'ring-2 ring-primary' : ''}`}
                      >
                        <CardBody
                          as="button"
                          aria-pressed={current}
                          onClick={() => onSelectApplication(app.id)}
                          className="min-w-0 gap-1 text-left"
                        >
                          <span className="truncate text-small font-semibold">{app.organization}</span>
                          <span className="line-clamp-2 text-small leading-5 text-default-600 sm:h-10">
                            {app.targetTitle}
                          </span>
                          {app.latestMatchScore !== null && (
                            <span className="mt-1 flex flex-wrap items-baseline gap-x-2 text-tiny">
                              <span className="font-medium tabular-nums text-primary">{app.latestMatchScore}% 匹配</span>
                              {app.latestMatchAiMode && (
                                <span className="text-default-500">{formatAiModeLabel(app.latestMatchAiMode)}</span>
                              )}
                            </span>
                          )}
                          {(app.prepPackCount > 0 || app.noteCount > 0) && (
                            <span className="mt-1 flex items-center gap-3 text-tiny text-default-500">
                              {app.prepPackCount > 0 && (
                                <span className="flex items-center gap-1" title="练习题组">
                                  <BookOpen size={13} />{app.prepPackCount}
                                </span>
                              )}
                              {app.noteCount > 0 && (
                                <span className="flex items-center gap-1" title="面试复盘">
                                  <NotebookPen size={13} />{app.noteCount}
                                </span>
                              )}
                            </span>
                          )}
                        </CardBody>
                        <CardFooter className="w-32 shrink-0 sm:w-full sm:pt-0">
                          <Select
                            aria-label={`调整 ${app.targetTitle} 阶段`}
                            size="sm"
                            popoverProps={{ style: { minWidth: 128 } }}
                            renderValue={() => '调整阶段'}
                            isLoading={movingId === app.id}
                            isDisabled={movingId === app.id}
                            disallowEmptySelection
                            selectedKeys={[app.stage]}
                            onChange={(event) => {
                              const next = ALL_STAGES.find((stage) => stage === event.target.value);
                              if (next && next !== app.stage) {
                                void handleStageChange(app, next);
                              }
                            }}
                          >
                            {ALL_STAGES.map((option) => (
                              <SelectItem key={option}>{STAGE_PRESENTATION[option].label}</SelectItem>
                            ))}
                          </Select>
                        </CardFooter>
                      </Card>
                    );
                  })}
                </section>
              );
            })}
          </div>

          <ApplicationDetails
            application={selected}
            refreshToken={refreshToken}
            draft={drafts[selected.id] ?? EMPTY_DRAFT}
            onDraftChange={(draft) => setDrafts((prev) => ({ ...prev, [selected.id]: draft }))}
            onDataChanged={onDataChanged}
            onOpenInMatch={() => onOpenInMatch(selected.id)}
            onDelete={() => void handleDeleteApplication(selected)}
          />
        </>
      )}
    </div>
  );
}

interface ApplicationDetailsProps {
  readonly application: ApplicationSummaryResponse;
  readonly refreshToken: number;
  readonly draft: NoteDraft;
  readonly onDraftChange: (draft: NoteDraft) => void;
  readonly onDataChanged: () => void;
  readonly onOpenInMatch: () => void;
  readonly onDelete: () => void;
}

function ApplicationDetails({
  application,
  refreshToken,
  draft,
  onDraftChange,
  onDataChanged,
  onOpenInMatch,
  onDelete
}: ApplicationDetailsProps) {
  const [detail, setDetail] = useState<ApplicationDetailResponse | null>(null);
  const [failedId, setFailedId] = useState<number | null>(null);
  const pending = detail?.id !== application.id;

  useEffect(() => {
    let active = true;
    void getApplicationDetail(application.id).then(
      (data) => {
        if (active) {
          setDetail(data);
          setFailedId(null);
        }
      },
      () => {
        if (active) {
          setFailedId(application.id);
        }
      }
    );
    return () => {
      active = false;
    };
  }, [application.id, refreshToken]);

  return (
    <Card as="section" shadow="sm">
      <CardHeader className="flex-wrap justify-between gap-3 p-4 sm:px-6 sm:py-5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold">{application.targetTitle}</h2>
            <Chip size="sm" variant="flat" color={stageColor(application.stage)}>
              {STAGE_PRESENTATION[application.stage].label}
            </Chip>
          </div>
          <p className="mt-1 text-small text-default-500">
            {application.organization} · {APPLICATION_TYPE_LABELS[application.applicationType]}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="flat" color="primary" endContent={<ArrowUpRight size={15} />} onPress={onOpenInMatch}>
            查看定制简历
          </Button>
          <Button
            isIconOnly
            aria-label="删除投递记录"
            size="sm"
            variant="light"
            color="danger"
            onPress={onDelete}
          >
            <Trash2 size={16} />
          </Button>
        </div>
      </CardHeader>
      <Divider />
      {failedId === application.id ? (
        <EmptyState title="暂时无法加载岗位详情" action="重试" onAction={onDataChanged} />
      ) : (
        <CardBody className="grid gap-6 p-4 sm:p-6 lg:grid-cols-[1.35fr_1fr] lg:gap-10">
          <div className="relative min-h-16 min-w-0" aria-busy={pending}>
            {pending && (
              <div className="deferred-loading absolute inset-x-0 top-5 flex justify-center">
                <Spinner size="sm" aria-label="正在加载岗位详情" />
              </div>
            )}
            {/* Keep the previous layout while loading without exposing another application’s data. */}
            {detail && (
              <div className={pending ? 'invisible space-y-6' : 'content-enter space-y-6'}>
                <div>
                  <h3 className="text-base font-semibold">进度记录</h3>
                  <ol className="mt-3 flex flex-wrap gap-x-6 gap-y-3">
                    {detail.stageHistory.map((entry) => (
                      <li key={entry.id} className="flex flex-col items-start gap-1">
                        <Chip size="sm" variant="dot" color={stageColor(entry.toStage)}>
                          {STAGE_PRESENTATION[entry.toStage].label}
                        </Chip>
                        <time className="text-xs text-default-500" dateTime={entry.changedAt}>
                          {formatTimestamp(entry.changedAt)}
                        </time>
                      </li>
                    ))}
                  </ol>
                </div>

                {detail.prepPacks.length === 0 ? (
                  <div className="space-y-3">
                    <h3 className="text-base font-semibold">岗位描述</h3>
                    <p className="max-h-56 overflow-y-auto whitespace-pre-wrap text-sm leading-6 text-default-600">
                      {detail.description}
                    </p>
                    {(detail.stage === 'SAVED' || detail.stage === 'APPLIED') && (
                      <p className="text-xs text-default-500">进入笔试或面试阶段后自动生成练习题。</p>
                    )}
                  </div>
                ) : (
                  detail.prepPacks.map((pack) => (
                    <div key={pack.id}>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-semibold">
                          {STAGE_PRESENTATION[pack.triggerStage].label}练习题
                        </h3>
                        <AiModeBadge mode={pack.aiMode} />
                        <time className="ml-auto text-xs text-default-500" dateTime={pack.generatedAt}>
                          {formatTimestamp(pack.generatedAt)}
                        </time>
                      </div>
                      <Accordion selectionMode="multiple">
                        {pack.questions.map((question, index) => (
                          <AccordionItem
                            key={index}
                            aria-label={question.question}
                            title={`${index + 1}. ${question.question}`}
                            subtitle={question.focusTopic}
                          >
                            <div className="space-y-2 pb-2 text-sm leading-6 text-default-600">
                              <p><strong className="mr-2 text-foreground">考察点</strong>{question.rationale}</p>
                              <p><strong className="mr-2 text-foreground">作答思路</strong>{question.suggestedApproach}</p>
                            </div>
                          </AccordionItem>
                        ))}
                      </Accordion>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
          <div className="min-w-0">
            <h3 className="text-base font-semibold">面试复盘</h3>
            <InterviewNoteForm
              key={application.id}
              application={application}
              draft={draft}
              onDraftChange={onDraftChange}
              onDataChanged={onDataChanged}
            />
            {detail?.notes.map((note) => (
              <article key={note.id} className={`mt-5 space-y-2 border-t border-default-200 pt-4 text-sm ${pending ? 'invisible' : 'content-enter'}`}>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h4 className="font-medium">{note.roundName}</h4>
                  <span className="text-xs text-default-500">
                    {note.selfRating !== null && `自评 ${note.selfRating}/5 · `}
                    {formatTimestamp(note.createdAt)}
                  </span>
                </div>
                <p className="whitespace-pre-wrap leading-6">{note.notes}</p>
                {note.weakTopics.length > 0 && (
                  <p className="text-xs text-default-500">薄弱知识点　{note.weakTopics.join('、')}</p>
                )}
              </article>
            ))}
          </div>
        </CardBody>
      )}
    </Card>
  );
}

function InterviewNoteForm({
  application,
  draft,
  onDraftChange,
  onDataChanged
}: Pick<ApplicationDetailsProps, 'application' | 'draft' | 'onDraftChange' | 'onDataChanged'>) {
  const [noteError, setNoteError] = useState<string | null>(null);
  const [savingNote, setSavingNote] = useState(false);

  const handleAddNote = async () => {
    const selfRating = draft.selfRating ? Number(draft.selfRating) : null;
    const validationError = validateInterviewNoteInput({ ...draft, selfRating });
    if (validationError) {
      setNoteError(validationError);
      return;
    }

    setSavingNote(true);
    setNoteError(null);
    try {
      await createInterviewNote(application.id, {
        roundName: draft.roundName.trim(),
        notes: draft.notes.trim(),
        weakTopics: parseTagList(draft.weakTopics, 15, 60),
        selfRating
      });
      onDraftChange(EMPTY_DRAFT);
      onDataChanged();
    } catch (err) {
      setNoteError(err instanceof Error ? err.message : '保存复盘失败。');
    } finally {
      setSavingNote(false);
    }
  };

  return (
    <form
      className="mt-4 space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        void handleAddNote();
      }}
    >
      <div className="grid grid-cols-[minmax(0,1fr)_7.5rem] gap-2">
        <Input
          isRequired
          aria-label="面试轮次"
          placeholder="面试轮次"
          value={draft.roundName}
          onValueChange={(roundName) => onDraftChange({ ...draft, roundName })}
        />
        <Select
          aria-label="面试自评"
          placeholder="自评"
          selectedKeys={draft.selfRating ? [draft.selfRating] : []}
          onChange={(event) => onDraftChange({ ...draft, selfRating: event.target.value })}
        >
          {['5', '4', '3', '2', '1'].map((value) => (
            <SelectItem key={value}>{`${value} 分`}</SelectItem>
          ))}
        </Select>
      </div>
      <Textarea
        isRequired
        aria-label="复盘内容"
        minRows={4}
        placeholder="遇到哪些问题？下次准备怎么答？"
        value={draft.notes}
        onValueChange={(notes) => onDraftChange({ ...draft, notes })}
      />
      <Input
        aria-label="薄弱知识点"
        placeholder="薄弱知识点，用逗号分隔"
        value={draft.weakTopics}
        onValueChange={(weakTopics) => onDraftChange({ ...draft, weakTopics })}
      />
      {noteError && <AlertBanner tone="error" message={noteError} />}
      <Button type="submit" color="primary" isLoading={savingNote}>
        保存复盘
      </Button>
    </form>
  );
}
