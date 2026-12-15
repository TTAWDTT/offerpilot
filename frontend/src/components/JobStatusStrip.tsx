import { AlertTriangle, CheckCircle2, Loader2, X } from 'lucide-react';
import type { TrackedJob } from '../hooks/useJobPoller';
import { AiModeBadge } from './AiModeBadge';

interface JobStatusStripProps {
  readonly jobs: readonly TrackedJob[];
  readonly onDismiss: (jobId: string) => void;
}

export function JobStatusStrip({ jobs, onDismiss }: JobStatusStripProps) {
  if (jobs.length === 0) {
    return null;
  }

  return (
    <div className="mb-5 space-y-2">
      {jobs.map((job) => {
        const isPending = job.status === 'QUEUED' || job.status === 'PROCESSING';
        const isDone = job.status === 'COMPLETED';
        const isFailed = job.status === 'FAILED';
        return (
          <div
            key={job.jobId}
            className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-2.5 text-sm ${
              isPending
                ? 'border-[#b8743b]/30 bg-[#fbf4ea] text-[#5c3d1e]'
                : isDone
                  ? 'border-[#266341]/25 bg-[#edf6f0] text-[#1f5135]'
                  : 'border-[#c96442]/35 bg-[#fbf0eb] text-[#7c3217]'
            }`}
          >
            <div className="flex flex-wrap items-center gap-2.5">
              {isPending && <Loader2 className="h-4 w-4 animate-spin text-[#b8743b]" />}
              {isDone && <CheckCircle2 className="h-4 w-4 text-[#266341]" />}
              {isFailed && <AlertTriangle className="h-4 w-4 text-[#c96442]" />}
              <span className="font-medium">{job.label}</span>
              <span className="rounded bg-white/80 px-2 py-0.5 font-mono text-[11px]">{job.status}</span>
              {job.createdCount !== null && (
                <span className="text-xs">{job.createdCount} items processed</span>
              )}
              {job.aiMode && <AiModeBadge mode={job.aiMode} />}
              {isFailed && job.errorSummary && <span className="text-xs">{job.errorSummary}</span>}
              <span className="font-mono text-[11px] opacity-60">#{job.jobId.slice(0, 8)}</span>
            </div>
            <button
              type="button"
              onClick={() => onDismiss(job.jobId)}
              className="rounded p-1 opacity-60 hover:bg-black/5 hover:opacity-100"
              aria-label="Dismiss background job"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
