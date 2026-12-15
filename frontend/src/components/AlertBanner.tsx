import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

export type BannerTone = 'error' | 'success' | 'info' | 'warning';

interface AlertBannerProps {
  readonly tone: BannerTone;
  readonly title?: string;
  readonly message: string;
  readonly details?: readonly string[];
  readonly actionLabel?: string;
  readonly onAction?: () => void;
  readonly onDismiss?: () => void;
}

const TONE_CLASSES: Readonly<Record<BannerTone, string>> = {
  error: 'border-[#c96442]/35 bg-[#fbf0eb] text-[#7c3217]',
  warning: 'border-[#b8743b]/35 bg-[#fbf4ea] text-[#7a4b1f]',
  success: 'border-[#266341]/30 bg-[#edf6f0] text-[#1f5135]',
  info: 'border-[rgba(38,33,24,0.14)] bg-[#f0ede5] text-[#454038]'
};

export function AlertBanner({
  tone,
  title,
  message,
  details,
  actionLabel,
  onAction,
  onDismiss
}: AlertBannerProps) {
  return (
    <div className={`rounded-lg border px-4 py-3 text-sm ${TONE_CLASSES[tone]}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          {tone === 'success' ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          ) : tone === 'info' ? (
            <Info className="mt-0.5 h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          <div>
            {title && <p className="font-semibold">{title}</p>}
            <p className="leading-relaxed">{message}</p>
            {details && details.length > 0 && (
              <ul className="mt-1 list-disc pl-5 text-xs opacity-90">
                {details.map((item, idx) => (
                  <li key={`${item}-${idx}`}>{item}</li>
                ))}
              </ul>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          {actionLabel && onAction && (
            <button
              type="button"
              onClick={onAction}
              className="rounded-md bg-[#fcfbf8] px-2.5 py-1 text-xs font-medium text-[#1f1e1a] shadow-sm ring-1 ring-[rgba(38,33,24,0.18)] hover:bg-[#f5f4ef]"
            >
              {actionLabel}
            </button>
          )}
          {onDismiss && (
            <button
              type="button"
              onClick={onDismiss}
              className="rounded p-1 opacity-60 hover:bg-black/5 hover:opacity-100"
              aria-label="Dismiss notice"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
