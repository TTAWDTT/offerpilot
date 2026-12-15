import { useState } from 'react';
import { FileUp, Upload } from 'lucide-react';
import { enqueueResumePdfParse, enqueueResumeTextParse } from '../api/client';
import type { AsyncJobResponse, AsyncJobType } from '../api/types';
import { validateResumePdf, validateResumeText } from '../lib/validation';
import { AlertBanner } from './AlertBanner';
import { SlideOverModal } from './SlideOverModal';

interface ResumeImportModalProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly onTrackJob: (
    jobId: string,
    jobType: AsyncJobType,
    label: string,
    onTerminal?: (result: AsyncJobResponse) => void
  ) => void;
  readonly onImported: () => void;
}

export function ResumeImportModal({
  open,
  onClose,
  onTrackJob,
  onImported
}: ResumeImportModalProps) {
  const [importMode, setImportMode] = useState<'text' | 'pdf'>('text');
  const [resumeText, setResumeText] = useState<string>('');
  const [resumeLabel, setResumeLabel] = useState<string>('');
  const [selectedPdf, setSelectedPdf] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState<boolean>(false);

  const handleTextImport = async (event: React.FormEvent) => {
    event.preventDefault();
    const validationError = validateResumeText(resumeText);
    if (validationError) {
      setError(validationError);
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const accepted = await enqueueResumeTextParse({
        rawText: resumeText.trim(),
        sourceLabel: resumeLabel.trim() || 'Pasted Resume'
      });
      setResumeText('');
      setResumeLabel('');
      onTrackJob(accepted.jobId, accepted.jobType, 'Parsing pasted resume into cards', (result) => {
        if (result.status === 'COMPLETED') {
          onImported();
        }
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start resume parsing.');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePdfImport = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedPdf) {
      setError('Select a PDF file first.');
      return;
    }
    const validationError = validateResumePdf(selectedPdf);
    if (validationError) {
      setError(validationError);
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const accepted = await enqueueResumePdfParse(selectedPdf);
      const filename = selectedPdf.name;
      setSelectedPdf(null);
      onTrackJob(accepted.jobId, accepted.jobType, `Parsing ${filename} into cards`, (result) => {
        if (result.status === 'COMPLETED') {
          onImported();
        }
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload PDF resume.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SlideOverModal
      open={open}
      title="Import Resume"
      subtitle="Upload an existing PDF or paste plain text. OfferPilot splits it into structured experience cards in the background."
      onClose={onClose}
    >
      <div className="space-y-4">
        <div className="inline-flex rounded-full border border-[rgba(38,33,24,0.1)] bg-[rgba(38,33,24,0.05)] p-1 text-xs font-medium">
          <button
            type="button"
            onClick={() => {
              setImportMode('text');
              setError(null);
            }}
            className={`rounded-full px-3.5 py-1.5 transition ${
              importMode === 'text'
                ? 'bg-[#fcfbf8] text-[#171613] shadow-sm'
                : 'text-[#575249] hover:text-[#171613]'
            }`}
          >
            Paste Text
          </button>
          <button
            type="button"
            onClick={() => {
              setImportMode('pdf');
              setError(null);
            }}
            className={`rounded-full px-3.5 py-1.5 transition ${
              importMode === 'pdf'
                ? 'bg-[#fcfbf8] text-[#171613] shadow-sm'
                : 'text-[#575249] hover:text-[#171613]'
            }`}
          >
            Upload PDF (max 5 MB)
          </button>
        </div>

        {error && <AlertBanner tone="error" message={error} onDismiss={() => setError(null)} />}

        {importMode === 'text' ? (
          <form onSubmit={handleTextImport} className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-[#575249]">Source Label (optional)</label>
              <input
                type="text"
                value={resumeLabel}
                onChange={(e) => setResumeLabel(e.target.value)}
                placeholder="Fall 2026 CV"
                maxLength={120}
                className="paper-input mt-1 w-full px-3 py-2 text-sm"
              />
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label className="block text-xs font-medium text-[#575249]">Resume Text *</label>
                <span className="text-[11px] text-[#857e72]">20 to 30,000 characters</span>
              </div>
              <textarea
                rows={8}
                value={resumeText}
                onChange={(e) => setResumeText(e.target.value)}
                placeholder="Paste your internships, projects, research, and technical skills here..."
                className="paper-input mt-1 w-full px-3 py-2 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-[rgba(38,33,24,0.16)] px-4 py-2 text-sm font-medium text-[#575249] hover:bg-[rgba(38,33,24,0.05)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 rounded-lg bg-[#22201c] px-4 py-2 text-sm font-medium text-[#f8f6f0] hover:bg-[#c96442] disabled:opacity-50"
              >
                <Upload className="h-4 w-4" />
                <span>{submitting ? 'Starting Parse...' : 'Parse into Cards'}</span>
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handlePdfImport} className="space-y-4">
            <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-[rgba(38,33,24,0.22)] bg-[rgba(38,33,24,0.03)] px-5 py-8 text-center text-sm text-[#575249] transition hover:border-[#c96442]/50 hover:bg-[rgba(201,100,66,0.05)]">
              <FileUp className="h-6 w-6 text-[#c96442]" />
              <span className="font-medium text-[#171613]">
                {selectedPdf
                  ? `${selectedPdf.name} (${Math.round(selectedPdf.size / 1024)} KB)`
                  : 'Choose a PDF resume file'}
              </span>
              <span className="text-xs text-[#857e72]">Max 5 MB · Extracted facts stay grounded in your document</span>
              <input
                type="file"
                accept="application/pdf,.pdf"
                className="hidden"
                onChange={(e) => {
                  setSelectedPdf(e.target.files?.[0] ?? null);
                  setError(null);
                }}
              />
            </label>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-[rgba(38,33,24,0.16)] px-4 py-2 text-sm font-medium text-[#575249] hover:bg-[rgba(38,33,24,0.05)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting || !selectedPdf}
                className="inline-flex items-center gap-2 rounded-lg bg-[#22201c] px-4 py-2 text-sm font-medium text-[#f8f6f0] hover:bg-[#c96442] disabled:opacity-50"
              >
                <Upload className="h-4 w-4" />
                <span>{submitting ? 'Uploading...' : 'Upload & Parse PDF'}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </SlideOverModal>
  );
}
