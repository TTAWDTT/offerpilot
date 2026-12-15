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
import type { AsyncJobResponse, AsyncJobType } from '../api/types';
import { validateResumePdf, validateResumeText } from '../lib/validation';
import { AlertBanner } from './AlertBanner';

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
              <span>导入已有简历</span>
              <span className="text-tiny font-normal text-default-500">
                粘贴文本或上传 PDF，系统会在后台自动拆分为结构化经历卡片
              </span>
            </DrawerHeader>
            <DrawerBody className="gap-4 py-5">
              <Tabs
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
                    variant="bordered"
                    placeholder="选填，例如：2026 秋招简历"
                    maxLength={120}
                    value={resumeLabel}
                    onValueChange={setResumeLabel}
                  />
                  <Textarea
                    isRequired
                    label="简历正文"
                    labelPlacement="outside"
                    variant="bordered"
                    minRows={9}
                    description="支持 20 至 30,000 字"
                    placeholder="粘贴你的项目、实习、科研经历与技能清单..."
                    value={resumeText}
                    onValueChange={setResumeText}
                  />
                </div>
              ) : (
                <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-default-300 bg-default-50 px-6 py-10 text-center transition hover:border-primary hover:bg-primary-50/40">
                  <FileUp className="h-7 w-7 text-primary" />
                  <span className="text-small font-medium text-foreground">
                    {selectedPdf
                      ? `${selectedPdf.name} (${Math.round(selectedPdf.size / 1024)} KB)`
                      : '点击选择 PDF 简历文件'}
                  </span>
                  <span className="text-tiny text-default-500">5 MB 以内，仅提取文档内真实经历</span>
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
                {importMode === 'text' ? '开始拆解' : '上传并拆解'}
              </Button>
            </DrawerFooter>
          </>
        )}
      </DrawerContent>
    </Drawer>
  );
}
