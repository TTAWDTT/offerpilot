import type {
  AiMode,
  ApplicationStage,
  ApplicationType,
  ExperienceCategory,
  JobPoolSource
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

export const ALL_JOB_SOURCES: readonly JobPoolSource[] = [
  'CURATED_CHINA_CAMPUS',
  'V2EX_LIVE',
  'RUBYCHINA_LIVE'
];

export interface CityChipOption {
  readonly value: string;
  readonly label: string;
}

export const DOMESTIC_CITY_CHIPS: readonly CityChipOption[] = [
  { value: 'All', label: '全部' },
  { value: 'Shanghai', label: '上海' },
  { value: 'Hangzhou', label: '杭州' },
  { value: 'Beijing', label: '北京' },
  { value: 'Shenzhen', label: '深圳' },
  { value: 'Guangzhou', label: '广州' },
  { value: 'Remote', label: '远程' }
];

export interface StagePresentation {
  readonly label: string;
  readonly shortLabel: string;
  readonly badgeClass: string;
  readonly autoTriggersPrep: boolean;
}

export const STAGE_PRESENTATION: Readonly<Record<ApplicationStage, StagePresentation>> = {
  SAVED: {
    label: '已收藏',
    shortLabel: '已收藏',
    badgeClass: 'bg-[#ebe7dc] text-[#575249]',
    autoTriggersPrep: false
  },
  APPLIED: {
    label: '已投递',
    shortLabel: '已投递',
    badgeClass: 'bg-[#e8eff6] text-[#2c527a]',
    autoTriggersPrep: false
  },
  ONLINE_ASSESSMENT: {
    label: '笔试',
    shortLabel: '笔试',
    badgeClass: 'bg-[#f6e6dc] text-[#9c4724]',
    autoTriggersPrep: true
  },
  INTERVIEW_1: {
    label: '一面',
    shortLabel: '一面',
    badgeClass: 'bg-[#f3e4d7] text-[#8f4c1c]',
    autoTriggersPrep: true
  },
  INTERVIEW_2: {
    label: '二面',
    shortLabel: '二面',
    badgeClass: 'bg-[#efe1e8] text-[#7a3154]',
    autoTriggersPrep: true
  },
  OFFER: {
    label: 'Offer',
    shortLabel: 'Offer',
    badgeClass: 'bg-[#e2f0e8] text-[#266341]',
    autoTriggersPrep: false
  },
  REJECTED: {
    label: '复盘归档',
    shortLabel: '归档',
    badgeClass: 'bg-[#eae6df] text-[#6d665c]',
    autoTriggersPrep: false
  }
};

export const CATEGORY_LABELS: Readonly<Record<ExperienceCategory, string>> = {
  PROJECT: '项目',
  INTERNSHIP: '实习',
  COURSE: '课程',
  RESEARCH: '科研',
  AWARD: '获奖'
};

export const APPLICATION_TYPE_LABELS: Readonly<Record<ApplicationType, string>> = {
  JOB: '全职校招',
  INTERNSHIP: '实习岗位',
  GRAD_SCHOOL: '申研项目'
};

export const JOB_SOURCE_LABELS: Readonly<Record<JobPoolSource, string>> = {
  V2EX_LIVE: 'V2EX 实时',
  RUBYCHINA_LIVE: 'RubyChina 实时',
  CURATED_CHINA_CAMPUS: '国内校招池'
};

export function formatAiModeLabel(mode: AiMode): string {
  switch (mode) {
    case 'LLM':
      return 'AI 模型';
    case 'FALLBACK':
      return '本地引擎';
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
  for (const part of raw.split(/[,\n，、]/)) {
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

export function validateProfileInput(input: {
  readonly fullName: string;
  readonly university: string;
  readonly major: string;
  readonly graduationYear: number | null;
  readonly selfIntroduction: string;
}): string | null {
  const nameLen = countCodePoints(input.fullName.trim());
  if (nameLen < 1 || nameLen > 80) {
    return '姓名长度需在 1 到 80 字之间。';
  }
  if (countCodePoints(input.university.trim()) > 120) {
    return '学校名称不能超过 120 字。';
  }
  if (countCodePoints(input.major.trim()) > 120) {
    return '专业名称不能超过 120 字。';
  }
  if (
    input.graduationYear !== null &&
    (!Number.isInteger(input.graduationYear) ||
      input.graduationYear < 2020 ||
      input.graduationYear > 2035)
  ) {
    return '毕业年份需在 2020 到 2035 之间。';
  }
  if (countCodePoints(input.selfIntroduction.trim()) > 1500) {
    return '自我介绍不能超过 1500 字。';
  }
  return null;
}

export function validateExperienceInput(input: {
  readonly title: string;
  readonly organization: string;
  readonly timeframe: string;
  readonly summary: string;
}): string | null {
  const titleLen = countCodePoints(input.title.trim());
  if (titleLen < 1 || titleLen > 120) {
    return '标题长度需在 1 到 120 字之间。';
  }
  if (countCodePoints(input.organization.trim()) > 120) {
    return '机构或学校不能超过 120 字。';
  }
  if (countCodePoints(input.timeframe.trim()) > 60) {
    return '时间段不能超过 60 字。';
  }
  const summaryLen = countCodePoints(input.summary.trim());
  if (summaryLen < 1 || summaryLen > 2000) {
    return '经历摘要需在 1 到 2000 字之间。';
  }
  return null;
}

export function validateResumeText(rawText: string): string | null {
  const len = countCodePoints(rawText.trim());
  if (len < MIN_RESUME_TEXT_LEN || len > MAX_RESUME_TEXT_LEN) {
    return `简历文本需在 ${MIN_RESUME_TEXT_LEN} 到 ${MAX_RESUME_TEXT_LEN} 字之间。`;
  }
  return null;
}

export function validateResumePdf(file: { readonly name: string; readonly size: number }): string | null {
  if (file.size <= 0) {
    return '所选 PDF 文件为空。';
  }
  if (file.size > MAX_PDF_BYTES) {
    return 'PDF 文件不能超过 5 MB。';
  }
  if (!file.name.toLowerCase().endsWith('.pdf')) {
    return '请选择 .pdf 格式文件。';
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
    return '岗位或项目名称需在 1 到 120 字之间。';
  }
  const orgLen = countCodePoints(input.organization.trim());
  if (orgLen < 1 || orgLen > 120) {
    return '公司或院校名称需在 1 到 120 字之间。';
  }
  const descLen = countCodePoints(input.description.trim());
  if (descLen < MIN_DESCRIPTION_LEN || descLen > MAX_DESCRIPTION_LEN) {
    return `JD 或项目描述需在 ${MIN_DESCRIPTION_LEN} 到 ${MAX_DESCRIPTION_LEN} 字之间。`;
  }
  if (!Number.isInteger(input.topN) || input.topN < 1 || input.topN > 10) {
    return '选用经历数量需为 1 到 10 的整数。';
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
    return '面试轮次需在 1 到 80 字之间。';
  }
  const notesLen = countCodePoints(input.notes.trim());
  if (notesLen < 1 || notesLen > 5000) {
    return '复盘内容需在 1 到 5000 字之间。';
  }
  if (
    input.selfRating !== null &&
    (!Number.isInteger(input.selfRating) || input.selfRating < 1 || input.selfRating > 5)
  ) {
    return '自评分数需在 1 到 5 之间。';
  }
  return null;
}

export function initialsForName(fullName: string): string {
  const words = fullName.trim().split(/\s+/).filter((w) => w.length > 0);
  if (words.length === 0) {
    return '我';
  }
  const first = Array.from(words[0] ?? '')[0] ?? '我';
  if (words.length === 1) {
    const second = Array.from(words[0] ?? '')[1] ?? '';
    return `${first}${second}`.toUpperCase();
  }
  const last = Array.from(words[words.length - 1] ?? '')[0] ?? '';
  return `${first}${last}`.toUpperCase();
}

export function formatTimestamp(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return iso;
  }
  return parsed.toLocaleString('zh-CN', {
    month: 'numeric',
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
