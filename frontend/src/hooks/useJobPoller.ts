import { useCallback, useEffect, useState } from 'react';
import { getAsyncJob } from '../api/client';
import type { AsyncJobResponse, AsyncJobType } from '../api/types';

export interface TrackedJob {
  readonly targetId?: number;
  readonly onComplete?: (job: AsyncJobResponse) => void;
  readonly jobId: string;
  readonly jobType: AsyncJobType;
  readonly label: string;
  readonly status: AsyncJobResponse['status'];
  readonly aiMode: AsyncJobResponse['aiMode'];
  readonly createdCount: number | null;
  readonly errorSummary: string | null;
}

export type TrackJob = (
  jobId: string, jobType: AsyncJobType, label: string,
  options?: Pick<TrackedJob, 'targetId' | 'onComplete'>
) => void;

const POLL_INTERVAL_MS = 1200;

export function useJobPoller(onCompleted: () => void) {
  const [trackedJobs, setTrackedJobs] = useState<readonly TrackedJob[]>([]);

  const trackJob = useCallback<TrackJob>((jobId, jobType, label, options) => {
    const job: TrackedJob = {
      ...options,
      jobId, jobType, label, status: 'QUEUED', aiMode: null, createdCount: null, errorSummary: null
    };
    setTrackedJobs((prev) => [job, ...prev.filter((item) =>
      item.jobId !== jobId && !(job.targetId && job.targetId === item.targetId && item.status === 'FAILED')
    )]);
  }, []);

  const dismissJob = useCallback((jobId: string) => {
    setTrackedJobs((prev) => prev.filter((item) => item.jobId !== jobId));
  }, []);

  useEffect(() => {
    const pending = trackedJobs.filter((job) => job.status === 'QUEUED' || job.status === 'PROCESSING');
    if (!pending.length) return;

    let active = true;
    const timer = window.setTimeout(async () => {
      const updates = await Promise.allSettled(pending.map((job) => getAsyncJob(job.jobId)));
      if (!active) return;
      const results = new Map<string, AsyncJobResponse>();
      for (const update of updates) {
        if (update.status === 'fulfilled') results.set(update.value.jobId, update.value);
      }
      setTrackedJobs((prev) => prev.map((job) => {
        const result = results.get(job.jobId);
        return result ? { ...job, ...result } : job;
      }));
      if ([...results.values()].some(result => result.status === 'COMPLETED')) onCompleted();
      for (const job of pending) {
        const result = results.get(job.jobId);
        if (result?.status === 'COMPLETED') job.onComplete?.(result);
      }
    }, POLL_INTERVAL_MS);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [trackedJobs, onCompleted]);

  return { trackedJobs, trackJob, dismissJob };
}
