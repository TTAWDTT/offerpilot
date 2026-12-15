import { requestJson } from './client';
import type { CoachingSource } from './coaching';
import { isRecord } from './parsers';
import type { RadarJob } from './radar';

export interface JobAdvice extends CoachingSource {
  recommendations: { job: RadarJob; reason: string; gap: string }[];
}

export function requestJobAdvice(jobs: readonly RadarJob[]): Promise<JobAdvice> {
  return requestJson('/api/radar/recommend', (data) => parseAdvice(data, jobs), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ids: jobs.map((job) => job.id) })
  });
}

function parseAdvice(data: unknown, jobs: readonly RadarJob[]): JobAdvice {
  if (!isRecord(data) || (data.aiMode !== 'LLM' && data.aiMode !== 'FALLBACK')
    || (data.model != null && typeof data.model !== 'string') || !Array.isArray(data.recommendations)) {
    throw new Error('无法读取选岗结果，请重试。');
  }
  const candidates = new Map(jobs.map((job) => [job.id, job]));
  const recommendations = data.recommendations.map((item: unknown) => {
    if (!isRecord(item) || typeof item.id !== 'number' || typeof item.reason !== 'string' || typeof item.gap !== 'string') {
      throw new Error('推荐内容不完整，请重试。');
    }
    const job = candidates.get(item.id);
    if (!job) throw new Error('推荐岗位与本页不符，请重试。');
    candidates.delete(job.id);
    return { job, reason: item.reason, gap: item.gap };
  });
  return { aiMode: data.aiMode, model: data.model ?? null, recommendations };
}
