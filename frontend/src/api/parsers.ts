import type {
  AiMode,
  AnalyticsFunnelResponse,
  ApiError,
  ApplicationDetailResponse,
  ApplicationStage,
  ApplicationSummaryResponse,
  ApplicationType,
  AsyncJobAcceptedResponse,
  AsyncJobResponse,
  AsyncJobStatus,
  AsyncJobType,
  CreateApplicationResponse,
  DemoOperationResponse,
  ExperienceCardResponse,
  ExperienceCategory,
  FunnelStageMetric,
  InterviewNoteResponse,
  InterviewPrepPackResponse,
  InterviewQuestionItem,
  JobPoolRecommendationResponse,
  JobPoolSource,
  MatchReportResponse,
  ObservabilitySummaryResponse,
  StageHistoryEntry,
  StudentProfileResponse,
  UpdateStageResponse,
  WeakTopicMetric
} from './types';

import type { CalendarEntry, RadarJob, RadarPage } from './radar';

const EXPERIENCE_CATEGORIES: readonly ExperienceCategory[] = [
  'PROJECT',
  'INTERNSHIP',
  'COURSE',
  'RESEARCH',
  'AWARD'
];

const APPLICATION_TYPES: readonly ApplicationType[] = ['JOB', 'INTERNSHIP', 'GRAD_SCHOOL'];

const APPLICATION_STAGES: readonly ApplicationStage[] = [
  'SAVED',
  'APPLIED',
  'ONLINE_ASSESSMENT',
  'INTERVIEW_1',
  'INTERVIEW_2',
  'OFFER',
  'REJECTED'
];

const ASYNC_JOB_TYPES: readonly AsyncJobType[] = [
  'RESUME_PARSE',
  'JD_MATCH',
  'INTERVIEW_PREP',
  'JOB_FEED_SYNC'
];

const JOB_POOL_SOURCES: readonly JobPoolSource[] = [
  'V2EX_LIVE',
  'RUBYCHINA_LIVE',
  'CURATED_CHINA_CAMPUS'
];

const ASYNC_JOB_STATUSES: readonly AsyncJobStatus[] = ['QUEUED', 'PROCESSING', 'COMPLETED', 'FAILED'];

const AI_MODES: readonly AiMode[] = ['LLM', 'FALLBACK'];

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function expectRecord(value: unknown, context: string): Record<string, unknown> {
  if (!isRecord(value)) {
    throw new Error(`Expected object for ${context}`);
  }
  return value;
}

function expectString(record: Record<string, unknown>, field: string, context: string): string {
  const value = record[field];
  if (typeof value !== 'string') {
    throw new Error(`Expected string ${context}.${field}`);
  }
  return value;
}

function expectNullableString(record: Record<string, unknown>, field: string, context: string): string | null {
  const value = record[field];
  if (value === undefined || value === null) {
    return null;
  }
  if (typeof value !== 'string') {
    throw new Error(`Expected nullable string ${context}.${field}`);
  }
  return value;
}

function expectNumber(record: Record<string, unknown>, field: string, context: string): number {
  const value = record[field];
  if (typeof value !== 'number' || Number.isNaN(value)) {
    throw new Error(`Expected number ${context}.${field}`);
  }
  return value;
}

function expectNullableNumber(record: Record<string, unknown>, field: string, context: string): number | null {
  const value = record[field];
  if (value === undefined || value === null) {
    return null;
  }
  if (typeof value !== 'number' || Number.isNaN(value)) {
    throw new Error(`Expected nullable number ${context}.${field}`);
  }
  return value;
}

function expectBoolean(record: Record<string, unknown>, field: string, context: string): boolean {
  const value = record[field];
  if (typeof value !== 'boolean') {
    throw new Error(`Expected boolean ${context}.${field}`);
  }
  return value;
}

function expectStringArray(record: Record<string, unknown>, field: string, context: string): readonly string[] {
  const value = record[field];
  if (!Array.isArray(value) || !value.every((item): item is string => typeof item === 'string')) {
    throw new Error(`Expected string[] ${context}.${field}`);
  }
  return value;
}

function expectNumberArray(record: Record<string, unknown>, field: string, context: string): readonly number[] {
  const value = record[field];
  if (
    !Array.isArray(value) ||
    !value.every((item): item is number => typeof item === 'number' && !Number.isNaN(item))
  ) {
    throw new Error(`Expected number[] ${context}.${field}`);
  }
  return value;
}

