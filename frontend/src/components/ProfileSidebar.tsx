import { useEffect, useState } from 'react';
import { ExternalLink, Pencil } from 'lucide-react';
import { updateStudentProfile } from '../api/client';
import type { StudentProfileResponse } from '../api/types';
import {
  initialsForName,
  parseLineList,
  parseTagList,
  validateProfileInput
} from '../lib/validation';
import { AlertBanner } from './AlertBanner';
import { SlideOverModal } from './SlideOverModal';

interface ProfileSidebarProps {
  readonly profile: StudentProfileResponse | null;
  readonly experienceCount: number;
  readonly interviewCount: number;
  readonly offerCount: number;
  readonly onProfileSaved: (profile: StudentProfileResponse) => void;
}

export function ProfileSidebar({
  profile,
  experienceCount,
  interviewCount,
  offerCount,
  onProfileSaved
}: ProfileSidebarProps) {
  const [editing, setEditing] = useState<boolean>(false);
  const [fullName, setFullName] = useState<string>('');
  const [university, setUniversity] = useState<string>('');
  const [major, setMajor] = useState<string>('');
  const [graduationYear, setGraduationYear] = useState<string>('');
  const [targetCitiesText, setTargetCitiesText] = useState<string>('');
  const [targetRolesText, setTargetRolesText] = useState<string>('');
  const [selfIntroduction, setSelfIntroduction] = useState<string>('');
  const [coreSkillsText, setCoreSkillsText] = useState<string>('');
  const [linksText, setLinksText] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState<boolean>(false);

  useEffect(() => {
    if (!editing) {
      return;
    }
    setFullName(profile?.fullName ?? '');
    setUniversity(profile?.university ?? '');
    setMajor(profile?.major ?? '');
    setGraduationYear(profile?.graduationYear ? String(profile.graduationYear) : '');
    setTargetCitiesText((profile?.targetCities ?? []).join(', '));
    setTargetRolesText((profile?.targetRoles ?? []).join(', '));
    setSelfIntroduction(profile?.selfIntroduction ?? '');
    setCoreSkillsText((profile?.coreSkills ?? []).join(', '));
    setLinksText((profile?.links ?? []).join('\n'));
    setError(null);
  }, [editing, profile]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const parsedYear = graduationYear.trim() === '' ? null : Number(graduationYear);
    const validationError = validateProfileInput({
      fullName,
      university,
      major,
      graduationYear: parsedYear,
      selfIntroduction
    });
    if (validationError) {
      setError(validationError);
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const updated = await updateStudentProfile({
        fullName: fullName.trim(),
        university: university.trim() || null,
        major: major.trim() || null,
        graduationYear: parsedYear,
        targetCities: parseTagList(targetCitiesText, 10, 40),
        targetRoles: parseTagList(targetRolesText, 10, 60),
        selfIntroduction: selfIntroduction.trim(),
        coreSkills: parseTagList(coreSkillsText, 30, 40),
        links: parseLineList(linksText, 5, 300)
      });
      onProfileSaved(updated);
      setEditing(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save profile.');
    } finally {
      setSaving(false);
    }
  };

  const displayName = profile?.fullName.trim() ? profile.fullName : 'Student Profile';
  const subtitleParts = [
    profile?.university,
    profile?.major,
    profile?.graduationYear ? String(profile.graduationYear) : null
  ].filter(Boolean);

  return (
    <>
      <aside className="paper-card p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-sm font-bold text-[#fcfbf8]"
              style={{ background: 'linear-gradient(135deg, #c96442, #8c4a2f)' }}
            >
              {initialsForName(displayName)}
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-base font-semibold text-[#171613]">{displayName}</h2>
              <p className="truncate text-xs text-[#6a5e52]">
                {subtitleParts.length > 0 ? subtitleParts.join(' · ') : 'Add university & graduation year'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="rounded-md p-1.5 text-[#575249] hover:bg-[rgba(38,33,24,0.06)] hover:text-[#171613]"
            aria-label="Edit student profile"
            title="Edit Profile & Self-Introduction"
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="mt-4 rounded-lg border-l-[3px] border-[#c96442] bg-[rgba(38,33,24,0.035)] px-3.5 py-3">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[#9c4724]">
            Self-Introduction
          </p>
          <p className="mt-1.5 text-xs leading-relaxed text-[#3f3b34]">
            {profile?.selfIntroduction.trim()
              ? profile.selfIntroduction
              : 'Write a short bio describing your direction, preferred cities, and strengths. It feeds both domestic job recommendations and tailored resumes.'}
          </p>
        </div>

        <dl className="mt-4 space-y-2 text-xs">
          <div className="flex items-center justify-between gap-2 border-b border-dashed border-[rgba(38,33,24,0.1)] pb-1.5">
            <dt className="text-[#6a5e52]">Target Cities</dt>
            <dd className="truncate font-medium text-[#171613]">
              {profile && profile.targetCities.length > 0
                ? profile.targetCities.join(' · ')
                : 'Not set'}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-2 border-b border-dashed border-[rgba(38,33,24,0.1)] pb-1.5">
            <dt className="text-[#6a5e52]">Target Track</dt>
            <dd className="truncate font-medium text-[#171613]">
              {profile && profile.targetRoles.length > 0
                ? profile.targetRoles.join(' · ')
                : 'Not set'}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-2 border-b border-dashed border-[rgba(38,33,24,0.1)] pb-1.5">
            <dt className="text-[#6a5e52]">Experience Cards</dt>
            <dd className="font-medium text-[#171613]">{experienceCount} Indexed</dd>
          </div>
          <div className="flex items-center justify-between gap-2 pb-0.5">
            <dt className="text-[#6a5e52]">Active Pipeline</dt>
            <dd className="font-medium text-[#171613]">
              {interviewCount} Interviews · {offerCount} Offers
            </dd>
          </div>
        </dl>

        {profile && profile.coreSkills.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-1.5">
            {profile.coreSkills.slice(0, 10).map((skill, idx) => (
              <span
                key={skill}
                className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                  idx < 2
                    ? 'bg-[rgba(201,100,66,0.12)] text-[#9c4724]'
                    : 'bg-[rgba(38,33,24,0.055)] text-[#3f3b34]'
                }`}
              >
                {skill}
              </span>
            ))}
          </div>
        )}

        {profile && profile.links.length > 0 && (
          <div className="mt-4 space-y-1 border-t border-[rgba(38,33,24,0.08)] pt-3">
            {profile.links.map((url) => (
              <a
                key={url}
                href={url}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1.5 truncate text-xs text-[#9c4724] hover:underline"
              >
                <ExternalLink className="h-3 w-3 shrink-0" />
                <span className="truncate">{url.replace(/^https?:\/\//, '')}</span>
              </a>
            ))}
          </div>
        )}

        <button
          type="button"
          onClick={() => setEditing(true)}
          className="mt-4 w-full rounded-lg border border-[rgba(38,33,24,0.14)] bg-[#fcfbf8] px-3 py-1.5 text-xs font-medium text-[#3f3b34] transition hover:border-[#c96442]/50 hover:text-[#171613]"
        >
          Edit Profile &amp; Bio
        </button>
      </aside>

      <SlideOverModal
        open={editing}
        title="Student Profile & Self-Introduction"
        subtitle="Used to personalize tailored resumes and rank domestic tech job recommendations."
        onClose={() => setEditing(false)}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && <AlertBanner tone="error" message={error} />}

          <div>
            <label className="block text-xs font-medium text-[#575249]">Full Name *</label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Zhen Luo"
              className="paper-input mt-1 w-full px-3 py-2 text-sm"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[#575249]">University</label>
              <input
                type="text"
                value={university}
                onChange={(e) => setUniversity(e.target.value)}
                placeholder="Tongji University"
                className="paper-input mt-1 w-full px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#575249]">Major</label>
              <input
                type="text"
                value={major}
                onChange={(e) => setMajor(e.target.value)}
                placeholder="Computer Science"
                className="paper-input mt-1 w-full px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[#575249]">Graduation Year</label>
              <input
                type="number"
                min={2020}
                max={2035}
                value={graduationYear}
                onChange={(e) => setGraduationYear(e.target.value)}
                placeholder="2027"
                className="paper-input mt-1 w-full px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#575249]">Target Cities</label>
              <input
                type="text"
                value={targetCitiesText}
                onChange={(e) => setTargetCitiesText(e.target.value)}
                placeholder="Shanghai, Hangzhou, Beijing"
                className="paper-input mt-1 w-full px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#575249]">Target Roles or Tracks</label>
            <input
              type="text"
              value={targetRolesText}
              onChange={(e) => setTargetRolesText(e.target.value)}
              placeholder="Java Backend, Distributed Systems, AI Infra"
              className="paper-input mt-1 w-full px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#575249]">
              Self-Introduction (up to 1500 characters)
            </label>
            <textarea
              rows={4}
              value={selfIntroduction}
              onChange={(e) => setSelfIntroduction(e.target.value)}
              placeholder="Summarize your technical focus, standout projects, and internship or graduate goals..."
              className="paper-input mt-1 w-full px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#575249]">Core Skills</label>
            <input
              type="text"
              value={coreSkillsText}
              onChange={(e) => setCoreSkillsText(e.target.value)}
              placeholder="Java 21, Spring Boot, PostgreSQL, JMS, Docker, React"
              className="paper-input mt-1 w-full px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#575249]">
              Public Links (one URL per line, up to 5)
            </label>
            <textarea
              rows={2}
              value={linksText}
              onChange={(e) => setLinksText(e.target.value)}
              placeholder="https://github.com/your-handle"
              className="paper-input mt-1 w-full px-3 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="rounded-lg border border-[rgba(38,33,24,0.16)] px-4 py-2 text-sm font-medium text-[#575249] hover:bg-[rgba(38,33,24,0.05)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[#22201c] px-4 py-2 text-sm font-medium text-[#f8f6f0] hover:bg-[#c96442] disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save Profile'}
            </button>
          </div>
        </form>
      </SlideOverModal>
    </>
  );
}
