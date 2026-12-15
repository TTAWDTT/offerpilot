import { Chip } from '@heroui/react';
import type { AiMode } from '../api/types';
import { formatAiModeLabel } from '../lib/validation';

interface AiModeBadgeProps {
  readonly mode: AiMode;
}

export function AiModeBadge({ mode }: AiModeBadgeProps) {
  return (
    <Chip
      size="sm"
      radius="sm"
      variant="flat"
      className="h-6 bg-default-100 px-1 text-xs text-default-600"
      title={mode === 'LLM' ? 'LLM' : 'Local Fallback'}
    >
      {formatAiModeLabel(mode)}
    </Chip>
  );
}