function expectEnum<T extends string>(
  record: Record<string, unknown>,
  field: string,
  allowed: readonly T[],
  context: string
): T {
  const value = expectString(record, field, context);
  const matched = allowed.find((candidate) => candidate === value);
  if (matched === undefined) {
    throw new Error(`Unexpected enum value "${value}" at ${context}.${field}`);
  }
  return matched;
}

function expectNullableEnum<T extends string>(
  record: Record<string, unknown>,
  field: string,
  allowed: readonly T[],
  context: string
): T | null {
  const value = record[field];
  if (value === undefined || value === null) {
    return null;
  }
  return expectEnum(record, field, allowed, context);
}

function expectArray<T>(value: unknown, itemParser: (item: unknown) => T, context: string): readonly T[] {
  if (!Array.isArray(value)) {
    throw new Error(`Expected array for ${context}`);
  }
  return value.map((item) => itemParser(item));
}

export function isApiError(value: unknown): value is ApiError {
  if (!isRecord(value)) {
    return false;
  }
  const details = value.details;
  return (
    typeof value.code === 'string' &&
    typeof value.message === 'string' &&
    Array.isArray(details) &&
    details.every((item) => typeof item === 'string') &&
    typeof value.timestamp === 'string'
  );
}

export function parseExperienceCard(payload: unknown): ExperienceCardResponse {
  const r = expectRecord(payload, 'ExperienceCardResponse');
  return {
    id: expectNumber(r, 'id', 'ExperienceCardResponse'),
    category: expectEnum(r, 'category', EXPERIENCE_CATEGORIES, 'ExperienceCardResponse'),
    title: expectString(r, 'title', 'ExperienceCardResponse'),
    organization: expectNullableString(r, 'organization', 'ExperienceCardResponse'),
    timeframe: expectNullableString(r, 'timeframe', 'ExperienceCardResponse'),
    summary: expectString(r, 'summary', 'ExperienceCardResponse'),
    highlights: expectStringArray(r, 'highlights', 'ExperienceCardResponse'),
    skills: expectStringArray(r, 'skills', 'ExperienceCardResponse'),
    createdAt: expectString(r, 'createdAt', 'ExperienceCardResponse'),
    updatedAt: expectString(r, 'updatedAt', 'ExperienceCardResponse')
  };
}

export function parseExperienceCardList(payload: unknown): readonly ExperienceCardResponse[] {
  return expectArray(payload, parseExperienceCard, 'ExperienceCardResponse[]');
}

export function parseAsyncJobAccepted(payload: unknown): AsyncJobAcceptedResponse {
  const r = expectRecord(payload, 'AsyncJobAcceptedResponse');
  return {
    jobId: expectString(r, 'jobId', 'AsyncJobAcceptedResponse'),
    jobType: expectEnum(r, 'jobType', ASYNC_JOB_TYPES, 'AsyncJobAcceptedResponse'),
    status: expectEnum(r, 'status', ASYNC_JOB_STATUSES, 'AsyncJobAcceptedResponse')
  };
}

export function parseAsyncJob(payload: unknown): AsyncJobResponse {
  const r = expectRecord(payload, 'AsyncJobResponse');
  return {
    jobId: expectString(r, 'jobId', 'AsyncJobResponse'),
    jobType: expectEnum(r, 'jobType', ASYNC_JOB_TYPES, 'AsyncJobResponse'),
    status: expectEnum(r, 'status', ASYNC_JOB_STATUSES, 'AsyncJobResponse'),
    applicationId: expectNullableNumber(r, 'applicationId', 'AsyncJobResponse'),
    createdCount: expectNullableNumber(r, 'createdCount', 'AsyncJobResponse'),
    aiMode: expectNullableEnum(r, 'aiMode', AI_MODES, 'AsyncJobResponse'),
    errorSummary: expectNullableString(r, 'errorSummary', 'AsyncJobResponse'),
    attemptCount: expectNumber(r, 'attemptCount', 'AsyncJobResponse'),
    createdAt: expectString(r, 'createdAt', 'AsyncJobResponse'),
    updatedAt: expectString(r, 'updatedAt', 'AsyncJobResponse')
  };
}

export function parseAsyncJobList(payload: unknown): readonly AsyncJobResponse[] {
  return expectArray(payload, parseAsyncJob, 'AsyncJobResponse[]');
}

