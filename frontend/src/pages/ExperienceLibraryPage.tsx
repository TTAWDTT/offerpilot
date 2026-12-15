import { useState } from 'react';
import { Button, Card, CardBody, Chip, Input, Spinner, Tab, Tabs } from '@heroui/react';
import { Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { deleteExperience } from '../api/client';
import type { ExperienceCardResponse, ExperienceCategory } from '../api/types';
import { AlertBanner } from '../components/AlertBanner';
import { EmptyState } from '../components/EmptyState';
import { ExperienceEditor } from '../components/ExperienceEditor';
import { ALL_EXPERIENCE_CATEGORIES, CATEGORY_LABELS } from '../lib/validation';

interface ExperienceLibraryPageProps {
  readonly experiences: readonly ExperienceCardResponse[] | null | undefined;
  readonly onOpenResumeImport: () => void;
  readonly onDataChanged: () => void;
}

export function ExperienceLibraryPage({
  experiences,
  onOpenResumeImport,
  onDataChanged
}: ExperienceLibraryPageProps) {
  const [actionError, setActionError] = useState<string | null>(null);

  const [categoryFilter, setCategoryFilter] = useState<ExperienceCategory | 'ALL'>('ALL');
  const [skillFilter, setSkillFilter] = useState<string>('');

  const [editor, setEditor] = useState<{ card?: ExperienceCardResponse } | null>(null);

  const skill = skillFilter.trim().toLowerCase();
  const cards = experiences?.filter((item) =>
    (categoryFilter === 'ALL' || item.category === categoryFilter) &&
    (!skill || item.skills.some((tag) => tag.toLowerCase().includes(skill)))
  );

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
          startContent={<Plus size={17} />}
          onPress={() => setEditor({})}
        >
          添加经历
        </Button>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs
          aria-label="按经历类别筛选"
          color="primary"
          radius="full"
          fullWidth
          className="max-w-[360px]"
          classNames={{ tabList: 'gap-0', tab: 'px-0' }}
          selectedKey={categoryFilter}
          onSelectionChange={(key) => setCategoryFilter(ALL_EXPERIENCE_CATEGORIES.find((item) => item === key) ?? 'ALL')}
        >
          <Tab key="ALL" title="全部" />
          {ALL_EXPERIENCE_CATEGORIES.map((category) => (
            <Tab key={category} title={CATEGORY_LABELS[category]} />
          ))}
        </Tabs>
        <Input
          aria-label="按技能筛选"
          isClearable
          className="w-full sm:w-60"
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
        <div data-page-body className="grid gap-5 md:grid-cols-2">
          {cards.map((card) => (
            <Card as="article" key={card.id} shadow="sm">
              <CardBody className="p-5 sm:p-6">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-[13px]">
                    <Chip color="primary" variant="flat" size="sm">{CATEGORY_LABELS[card.category]}</Chip>
                    <span className="text-default-500">{[card.organization, card.timeframe].filter(Boolean).join(' · ')}</span>
                  </div>
                  <div className="-mr-1.5 flex shrink-0 text-default-500">
                    <Button isIconOnly size="sm" variant="light" aria-label={`编辑 ${card.title}`}
                      color="primary" onPress={() => setEditor({ card })}>
                      <Pencil size={15} />
                    </Button>
                    <Button isIconOnly size="sm" variant="light" aria-label={`删除 ${card.title}`}
                      color="danger" onPress={() => void handleDeleteCard(card)}>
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
                      <Button key={tag} radius="full" size="sm" variant="flat" color={skill === tag.toLowerCase() ? 'primary' : 'default'}
                        aria-pressed={skill === tag.toLowerCase()}
                        onPress={() => setSkillFilter(skill === tag.toLowerCase() ? '' : tag)}>
                        {tag}
                      </Button>
                    ))}
                  </div>
                )}
              </CardBody>
            </Card>
          ))}
        </div>
      )}

      {editor && (
        <ExperienceEditor
          card={editor.card}
          onClose={() => setEditor(null)}
          onSaved={() => {
            setEditor(null);
            onDataChanged();
          }}
        />
      )}
    </div>
  );
}
