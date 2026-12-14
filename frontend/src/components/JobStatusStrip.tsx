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
    <div className="mb-6 space-y-2">
      {jobs.map((job) => {
        const isPending = job.status === 'QUEUED' || job.status === 'PROCESSING';
        const isDone = job.status === 'COMPLETED';
        const isFailed = job.status === 'FAILED';
        return (
          <div
            key={job.jobId}
            className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-2.5 text-sm ${
              isPending
                ? 'border-sky-200 bg-sky-50 text-sky-900'
                : isDone
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-rose-200 bg-rose-50 text-rose-900'
            }`}
          >
            <div className="flex flex-wrap items-center gap-2.5">
              {isPending && <Loader2 className="h-4 w-4 animate-spin text-sky-600" />}
              {isDone && <CheckCircle2 className="h-4 w-4 text-emerald-600" />}
              {isFailed && <AlertTriangle className="h-4 w-4 text-rose-600" />}
              <span className="font-medium">{job.label}</span>
              <span className="rounded bg-white/80 px-2 py-0.5 font-mono text-xs">{job.status}</span>
              {job.createdCount !== null && (
                <span className="text-xs">Created {job.createdCount} experience cards</span>
              )}
              {job.aiMode && <AiModeBadge mode={job.aiMode} />}
              {isFailed && job.errorSummary && (
                <span className="text-xs text-rose-700">{job.errorSummary}</span>
              )}
              <span className="font-mono text-xs opacity-60">#{job.jobId.slice(0, 8)}</span>
            </div>
            <button
              type="button"
              onClick={() => onDismiss(job.jobId)}
              className="rounded p-1 opacity-60 hover:bg-black/5 hover:opacity-100"
              aria-label="Dismiss job status"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
