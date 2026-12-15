import { useEffect, useRef, useState } from 'react';
import { ApiClientError, listJobRecommendations } from '../api/client';
import { listRadarJobs, type RadarFilters, type RadarJob, type RadarPage } from '../api/radar';
import type { JobPoolRecommendationResponse, JobPoolSource } from '../api/types';

export type FeedJob = RadarJob | JobPoolRecommendationResponse;
type Source = JobPoolSource | 'ALL' | RadarJob['source'];
const STARRED = 'offerpilot.starredCompanies';

export function useJobFeed(refreshToken: number, active: boolean) {
  const [source, setSource] = useState<Source | 'AUTO'>('AUTO');
  const [filters, setFilters] = useState<RadarFilters>({ page: 1 });
  const [applied, setApplied] = useState(filters);
  const [recommendations, setRecommendations] = useState<readonly FeedJob[]>([]);
  const [radar, setRadar] = useState<RadarPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [offlineMode, setOfflineMode] = useState(false);
  const [starred, setStarred] = useState<string[]>(() => JSON.parse(localStorage.getItem(STARRED) ?? '[]'));
  const [reload, setReload] = useState(0);
  const sourceFilter = source === 'AUTO' ? 'JOB_RADAR' : source;
  const catalogMode = sourceFilter === 'JOB_RADAR' || sourceFilter === 'DIRECT';
  const lastRead = useRef(Date.now());

  useEffect(() => {
    if (!active || !catalogMode) return;
    const refreshIfStale = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastRead.current > 5 * 60_000) {
        setReload((count) => count + 1);
      }
    };
    refreshIfStale();
    document.addEventListener('visibilitychange', refreshIfStale);
    return () => document.removeEventListener('visibilitychange', refreshIfStale);
  }, [active, catalogMode]);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let timer: number;
    const load = async () => {
      try {
        let page: RadarPage | null = null;
        let items: readonly FeedJob[];
        if (catalogMode) {
          page = await listRadarJobs(filters, signal, sourceFilter === 'DIRECT');
          if (signal.aborted) return;
          if (source === 'AUTO' && !page.generation && !page.syncing && !page.syncError) {
            setSource('ALL');
            return;
          }
          if (page.syncing) timer = window.setTimeout(load, 2000);
          items = page.items;
        } else {
          items = await listJobRecommendations({
            source: sourceFilter, query: filters.query, city: filters.city?.[0]
          });
          if (signal.aborted) return;
        }
        lastRead.current = Date.now();
        setRadar(page);
        setRecommendations(items);
        setApplied(filters);
        setOfflineMode(false);
      } catch (error) {
        if (signal.aborted) return;
        if (source === 'AUTO' && error instanceof ApiClientError && error.status === 404) {
          setSource('ALL');
          return;
        }
        setOfflineMode(true);
      }
      setLoading(false);
    };
    timer = window.setTimeout(() => {
      setLoading(true);
      void load();
    }, filters.query !== applied.query && filters.query ? 250 : 0);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [source, sourceFilter, catalogMode, filters, refreshToken, reload]);

  function changeSource(value: Source) {
    if (value === sourceFilter) return;
    setRecommendations([]);
    setRadar(null);
    setOfflineMode(false);
    setLoading(true);
    setSource(value);
    setFilters({ page: 1, query: filters.query });
  }

  function changeFilters(patch: Partial<RadarFilters>) {
    setFilters((current) => ({ ...current, page: 1, ...patch }));
  }

  function toggleStar(company: string) {
    const next = starred.includes(company)
      ? starred.filter((item) => item !== company)
      : [...starred, company];
    localStorage.setItem(STARRED, JSON.stringify(next));
    setStarred(next);
    if (filters.companies) changeFilters({ companies: next });
  }

  return {
    recommendations, setRecommendations, radar, loading, offlineMode, applied,
    sourceFilter, catalogMode, changeSource, filters, changeFilters, starred, toggleStar,
    clearFilters: () => setFilters({ page: 1 }),
    refreshFeed: () => setReload((count) => count + 1)
  };
}
