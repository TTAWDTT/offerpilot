export type ExperienceCategory = 'PROJECT' | 'INTERNSHIP' | 'COURSE' | 'RESEARCH' | 'AWARD';

export type ApplicationType = 'JOB' | 'INTERNSHIP' | 'GRAD_SCHOOL';

export type ApplicationStage =
  | 'SAVED'
  | 'APPLIED'
  | 'ONLINE_ASSESSMENT'
  | 'INTERVIEW_1'
  | 'INTERVIEW_2'
  | 'OFFER'
  | 'REJECTED';

export type AsyncJobType = 'RESUME_PARSE' | 'JD_MATCH' | 'INTERVIEW_PREP' | 'JOB_FEED_SYNC';

export type JobPoolSource = 'V2EX_LIVE' | 'RUBYCHINA_LIVE' | 'CURATED_CHINA_CAMPUS';

export type AsyncJobStatus = 'QUEUED' | 'PROCESSING' | 'COMPLETED' | 'FAILED';

export type AiMode = 'LLM' | 'FALLBACK';

export interface ApiError {
  readonly code: string;
  readonly message: string;
  readonly details: readonly string[];
  readonly timestamp: string;
}

export interface ExperienceCardRequest {
  readonly category: ExperienceCategory;
  readonly title: string;
  readonly organization?: string | null;
  readonly timeframe?: string | null;
  readonly summary: string;
  readonly highlights?: readonly string[];
  readonly skills?: readonly string[];
}

