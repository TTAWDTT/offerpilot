import { requestJson } from './client';
import { isRecord } from './parsers';
import type { AiMode } from './types';

export interface CoachingSource {
  aiMode: AiMode;
  model: string | null;
}

export interface AnswerFeedback extends CoachingSource {
  strength: string;
  gap: string;
  suggestion: string;
  followUp: string;
}

export interface CareerReview extends CoachingSource {
  summary: string;
  patterns: string[];
  actions: string[];
}

export function requestFeedback(input: {
  applicationId: number;
  packId: number;
  questionIndex: number;
  answer: string;
}): Promise<AnswerFeedback> {
  return requestJson('/api/ai/feedback', parseFeedback, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input)
  });
}

export function requestCareerReview(): Promise<CareerReview> {
  return requestJson('/api/ai/review', parseReview, { method: 'POST' });
}

function parseFeedback(value: unknown): AnswerFeedback {
  if (!isRecord(value) || !hasText(value.strength) || !hasText(value.gap)
    || !hasText(value.suggestion) || !hasText(value.followUp)) {
    throw new Error('点评内容不完整，请重试。');
  }
  const { strength, gap, suggestion, followUp } = value;
  return { ...parseSource(value), strength, gap, suggestion, followUp };
}

function parseReview(value: unknown): CareerReview {
  if (!isRecord(value) || !hasText(value.summary)
    || !Array.isArray(value.patterns) || !value.patterns.every(hasText)
    || !Array.isArray(value.actions) || !value.actions.every(hasText)) {
    throw new Error('复盘内容不完整，请重试。');
  }
  const { summary, patterns, actions } = value;
  return { ...parseSource(value), summary, patterns, actions };
}

function parseSource({ aiMode, model }: Record<string, unknown>): CoachingSource {
  if ((aiMode !== 'LLM' && aiMode !== 'FALLBACK') || (model != null && typeof model !== 'string')) {
    throw new Error('无法识别生成模式，请重试。');
  }
  return { aiMode, model: model ?? null };
}

function hasText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}
