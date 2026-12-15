import type {
  AnalyticsFunnelResponse,
  ApiError,
  ApplicationDetailResponse,
  ApplicationStage,
  ApplicationSummaryResponse,
  AsyncJobAcceptedResponse,
  AsyncJobResponse,
  CreateApplicationRequest,
  CreateApplicationResponse,
  CreateInterviewNoteRequest,
  DemoOperationResponse,
  ExperienceCardRequest,
  ExperienceCardResponse,
  ExperienceCategory,
  InterviewNoteResponse,
  InterviewPrepPackResponse,
  JobPoolRecommendationResponse,
  JobPoolSource,
  MatchReportResponse,
  ObservabilitySummaryResponse,
  ResumeTextParseRequest,
  StudentProfileRequest,
  StudentProfileResponse,
  UpdateStageRequest,
  UpdateStageResponse
} from './types';
import {
  isApiError,
  isRecord,
  parseAnalyticsFunnel,
  parseApplicationDetail,
  parseApplicationSummaryList,
  parseAsyncJob,
  parseAsyncJobAccepted,
  parseAsyncJobList,
  parseCreateApplicationResponse,
  parseDemoOperation,
  parseExperienceCard,
  parseExperienceCardList,
  parseInterviewNote,
  parseInterviewNoteList,
  parseInterviewPrepPackList,
  parseJobPoolRecommendationList,
  parseMatchReport,
  parseObservabilitySummary,
  parseStudentProfile,
  parseUpdateStageResponse
} from './parsers';

export class ApiClientError extends Error {
  readonly status: number;
  readonly apiError: ApiError | null;

  constructor(status: number, message: string, apiError: ApiError | null) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.apiError = apiError;
  }
}

async function parseErrorResponse(response: Response): Promise<ApiClientError> {
  let parsedError: ApiError | null = null;
  try {
    const body: unknown = await response.json();
    if (isApiError(body)) {
      parsedError = body;
    }
  } catch {
    parsedError = null;
  }
  const message = parsedError ? parsedError.message : `HTTP ${response.status}`;
  return new ApiClientError(response.status, message, parsedError);
}

export async function requestJson<T>(
  path: string,
  parse: (payload: unknown) => T,
  init?: RequestInit
): Promise<T> {
  const response = await fetch(path, init);
  if (!response.ok) {
    throw await parseErrorResponse(response);
  }
  const body: unknown = await response.json();
  return parse(body);
}

async function requestNoContent(path: string, init: RequestInit): Promise<void> {
  const response = await fetch(path, init);
  if (!response.ok) {
    throw await parseErrorResponse(response);
  }
}

function jsonInit(method: 'POST' | 'PUT' | 'PATCH', body?: unknown): RequestInit {
  return {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body)
  };
}

export async function fetchHealthStatus(): Promise<string> {
  return requestJson('/actuator/health', (payload) => {
    if (isRecord(payload) && typeof payload.status === 'string') {
      return payload.status;
    }
    return 'UNKNOWN';
  });
}

export async function listExperiences(filters?: {
  readonly category?: ExperienceCategory | 'ALL';
  readonly skill?: string;
}): Promise<readonly ExperienceCardResponse[]> {
  const params = new URLSearchParams();
  if (filters?.category && filters.category !== 'ALL') {
    params.set('category', filters.category);
  }
  if (filters?.skill && filters.skill.trim().length > 0) {
    params.set('skill', filters.skill.trim());
  }
  const query = params.toString();
  const path = query.length > 0 ? `/api/experiences?${query}` : '/api/experiences';
  return requestJson(path, parseExperienceCardList);
}

export async function createExperience(payload: ExperienceCardRequest): Promise<ExperienceCardResponse> {
  return requestJson('/api/experiences', parseExperienceCard, jsonInit('POST', payload));
}

export async function updateExperience(
  id: number,
  payload: ExperienceCardRequest
): Promise<ExperienceCardResponse> {
  return requestJson(`/api/experiences/${id}`, parseExperienceCard, jsonInit('PUT', payload));
}

export async function deleteExperience(id: number): Promise<void> {
  return requestNoContent(`/api/experiences/${id}`, { method: 'DELETE' });
}

export async function enqueueResumeTextParse(
  payload: ResumeTextParseRequest
): Promise<AsyncJobAcceptedResponse> {
  return requestJson('/api/resumes/parse-text', parseAsyncJobAccepted, jsonInit('POST', payload));
}

export async function enqueueResumePdfParse(file: File): Promise<AsyncJobAcceptedResponse> {
  const formData = new FormData();
  formData.append('file', file);
  return requestJson('/api/resumes/parse-pdf', parseAsyncJobAccepted, {
    method: 'POST',
    body: formData
  });
}

export async function listApplications(
  stage?: ApplicationStage | 'ALL'
): Promise<readonly ApplicationSummaryResponse[]> {
  const path =
    stage && stage !== 'ALL' ? `/api/applications?stage=${encodeURIComponent(stage)}` : '/api/applications';
  return requestJson(path, parseApplicationSummaryList);
}