export function parseApplicationSummary(payload: unknown): ApplicationSummaryResponse {
  const r = expectRecord(payload, 'ApplicationSummaryResponse');
  return {
    id: expectNumber(r, 'id', 'ApplicationSummaryResponse'),
    applicationType: expectEnum(r, 'applicationType', APPLICATION_TYPES, 'ApplicationSummaryResponse'),
    targetTitle: expectString(r, 'targetTitle', 'ApplicationSummaryResponse'),
    organization: expectString(r, 'organization', 'ApplicationSummaryResponse'),
    stage: expectEnum(r, 'stage', APPLICATION_STAGES, 'ApplicationSummaryResponse'),
    topN: expectNumber(r, 'topN', 'ApplicationSummaryResponse'),
    version: expectNumber(r, 'version', 'ApplicationSummaryResponse'),
    latestMatchScore: expectNullableNumber(r, 'latestMatchScore', 'ApplicationSummaryResponse'),
    latestMatchAiMode: expectNullableEnum(r, 'latestMatchAiMode', AI_MODES, 'ApplicationSummaryResponse'),
    prepPackCount: expectNumber(r, 'prepPackCount', 'ApplicationSummaryResponse'),
    noteCount: expectNumber(r, 'noteCount', 'ApplicationSummaryResponse'),
    createdAt: expectString(r, 'createdAt', 'ApplicationSummaryResponse'),
    updatedAt: expectString(r, 'updatedAt', 'ApplicationSummaryResponse')
  };
}

export function parseApplicationSummaryList(payload: unknown): readonly ApplicationSummaryResponse[] {
  return expectArray(payload, parseApplicationSummary, 'ApplicationSummaryResponse[]');
}

export function parseCreateApplicationResponse(payload: unknown): CreateApplicationResponse {
  const r = expectRecord(payload, 'CreateApplicationResponse');
  return {
    application: parseApplicationSummary(r.application),
    matchJobId: expectString(r, 'matchJobId', 'CreateApplicationResponse')
  };
}

export function parseStageHistoryEntry(payload: unknown): StageHistoryEntry {
  const r = expectRecord(payload, 'StageHistoryEntry');
  return {
    id: expectNumber(r, 'id', 'StageHistoryEntry'),
    fromStage: expectNullableEnum(r, 'fromStage', APPLICATION_STAGES, 'StageHistoryEntry'),
    toStage: expectEnum(r, 'toStage', APPLICATION_STAGES, 'StageHistoryEntry'),
    changedAt: expectString(r, 'changedAt', 'StageHistoryEntry')
  };
}

export function parseMatchReport(payload: unknown): MatchReportResponse {
  const r = expectRecord(payload, 'MatchReportResponse');
  return {
    id: expectNumber(r, 'id', 'MatchReportResponse'),
    applicationId: expectNumber(r, 'applicationId', 'MatchReportResponse'),
    matchScore: expectNumber(r, 'matchScore', 'MatchReportResponse'),
    matchedSkills: expectStringArray(r, 'matchedSkills', 'MatchReportResponse'),
    missingSkills: expectStringArray(r, 'missingSkills', 'MatchReportResponse'),
    selectedCardIds: expectNumberArray(r, 'selectedCardIds', 'MatchReportResponse'),
    tailoredResumeMarkdown: expectString(r, 'tailoredResumeMarkdown', 'MatchReportResponse'),
    aiMode: expectEnum(r, 'aiMode', AI_MODES, 'MatchReportResponse'),
    generatedAt: expectString(r, 'generatedAt', 'MatchReportResponse')
  };
}

function parseInterviewQuestionItem(payload: unknown): InterviewQuestionItem {
  const r = expectRecord(payload, 'InterviewQuestionItem');
  return {
    question: expectString(r, 'question', 'InterviewQuestionItem'),
    focusTopic: expectString(r, 'focusTopic', 'InterviewQuestionItem'),
    rationale: expectString(r, 'rationale', 'InterviewQuestionItem'),
    suggestedApproach: expectString(r, 'suggestedApproach', 'InterviewQuestionItem')
  };
}

