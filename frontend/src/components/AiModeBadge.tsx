import { Chip } from '@heroui/react';
import { Cpu, Sparkles } from 'lucide-react';
import type { AiMode } from '../api/types';
import { formatAiModeLabel } from '../lib/validation';

interface AiModeBadgeProps {
  readonly mode: AiMode;
}

export function AiModeBadge({ mode }: AiModeBadgeProps) {
  const isLlm = mode === 'LLM';
  return (
    <Chip
      size="sm"
      variant="flat"
      color={isLlm ? 'success' : 'secondary'}
      startContent={
        isLlm ? <Sparkles className="ml-1 h-3 w-3" /> : <Cpu className="ml-1 h-3 w-3" />
      }
    >
      {formatAiModeLabel(mode)}
    </Chip>
  );
}
