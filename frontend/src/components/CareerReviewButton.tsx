import { useState } from 'react';
import {
  Button, Drawer, DrawerBody, DrawerContent, DrawerFooter, DrawerHeader, Spinner
} from '@heroui/react';
import { Sparkles } from 'lucide-react';
import { requestCareerReview, type CareerReview } from '../api/coaching';
import { formatTimestamp } from '../lib/validation';
import { AlertBanner } from './AlertBanner';
import { CoachingSourceBadge } from './CoachingSourceBadge';

export function CareerReviewButton() {
  const [open, setOpen] = useState(false);
  const [review, setReview] = useState<(CareerReview & { receivedAt: string }) | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function generate() {
    setPending(true);
    setError(null);
    try {
      const result = await requestCareerReview();
      setReview({ ...result, receivedAt: new Date().toISOString() });
    } catch (err) {
      setError(err instanceof Error ? err.message : '暂时无法生成复盘，请重试。');
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <Button
        size="sm"
        color="primary"
        startContent={<Sparkles size={15} />}
        onPress={() => {
          setOpen(true);
          if (!review && !pending && !error) void generate();
        }}
      >
        AI 求职复盘
      </Button>
      <Drawer isOpen={open} onOpenChange={setOpen} placement="right" size="lg">
        <DrawerContent>
          <DrawerHeader>AI 求职复盘</DrawerHeader>
          <DrawerBody aria-live="polite" aria-busy={pending} className="gap-5 pb-6">
            {pending && !review && (
              <div role="status" className="flex flex-col items-center gap-4 py-20 text-small text-default-500">
                <Spinner />
                正在分析投递和面试记录…
              </div>
            )}
            {error && <AlertBanner tone="error" message={error} actionLabel="重试" onAction={generate} />}
            {review && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CoachingSourceBadge aiMode={review.aiMode} model={review.model} />
                  <time dateTime={review.receivedAt} className="text-xs text-default-500">
                    {formatTimestamp(review.receivedAt)}
                  </time>
                </div>
                <p className="whitespace-pre-wrap leading-7">{review.summary}</p>
                {review.patterns.length > 0 && (
                  <section>
                    <h3 className="font-semibold">关键发现</h3>
                    <ul className="mt-2 list-disc space-y-2 pl-5 text-small leading-6 text-default-600 marker:text-primary">
                      {review.patterns.map((pattern, index) => <li key={index}>{pattern}</li>)}
                    </ul>
                  </section>
                )}
                {review.actions.length > 0 && (
                  <section>
                    <h3 className="font-semibold">下一步</h3>
                    <ol className="mt-2 list-decimal space-y-2 pl-5 text-small leading-6 text-default-600 marker:text-primary">
                      {review.actions.map((action, index) => <li key={index}>{action}</li>)}
                    </ol>
                  </section>
                )}
              </>
            )}
          </DrawerBody>
          {review && !error && (
            <DrawerFooter className="border-t border-default-200">
              <Button color="primary" variant="flat" isLoading={pending} onPress={generate}>
                {pending ? '正在更新' : '更新复盘'}
              </Button>
            </DrawerFooter>
          )}
        </DrawerContent>
      </Drawer>
    </>
  );
}
