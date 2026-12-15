import { useState } from 'react';
import {
  Button,
  Drawer,
  DrawerBody,
  DrawerContent,
  DrawerFooter,
  DrawerHeader,
  Input,
  Tab,
  Tabs,
  Textarea
} from '@heroui/react';
import { FileUp, Upload } from 'lucide-react';
import { enqueueResumePdfParse, enqueueResumeTextParse } from '../api/client';
import { countCodePoints, validateResumePdf, validateResumeText } from '../lib/validation';
import type { TrackJob } from '../hooks/useJobPoller';
import { AlertBanner } from './AlertBanner';

interface ResumeImportModalProps {
  readonly targetTitle?: string;
  readonly open: boolean;
  readonly onClose: () => void;
  readonly onTrackJob: TrackJob;
}

export function ResumeImportModal({
  targetTitle,
  open,
  onClose,
  onTrackJob
}: ResumeImportModalProps) {
  const [importMode, setImportMode] = useState<'text' | 'pdf'>('text');
  const [resumeText, setResumeText] = useState<string>('');
  const [resumeLabel, setResumeLabel] = useState<string>('');
  const [selectedPdf, setSelectedPdf] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState<boolean>(false);

  const handleSubmit = async () => {
    if (importMode === 'text') {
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
        onTrackJob(accepted.jobId, accepted.jobType, '提取简历经历');
        onClose();
      } catch (err) {
        setError(err instanceof Error ? err.message : '提交简历解析失败。');
      } finally {
        setSubmitting(false);
      }
      return;
    }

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
      onTrackJob(accepted.jobId, accepted.jobType, `解析 ${filename}`);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : '上传 PDF 简历失败。');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Drawer
      isOpen={open}
      onOpenChange={(isOpen) => {
        if (!isOpen) {
          onClose();
        }
      }}
      placement="right"
      size="md"
    >
      <DrawerContent>
        {(closeModal) => (
          <>
            <DrawerHeader className="flex flex-col gap-1 border-b border-default-200">
              <span>导入简历</span>
              <span className="text-tiny font-normal text-default-500">
                {targetTitle ? `导入后为「${targetTitle}」生成简历。` : '解析后会添加到经历库。'}
                启用模型时，简历文本会发送给模型处理。
              </span>
            </DrawerHeader>
            <DrawerBody className="gap-4 py-5">
              <Tabs
                aria-label="导入方式"
                fullWidth
                selectedKey={importMode}
                onSelectionChange={(key) => {
                  const next = String(key);
                  if (next === 'text' || next === 'pdf') {
                    setImportMode(next);
                    setError(null);
                  }
                }}
              >
                <Tab key="text" title="粘贴文本" />
                <Tab key="pdf" title="上传 PDF" />
              </Tabs>

              {error && <AlertBanner tone="error" message={error} onDismiss={() => setError(null)} />}

              {importMode === 'text' ? (
                <div className="space-y-4">
                  <Input
                    label="来源备注"
                    labelPlacement="outside"
                    placeholder="选填，例如：2026 秋招简历"
                    maxLength={120}
                    value={resumeLabel}
                    onValueChange={setResumeLabel}
                  />
                  <Textarea
                    isRequired
                    label="简历正文"
                    labelPlacement="outside"
                    minRows={9}
                    description={`至少 20 字 · ${countCodePoints(resumeText)} / 30,000`}
                    placeholder="粘贴简历正文"
                    value={resumeText}
                    onValueChange={setResumeText}
                  />
                </div>
              ) : (
                <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-dashed focus-within:ring-2 focus-within:ring-primary border-default-300 bg-default-50 px-6 py-10 text-center transition hover:border-primary hover:bg-primary-50/40">
                  <FileUp className="h-7 w-7 text-primary" />
                  <span className="text-small font-medium text-foreground">
                    {selectedPdf
                      ? `${selectedPdf.name} (${Math.round(selectedPdf.size / 1024)} KB)`
                      : '点击选择 PDF 简历文件'}
                  </span>
                  <span className="text-tiny text-default-500">PDF 文件，最大 5 MB</span>
                  <input
                    type="file"
                    accept="application/pdf,.pdf"
                    className="sr-only"
                    onChange={(e) => {
                      setSelectedPdf(e.target.files?.[0] ?? null);
                      setError(null);
                    }}
                  />
                </label>
              )}
            </DrawerBody>
            <DrawerFooter className="border-t border-default-200">
              <Button variant="flat" onPress={closeModal}>
                取消
              </Button>
              <Button
                color="primary"
                isLoading={submitting}
                isDisabled={importMode === 'pdf' && !selectedPdf}
                startContent={!submitting ? <Upload className="h-4 w-4" /> : undefined}
                onPress={() => void handleSubmit()}
              >
                {targetTitle ? '导入并生成' : '导入经历库'}
              </Button>
            </DrawerFooter>
          </>
        )}
      </DrawerContent>
    </Drawer>
  );
}
