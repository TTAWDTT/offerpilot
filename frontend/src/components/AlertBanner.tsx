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
  error: 'border-rose-200 bg-rose-50 text-rose-900',
  warning: 'border-amber-200 bg-amber-50 text-amber-900',
  success: 'border-emerald-200 bg-emerald-50 text-emerald-900',
  info: 'border-slate-200 bg-slate-100 text-slate-800'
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
            <p>{message}</p>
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
              className="rounded-md bg-white px-2.5 py-1 text-xs font-medium text-slate-900 shadow-sm ring-1 ring-slate-300 hover:bg-slate-50"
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
