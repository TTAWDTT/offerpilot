import type {
  AiMode,
  ApplicationStage,
  ApplicationType,
  ExperienceCategory
} from '../api/types';

export const MAX_PDF_BYTES = 5_242_880;
export const MIN_RESUME_TEXT_LEN = 20;
export const MAX_RESUME_TEXT_LEN = 30_000;
export const MIN_DESCRIPTION_LEN = 20;
export const MAX_DESCRIPTION_LEN = 20_000;

export const ALL_EXPERIENCE_CATEGORIES: readonly ExperienceCategory[] = [
  'PROJECT',
  'INTERNSHIP',
  'COURSE',
  'RESEARCH',
  'AWARD'
];

export const ALL_APPLICATION_TYPES: readonly ApplicationType[] = [
  'INTERNSHIP',
  'JOB',
  'GRAD_SCHOOL'
];

export const ALL_STAGES: readonly ApplicationStage[] = [
  'SAVED',
  'APPLIED',
  'ONLINE_ASSESSMENT',
  'INTERVIEW_1',
  'INTERVIEW_2',
  'OFFER',
  'REJECTED'
];

export interface StagePresentation {
  readonly label: string;
  readonly shortLabel: string;
  readonly badgeClass: string;
  readonly autoTriggersPrep: boolean;
}

export const STAGE_PRESENTATION: Readonly<Record<ApplicationStage, StagePresentation>> = {
  SAVED: {
    label: 'Saved',
    shortLabel: 'Saved',
    badgeClass: 'bg-slate-100 text-slate-700',
    autoTriggersPrep: false
  },
  APPLIED: {
    label: 'Applied',
    shortLabel: 'Applied',
    badgeClass: 'bg-sky-50 text-sky-700',
    autoTriggersPrep: false
  },
  ONLINE_ASSESSMENT: {
    label: 'Online Assessment',
    shortLabel: 'OA',
    badgeClass: 'bg-indigo-50 text-indigo-700',
    autoTriggersPrep: true
  },
  INTERVIEW_1: {
    label: 'Interview 1',
    shortLabel: 'Int 1',
    badgeClass: 'bg-violet-50 text-violet-700',
    autoTriggersPrep: true
  },
  INTERVIEW_2: {
    label: 'Interview 2',
    shortLabel: 'Int 2',
    badgeClass: 'bg-purple-50 text-purple-700',
    autoTriggersPrep: true
  },
  OFFER: {
    label: 'Offer',
    shortLabel: 'Offer',
    badgeClass: 'bg-emerald-50 text-emerald-700',
    autoTriggersPrep: false
  },
  REJECTED: {
    label: 'Closed / Review',
    shortLabel: 'Review',
    badgeClass: 'bg-zinc-100 text-zinc-700',
    autoTriggersPrep: false
  }
};

export const CATEGORY_LABELS: Readonly<Record<ExperienceCategory, string>> = {
  PROJECT: 'Project',
  INTERNSHIP: 'Internship',
  COURSE: 'Course',
  RESEARCH: 'Research',
  AWARD: 'Award'
};

export const APPLICATION_TYPE_LABELS: Readonly<Record<ApplicationType, string>> = {
  JOB: 'Full-Time Job',
  INTERNSHIP: 'Internship',
  GRAD_SCHOOL: 'Graduate Program'
};

export function formatAiModeLabel(mode: AiMode): string {
  switch (mode) {
    case 'LLM':
      return 'LLM';
    case 'FALLBACK':
      return 'Local Fallback';
    default: {
      const _exhaustive: never = mode;
      return _exhaustive;
    }
  }
}

export function countCodePoints(text: string): number {
  return Array.from(text).length;
}

export function parseTagList(raw: string, maxItems: number, maxItemLen: number): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const part of raw.split(/[,\n]/)) {
    const trimmed = part.trim();
    if (trimmed.length === 0) {
      continue;
    }
    const bounded = Array.from(trimmed).slice(0, maxItemLen).join('');
    const key = bounded.toLowerCase();
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    result.push(bounded);
    if (result.length >= maxItems) {
      break;
    }
  }
  return result;
}

