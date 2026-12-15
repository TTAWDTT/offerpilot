import { useCallback, useRef, useState } from 'react';
import {
  Button,
  Drawer,
  DrawerBody,
  DrawerContent,
  DrawerFooter,
  DrawerHeader,
  Input,
  Select,
  SelectItem,
  Textarea
} from '@heroui/react';
import { ApiClientError, createExperience, updateExperience } from '../api/client';
import type { ExperienceCardResponse, ExperienceCategory } from '../api/types';
import { AlertBanner } from './AlertBanner';
import {
  ALL_EXPERIENCE_CATEGORIES,
  CATEGORY_LABELS,
  parseLineList,
  parseTagList,
  validateExperienceInput
} from '../lib/validation';

interface ExperienceEditorProps {
  readonly card?: ExperienceCardResponse;
  readonly submitLabel?: string;
  readonly onClose: () => void;
  readonly onSaved: () => void;
}

interface CardFormState {
  readonly category: ExperienceCategory;
  readonly title: string;
  readonly organization: string;
  readonly timeframe: string;
  readonly summary: string;
  readonly highlightsText: string;
  readonly skillsText: string;
}

export function ExperienceEditor({ card, submitLabel, onClose, onSaved }: ExperienceEditorProps) {
  const [form, setForm] = useState<CardFormState>(() => ({
    category: card?.category ?? 'PROJECT',
    title: card?.title ?? '',
    organization: card?.organization ?? '',
    timeframe: card?.timeframe ?? '',
    summary: card?.summary ?? '',
    highlightsText: card?.highlights.join('\n') ?? '',
    skillsText: card?.skills.join('，') ?? ''
  }));
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [open, setOpen] = useState(true);
  const afterClose = useRef<() => void>();

  // Let HeroUI finish the exit animation before the parent unmounts this editor.
  const onFormUnmount = useCallback((node: HTMLDivElement | null) => {
    if (!node) afterClose.current?.();
  }, []);

  function close(callback: () => void) {
    afterClose.current = callback;
    setOpen(false);
  }

  const handleSaveCard = async () => {
    const validationError = validateExperienceInput(form);
    if (validationError) {
      setFormError(validationError);
      return;
    }

    setSaving(true);
    setFormError(null);
    const payload = {
      category: form.category,
      title: form.title.trim(),
      organization: form.organization.trim() || null,
      timeframe: form.timeframe.trim() || null,
      summary: form.summary.trim(),
      highlights: parseLineList(form.highlightsText, 10, 300),
      skills: parseTagList(form.skillsText, 30, 40)
    };

    try {
      if (card) {
        await updateExperience(card.id, payload);
      } else {
        await createExperience(payload);
      }
      close(onSaved);
    } catch (err) {
      if (err instanceof ApiClientError && err.apiError && err.apiError.details.length > 0) {
        setFormError(`${err.message}：${err.apiError.details.join('；')}`);
      } else {
        setFormError(err instanceof Error ? err.message : '保存经历卡片失败。');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Drawer isOpen={open} onClose={() => close(onClose)} placement="right" size="lg">
      <DrawerContent>
        <DrawerHeader className="flex flex-col gap-1 border-b border-default-200">
          {card ? '编辑经历' : '添加经历'}
        </DrawerHeader>
        <DrawerBody className="gap-4 py-5">
          <div ref={onFormUnmount} className="grid gap-3 sm:grid-cols-2">
            <Select
              label="类别"
              labelPlacement="outside"
              selectedKeys={[form.category]}
              onSelectionChange={(keys) => {
                if (keys === 'all') {
                  return;
                }
                const first = Array.from(keys)[0];
                const next = ALL_EXPERIENCE_CATEGORIES.find((c) => c === String(first));
                if (next) {
                  setForm({ ...form, category: next });
                }
              }}
            >
              {ALL_EXPERIENCE_CATEGORIES.map((category) => (
                <SelectItem key={category}>{CATEGORY_LABELS[category]}</SelectItem>
              ))}
            </Select>

            <Input
              isRequired
              label="标题"
              labelPlacement="outside"
              placeholder="分布式订单与消息队列系统"
              value={form.title}
              onValueChange={(value) => setForm({ ...form, title: value })}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="机构 / 学校"
              labelPlacement="outside"
              placeholder="同济大学 / 公司名称"
              value={form.organization}
              onValueChange={(value) => setForm({ ...form, organization: value })}
            />
            <Input
              label="时间段"
              labelPlacement="outside"
              placeholder="2026.09 - 2026.12"
              value={form.timeframe}
              onValueChange={(value) => setForm({ ...form, timeframe: value })}
            />
          </div>

          <Textarea
            isRequired
            label="简介"
            labelPlacement="outside"
            minRows={3}
            placeholder="简述负责模块、技术方案与量化结果..."
            value={form.summary}
            onValueChange={(value) => setForm({ ...form, summary: value })}
          />

          <Textarea
            label="核心亮点"
            labelPlacement="outside"
            minRows={3}
            description="每行一条，最多 10 条"
            placeholder="通过联合索引优化将 P95 查询延迟降低 40%"
            value={form.highlightsText}
            onValueChange={(value) => setForm({ ...form, highlightsText: value })}
          />

          <Input
            label="技能标签"
            labelPlacement="outside"
            description="逗号分隔，最多 30 个"
            placeholder="Java 21，Spring Boot，PostgreSQL，JMS，Docker"
            value={form.skillsText}
            onValueChange={(value) => setForm({ ...form, skillsText: value })}
          />
        </DrawerBody>
        <DrawerFooter className="flex-wrap border-t border-default-200">
          {formError && <AlertBanner tone="error" message={formError} />}
          <Button variant="flat" onPress={() => close(onClose)}>
            取消
          </Button>
          <Button color="primary" isLoading={saving} onPress={() => void handleSaveCard()}>
            {submitLabel ?? (card ? '保存修改' : '保存经历')}
          </Button>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}
