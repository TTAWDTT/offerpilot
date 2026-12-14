import type { ApiError } from './types';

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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

function isApiError(value: unknown): value is ApiError {
  if (!isRecord(value)) {
    return false;
  }
  return (
    typeof value.code === 'string' &&
    typeof value.message === 'string' &&
    isStringArray(value.details) &&
    typeof value.timestamp === 'string'
  );
}

export async function requestJson<T>(
  path: string,
  parse: (payload: unknown) => T,
  init?: RequestInit
): Promise<T> {
  const response = await fetch(path, init);
  if (!response.ok) {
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
    throw new ApiClientError(response.status, message, parsedError);
  }
  const body: unknown = await response.json();
  return parse(body);
}

export async function fetchHealthStatus(): Promise<string> {
  return requestJson('/actuator/health', (payload) => {
    if (isRecord(payload) && typeof payload.status === 'string') {
      return payload.status;
    }
    return 'UNKNOWN';
  });
}
