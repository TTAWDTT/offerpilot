import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

interface SlideOverModalProps {
  readonly open: boolean;
  readonly title: string;
  readonly subtitle?: string;
  readonly onClose: () => void;
  readonly children: React.ReactNode;
}

export function SlideOverModal({
  open,
  title,
  subtitle,
  onClose,
  children
}: SlideOverModalProps) {
  useEffect(() => {
    if (!open) {
      return undefined;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) {
    return null;
  }

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#171613]/35 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="h-full w-full max-w-lg overflow-y-auto border-l border-[rgba(38,33,24,0.14)] bg-[#fcfbf8] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-[rgba(38,33,24,0.1)] pb-4">
          <div>
            <h2 className="font-editorial text-xl font-semibold text-[#171613]">{title}</h2>
            {subtitle && <p className="mt-1 text-xs text-[#6a5e52]">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-[#575249] hover:bg-[rgba(38,33,24,0.07)] hover:text-[#171613]"
            aria-label="Close panel"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="mt-5">{children}</div>
      </div>
    </div>,
    document.body
  );
}
