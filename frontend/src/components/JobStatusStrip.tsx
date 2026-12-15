import { Button, Card, CardBody, Chip, Spinner } from '@heroui/react';
import { AlertTriangle, CheckCircle2, X } from 'lucide-react';
import type { TrackedJob } from '../hooks/useJobPoller';
import { AiModeBadge } from './AiModeBadge';

interface JobStatusStripProps {
  readonly jobs: readonly TrackedJob[];
  readonly onDismiss: (jobId: string) => void;
}

const JOB_STATUS_LABELS: Readonly<Record<TrackedJob['status'], string>> = {
  QUEUED: '排队中',
  PROCESSING: '处理中',
  COMPLETED: '已完成',
  FAILED: '失败'
};

export function JobStatusStrip({ jobs, onDismiss }: JobStatusStripProps) {
  if (jobs.length === 0) {
    return null;
  }

  return (
    <div className="mb-4 space-y-2">
      {jobs.map((job) => {
        const isPending = job.status === 'QUEUED' || job.status === 'PROCESSING';
        const isDone = job.status === 'COMPLETED';
        const isFailed = job.status === 'FAILED';
        return (
          <Card key={job.jobId} shadow="none" className="border border-default-200 bg-content1">
            <CardBody className="flex flex-row flex-wrap items-center justify-between gap-2 px-4 py-2.5">
              <div className="flex flex-wrap items-center gap-2 text-small">
                {isPending && <Spinner size="sm" color="primary" />}
                {isDone && <CheckCircle2 className="h-4 w-4 text-success" />}
                {isFailed && <AlertTriangle className="h-4 w-4 text-danger" />}
                <span className="font-medium text-foreground">{job.label}</span>
                <Chip
                  size="sm"
                  variant="flat"
                  color={isPending ? 'warning' : isDone ? 'success' : 'danger'}
                >
                  {JOB_STATUS_LABELS[job.status]}
                </Chip>
                {job.createdCount !== null && (
                  <span className="text-tiny text-default-500">处理 {job.createdCount} 项</span>
                )}
                {job.aiMode && <AiModeBadge mode={job.aiMode} />}
                {isFailed && job.errorSummary && (
                  <span className="text-tiny text-danger">{job.errorSummary}</span>
                )}
              </div>
              <Button
                isIconOnly
                size="sm"
                variant="light"
                aria-label="关闭任务提示"
                onPress={() => onDismiss(job.jobId)}
              >
                <X className="h-4 w-4" />
              </Button>
            </CardBody>
          </Card>
        );
      })}
    </div>
  );
}
