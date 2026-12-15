import { useState } from 'react';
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
  Spinner,
  Textarea
} from '@heroui/react';
import { Pencil, Plus, Search, Trash2 } from 'lucide-react';
import {
  ApiClientError,
  createExperience,
  deleteExperience,
  updateExperience
} from '../api/client';
import type { ExperienceCardResponse, ExperienceCategory } from '../api/types';
import { EmptyState } from '../components/EmptyState';
import { AlertBanner } from '../components/AlertBanner';
import {
  ALL_EXPERIENCE_CATEGORIES,
  CATEGORY_LABELS,
  parseLineList,
  parseTagList,
  validateExperienceInput
} from '../lib/validation';

interface ExperienceLibraryPageProps {
  readonly experiences: readonly ExperienceCardResponse[] | null | undefined;
  readonly onOpenResumeImport: () => void;
  readonly onDataChanged: () => void;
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

const EMPTY_FORM: CardFormState = {
  category: 'PROJECT',
  title: '',
  organization: '',
  timeframe: '',
  summary: '',
  highlightsText: '',
  skillsText: ''
};

export function ExperienceLibraryPage({
  experiences,
  onOpenResumeImport,
  onDataChanged
}: ExperienceLibraryPageProps) {
  const [actionError, setActionError] = useState<string | null>(null);

  const [categoryFilter, setCategoryFilter] = useState<ExperienceCategory | 'ALL'>('ALL');
  const [skillFilter, setSkillFilter] = useState<string>('');

  const [modalOpen, setModalOpen] = useState<boolean>(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<CardFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState<boolean>(false);

  const skill = skillFilter.trim().toLowerCase();
  const cards = experiences?.filter((item) =>
    (categoryFilter === 'ALL' || item.category === categoryFilter) &&
    (!skill || item.skills.some((tag) => tag.toLowerCase().includes(skill)))
  );

  const openCreateForm = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFormError(null);
    setModalOpen(true);
  };

  const openEditForm = (card: ExperienceCardResponse) => {
    setEditingId(card.id);
    setForm({
      category: card.category,
      title: card.title,
      organization: card.organization ?? '',
      timeframe: card.timeframe ?? '',
      summary: card.summary,
      highlightsText: card.highlights.join('\n'),
      skillsText: card.skills.join('，')
    });
    setFormError(null);
    setModalOpen(true);
  };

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
      if (editingId === null) {
        await createExperience(payload);
      } else {
        await updateExperience(editingId, payload);
      }
      setModalOpen(false);
      setEditingId(null);
      setForm(EMPTY_FORM);
      onDataChanged();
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

  const handleDeleteCard = async (card: ExperienceCardResponse) => {
    if (!window.confirm(`确认删除经历「${card.title}」？`)) return;
    try {
      await deleteExperience(card.id);
      onDataChanged();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : '删除经历卡片失败。');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <h1 className="page-title">经历库</h1>
        <Button
          color="primary"
          className="h-9 gap-1.5 px-3.5 sm:h-10"
          startContent={<Plus size={17} />}
          onPress={openCreateForm}
        >
          添加经历
        </Button>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex max-w-full gap-0.5 overflow-x-auto" role="group" aria-label="按经历类别筛选">
          <button className="filter-option" aria-pressed={categoryFilter === 'ALL'} onClick={() => setCategoryFilter('ALL')}>
            全部
          </button>
          {ALL_EXPERIENCE_CATEGORIES.map((category) => (
            <button key={category} className="filter-option" aria-pressed={categoryFilter === category}
              onClick={() => setCategoryFilter(category)}>
              {CATEGORY_LABELS[category]}
            </button>
          ))}
        </div>
        <Input
          aria-label="按技能筛选"
          size="sm"
          variant="bordered"
          isClearable
          className="w-full sm:w-60"
          classNames={{ inputWrapper: 'h-9 px-3 border-default-200', input: 'text-sm' }}
          placeholder="按技能筛选"
          startContent={<Search size={16} className="mr-1 shrink-0 text-default-500" />}
          value={skillFilter}
          onValueChange={setSkillFilter}
        />
      </div>
      {actionError && (
        <AlertBanner tone="error" message={actionError} onDismiss={() => setActionError(null)} />
      )}
      {experiences === null ? (
        <EmptyState title="暂时无法加载经历" action="重新连接" onAction={onDataChanged} />
      ) : !cards ? (
        <div className="flex justify-center py-12"><Spinner aria-label="加载经历" /></div>
      ) : cards.length === 0 ? (
        skill || categoryFilter !== 'ALL' ? (
          <EmptyState title="没有符合条件的经历" action="清除筛选" onAction={() => {
            setCategoryFilter('ALL');
            setSkillFilter('');
          }} />
        ) : (
          <EmptyState title="从简历中提取第一段经历" action="导入简历" onAction={onOpenResumeImport} />
        )
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {cards.map((card) => (
            <article key={card.id} className="flex min-w-0 flex-col rounded-large border border-default-200 bg-white p-5 sm:p-6">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-[13px]">
                  <span className="font-semibold text-primary">{CATEGORY_LABELS[card.category]}</span>
                  <span className="text-default-500">{[card.organization, card.timeframe].filter(Boolean).join(' · ')}</span>
                </div>
                <div className="-mr-1.5 flex shrink-0 text-default-500">
                  <Button isIconOnly size="sm" variant="light" aria-label={`编辑 ${card.title}`}
                    className="text-inherit hover:text-primary" onPress={() => openEditForm(card)}>
                    <Pencil size={15} />
                  </Button>
                  <Button isIconOnly size="sm" variant="light" aria-label={`删除 ${card.title}`}
                    className="text-inherit hover:text-danger" onPress={() => void handleDeleteCard(card)}>
                    <Trash2 size={15} />
                  </Button>
                </div>
              </div>
              <h2 className="text-lg font-semibold">{card.title}</h2>
              <p className="mt-2 whitespace-pre-line text-sm leading-6 text-default-700">{card.summary}</p>
              {card.highlights.length > 0 && (
                <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-6 text-default-600 marker:text-default-400">
                  {card.highlights.map((bullet, idx) => <li key={idx}>{bullet}</li>)}
                </ul>
              )}
              {card.skills.length > 0 && (
                <div className="mt-auto flex flex-wrap gap-1.5 pt-5">
                  {card.skills.map((tag) => (
                    <button key={tag} className="rounded-md bg-default-100 px-2.5 py-1 text-[13px] text-default-600 hover:bg-primary-100 hover:text-primary"
                      aria-pressed={skill === tag.toLowerCase()}
                      onClick={() => setSkillFilter(skill === tag.toLowerCase() ? '' : tag)}>
                      {tag}
                    </button>
                  ))}
                </div>
              )}
            </article>
          ))}
        </div>
      )}

      <Drawer
        isOpen={modalOpen}
        onOpenChange={(isOpen) => {
          if (!isOpen) {
            setModalOpen(false);
          }
        }}
        placement="right"
        size="lg"
      >
        <DrawerContent>
          {(closeModal) => (
            <>
              <DrawerHeader className="flex flex-col gap-1 border-b border-default-200">
                {editingId === null ? '添加经历' : '编辑经历'}
              </DrawerHeader>
              <DrawerBody className="gap-4 py-5">
                <div className="grid gap-3 sm:grid-cols-2">
                  <Select
                    label="类别"
                    labelPlacement="outside"
                    variant="bordered"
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
                    variant="bordered"
                    placeholder="分布式订单与消息队列系统"
                    value={form.title}
                    onValueChange={(value) => setForm({ ...form, title: value })}
                  />
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <Input
                    label="机构 / 学校"
                    labelPlacement="outside"
                    variant="bordered"
                    placeholder="同济大学 / 公司名称"
                    value={form.organization}
                    onValueChange={(value) => setForm({ ...form, organization: value })}
                  />
                  <Input
                    label="时间段"
                    labelPlacement="outside"
                    variant="bordered"
                    placeholder="2026.09 - 2026.12"
                    value={form.timeframe}
                    onValueChange={(value) => setForm({ ...form, timeframe: value })}
                  />
                </div>

                <Textarea
                  isRequired
                  label="简介"
                  labelPlacement="outside"
                  variant="bordered"
                  minRows={3}
                  placeholder="简述负责模块、技术方案与量化结果..."
                  value={form.summary}
                  onValueChange={(value) => setForm({ ...form, summary: value })}
                />

                <Textarea
                  label="核心亮点"
                  labelPlacement="outside"
                  variant="bordered"
                  minRows={3}
                  description="每行一条，最多 10 条"
                  placeholder="通过联合索引优化将 P95 查询延迟降低 40%"
                  value={form.highlightsText}
                  onValueChange={(value) => setForm({ ...form, highlightsText: value })}
                />

                <Input
                  label="技能标签"
                  labelPlacement="outside"
                  variant="bordered"
                  description="逗号分隔，最多 30 个"
                  placeholder="Java 21，Spring Boot，PostgreSQL，JMS，Docker"
                  value={form.skillsText}
                  onValueChange={(value) => setForm({ ...form, skillsText: value })}
                />
              </DrawerBody>
              <DrawerFooter className="flex-wrap border-t border-default-200">
                {formError && <AlertBanner tone="error" message={formError} />}
                <Button variant="flat" onPress={closeModal}>
                  取消
                </Button>
                <Button color="primary" isLoading={saving} onPress={() => void handleSaveCard()}>
                  {editingId === null ? '保存经历' : '保存修改'}
                </Button>
              </DrawerFooter>
            </>
          )}
        </DrawerContent>
      </Drawer>
    </div>
  );
}
