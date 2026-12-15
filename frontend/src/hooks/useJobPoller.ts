import { useCallback, useEffect, useRef, useState } from 'react';
import { getAsyncJob } from '../api/client';
import type { AsyncJobResponse, AsyncJobType } from '../api/types';

export interface TrackedJob {
  readonly jobId: string;
  readonly jobType: AsyncJobType;
  readonly label: string;
  readonly status: AsyncJobResponse['status'];
  readonly aiMode: AsyncJobResponse['aiMode'];
  readonly createdCount: number | null;
  readonly errorSummary: string | null;
  readonly attemptCount: number;
}

interface ActivePollEntry {
  readonly job: TrackedJob;
  readonly onTerminal?: (result: AsyncJobResponse) => void;
}

const POLL_INTERVAL_MS = 1200;

export function useJobPoller() {
  const [entries, setEntries] = useState<readonly ActivePollEntry[]>([]);
  const entriesRef = useRef<readonly ActivePollEntry[]>([]);
  entriesRef.current = entries;

  const trackJob = useCallback(
    (
      jobId: string,
      jobType: AsyncJobType,
      label: string,
      onTerminal?: (result: AsyncJobResponse) => void
    ) => {
      const nextEntry: ActivePollEntry = {
        job: {
          jobId,
          jobType,
          label,
          status: 'QUEUED',
          aiMode: null,
          createdCount: null,
          errorSummary: null,
          attemptCount: 0
        },
        onTerminal
      };
      setEntries((prev) => {
        const filtered = prev.filter((item) => item.job.jobId !== jobId);
        return [nextEntry, ...filtered].slice(0, 6);
      });
    },
    []
  );

  const dismissJob = useCallback((jobId: string) => {
    setEntries((prev) => prev.filter((item) => item.job.jobId !== jobId));
  }, []);

  const hasActiveJobs = entries.some(
    (entry) => entry.job.status === 'QUEUED' || entry.job.status === 'PROCESSING'
  );

  useEffect(() => {
    if (!hasActiveJobs) {
      return undefined;
    }
    let cancelled = false;

    const pollOnce = async () => {
      const pending = entriesRef.current.filter(
        (entry) => entry.job.status === 'QUEUED' || entry.job.status === 'PROCESSING'
      );
      if (pending.length === 0) {
        return;
      }

      const updates = await Promise.all(
        pending.map(async (entry) => {
          try {
            const latest = await getAsyncJob(entry.job.jobId);
            return { entry, latest, failedPoll: false };
          } catch {
            return { entry, latest: null, failedPoll: true };
          }
        })
      );

      if (cancelled) {
        return;
      }

      const completedCallbacks: Array<() => void> = [];
      setEntries((prev) =>
        prev.map((current) => {
          const match = updates.find((u) => u.entry.job.jobId === current.job.jobId);
          if (!match || match.failedPoll || match.latest === null) {
            return current;
          }
          const latest = match.latest;
          const becameTerminal =
            (current.job.status === 'QUEUED' || current.job.status === 'PROCESSING') &&
            (latest.status === 'COMPLETED' || latest.status === 'FAILED');
          if (becameTerminal && current.onTerminal) {
            const cb = current.onTerminal;
            completedCallbacks.push(() => cb(latest));
          }
          return {
            ...current,
            job: {
              ...current.job,
              status: latest.status,
              aiMode: latest.aiMode,
              createdCount: latest.createdCount,
              errorSummary: latest.errorSummary,
              attemptCount: latest.attemptCount
            }
          };
        })
      );

      for (const cb of completedCallbacks) {
        cb();
      }
    };

    const timer = window.setInterval(() => {
      void pollOnce();
    }, POLL_INTERVAL_MS);
    void pollOnce();

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [hasActiveJobs]);

  return {
    trackedJobs: entries.map((entry) => entry.job),
    hasActiveJobs,
    trackJob,
    dismissJob
  };
}
