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
    setTargetCitiesText((profile?.targetCities ?? []).join('，'));
    setTargetRolesText((profile?.targetRoles ?? []).join('，'));
    setSelfIntroduction(profile?.selfIntroduction ?? '');
    setCoreSkillsText((profile?.coreSkills ?? []).join('，'));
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
      setError(err instanceof Error ? err.message : '保存个人资料失败。');
    } finally {
      setSaving(false);
    }
  };

  const hasName = Boolean(profile?.fullName.trim());
  const displayName = hasName && profile ? profile.fullName : '个人档案';
  const subtitleParts = [
    profile?.university,
    profile?.major,
    profile?.graduationYear ? `${profile.graduationYear} 届` : null
  ].filter(Boolean);
  const hasBio = Boolean(profile?.selfIntroduction.trim());

  return (
    <>
      <aside className="paper-card p-4">
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-sm font-bold text-[#fcfbf8]"
              style={{ background: 'linear-gradient(135deg, #c96442, #8c4a2f)' }}
            >
              {hasName ? initialsForName(displayName) : '我'}
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-[15px] font-semibold text-[#171613]">{displayName}</h2>
              <p className="truncate text-xs text-[#6a5e52]">
                {subtitleParts.length > 0 ? subtitleParts.join(' · ') : '填写学校与毕业年份'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="rounded-md p-1.5 text-[#575249] transition hover:bg-[rgba(38,33,24,0.06)] hover:text-[#171613]"
            aria-label="编辑个人资料"
            title="编辑个人资料与自我介绍"
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => setEditing(true)}
          className="mt-3.5 block w-full rounded-lg border-l-[3px] border-[#c96442] bg-[rgba(38,33,24,0.035)] px-3 py-2.5 text-left transition hover:bg-[rgba(38,33,24,0.06)]"
        >
          <p className="text-[11px] font-semibold text-[#9c4724]">自我介绍</p>
          <p className="mt-1 text-xs leading-relaxed text-[#3f3b34]">
            {hasBio && profile
              ? profile.selfIntroduction
              : '写一段简短自我介绍，用于国内岗位排序与简历定制。'}
          </p>
        </button>

        <div className="mt-3.5 grid grid-cols-3 divide-x divide-[rgba(38,33,24,0.09)] rounded-lg bg-[rgba(38,33,24,0.03)] py-2 text-center">
          <div>
            <p className="text-sm font-semibold text-[#171613]">{experienceCount}</p>
            <p className="text-[11px] text-[#6a5e52]">经历</p>
          </div>
          <div>
            <p className="text-sm font-semibold text-[#171613]">{interviewCount}</p>
            <p className="text-[11px] text-[#6a5e52]">面试中</p>
          </div>
          <div>
            <p className="text-sm font-semibold text-[#266341]">{offerCount}</p>
            <p className="text-[11px] text-[#6a5e52]">Offer</p>
          </div>
        </div>

        {profile && (profile.targetCities.length > 0 || profile.targetRoles.length > 0) && (
          <div className="mt-3.5 space-y-1.5 text-xs">
            {profile.targetCities.length > 0 && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#857e72]">意向城市</span>
                <span className="truncate font-medium text-[#171613]">
                  {profile.targetCities.join(' · ')}
                </span>
              </div>
            )}
            {profile.targetRoles.length > 0 && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#857e72]">目标方向</span>
                <span className="truncate font-medium text-[#171613]">
                  {profile.targetRoles.join(' · ')}
                </span>
              </div>
            )}
          </div>
        )}

        {profile && profile.coreSkills.length > 0 && (
          <div className="mt-3.5 flex flex-wrap gap-1.5">
            {profile.coreSkills.slice(0, 8).map((skill, idx) => (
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
          <div className="mt-3.5 space-y-1 border-t border-[rgba(38,33,24,0.08)] pt-2.5">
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
      </aside>

      <SlideOverModal
        open={editing}
        title="编辑个人档案与自我介绍"
        subtitle="用于国内岗位匹配排序，并自动写入定制简历头部。"
        onClose={() => setEditing(false)}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && <AlertBanner tone="error" message={error} />}

          <div>
            <label className="block text-xs font-medium text-[#575249]">姓名 *</label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="例如：罗振"
              className="paper-input mt-1 w-full px-3 py-2 text-sm"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[#575249]">学校</label>
              <input
                type="text"
                value={university}
                onChange={(e) => setUniversity(e.target.value)}
                placeholder="同济大学"
                className="paper-input mt-1 w-full px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#575249]">专业</label>
              <input
                type="text"
                value={major}
                onChange={(e) => setMajor(e.target.value)}
                placeholder="计算机科学与技术"
                className="paper-input mt-1 w-full px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[#575249]">毕业年份</label>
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
              <label className="block text-xs font-medium text-[#575249]">意向城市</label>
              <input
                type="text"
                value={targetCitiesText}
                onChange={(e) => setTargetCitiesText(e.target.value)}
                placeholder="上海，杭州，北京"
                className="paper-input mt-1 w-full px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#575249]">目标方向</label>
            <input
              type="text"
              value={targetRolesText}
              onChange={(e) => setTargetRolesText(e.target.value)}
              placeholder="Java 后端，分布式系统，AI 基础设施"
              className="paper-input mt-1 w-full px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#575249]">自我介绍（最多 1500 字）</label>
            <textarea
              rows={4}
              value={selfIntroduction}
              onChange={(e) => setSelfIntroduction(e.target.value)}
              placeholder="简要介绍你的技术方向、代表项目与求职或申研目标..."
              className="paper-input mt-1 w-full px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#575249]">核心技能</label>
            <input
              type="text"
              value={coreSkillsText}
              onChange={(e) => setCoreSkillsText(e.target.value)}
              placeholder="Java 21，Spring Boot，PostgreSQL，Redis，Docker"
              className="paper-input mt-1 w-full px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#575249]">主页链接（每行一条，最多 5 条）</label>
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
              取消
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[#22201c] px-4 py-2 text-sm font-medium text-[#f8f6f0] hover:bg-[#c96442] disabled:opacity-50"
            >
              {saving ? '保存中...' : '保存档案'}
            </button>
          </div>
        </form>
      </SlideOverModal>
    </>
  );
}
