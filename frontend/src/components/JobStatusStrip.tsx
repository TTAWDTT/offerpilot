import { AlertTriangle, CheckCircle2, Loader2, X } from 'lucide-react';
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
          <div
            key={job.jobId}
            className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border px-3.5 py-2 text-xs ${
              isPending
                ? 'border-[#b8743b]/30 bg-[#fbf4ea] text-[#5c3d1e]'
                : isDone
                  ? 'border-[#266341]/25 bg-[#edf6f0] text-[#1f5135]'
                  : 'border-[#c96442]/35 bg-[#fbf0eb] text-[#7c3217]'
            }`}
          >
            <div className="flex flex-wrap items-center gap-2">
              {isPending && <Loader2 className="h-3.5 w-3.5 animate-spin text-[#b8743b]" />}
              {isDone && <CheckCircle2 className="h-3.5 w-3.5 text-[#266341]" />}
              {isFailed && <AlertTriangle className="h-3.5 w-3.5 text-[#c96442]" />}
              <span className="font-medium">{job.label}</span>
              <span className="rounded bg-white/80 px-1.5 py-0.5 text-[11px]">
                {JOB_STATUS_LABELS[job.status]}
              </span>
              {job.createdCount !== null && <span>处理 {job.createdCount} 项</span>}
              {job.aiMode && <AiModeBadge mode={job.aiMode} />}
              {isFailed && job.errorSummary && <span>{job.errorSummary}</span>}
            </div>
            <button
              type="button"
              onClick={() => onDismiss(job.jobId)}
              className="rounded p-1 opacity-60 hover:bg-black/5 hover:opacity-100"
              aria-label="关闭任务提示"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
