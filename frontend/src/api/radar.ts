import { requestJson } from './client';
import { parseCreateApplicationResponse, parseRadarCalendar, parseRadarPage } from './parsers';
import type { JobPoolRecommendationResponse } from './types';

export interface RadarJob extends Omit<JobPoolRecommendationResponse, 'source'> {
  source: 'JOB_RADAR' | 'DIRECT';
  externalId: string;
  sourceId: string;
  cities: string[];
  graduateYear: number | null;
  degree: string | null;
  category: string;
  publishedAt: string | null;
  firstSeenAt: string;
  lastSeenAt: string;
  deadline: string | null;
  recent: boolean;
  personalized: boolean;
}

export interface RadarPage {
  items: RadarJob[];
  total: number;
  page: number;
  size: number;
  generation: string | null;
  asOf: string | null;
  categories: string[];
  cities: string[];
  degrees: string[];
  years: number[];
  syncing: boolean;
  syncError: string | null;
  checkedAt: string | null;
}

export interface RadarFilters {
  city?: string[];
  query?: string;
  applicationType?: 'JOB' | 'INTERNSHIP';
  category?: string;
  degree?: string;
  graduateYear?: number;
  sort?: 'recommended' | 'latest' | 'deadline';
  companies?: string[];
  includeStale?: boolean;
  page: number;
}

export function listRadarJobs(filters: RadarFilters, signal?: AbortSignal, direct = false): Promise<RadarPage> {
  const params = new URLSearchParams();
  if (direct) params.set('direct', 'true');
  for (const [key, value] of Object.entries(filters)) {
    if (Array.isArray(value)) {
      for (const entry of value) params.append(key, entry);
    } else if (value !== undefined && value !== '') {
      params.set(key, String(value));
    }
  }
  if (filters.companies) params.set('followedOnly', 'true');
  return requestJson(`/api/radar/jobs?${params}`, (body) => parseRadarPage(body, direct), { signal });
}

export async function syncRadar(direct = false): Promise<void> {
  await requestJson(direct ? '/api/radar/sync?direct=true' : '/api/radar/sync', () => undefined, { method: 'POST' });
}

export function trackRadarJob(id: number) {
  return requestJson(`/api/radar/jobs/${id}/track`, parseCreateApplicationResponse, { method: 'POST' });
}

export interface CalendarEntry {
  company: string;
  type: string;
  year: number | null;
  cities: string[];
  start: string | null;
  end: string;
  url: string;
  asOf: string | null;
}

export function listRadarCalendar(): Promise<CalendarEntry[]> {
  return requestJson('/api/radar/calendar', parseRadarCalendar);
}
