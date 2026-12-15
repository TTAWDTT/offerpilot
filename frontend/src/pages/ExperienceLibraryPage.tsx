import { useCallback, useEffect, useState } from 'react';
import {
  Button,
  Card,
  CardBody,
  CardFooter,
  CardHeader,
  Chip,
  Divider,
  Drawer,
  DrawerBody,
  DrawerContent,
  DrawerFooter,
  DrawerHeader,
  Input,
  Select,
  SelectItem,
  Spinner,
  Tab,
  Tabs,
  Textarea
} from '@heroui/react';
import { Layers, Pencil, Plus, Search, Trash2, Upload } from 'lucide-react';
import {
  ApiClientError,
  createExperience,
  deleteExperience,
  listExperiences,
  updateExperience
} from '../api/client';
import type { ExperienceCardResponse, ExperienceCategory } from '../api/types';
import { AlertBanner } from '../components/AlertBanner';
import {
  ALL_EXPERIENCE_CATEGORIES,
  CATEGORY_LABELS,
  formatTimestamp,
  parseLineList,
  parseTagList,
  validateExperienceInput
} from '../lib/validation';

interface ExperienceLibraryPageProps {
  readonly refreshToken: number;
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
  refreshToken,
  onOpenResumeImport,
  onDataChanged
}: ExperienceLibraryPageProps) {
  const [cards, setCards] = useState<readonly ExperienceCardResponse[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [offlineMode, setOfflineMode] = useState<boolean>(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const [categoryFilter, setCategoryFilter] = useState<ExperienceCategory | 'ALL'>('ALL');
  const [skillFilter, setSkillFilter] = useState<string>('');

  const [modalOpen, setModalOpen] = useState<boolean>(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<CardFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState<boolean>(false);

  const fetchCards = useCallback(async () => {
    setLoading(true);
    setActionError(null);
    try {
      const data = await listExperiences({
        category: categoryFilter,
        skill: skillFilter
      });
      setCards(data);
      setOfflineMode(false);
    } catch {
      setCards([]);
      setOfflineMode(true);
    } finally {
      setLoading(false);
    }
  }, [categoryFilter, skillFilter]);

  useEffect(() => {
    void fetchCards();
  }, [fetchCards, refreshToken]);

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
      await fetchCards();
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

  const handleDeleteCard = async (id: number) => {
    try {
      await deleteExperience(id);
      await fetchCards();
      onDataChanged();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : '删除经历卡片失败。');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-foreground">经历库</h2>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="flat"
            startContent={<Upload className="h-3.5 w-3.5" />}
            onPress={onOpenResumeImport}
          >
            导入简历
          </Button>
          <Button
            size="sm"
            color="primary"
            startContent={<Plus className="h-3.5 w-3.5" />}
            onPress={openCreateForm}
          >
            新建卡片
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs
          aria-label="按经历类别筛选"
          size="sm"
          variant="bordered"
          color="primary"
          selectedKey={categoryFilter}
          onSelectionChange={(key) => {
            const raw = String(key);
            if (raw === 'ALL') {
              setCategoryFilter('ALL');
              return;
            }
            const next = ALL_EXPERIENCE_CATEGORIES.find((cat) => cat === raw);
            if (next) {
              setCategoryFilter(next);
            }
          }}
        >
          <Tab key="ALL" title="全部" />
          {ALL_EXPERIENCE_CATEGORIES.map((category) => (
            <Tab key={category} title={CATEGORY_LABELS[category]} />
          ))}
        </Tabs>

        <Input
          size="sm"
          variant="bordered"
          isClearable
          className="w-48"
          placeholder="按技能筛选"
          startContent={<Search className="h-3.5 w-3.5 text-default-400" />}
          value={skillFilter}
          onValueChange={setSkillFilter}
        />
      </div>

      {actionError && (
        <AlertBanner tone="error" message={actionError} onDismiss={() => setActionError(null)} />
      )}

      {loading ? (
        <Card shadow="sm" className="border border-default-200/80">
          <CardBody className="flex flex-row items-center justify-center gap-3 py-12">
            <Spinner size="sm" />
            <span className="text-small text-default-500">正在加载经历卡片...</span>
          </CardBody>
        </Card>
      ) : cards.length === 0 ? (
        <Card shadow="sm" className="border border-default-200/80">
          <CardBody className="items-center gap-2 py-12 text-center">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-default-100 text-default-500">
              <Layers className="h-5 w-5" />
            </div>
            <p className="text-medium font-semibold text-foreground">
              {offlineMode ? '后端服务尚未连接' : '还没有经历卡片'}
            </p>
            <p className="max-w-md text-small text-default-500">
              {offlineMode
                ? '启动 8080 端口后端后，即可管理你的项目、实习、课程与科研经历。'
                : '点击右上角「导入简历」自动拆解，或手动「新建卡片」。'}
            </p>
            {offlineMode && (
              <Button
                size="sm"
                color="primary"
                variant="flat"
                className="mt-2"
                onPress={() => void fetchCards()}
              >
                重新连接
              </Button>
            )}
          </CardBody>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {cards.map((card) => (
            <Card key={card.id} shadow="sm" className="border border-default-200/80">
              <CardHeader className="flex items-start justify-between gap-3 pb-1">
                <div className="min-w-0 space-y-1">
                  <Chip size="sm" variant="flat" color="primary">
                    {CATEGORY_LABELS[card.category]}
                  </Chip>
                  <h3 className="text-medium font-semibold text-foreground">{card.title}</h3>
                  <p className="text-tiny text-default-500">
                    {[card.organization, card.timeframe].filter(Boolean).join(' · ') || '个人记录'}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <Button
                    isIconOnly
                    size="sm"
                    variant="light"
                    aria-label={`编辑 ${card.title}`}
                    onPress={() => openEditForm(card)}
                  >
                    <Pencil className="h-4 w-4 text-default-500" />
                  </Button>
                  <Button
                    isIconOnly
                    size="sm"
                    variant="light"
                    color="danger"
                    aria-label={`删除 ${card.title}`}
                    onPress={() => void handleDeleteCard(card.id)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </CardHeader>

              <CardBody className="space-y-3 py-2">
                <p className="text-small leading-relaxed text-default-700">{card.summary}</p>
                {card.highlights.length > 0 && (
                  <ul className="list-disc space-y-1 pl-4 text-tiny text-default-600">
                    {card.highlights.map((bullet, idx) => (
                      <li key={`${card.id}-hl-${idx}`}>{bullet}</li>
                    ))}
                  </ul>
                )}
              </CardBody>

              <Divider />

              <CardFooter className="flex flex-col items-start gap-2 pt-3">
                <div className="flex flex-wrap gap-1.5">
                  {card.skills.map((skill) => (
                    <Chip key={skill} size="sm" variant="flat">
                      {skill}
                    </Chip>
                  ))}
                </div>
                <p className="text-tiny text-default-400">更新于 {formatTimestamp(card.updatedAt)}</p>
              </CardFooter>
            </Card>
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
                <span>{editingId === null ? '新建经历卡片' : `编辑经历卡片 #${editingId}`}</span>
                <span className="text-tiny font-normal text-default-500">
                  录入一次后，即可反复用于岗位匹配与定制简历生成
                </span>
              </DrawerHeader>
              <DrawerBody className="gap-4 py-5">
                {formError && <AlertBanner tone="error" message={formError} />}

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
              <DrawerFooter className="border-t border-default-200">
                <Button variant="flat" onPress={closeModal}>
                  取消
                </Button>
                <Button color="primary" isLoading={saving} onPress={() => void handleSaveCard()}>
                  {editingId === null ? '创建卡片' : '保存修改'}
                </Button>
              </DrawerFooter>
            </>
          )}
        </DrawerContent>
      </Drawer>
    </div>
  );
}
