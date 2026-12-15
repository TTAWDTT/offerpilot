import { useState } from 'react';
import {
  Button, Drawer, DrawerBody, DrawerContent, DrawerHeader, Pagination, Textarea
} from '@heroui/react';
import { MessageCircle } from 'lucide-react';
import { requestFeedback, type AnswerFeedback } from '../api/coaching';
import type { InterviewPrepPackResponse } from '../api/types';
import { countCodePoints, STAGE_PRESENTATION } from '../lib/validation';
import { AlertBanner } from './AlertBanner';
import { CoachingSourceBadge } from './CoachingSourceBadge';

export interface PracticeSelection {
  pack: InterviewPrepPackResponse;
  index: number;
}

interface Attempt {
  answer?: string;
  pending?: boolean;
  error?: string;
  last?: { answer: string; feedback: AnswerFeedback };
}

interface InterviewCoachProps {
  selection: PracticeSelection | null;
  onChange: (selection: PracticeSelection | null) => void;
}

export function InterviewCoach({ selection, onChange }: InterviewCoachProps) {
  const [attempts, setAttempts] = useState<Record<string, Attempt>>({});
  const key = selection ? `${selection.pack.applicationId}:${selection.pack.id}:${selection.index}` : '';
  const attempt = attempts[key];
  const answer = attempt?.answer ?? '';
  const length = countCodePoints(answer.trim());
  const question = selection?.pack.questions[selection.index];

  function update(patch: Attempt) {
    setAttempts((previous) => ({ ...previous, [key]: { ...previous[key], ...patch } }));
  }

  async function submit({ pack, index }: PracticeSelection) {
    update({ pending: true, error: undefined });
    try {
      const feedback = await requestFeedback({
        applicationId: pack.applicationId, packId: pack.id, questionIndex: index, answer: answer.trim()
      });
      update({ pending: false, last: { answer, feedback } });
    } catch (error) {
      update({
        pending: false,
        error: error instanceof Error ? error.message : '暂时无法获取点评，请重试。'
      });
    }
  }

  return (
    <Drawer isOpen={selection !== null} onClose={() => onChange(null)} placement="right" size="lg">
      <DrawerContent>
        {selection && question && (
          <>
            <DrawerHeader className="items-baseline gap-3">
              面试教练
              <span className="text-small font-normal text-default-500">
                {STAGE_PRESENTATION[selection.pack.triggerStage].label}
              </span>
            </DrawerHeader>
            <DrawerBody key={key} className="gap-5 pb-8">
              <Pagination
                aria-label="切换练习题"
                size="sm"
                isCompact
                page={selection.index + 1}
                total={selection.pack.questions.length}
                onChange={(page) => onChange({ pack: selection.pack, index: page - 1 })}
              />
              <h3 className="text-lg font-semibold leading-7">{question.question}</h3>
              <div className="space-y-3">
                <Textarea
                  aria-label="我的回答"
                  placeholder="写下你的回答…"
                  minRows={5}
                  maxRows={10}
                  value={answer}
                  isReadOnly={attempt?.pending}
                  isInvalid={length > 4000}
                  errorMessage="回答最多 4000 字"
                  onValueChange={(value) => update({ answer: value, error: undefined })}
                />
                <div className="flex items-center justify-between gap-2">
                  <Button
                    color="primary"
                    isDisabled={!length || length > 4000}
                    isLoading={attempt?.pending}
                    startContent={!attempt?.pending && <MessageCircle size={16} />}
                    onPress={() => void submit(selection)}
                  >
                    {attempt?.pending ? '正在点评' : attempt?.error ? '重试' : attempt?.last ? '重新点评' : '获取点评'}
                  </Button>
                  <span className="text-tiny tabular-nums text-default-500">{length} / 4000</span>
                </div>
              </div>
              {attempt?.error && <AlertBanner tone="error" message={attempt.error} />}
              {attempt?.last && (
                <section aria-live="polite" className="space-y-4 border-t border-default-200 pt-4">
                  {attempt.last.answer !== answer && (
                    <details className="text-small text-default-600">
                      <summary className="cursor-pointer">上次点评的回答</summary>
                      <p className="mt-2 whitespace-pre-wrap">{attempt.last.answer}</p>
                    </details>
                  )}
                  <Feedback feedback={attempt.last.feedback} />
                </section>
              )}
            </DrawerBody>
          </>
        )}
      </DrawerContent>
    </Drawer>
  );
}

function Feedback({ feedback }: { feedback: AnswerFeedback }) {
  return (
    <>
      <CoachingSourceBadge aiMode={feedback.aiMode} model={feedback.model} />
      <dl className="space-y-4 text-small leading-6">
        {[
          ['亮点', feedback.strength],
          ['待改进', feedback.gap],
          ['建议', feedback.suggestion],
          ['追问', feedback.followUp]
        ].map(([label, value]) => (
          <div key={label}>
            <dt className="font-semibold">{label}</dt>
            <dd className="mt-1 whitespace-pre-wrap text-default-600">{value}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}
