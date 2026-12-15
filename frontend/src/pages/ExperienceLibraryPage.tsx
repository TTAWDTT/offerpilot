import { useCallback, useEffect, useState } from 'react';
import { Pencil, Plus, Search, Trash2, Upload } from 'lucide-react';
import {
  ApiClientError,
  createExperience,
  deleteExperience,
  listExperiences,
  updateExperience
} from '../api/client';
import type { ExperienceCardResponse, ExperienceCategory } from '../api/types';
import { AlertBanner } from '../components/AlertBanner';
import { SlideOverModal } from '../components/SlideOverModal';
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

  const handleSaveCard = async (event: React.FormEvent) => {
    event.preventDefault();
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
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-editorial text-xl font-semibold text-[#171613]">经历库</h2>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenResumeImport}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[rgba(38,33,24,0.14)] bg-[#fcfbf8] px-3 py-1.5 text-xs font-medium text-[#3f3b34] transition hover:border-[#c96442]/50 hover:text-[#171613]"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>导入简历</span>
          </button>
          <button
            type="button"
            onClick={openCreateForm}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#22201c] px-3 py-1.5 text-xs font-medium text-[#f8f6f0] transition hover:bg-[#c96442]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>新建卡片</span>
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setCategoryFilter('ALL')}
            className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
              categoryFilter === 'ALL'
                ? 'bg-[#22201c] text-[#f8f6f0]'
                : 'bg-[rgba(38,33,24,0.05)] text-[#575249] hover:bg-[rgba(38,33,24,0.09)]'
            }`}
          >
            全部
          </button>
          {ALL_EXPERIENCE_CATEGORIES.map((category) => (
            <button
              key={category}
              type="button"
              onClick={() => setCategoryFilter(category)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                categoryFilter === category
                  ? 'bg-[#22201c] text-[#f8f6f0]'
                  : 'bg-[rgba(38,33,24,0.05)] text-[#575249] hover:bg-[rgba(38,33,24,0.09)]'
              }`}
            >
              {CATEGORY_LABELS[category]}
            </button>
          ))}
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[#857e72]" />
          <input
            type="text"
            value={skillFilter}
            onChange={(e) => setSkillFilter(e.target.value)}
            placeholder="按技能筛选"
            className="paper-input w-40 py-1.5 pl-8 pr-3 text-xs"
          />
        </div>
      </div>

      {actionError && (
        <AlertBanner tone="error" message={actionError} onDismiss={() => setActionError(null)} />
      )}

      {loading ? (
        <div className="paper-card py-12 text-center text-xs text-[#857e72]">正在加载经历卡片...</div>
      ) : cards.length === 0 ? (
        <div className="paper-card py-12 text-center">
          <p className="font-editorial text-base font-semibold text-[#171613]">
            {offlineMode ? '后端服务尚未连接' : '还没有经历卡片'}
          </p>
          <p className="mt-1.5 text-xs text-[#6a5e52]">
            {offlineMode
              ? '启动 8080 端口后端后，即可管理你的项目、实习、课程与科研经历。'
              : '点击右上角“导入简历”自动拆解，或手动“新建卡片”。'}
          </p>
          {offlineMode && (
            <button
              type="button"
              onClick={() => void fetchCards()}
              className="mt-3 text-xs font-medium text-[#9c4724] hover:underline"
            >
              重新连接
            </button>
          )}
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {cards.map((card) => (
            <article key={card.id} className="paper-card flex flex-col justify-between p-4">
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <span className="inline-block rounded bg-[rgba(201,100,66,0.12)] px-2 py-0.5 text-[11px] font-medium text-[#9c4724]">
                      {CATEGORY_LABELS[card.category]}
                    </span>
                    <h3 className="mt-1.5 text-[15px] font-semibold text-[#171613]">{card.title}</h3>
                    <p className="mt-0.5 text-xs text-[#6a5e52]">
                      {[card.organization, card.timeframe].filter(Boolean).join(' · ') || '个人记录'}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEditForm(card)}
                      className="rounded-md p-1.5 text-[#575249] hover:bg-[rgba(38,33,24,0.06)] hover:text-[#171613]"
                      aria-label={`编辑 ${card.title}`}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteCard(card.id)}
                      className="rounded-md p-1.5 text-[#575249] hover:bg-[#fbf0eb] hover:text-[#9c4724]"
                      aria-label={`删除 ${card.title}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <p className="mt-2.5 text-xs leading-relaxed text-[#3f3b34]">{card.summary}</p>

                {card.highlights.length > 0 && (
                  <ul className="mt-2.5 list-disc space-y-1 pl-4 text-xs text-[#575249]">
                    {card.highlights.map((bullet, idx) => (
                      <li key={`${card.id}-hl-${idx}`}>{bullet}</li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="mt-3.5 border-t border-[rgba(38,33,24,0.08)] pt-2.5">
                <div className="flex flex-wrap gap-1.5">
                  {card.skills.map((skill) => (
                    <span
                      key={skill}
                      className="rounded bg-[rgba(38,33,24,0.055)] px-2 py-0.5 text-[11px] font-medium text-[#3f3b34]"
                    >
                      {skill}
                    </span>
                  ))}
                </div>
                <p className="mt-2 text-[11px] text-[#857e72]">更新于 {formatTimestamp(card.updatedAt)}</p>
              </div>
            </article>
          ))}
        </div>
      )}

      <SlideOverModal
        open={modalOpen}
        title={editingId === null ? '新建经历卡片' : `编辑经历卡片 #${editingId}`}
        subtitle="经历录入一次后，即可反复用于岗位匹配与定制简历生成。"
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSaveCard} className="space-y-4">
          {formError && <AlertBanner tone="error" message={formError} />}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[#575249]">类别</label>
              <select
                value={form.category}
                onChange={(e) => {
                  const next = ALL_EXPERIENCE_CATEGORIES.find((c) => c === e.target.value);
                  if (next) {
                    setForm({ ...form, category: next });
                  }
                }}
                className="paper-input mt-1 w-full px-3 py-2 text-sm"
              >
                {ALL_EXPERIENCE_CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {CATEGORY_LABELS[category]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#575249]">标题 *</label>
              <input
                type="text"
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="分布式订单与消息队列系统"
                className="paper-input mt-1 w-full px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[#575249]">机构 / 学校</label>
              <input
                type="text"
                value={form.organization}
                onChange={(e) => setForm({ ...form, organization: e.target.value })}
                placeholder="同济大学 / 公司名称"
                className="paper-input mt-1 w-full px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#575249]">时间段</label>
              <input
                type="text"
                value={form.timeframe}
                onChange={(e) => setForm({ ...form, timeframe: e.target.value })}
                placeholder="2026.09 - 2026.12"
                className="paper-input mt-1 w-full px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#575249]">简介 *</label>
            <textarea
              required
              rows={3}
              value={form.summary}
              onChange={(e) => setForm({ ...form, summary: e.target.value })}
              placeholder="简述负责模块、技术方案与量化结果..."
              className="paper-input mt-1 w-full px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#575249]">核心亮点（每行一条，最多 10 条）</label>
            <textarea
              rows={3}
              value={form.highlightsText}
              onChange={(e) => setForm({ ...form, highlightsText: e.target.value })}
              placeholder="通过联合索引优化将 P95 查询延迟降低 40%"
              className="paper-input mt-1 w-full px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#575249]">技能标签（逗号分隔，最多 30 个）</label>
            <input
              type="text"
              value={form.skillsText}
              onChange={(e) => setForm({ ...form, skillsText: e.target.value })}
              placeholder="Java 21，Spring Boot，PostgreSQL，JMS，Docker"
              className="paper-input mt-1 w-full px-3 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border border-[rgba(38,33,24,0.16)] px-4 py-2 text-sm font-medium text-[#575249] hover:bg-[rgba(38,33,24,0.05)]"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[#22201c] px-4 py-2 text-sm font-medium text-[#f8f6f0] hover:bg-[#c96442] disabled:opacity-50"
            >
              {saving ? '保存中...' : editingId === null ? '创建卡片' : '保存修改'}
            </button>
          </div>
        </form>
      </SlideOverModal>
    </div>
  );
}
