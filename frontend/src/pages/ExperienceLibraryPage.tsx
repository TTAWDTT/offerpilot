import { useCallback, useEffect, useState } from 'react';
import { FileUp, Pencil, Plus, Search, Trash2, Upload } from 'lucide-react';
import {
  ApiClientError,
  createExperience,
  deleteExperience,
  enqueueResumePdfParse,
  enqueueResumeTextParse,
  listExperiences,
  updateExperience
} from '../api/client';
import type {
  AsyncJobResponse,
  AsyncJobType,
  ExperienceCardResponse,
  ExperienceCategory
} from '../api/types';
import { AlertBanner } from '../components/AlertBanner';
import {
  ALL_EXPERIENCE_CATEGORIES,
  CATEGORY_LABELS,
  formatTimestamp,
  parseLineList,
  parseTagList,
  validateExperienceInput,
  validateResumePdf,
  validateResumeText
} from '../lib/validation';

interface ExperienceLibraryPageProps {
  readonly refreshToken: number;
  readonly onTrackJob: (
    jobId: string,
    jobType: AsyncJobType,
    label: string,
    onTerminal?: (result: AsyncJobResponse) => void
  ) => void;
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
  onTrackJob,
  onDataChanged
}: ExperienceLibraryPageProps) {
  const [cards, setCards] = useState<readonly ExperienceCardResponse[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [categoryFilter, setCategoryFilter] = useState<ExperienceCategory | 'ALL'>('ALL');
  const [skillFilter, setSkillFilter] = useState<string>('');

  const [showForm, setShowForm] = useState<boolean>(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<CardFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState<boolean>(false);

  const [importMode, setImportMode] = useState<'text' | 'pdf'>('text');
  const [resumeText, setResumeText] = useState<string>('');
  const [resumeLabel, setResumeLabel] = useState<string>('');
  const [selectedPdf, setSelectedPdf] = useState<File | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [importing, setImporting] = useState<boolean>(false);

  const fetchCards = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await listExperiences({
        category: categoryFilter,
        skill: skillFilter
      });
      setCards(data);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load experience cards.');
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
    setShowForm(true);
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
    setShowForm(true);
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
      setShowForm(false);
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
      setLoadError(err instanceof Error ? err.message : 'Failed to delete experience card.');
    }
  };

  const handleTextImport = async (event: React.FormEvent) => {
    event.preventDefault();
    const validationError = validateResumeText(resumeText);
    if (validationError) {
      setImportError(validationError);
      return;
    }

    setImporting(true);
    setImportError(null);
    try {
      const accepted = await enqueueResumeTextParse({
        rawText: resumeText.trim(),
        sourceLabel: resumeLabel.trim() || 'Pasted Resume'
      });
      setResumeText('');
      setResumeLabel('');
      onTrackJob(accepted.jobId, accepted.jobType, 'Parsing pasted resume over JMS', (result) => {
        if (result.status === 'COMPLETED') {
          void fetchCards();
          onDataChanged();
        }
      });
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Failed to enqueue resume parsing.');
    } finally {
      setImporting(false);
    }
  };

  const handlePdfImport = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedPdf) {
      setImportError('Select a PDF file first.');
      return;
    }
    const validationError = validateResumePdf(selectedPdf);
    if (validationError) {
      setImportError(validationError);
      return;
    }

    setImporting(true);
    setImportError(null);
    try {
      const accepted = await enqueueResumePdfParse(selectedPdf);
      const filename = selectedPdf.name;
      setSelectedPdf(null);
      onTrackJob(accepted.jobId, accepted.jobType, `Parsing ${filename} over JMS`, (result) => {
        if (result.status === 'COMPLETED') {
          void fetchCards();
          onDataChanged();
        }
      });
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Failed to upload PDF resume.');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Quick Resume Import (Async JMS)</h2>
            <p className="mt-1 text-sm text-slate-500">
              Upload an existing PDF resume or paste plain text. The backend splits it into experience cards asynchronously over ActiveMQ Artemis.
            </p>
          </div>
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-1 text-xs font-medium">
            <button
              type="button"
              onClick={() => {
                setImportMode('text');
                setImportError(null);
              }}
              className={`rounded-md px-3 py-1.5 ${
                importMode === 'text' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Paste Text
            </button>
            <button
              type="button"
              onClick={() => {
                setImportMode('pdf');
                setImportError(null);
              }}
              className={`rounded-md px-3 py-1.5 ${
                importMode === 'pdf' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Upload PDF (max 5 MB)
            </button>
          </div>
        </div>

        {importError && (
          <div className="mt-4">
            <AlertBanner tone="error" message={importError} onDismiss={() => setImportError(null)} />
          </div>
        )}

        {importMode === 'text' ? (
          <form onSubmit={handleTextImport} className="mt-4 space-y-3">
            <div className="grid gap-3 sm:grid-cols-3">
              <input
                type="text"
                value={resumeLabel}
                onChange={(e) => setResumeLabel(e.target.value)}
                placeholder="Optional label, e.g. Fall 2026 CV"
                maxLength={120}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
              />
              <div className="sm:col-span-2 flex items-center justify-end text-xs text-slate-500">
                20 to 30,000 characters. Stored facts only, never fabricated.
              </div>
            </div>
            <textarea
              rows={4}
              value={resumeText}
              onChange={(e) => setResumeText(e.target.value)}
              placeholder="Paste projects, internships, coursework, and skills from your existing resume..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
            />
            <button
              type="submit"
              disabled={importing}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
            >
              <Upload className="h-4 w-4" />
              <span>{importing ? 'Enqueuing...' : 'Parse Resume via JMS'}</span>
            </button>
          </form>
        ) : (
          <form onSubmit={handlePdfImport} className="mt-4 flex flex-wrap items-center gap-4">
            <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-3 text-sm text-slate-700 hover:bg-slate-100">
              <FileUp className="h-4 w-4 text-slate-500" />
              <span>{selectedPdf ? `${selectedPdf.name} (${Math.round(selectedPdf.size / 1024)} KB)` : 'Choose PDF resume file'}</span>
              <input
                type="file"
                accept="application/pdf,.pdf"
                className="hidden"
                onChange={(e) => {
                  setSelectedPdf(e.target.files?.[0] ?? null);
                  setImportError(null);
                }}
              />
            </label>
            <button
              type="submit"
              disabled={importing || !selectedPdf}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
            >
              <Upload className="h-4 w-4" />
              <span>{importing ? 'Uploading...' : 'Upload & Parse PDF'}</span>
            </button>
          </form>
        )}
      </section>

      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setCategoryFilter('ALL')}
              className={`rounded-full px-3 py-1 text-xs font-medium ${
                categoryFilter === 'ALL'
                  ? 'bg-slate-900 text-white'
                  : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100'
              }`}
            >
              All ({cards.length})
            </button>
            {ALL_EXPERIENCE_CATEGORIES.map((category) => (
              <button
                key={category}
                type="button"
                onClick={() => setCategoryFilter(category)}
                className={`rounded-full px-3 py-1 text-xs font-medium ${
                  categoryFilter === category
                    ? 'bg-slate-900 text-white'
                    : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100'
                }`}
              >
                {CATEGORY_LABELS[category]}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={skillFilter}
                onChange={(e) => setSkillFilter(e.target.value)}
                placeholder="Filter by skill (e.g. Spring)"
                className="rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-sm focus:border-slate-900 focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={openCreateForm}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-slate-800"
            >
              <Plus className="h-4 w-4" />
              <span>Add Experience Card</span>
            </button>
          </div>
        </div>

        {loadError && (
          <AlertBanner
            tone="error"
            title="Could not load Experience Library"
            message={loadError}
            actionLabel="Retry"
            onAction={() => void fetchCards()}
          />
        )}

        {showForm && (
          <form
            onSubmit={handleSaveCard}
            className="rounded-xl border border-slate-300 bg-white p-6 shadow-sm space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">
                {editingId === null ? 'New Experience Card' : `Edit Experience Card #${editingId}`}
              </h3>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="text-xs font-medium text-slate-500 hover:text-slate-900"
              >
                Cancel
              </button>
            </div>

            {formError && <AlertBanner tone="error" message={formError} />}

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-700">Category</label>
                <select
                  value={form.category}
                  onChange={(e) => {
                    const next = ALL_EXPERIENCE_CATEGORIES.find((c) => c === e.target.value);
                    if (next) {
                      setForm({ ...form, category: next });
                    }
                  }}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  {ALL_EXPERIENCE_CATEGORIES.map((category) => (
                    <option key={category} value={category}>
                      {CATEGORY_LABELS[category]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Title *</label>
                <input
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="Distributed Order System"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Organization</label>
                <input
                  type="text"
                  value={form.organization}
                  onChange={(e) => setForm({ ...form, organization: e.target.value })}
                  placeholder="Tongji University or Company Name"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Timeframe</label>
                <input
                  type="text"
                  value={form.timeframe}
                  onChange={(e) => setForm({ ...form, timeframe: e.target.value })}
                  placeholder="Sep 2026 - Dec 2026"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">Summary *</label>
              <textarea
                required
                rows={3}
                value={form.summary}
                onChange={(e) => setForm({ ...form, summary: e.target.value })}
                placeholder="Describe architecture, scope, and measurable engineering outcomes..."
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Highlights (one bullet per line, up to 10)
                </label>
                <textarea
                  rows={3}
                  value={form.highlightsText}
                  onChange={(e) => setForm({ ...form, highlightsText: e.target.value })}
                  placeholder="Reduced p95 query latency by 40% via composite index"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Skills (comma-separated, up to 30)
                </label>
                <textarea
                  rows={3}
                  value={form.skillsText}
                  onChange={(e) => setForm({ ...form, skillsText: e.target.value })}
                  placeholder="Java, Spring Boot, PostgreSQL, JMS, Docker"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {saving ? 'Saving...' : editingId === null ? 'Create Card' : 'Save Changes'}
              </button>
            </div>
          </form>
        )}

        {loading ? (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            Loading experience cards...
          </div>
        ) : cards.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
            <p className="text-sm font-medium text-slate-700">No experience cards found.</p>
            <p className="mt-1 text-xs text-slate-500">
              Import an existing resume above, add a card manually, or click Load Demo Data in the header.
            </p>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {cards.map((card) => (
              <article
                key={card.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span className="inline-block rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                        {CATEGORY_LABELS[card.category]}
                      </span>
                      <h3 className="mt-2 text-base font-semibold text-slate-900">{card.title}</h3>
                      <p className="text-xs text-slate-500">
                        {[card.organization, card.timeframe].filter(Boolean).join(' · ') || 'Personal record'}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditForm(card)}
                        className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                        aria-label={`Edit ${card.title}`}
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteCard(card.id)}
                        className="rounded p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-700"
                        aria-label={`Delete ${card.title}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  <p className="mt-3 text-sm text-slate-700">{card.summary}</p>

                  {card.highlights.length > 0 && (
                    <ul className="mt-3 list-disc space-y-1 pl-4 text-xs text-slate-600">
                      {card.highlights.map((bullet, idx) => (
                        <li key={`${card.id}-hl-${idx}`}>{bullet}</li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="mt-4 border-t border-slate-100 pt-3">
                  <div className="flex flex-wrap gap-1.5">
                    {card.skills.map((skill) => (
                      <span
                        key={skill}
                        className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700"
                      >
                        {skill}
                      </span>
                    ))}
                  </div>
                  <p className="mt-2 text-[11px] text-slate-400">Updated {formatTimestamp(card.updatedAt)}</p>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
