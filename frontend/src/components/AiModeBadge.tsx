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
      variant="flat"
      color={mode === 'LLM' ? 'secondary' : 'default'}
      title={mode === 'LLM' ? 'LLM' : 'Local Fallback'}
    >
      {formatAiModeLabel(mode)}
    </Chip>
  );
}