export function parseInterviewPrepPack(payload: unknown): InterviewPrepPackResponse {
  const r = expectRecord(payload, 'InterviewPrepPackResponse');
  return {
    id: expectNumber(r, 'id', 'InterviewPrepPackResponse'),
    applicationId: expectNumber(r, 'applicationId', 'InterviewPrepPackResponse'),
    triggerStage: expectEnum(r, 'triggerStage', APPLICATION_STAGES, 'InterviewPrepPackResponse'),
    questions: expectArray(r.questions, parseInterviewQuestionItem, 'InterviewPrepPackResponse.questions'),
    aiMode: expectEnum(r, 'aiMode', AI_MODES, 'InterviewPrepPackResponse'),
    generatedAt: expectString(r, 'generatedAt', 'InterviewPrepPackResponse')
  };
}

export function parseInterviewPrepPackList(payload: unknown): readonly InterviewPrepPackResponse[] {
  return expectArray(payload, parseInterviewPrepPack, 'InterviewPrepPackResponse[]');
}

export function parseInterviewNote(payload: unknown): InterviewNoteResponse {
  const r = expectRecord(payload, 'InterviewNoteResponse');
  return {
    id: expectNumber(r, 'id', 'InterviewNoteResponse'),
    applicationId: expectNumber(r, 'applicationId', 'InterviewNoteResponse'),
    roundName: expectString(r, 'roundName', 'InterviewNoteResponse'),
    notes: expectString(r, 'notes', 'InterviewNoteResponse'),
    weakTopics: expectStringArray(r, 'weakTopics', 'InterviewNoteResponse'),
    selfRating: expectNullableNumber(r, 'selfRating', 'InterviewNoteResponse'),
    createdAt: expectString(r, 'createdAt', 'InterviewNoteResponse')
  };
}

export function parseInterviewNoteList(payload: unknown): readonly InterviewNoteResponse[] {
  return expectArray(payload, parseInterviewNote, 'InterviewNoteResponse[]');
}

export function parseApplicationDetail(payload: unknown): ApplicationDetailResponse {
  const r = expectRecord(payload, 'ApplicationDetailResponse');
  return {
    id: expectNumber(r, 'id', 'ApplicationDetailResponse'),
    applicationType: expectEnum(r, 'applicationType', APPLICATION_TYPES, 'ApplicationDetailResponse'),
    targetTitle: expectString(r, 'targetTitle', 'ApplicationDetailResponse'),
    organization: expectString(r, 'organization', 'ApplicationDetailResponse'),
    description: expectString(r, 'description', 'ApplicationDetailResponse'),
    stage: expectEnum(r, 'stage', APPLICATION_STAGES, 'ApplicationDetailResponse'),
    topN: expectNumber(r, 'topN', 'ApplicationDetailResponse'),
    version: expectNumber(r, 'version', 'ApplicationDetailResponse'),
    latestMatchReport:
      r.latestMatchReport === null || r.latestMatchReport === undefined
        ? null
        : parseMatchReport(r.latestMatchReport),
    stageHistory: expectArray(r.stageHistory, parseStageHistoryEntry, 'ApplicationDetailResponse.stageHistory'),
    prepPacks: expectArray(r.prepPacks, parseInterviewPrepPack, 'ApplicationDetailResponse.prepPacks'),
    notes: expectArray(r.notes, parseInterviewNote, 'ApplicationDetailResponse.notes'),
    createdAt: expectString(r, 'createdAt', 'ApplicationDetailResponse'),
    updatedAt: expectString(r, 'updatedAt', 'ApplicationDetailResponse')
  };
}

export function parseUpdateStageResponse(payload: unknown): UpdateStageResponse {
  const r = expectRecord(payload, 'UpdateStageResponse');
  return {
    application: parseApplicationSummary(r.application),
    idempotent: expectBoolean(r, 'idempotent', 'UpdateStageResponse'),
    prepJobId: expectNullableString(r, 'prepJobId', 'UpdateStageResponse')
  };
}

function parseFunnelStageMetric(payload: unknown): FunnelStageMetric {
  const r = expectRecord(payload, 'FunnelStageMetric');
  return {
    stage: expectEnum(r, 'stage', APPLICATION_STAGES, 'FunnelStageMetric'),
    reachedCount: expectNumber(r, 'reachedCount', 'FunnelStageMetric'),
    currentCount: expectNumber(r, 'currentCount', 'FunnelStageMetric'),
    stageConversionRate: expectNumber(r, 'stageConversionRate', 'FunnelStageMetric')
  };
}

function parseWeakTopicMetric(payload: unknown): WeakTopicMetric {
  const r = expectRecord(payload, 'WeakTopicMetric');
  return {
    topic: expectString(r, 'topic', 'WeakTopicMetric'),
    count: expectNumber(r, 'count', 'WeakTopicMetric')
  };
}

