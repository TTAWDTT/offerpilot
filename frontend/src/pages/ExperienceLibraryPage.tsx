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
  const [loadNotice, setLoadNotice] = useState<string | null>(null);

  const [categoryFilter, setCategoryFilter] = useState<ExperienceCategory | 'ALL'>('ALL');
  const [skillFilter, setSkillFilter] = useState<string>('');

  const [modalOpen, setModalOpen] = useState<boolean>(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<CardFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState<boolean>(false);

  const fetchCards = useCallback(async () => {
    setLoading(true);
    setLoadNotice(null);
    try {
      const data = await listExperiences({
        category: categoryFilter,
        skill: skillFilter
      });
      setCards(data);
    } catch (err) {
      setCards([]);
      setLoadNotice(
        err instanceof Error
          ? err.message
          : 'Connect the OfferPilot backend on port 8080 to load experience cards.'
      );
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
      skillsText: card.skills.join(', ')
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
        setFormError(`${err.message}: ${err.apiError.details.join('; ')}`);
      } else {
        setFormError(err instanceof Error ? err.message : 'Failed to save experience card.');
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
      setLoadNotice(err instanceof Error ? err.message : 'Failed to delete experience card.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-editorial text-[22px] font-semibold leading-tight text-[#171613]">
            Experience Cards
          </h2>
          <p className="mt-1 text-xs text-[#6a5e52]">
            Store projects, internships, research, courses, and awards once. OfferPilot selects the strongest cards for each target role.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenResumeImport}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[rgba(38,33,24,0.14)] bg-[#fcfbf8] px-3 py-1.5 text-xs font-medium text-[#3f3b34] transition hover:border-[#c96442]/50 hover:text-[#171613]"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Import Resume</span>
          </button>
          <button
            type="button"
            onClick={openCreateForm}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#22201c] px-3.5 py-1.5 text-xs font-semibold text-[#f8f6f0] transition hover:bg-[#c96442]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Card</span>
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setCategoryFilter('ALL')}
            className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
              categoryFilter === 'ALL'
                ? 'bg-[#22201c] text-[#f8f6f0]'
                : 'bg-[rgba(38,33,24,0.055)] text-[#575249] hover:bg-[rgba(38,33,24,0.1)]'
            }`}
          >
            All ({cards.length})
          </button>
          {ALL_EXPERIENCE_CATEGORIES.map((category) => (
            <button
              key={category}
              type="button"
              onClick={() => setCategoryFilter(category)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                categoryFilter === category
                  ? 'bg-[#22201c] text-[#f8f6f0]'
                  : 'bg-[rgba(38,33,24,0.055)] text-[#575249] hover:bg-[rgba(38,33,24,0.1)]'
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
            placeholder="Filter by skill..."
            className="paper-input w-48 py-1.5 pl-8 pr-3 text-xs"
          />
        </div>
      </div>

      {loadNotice && (
        <AlertBanner
          tone="info"
          message={loadNotice}
          actionLabel="Retry"
          onAction={() => void fetchCards()}
        />
      )}

      {loading ? (
        <div className="paper-card p-8 text-center text-sm text-[#6a5e52]">
          Loading experience cards...
        </div>
      ) : cards.length === 0 ? (
        <div className="paper-card border-dashed p-10 text-center">
          <p className="font-editorial text-base font-semibold text-[#171613]">
            No experience cards yet
          </p>
          <p className="mt-1.5 text-xs text-[#6a5e52]">
            Import an existing PDF or text resume to split it automatically, or add your first card manually.
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={onOpenResumeImport}
              className="rounded-lg bg-[#22201c] px-3.5 py-1.5 text-xs font-medium text-[#f8f6f0] hover:bg-[#c96442]"
            >
              Import Resume
            </button>
            <button
              type="button"
              onClick={openCreateForm}
              className="rounded-lg border border-[rgba(38,33,24,0.16)] bg-[#fcfbf8] px-3.5 py-1.5 text-xs font-medium text-[#3f3b34] hover:border-[#c96442]/50"
            >
              Add Card Manually
            </button>
          </div>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {cards.map((card) => (
            <article key={card.id} className="paper-card flex flex-col justify-between p-5">
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <span className="inline-block rounded bg-[rgba(201,100,66,0.12)] px-2 py-0.5 text-[11px] font-medium text-[#9c4724]">
                      {CATEGORY_LABELS[card.category]}
                    </span>
                    <h3 className="mt-2 text-[15px] font-semibold text-[#171613]">{card.title}</h3>
                    <p className="mt-0.5 text-xs text-[#6a5e52]">
                      {[card.organization, card.timeframe].filter(Boolean).join(' · ') || 'Personal record'}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEditForm(card)}
                      className="rounded-md p-1.5 text-[#575249] hover:bg-[rgba(38,33,24,0.06)] hover:text-[#171613]"
                      aria-label={`Edit ${card.title}`}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteCard(card.id)}
                      className="rounded-md p-1.5 text-[#575249] hover:bg-[#fbf0eb] hover:text-[#9c4724]"
                      aria-label={`Delete ${card.title}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <p className="mt-3 text-xs leading-relaxed text-[#3f3b34]">{card.summary}</p>

                {card.highlights.length > 0 && (
                  <ul className="mt-3 list-disc space-y-1 pl-4 text-xs text-[#575249]">
                    {card.highlights.map((bullet, idx) => (
                      <li key={`${card.id}-hl-${idx}`}>{bullet}</li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="mt-4 border-t border-[rgba(38,33,24,0.08)] pt-3">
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
                <p className="mt-2 text-[11px] text-[#857e72]">
                  Updated {formatTimestamp(card.updatedAt)}
                </p>
              </div>
            </article>
          ))}
        </div>
      )}

      <SlideOverModal
        open={modalOpen}
        title={editingId === null ? 'New Experience Card' : `Edit Experience Card #${editingId}`}
        subtitle="Facts entered here are used directly when ranking domestic roles and assembling tailored resumes."
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSaveCard} className="space-y-4">
          {formError && <AlertBanner tone="error" message={formError} />}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[#575249]">Category</label>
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
              <label className="block text-xs font-medium text-[#575249]">Title *</label>
              <input
                type="text"
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="Distributed Order System"
                className="paper-input mt-1 w-full px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[#575249]">Organization</label>
              <input
                type="text"
                value={form.organization}
                onChange={(e) => setForm({ ...form, organization: e.target.value })}
                placeholder="Tongji University or Company"
                className="paper-input mt-1 w-full px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#575249]">Timeframe</label>
              <input
                type="text"
                value={form.timeframe}
                onChange={(e) => setForm({ ...form, timeframe: e.target.value })}
                placeholder="Sep 2026 - Dec 2026"
                className="paper-input mt-1 w-full px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#575249]">Summary *</label>
            <textarea
              required
              rows={3}
              value={form.summary}
              onChange={(e) => setForm({ ...form, summary: e.target.value })}
              placeholder="Describe architecture, scope, and measurable outcomes..."
              className="paper-input mt-1 w-full px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#575249]">
              Highlights (one bullet per line, up to 10)
            </label>
            <textarea
              rows={3}
              value={form.highlightsText}
              onChange={(e) => setForm({ ...form, highlightsText: e.target.value })}
              placeholder="Reduced p95 query latency by 40% via composite index"
              className="paper-input mt-1 w-full px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#575249]">
              Skills (comma-separated, up to 30)
            </label>
            <input
              type="text"
              value={form.skillsText}
              onChange={(e) => setForm({ ...form, skillsText: e.target.value })}
              placeholder="Java 21, Spring Boot, PostgreSQL, JMS, Docker"
              className="paper-input mt-1 w-full px-3 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border border-[rgba(38,33,24,0.16)] px-4 py-2 text-sm font-medium text-[#575249] hover:bg-[rgba(38,33,24,0.05)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[#22201c] px-4 py-2 text-sm font-medium text-[#f8f6f0] hover:bg-[#c96442] disabled:opacity-50"
            >
              {saving ? 'Saving...' : editingId === null ? 'Create Card' : 'Save Changes'}
            </button>
          </div>
        </form>
      </SlideOverModal>
    </div>
  );
}
