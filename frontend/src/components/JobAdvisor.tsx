import { useState } from 'react';
import {
  Button, Card, CardBody, Chip, Drawer, DrawerBody, DrawerContent, DrawerFooter, DrawerHeader, Spinner
} from '@heroui/react';
import { ArrowRight, Sparkles } from 'lucide-react';
import { ApiClientError } from '../api/client';
import { requestJobAdvice, type JobAdvice } from '../api/jobAdvisor';
import type { RadarJob } from '../api/radar';
import { DOMESTIC_CITY_CHIPS } from '../lib/validation';
import { AlertBanner } from './AlertBanner';
import { CoachingSourceBadge } from './CoachingSourceBadge';

interface JobAdvisorProps {
  jobs: readonly RadarJob[];
  onSelect: (id: number) => void;
}

export function JobAdvisor({ jobs, onSelect }: JobAdvisorProps) {
  const candidates = jobs.slice(0, 20);
  const key = candidates.map((job) => `${job.source}:${job.id}`).sort().join(',');
  return <CandidateReview key={key} jobs={candidates} onSelect={onSelect} />;
}

function CandidateReview({ jobs, onSelect }: JobAdvisorProps) {
  const [open, setOpen] = useState(false);
  const [advice, setAdvice] = useState<JobAdvice | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function recommend() {
    setPending(true);
    setError(null);
    try {
      setAdvice(await requestJobAdvice(jobs));
    } catch (err) {
      setError(err instanceof ApiClientError && err.status === 400
        ? '先在个人档案中填写意向岗位、城市或技能，或导入一段经历。'
        : '暂时无法获取选岗建议，请重试。');
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <Button
        size="sm"
        variant="flat"
        color="primary"
        isDisabled={!jobs.length}
        startContent={<Sparkles size={15} />}
        onPress={() => {
          setOpen(true);
          if (!pending && !advice) void recommend();
        }}
      >
        AI 选岗
      </Button>
      <Drawer isOpen={open} onOpenChange={setOpen} placement="right" size="lg">
        <DrawerContent>
          <DrawerHeader className="items-baseline gap-3">
            AI 选岗
            <span className="text-small font-normal text-default-500">从本页 {jobs.length} 个岗位中推荐</span>
          </DrawerHeader>
          <DrawerBody className="gap-4 pb-6" aria-busy={pending} aria-live="polite">
            {pending && !advice && (
              <div role="status" className="flex flex-col items-center gap-4 py-20 text-small text-default-500">
                <Spinner />
                正在对比本页岗位…
              </div>
            )}
            {error && <AlertBanner tone="error" message={error} actionLabel="重试" onAction={recommend} />}
            {advice && (
              <>
                <CoachingSourceBadge aiMode={advice.aiMode} model={advice.model} />
                {advice.recommendations.length === 0 && (
                  <p className="py-10 text-center text-small text-default-500">本页暂无合适的岗位</p>
                )}
                <ol className="divide-y divide-default-200">
                  {advice.recommendations.map(({ job, reason, gap }, index) => {
                    const cities = job.cities.map((city) => DOMESTIC_CITY_CHIPS.find((option) => option.value === city)?.label ?? city);
                    return (
                      <li key={job.id}>
                        <Card
                          isPressable
                          shadow="none"
                          className="w-full"
                          onPress={() => { setOpen(false); onSelect(job.id); }}
                        >
                          <CardBody className="gap-3 px-1 py-5 text-small leading-6">
                            <div className="flex items-start gap-3">
                              <Chip size="sm" color="primary" variant="flat">{index + 1}</Chip>
                              <div className="min-w-0 flex-1">
                                <h3 className="text-base font-semibold">{job.title}</h3>
                                <p className="text-default-500">
                                  {[job.organization, cities.join('、') || job.city].filter(Boolean).join(' · ')}
                                </p>
                              </div>
                              <ArrowRight size={16} aria-label="查看岗位" className="mt-1 shrink-0 text-primary" />
                            </div>
                            <p className="text-default-600"><strong className="mr-2 text-foreground">匹配理由</strong>{reason}</p>
                            <p className="text-default-600"><strong className="mr-2 text-foreground">缺口</strong>{gap}</p>
                          </CardBody>
                        </Card>
                      </li>
                    );
                  })}
                </ol>
              </>
            )}
          </DrawerBody>
          {advice && !error && (
            <DrawerFooter className="border-t border-default-200">
              <Button color="primary" variant="flat" isLoading={pending} onPress={recommend}>
                {pending ? '正在对比' : '重新推荐'}
              </Button>
            </DrawerFooter>
          )}
        </DrawerContent>
      </Drawer>
    </>
  );
}