export function parseAnalyticsFunnel(payload: unknown): AnalyticsFunnelResponse {
  const r = expectRecord(payload, 'AnalyticsFunnelResponse');
  return {
    totalApplications: expectNumber(r, 'totalApplications', 'AnalyticsFunnelResponse'),
    averageMatchScore: expectNumber(r, 'averageMatchScore', 'AnalyticsFunnelResponse'),
    stages: expectArray(r.stages, parseFunnelStageMetric, 'AnalyticsFunnelResponse.stages'),
    topWeakTopics: expectArray(r.topWeakTopics, parseWeakTopicMetric, 'AnalyticsFunnelResponse.topWeakTopics')
  };
}

export function parseDemoOperation(payload: unknown): DemoOperationResponse {
  const r = expectRecord(payload, 'DemoOperationResponse');
  return {
    experienceCount: expectNumber(r, 'experienceCount', 'DemoOperationResponse'),
    applicationCount: expectNumber(r, 'applicationCount', 'DemoOperationResponse'),
    noteCount: expectNumber(r, 'noteCount', 'DemoOperationResponse')
  };
}

export function parseObservabilitySummary(payload: unknown): ObservabilitySummaryResponse {
  const r = expectRecord(payload, 'ObservabilitySummaryResponse');
  return {
    activeProfile: expectString(r, 'activeProfile', 'ObservabilitySummaryResponse'),
    databaseEngine: expectString(r, 'databaseEngine', 'ObservabilitySummaryResponse'),
    jmsMode: expectString(r, 'jmsMode', 'ObservabilitySummaryResponse'),
    configuredAiMode: expectEnum(r, 'configuredAiMode', AI_MODES, 'ObservabilitySummaryResponse'),
    jobsQueued: expectNumber(r, 'jobsQueued', 'ObservabilitySummaryResponse'),
    jobsProcessing: expectNumber(r, 'jobsProcessing', 'ObservabilitySummaryResponse'),
    jobsCompleted: expectNumber(r, 'jobsCompleted', 'ObservabilitySummaryResponse'),
    jobsFailed: expectNumber(r, 'jobsFailed', 'ObservabilitySummaryResponse')
  };
}

export function parseStudentProfile(payload: unknown): StudentProfileResponse {
  const r = expectRecord(payload, 'StudentProfileResponse');
  return {
    fullName: expectString(r, 'fullName', 'StudentProfileResponse'),
    university: expectNullableString(r, 'university', 'StudentProfileResponse'),
    major: expectNullableString(r, 'major', 'StudentProfileResponse'),
    graduationYear: expectNullableNumber(r, 'graduationYear', 'StudentProfileResponse'),
    targetCities: expectStringArray(r, 'targetCities', 'StudentProfileResponse'),
    targetRoles: expectStringArray(r, 'targetRoles', 'StudentProfileResponse'),
    selfIntroduction: expectString(r, 'selfIntroduction', 'StudentProfileResponse'),
    coreSkills: expectStringArray(r, 'coreSkills', 'StudentProfileResponse'),
    links: expectStringArray(r, 'links', 'StudentProfileResponse'),
    updatedAt: expectString(r, 'updatedAt', 'StudentProfileResponse')
  };
}

export function parseJobPoolRecommendation(payload: unknown): JobPoolRecommendationResponse {
  const r = expectRecord(payload, 'JobPoolRecommendationResponse');
  return {
    source: expectEnum(r, 'source', JOB_POOL_SOURCES, 'JobPoolRecommendationResponse'),
    ...parseJobFields(r)
  };
}

