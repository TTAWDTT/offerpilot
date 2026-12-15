import { useEffect } from 'react';
import { Button, Spinner } from '@heroui/react';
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
  if (!jobs.length) return null;
  return (
    <ul aria-live="polite" className="divide-y divide-default-200 rounded-medium border border-default-200 bg-white px-3 shadow-medium">
      {jobs.map((job) => (
        <JobStatus key={job.jobId} job={job} onDismiss={onDismiss} />
      ))}
    </ul>
  );
}

function JobStatus({ job, onDismiss }: { job: TrackedJob; onDismiss: (id: string) => void }) {
  const done = job.status === 'COMPLETED';
  const failed = job.status === 'FAILED';

  useEffect(() => {
    if (!done) return;
    const timer = window.setTimeout(() => onDismiss(job.jobId), 5000);
    return () => window.clearTimeout(timer);
  }, [done, job.jobId, onDismiss]);

  return (
    <li className="flex items-center gap-2 py-2 text-sm">
      {done ? <CheckCircle2 size={16} className="shrink-0 text-primary" /> :
        failed ? <AlertTriangle size={16} className="shrink-0 text-danger" /> : <Spinner size="sm" />}
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
        <span>{job.label}</span>
        <span className={failed ? 'text-danger' : 'text-default-500'}>{JOB_STATUS_LABELS[job.status]}</span>
        {job.createdCount !== null && <span className="text-default-500">{job.createdCount} 项</span>}
        {job.aiMode && <AiModeBadge mode={job.aiMode} />}
        {failed && <span className="text-danger">{job.errorSummary}</span>}
      </div>
      {(done || failed) && (
        <Button isIconOnly size="sm" variant="light" aria-label="关闭任务提示" onPress={() => onDismiss(job.jobId)}>
          <X size={15} />
        </Button>
      )}
    </li>
  );
}