export async function createApplication(
  payload: CreateApplicationRequest
): Promise<CreateApplicationResponse> {
  return requestJson('/api/applications', parseCreateApplicationResponse, jsonInit('POST', payload));
}

export async function getApplicationDetail(id: number): Promise<ApplicationDetailResponse> {
  return requestJson(`/api/applications/${id}`, parseApplicationDetail);
}

export async function deleteApplication(id: number): Promise<void> {
  return requestNoContent(`/api/applications/${id}`, { method: 'DELETE' });
}

export async function updateApplicationStage(
  id: number,
  payload: UpdateStageRequest
): Promise<UpdateStageResponse> {
  return requestJson(`/api/applications/${id}/stage`, parseUpdateStageResponse, jsonInit('PATCH', payload));
}

export async function getMatchReport(applicationId: number): Promise<MatchReportResponse> {
  return requestJson(`/api/applications/${applicationId}/match`, parseMatchReport);
}

export async function rerunMatch(
  applicationId: number,
  topN: number
): Promise<AsyncJobAcceptedResponse> {
  return requestJson(
    `/api/applications/${applicationId}/match`,
    parseAsyncJobAccepted,
    jsonInit('POST', { topN })
  );
}

export async function listInterviewPrepPacks(
  applicationId: number
): Promise<readonly InterviewPrepPackResponse[]> {
  return requestJson(`/api/applications/${applicationId}/interview-prep`, parseInterviewPrepPackList);
}

export async function listInterviewNotes(
  applicationId: number
): Promise<readonly InterviewNoteResponse[]> {
  return requestJson(`/api/applications/${applicationId}/notes`, parseInterviewNoteList);
}

export async function createInterviewNote(
  applicationId: number,
  payload: CreateInterviewNoteRequest
): Promise<InterviewNoteResponse> {
  return requestJson(
    `/api/applications/${applicationId}/notes`,
    parseInterviewNote,
    jsonInit('POST', payload)
  );
}

export async function listAsyncJobs(limit = 20): Promise<readonly AsyncJobResponse[]> {
  return requestJson(`/api/jobs?limit=${limit}`, parseAsyncJobList);
}

export async function getAsyncJob(jobId: string): Promise<AsyncJobResponse> {
  return requestJson(`/api/jobs/${encodeURIComponent(jobId)}`, parseAsyncJob);
}

export async function getAnalyticsFunnel(): Promise<AnalyticsFunnelResponse> {
  return requestJson('/api/analytics/funnel', parseAnalyticsFunnel);
}

export async function seedDemoWorkspace(): Promise<DemoOperationResponse> {
  return requestJson('/api/demo/seed', parseDemoOperation, { method: 'POST' });
}

export async function resetDemoWorkspace(): Promise<DemoOperationResponse> {
  return requestJson('/api/demo/reset', parseDemoOperation, { method: 'POST' });
}

export async function getObservabilitySummary(): Promise<ObservabilitySummaryResponse> {
  return requestJson('/api/observability/summary', parseObservabilitySummary);
}

export async function getStudentProfile(): Promise<StudentProfileResponse> {
  return requestJson('/api/profile', parseStudentProfile);
}

export async function updateStudentProfile(
  payload: StudentProfileRequest
): Promise<StudentProfileResponse> {
  return requestJson('/api/profile', parseStudentProfile, jsonInit('PUT', payload));
}

export async function syncDomesticJobPool(
  includeLiveFeeds = true
): Promise<AsyncJobAcceptedResponse> {
  return requestJson(
    '/api/job-pool/sync',
    parseAsyncJobAccepted,
    jsonInit('POST', { includeLiveFeeds })
  );
}

export async function listJobRecommendations(filters?: {
  readonly city?: string;
  readonly source?: JobPoolSource | 'ALL';
  readonly query?: string;
}): Promise<readonly JobPoolRecommendationResponse[]> {
  const params = new URLSearchParams();
  if (filters?.city && filters.city !== 'All') {
    params.set('city', filters.city);
  }
  if (filters?.source && filters.source !== 'ALL') {
    params.set('source', filters.source);
  }
  if (filters?.query && filters.query.trim().length > 0) {
    params.set('query', filters.query.trim());
  }
  const query = params.toString();
  const path =
    query.length > 0 ? `/api/job-pool/recommendations?${query}` : '/api/job-pool/recommendations';
  return requestJson(path, parseJobPoolRecommendationList);
}

export async function trackJobPoolItem(
  id: number,
  options?: { readonly initialStage?: ApplicationStage; readonly topN?: number }
): Promise<CreateApplicationResponse> {
  return requestJson(
    `/api/job-pool/${id}/track`,
    parseCreateApplicationResponse,
    jsonInit('POST', {
      initialStage: options?.initialStage ?? 'SAVED',
      topN: options?.topN ?? 3
    })
  );
}