export interface ExperienceCardResponse {
  readonly id: number;
  readonly category: ExperienceCategory;
  readonly title: string;
  readonly organization: string | null;
  readonly timeframe: string | null;
  readonly summary: string;
  readonly highlights: readonly string[];
  readonly skills: readonly string[];
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface ResumeTextParseRequest {
  readonly rawText: string;
  readonly sourceLabel?: string | null;
}

export interface AsyncJobAcceptedResponse {
  readonly jobId: string;
  readonly jobType: AsyncJobType;
  readonly status: AsyncJobStatus;
}

export interface AsyncJobResponse {
  readonly jobId: string;
  readonly jobType: AsyncJobType;
  readonly status: AsyncJobStatus;
  readonly applicationId: number | null;
  readonly createdCount: number | null;
  readonly aiMode: AiMode | null;
  readonly errorSummary: string | null;
  readonly attemptCount: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface CreateApplicationRequest {
  readonly applicationType: ApplicationType;
  readonly targetTitle: string;
  readonly organization: string;
  readonly description: string;
  readonly initialStage?: ApplicationStage;
  readonly topN?: number;
}

export interface ApplicationSummaryResponse {
  readonly id: number;
  readonly applicationType: ApplicationType;
  readonly targetTitle: string;
  readonly organization: string;
  readonly stage: ApplicationStage;
  readonly topN: number;
  readonly version: number;
  readonly latestMatchScore: number | null;
  readonly latestMatchAiMode: AiMode | null;
  readonly prepPackCount: number;
  readonly noteCount: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface CreateApplicationResponse {
  readonly application: ApplicationSummaryResponse;
  readonly matchJobId: string;
}

export interface StageHistoryEntry {
  readonly id: number;
  readonly fromStage: ApplicationStage | null;
  readonly toStage: ApplicationStage;
  readonly changedAt: string;
}

export interface MatchReportResponse {
  readonly id: number;
  readonly applicationId: number;
  readonly matchScore: number;
  readonly matchedSkills: readonly string[];
  readonly missingSkills: readonly string[];
  readonly selectedCardIds: readonly number[];
  readonly tailoredResumeMarkdown: string;
  readonly aiMode: AiMode;
  readonly generatedAt: string;
}

export interface InterviewQuestionItem {
  readonly question: string;
  readonly focusTopic: string;
  readonly rationale: string;
  readonly suggestedApproach: string;
}

export interface InterviewPrepPackResponse {
  readonly id: number;
  readonly applicationId: number;
  readonly triggerStage: ApplicationStage;
  readonly questions: readonly InterviewQuestionItem[];
  readonly aiMode: AiMode;
  readonly generatedAt: string;
}

export interface CreateInterviewNoteRequest {
  readonly roundName: string;
  readonly notes: string;
  readonly weakTopics?: readonly string[];
  readonly selfRating?: number | null;
}

export interface InterviewNoteResponse {
  readonly id: number;
  readonly applicationId: number;
  readonly roundName: string;
  readonly notes: string;
  readonly weakTopics: readonly string[];
  readonly selfRating: number | null;
  readonly createdAt: string;
}

export interface ApplicationDetailResponse {
  readonly id: number;
  readonly applicationType: ApplicationType;
  readonly targetTitle: string;
  readonly organization: string;
  readonly description: string;
  readonly stage: ApplicationStage;
  readonly topN: number;
  readonly version: number;
  readonly latestMatchReport: MatchReportResponse | null;
  readonly stageHistory: readonly StageHistoryEntry[];
  readonly prepPacks: readonly InterviewPrepPackResponse[];
  readonly notes: readonly InterviewNoteResponse[];
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface UpdateStageRequest {
  readonly stage: ApplicationStage;
  readonly version: number;
}

export interface UpdateStageResponse {
  readonly application: ApplicationSummaryResponse;
  readonly idempotent: boolean;
  readonly prepJobId: string | null;
}

export interface FunnelStageMetric {
  readonly stage: ApplicationStage;
  readonly reachedCount: number;
  readonly currentCount: number;
  readonly stageConversionRate: number;
}

export interface WeakTopicMetric {
  readonly topic: string;
  readonly count: number;
}

export interface AnalyticsFunnelResponse {
  readonly totalApplications: number;
  readonly averageMatchScore: number;
  readonly stages: readonly FunnelStageMetric[];
  readonly topWeakTopics: readonly WeakTopicMetric[];
}

export interface DemoOperationResponse {
  readonly experienceCount: number;
  readonly applicationCount: number;
  readonly noteCount: number;
}

export interface ObservabilitySummaryResponse {
  readonly activeProfile: string;
  readonly databaseEngine: string;
  readonly jmsMode: string;
  readonly configuredAiMode: AiMode;
  readonly jobsQueued: number;
  readonly jobsProcessing: number;
  readonly jobsCompleted: number;
  readonly jobsFailed: number;
}

export interface StudentProfileRequest {
  readonly fullName: string;
  readonly university?: string | null;
  readonly major?: string | null;
  readonly graduationYear?: number | null;
  readonly targetCities?: readonly string[];
  readonly targetRoles?: readonly string[];
  readonly selfIntroduction?: string;
  readonly coreSkills?: readonly string[];
  readonly links?: readonly string[];
}

export interface StudentProfileResponse {
  readonly fullName: string;
  readonly university: string | null;
  readonly major: string | null;
  readonly graduationYear: number | null;
  readonly targetCities: readonly string[];
  readonly targetRoles: readonly string[];
  readonly selfIntroduction: string;
  readonly coreSkills: readonly string[];
  readonly links: readonly string[];
  readonly updatedAt: string;
}

export interface JobFeedSyncRequest {
  readonly includeLiveFeeds?: boolean;
}

export interface JobPoolRecommendationResponse {
  readonly id: number;
  readonly source: JobPoolSource;
  readonly title: string;
  readonly organization: string;
  readonly city: string;
  readonly salaryRange: string | null;
  readonly applicationType: ApplicationType;
  readonly description: string;
  readonly skills: readonly string[];
  readonly sourceUrl: string | null;
  readonly matchScore: number;
  readonly matchedSkills: readonly string[];
  readonly missingSkills: readonly string[];
  readonly cityMatched: boolean;
  readonly alreadyTrackedApplicationId: number | null;
  readonly fetchedAt: string;
}