function parseJobFields(r: Record<string, unknown>) {
  return {
    id: expectNumber(r, 'id', 'JobPoolRecommendationResponse'),
    title: expectString(r, 'title', 'JobPoolRecommendationResponse'),
    organization: expectString(r, 'organization', 'JobPoolRecommendationResponse'),
    city: expectString(r, 'city', 'JobPoolRecommendationResponse'),
    salaryRange: expectNullableString(r, 'salaryRange', 'JobPoolRecommendationResponse'),
    applicationType: expectEnum(r, 'applicationType', APPLICATION_TYPES, 'JobPoolRecommendationResponse'),
    description: expectString(r, 'description', 'JobPoolRecommendationResponse'),
    skills: expectStringArray(r, 'skills', 'JobPoolRecommendationResponse'),
    sourceUrl: expectNullableString(r, 'sourceUrl', 'JobPoolRecommendationResponse'),
    matchScore: expectNumber(r, 'matchScore', 'JobPoolRecommendationResponse'),
    matchedSkills: expectStringArray(r, 'matchedSkills', 'JobPoolRecommendationResponse'),
    missingSkills: expectStringArray(r, 'missingSkills', 'JobPoolRecommendationResponse'),
    cityMatched: expectBoolean(r, 'cityMatched', 'JobPoolRecommendationResponse'),
    alreadyTrackedApplicationId: expectNullableNumber(
      r,
      'alreadyTrackedApplicationId',
      'JobPoolRecommendationResponse'
    ),
    fetchedAt: expectString(r, 'fetchedAt', 'JobPoolRecommendationResponse')
  };
}

export function parseJobPoolRecommendationList(
  payload: unknown
): readonly JobPoolRecommendationResponse[] {
  return expectArray(payload, parseJobPoolRecommendation, 'JobPoolRecommendationResponse[]');
}

function parseRadarJob(payload: unknown, direct: boolean): RadarJob {
  const r = expectRecord(payload, 'RadarJob');
  const sourceId = expectString(r, 'sourceId', 'RadarJob');
  if (direct && !sourceId.startsWith('greenhouse-')) {
    throw new Error('Enterprise feed is not available on this server');
  }
  return {
    ...parseJobFields(r),
    source: direct ? 'DIRECT' : 'JOB_RADAR',
    externalId: expectString(r, 'externalId', 'RadarJob'),
    sourceId,
    cities: [...expectStringArray(r, 'cities', 'RadarJob')],
    degree: expectNullableString(r, 'degree', 'RadarJob'),
    graduateYear: expectNullableNumber(r, 'graduateYear', 'RadarJob'),
    category: expectString(r, 'category', 'RadarJob'),
    publishedAt: expectNullableString(r, 'publishedAt', 'RadarJob'),
    firstSeenAt: expectString(r, 'firstSeenAt', 'RadarJob'),
    lastSeenAt: expectString(r, 'lastSeenAt', 'RadarJob'),
    deadline: expectNullableString(r, 'deadline', 'RadarJob'),
    recent: expectBoolean(r, 'recent', 'RadarJob'),
    personalized: expectBoolean(r, 'personalized', 'RadarJob')
  };
}

export function parseRadarPage(payload: unknown, direct = false): RadarPage {
  const r = expectRecord(payload, 'RadarPage');
  return {
    items: [...expectArray(r.items, (item) => parseRadarJob(item, direct), 'RadarPage.items')],
    total: expectNumber(r, 'total', 'RadarPage'),
    page: expectNumber(r, 'page', 'RadarPage'),
    size: expectNumber(r, 'size', 'RadarPage'),
    generation: expectNullableString(r, 'generation', 'RadarPage'),
    asOf: expectNullableString(r, 'asOf', 'RadarPage'),
    categories: [...expectStringArray(r, 'categories', 'RadarPage')],
    cities: [...expectStringArray(r, 'cities', 'RadarPage')],
    degrees: [...expectStringArray(r, 'degrees', 'RadarPage')],
    years: [...expectNumberArray(r, 'years', 'RadarPage')],
    syncing: expectBoolean(r, 'syncing', 'RadarPage'),
    syncError: expectNullableString(r, 'syncError', 'RadarPage'),
    checkedAt: expectNullableString(r, 'checkedAt', 'RadarPage')
  };
}

export function parseRadarCalendar(payload: unknown): CalendarEntry[] {
  return [...expectArray(payload, (entry) => {
    const r = expectRecord(entry, 'CalendarEntry');
    return {
      company: expectString(r, 'company', 'CalendarEntry'),
      type: expectString(r, 'type', 'CalendarEntry'),
      year: expectNullableNumber(r, 'year', 'CalendarEntry'),
      cities: [...expectStringArray(r, 'cities', 'CalendarEntry')],
      start: expectNullableString(r, 'start', 'CalendarEntry'),
      end: expectString(r, 'end', 'CalendarEntry'),
      url: expectString(r, 'url', 'CalendarEntry'),
      asOf: expectNullableString(r, 'asOf', 'CalendarEntry')
    };
  }, 'CalendarEntry[]')];
}
