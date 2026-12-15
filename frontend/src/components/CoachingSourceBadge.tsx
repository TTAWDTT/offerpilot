import { Chip } from '@heroui/react';
import type { CoachingSource } from '../api/coaching';

export function CoachingSourceBadge({ aiMode, model }: CoachingSource) {
  return (
    <span className="inline-flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-small text-default-500">
      <Chip size="sm" variant="flat" color={aiMode === 'LLM' ? 'secondary' : 'default'}>
        {aiMode === 'LLM' ? 'LLM' : '本地引擎 · FALLBACK'}
      </Chip>
      {model}
    </span>
  );
}