export function parseLineList(raw: string, maxItems: number, maxItemLen: number): string[] {
  const result: string[] = [];
  for (const line of raw.split('\n')) {
    const trimmed = line.replace(/^[-*•]\s*/, '').trim();
    if (trimmed.length === 0) {
      continue;
    }
    result.push(Array.from(trimmed).slice(0, maxItemLen).join(''));
    if (result.length >= maxItems) {
      break;
    }
  }
  return result;
}

export function validateExperienceInput(input: {
  readonly title: string;
  readonly organization: string;
  readonly timeframe: string;
  readonly summary: string;
}): string | null {
  const titleLen = countCodePoints(input.title.trim());
  if (titleLen < 1 || titleLen > 120) {
    return 'Title must be between 1 and 120 characters.';
  }
  if (countCodePoints(input.organization.trim()) > 120) {
    return 'Organization must be at most 120 characters.';
  }
  if (countCodePoints(input.timeframe.trim()) > 60) {
    return 'Timeframe must be at most 60 characters.';
  }
  const summaryLen = countCodePoints(input.summary.trim());
  if (summaryLen < 1 || summaryLen > 2000) {
    return 'Summary must be between 1 and 2000 characters.';
  }
  return null;
}

export function validateResumeText(rawText: string): string | null {
  const len = countCodePoints(rawText.trim());
  if (len < MIN_RESUME_TEXT_LEN || len > MAX_RESUME_TEXT_LEN) {
    return `Resume text must be between ${MIN_RESUME_TEXT_LEN} and ${MAX_RESUME_TEXT_LEN} characters.`;
  }
  return null;
}

export function validateResumePdf(file: { readonly name: string; readonly size: number }): string | null {
  if (file.size <= 0) {
    return 'Selected PDF file is empty.';
  }
  if (file.size > MAX_PDF_BYTES) {
    return 'PDF file exceeds the 5 MB limit.';
  }
  if (!file.name.toLowerCase().endsWith('.pdf')) {
    return 'Please select a .pdf file.';
  }
  return null;
}

export function validateApplicationInput(input: {
  readonly targetTitle: string;
  readonly organization: string;
  readonly description: string;
  readonly topN: number;
}): string | null {
  const titleLen = countCodePoints(input.targetTitle.trim());
  if (titleLen < 1 || titleLen > 120) {
    return 'Target title must be between 1 and 120 characters.';
  }
  const orgLen = countCodePoints(input.organization.trim());
  if (orgLen < 1 || orgLen > 120) {
    return 'Organization must be between 1 and 120 characters.';
  }
  const descLen = countCodePoints(input.description.trim());
  if (descLen < MIN_DESCRIPTION_LEN || descLen > MAX_DESCRIPTION_LEN) {
    return `Description must be between ${MIN_DESCRIPTION_LEN} and ${MAX_DESCRIPTION_LEN} characters.`;
  }
  if (!Number.isInteger(input.topN) || input.topN < 1 || input.topN > 10) {
    return 'Top N cards must be an integer between 1 and 10.';
  }
  return null;
}

export function validateInterviewNoteInput(input: {
  readonly roundName: string;
  readonly notes: string;
  readonly selfRating: number | null;
}): string | null {
  const roundLen = countCodePoints(input.roundName.trim());
  if (roundLen < 1 || roundLen > 80) {
    return 'Round name must be between 1 and 80 characters.';
  }
  const notesLen = countCodePoints(input.notes.trim());
  if (notesLen < 1 || notesLen > 5000) {
    return 'Notes must be between 1 and 5000 characters.';
  }
  if (
    input.selfRating !== null &&
    (!Number.isInteger(input.selfRating) || input.selfRating < 1 || input.selfRating > 5)
  ) {
    return 'Self rating must be between 1 and 5.';
  }
  return null;
}

export function formatTimestamp(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return iso;
  }
  return parsed.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

export function downloadMarkdownFile(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
