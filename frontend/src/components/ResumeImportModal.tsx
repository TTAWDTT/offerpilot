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
        sourceLabel: resumeLabel.trim() || '粘贴简历'
      });
      setResumeText('');
      setResumeLabel('');
      onTrackJob(accepted.jobId, accepted.jobType, '正在拆解简历为经历卡片', (result) => {
        if (result.status === 'COMPLETED') {
          onImported();
        }
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : '提交简历解析失败。');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePdfImport = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedPdf) {
      setError('请先选择一个 PDF 文件。');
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
      onTrackJob(accepted.jobId, accepted.jobType, `正在解析 ${filename}`, (result) => {
        if (result.status === 'COMPLETED') {
          onImported();
        }
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : '上传 PDF 简历失败。');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SlideOverModal
      open={open}
      title="导入已有简历"
      subtitle="粘贴简历文本或上传 PDF，系统会在后台自动拆分为结构化经历卡片。"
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
            粘贴文本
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
            上传 PDF（5 MB 内）
          </button>
        </div>

        {error && <AlertBanner tone="error" message={error} onDismiss={() => setError(null)} />}

        {importMode === 'text' ? (
          <form onSubmit={handleTextImport} className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-[#575249]">来源备注（选填）</label>
              <input
                type="text"
                value={resumeLabel}
                onChange={(e) => setResumeLabel(e.target.value)}
                placeholder="例如：2026 秋招简历"
                maxLength={120}
                className="paper-input mt-1 w-full px-3 py-2 text-sm"
              />
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label className="block text-xs font-medium text-[#575249]">简历正文 *</label>
                <span className="text-[11px] text-[#857e72]">20 至 30,000 字</span>
              </div>
              <textarea
                rows={8}
                value={resumeText}
                onChange={(e) => setResumeText(e.target.value)}
                placeholder="粘贴项目、实习、科研经历与技能清单..."
                className="paper-input mt-1 w-full px-3 py-2 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-[rgba(38,33,24,0.16)] px-4 py-2 text-sm font-medium text-[#575249] hover:bg-[rgba(38,33,24,0.05)]"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 rounded-lg bg-[#22201c] px-4 py-2 text-sm font-medium text-[#f8f6f0] hover:bg-[#c96442] disabled:opacity-50"
              >
                <Upload className="h-4 w-4" />
                <span>{submitting ? '提交中...' : '开始拆解'}</span>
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
                  : '点击选择 PDF 简历文件'}
              </span>
              <span className="text-xs text-[#857e72]">支持 5 MB 以内，仅提取简历中的真实经历</span>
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
                取消
              </button>
              <button
                type="submit"
                disabled={submitting || !selectedPdf}
                className="inline-flex items-center gap-2 rounded-lg bg-[#22201c] px-4 py-2 text-sm font-medium text-[#f8f6f0] hover:bg-[#c96442] disabled:opacity-50"
              >
                <Upload className="h-4 w-4" />
                <span>{submitting ? '上传中...' : '上传并拆解'}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </SlideOverModal>
  );
}
