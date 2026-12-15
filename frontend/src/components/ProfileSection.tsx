import { useEffect, useState } from 'react';
import {
  Avatar,
  Button,
  Card,
  CardBody,
  Chip,
  Divider,
  Drawer,
  DrawerBody,
  DrawerContent,
  DrawerFooter,
  DrawerHeader,
  Input,
  Link,
  Textarea
} from '@heroui/react';
import { GraduationCap, MapPin, Pencil } from 'lucide-react';
import { updateStudentProfile } from '../api/client';
import type { StudentProfileResponse } from '../api/types';
import {
  initialsForName,
  parseLineList,
  parseTagList,
  validateProfileInput
} from '../lib/validation';
import { AlertBanner } from './AlertBanner';

interface ProfileHeaderCardProps {
  readonly profile: StudentProfileResponse | null;
  readonly experienceCount: number;
  readonly interviewCount: number;
  readonly offerCount: number;
  readonly onEdit: () => void;
}

export function ProfileHeaderCard({
  profile,
  experienceCount,
  interviewCount,
  offerCount,
  onEdit
}: ProfileHeaderCardProps) {
  const hasName = Boolean(profile?.fullName.trim());
  const displayName = hasName && profile ? profile.fullName : '完善个人档案';
  const schoolLine = [
    profile?.university,
    profile?.major,
    profile?.graduationYear ? `${profile.graduationYear} 届` : null
  ]
    .filter(Boolean)
    .join(' · ');
  const hasBio = Boolean(profile?.selfIntroduction.trim());

  return (
    <Card shadow="sm" className="border border-default-200/80 bg-content1">
      <CardBody className="gap-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3.5">
            <Avatar
              size="lg"
              isBordered
              color="primary"
              name={hasName ? initialsForName(displayName) : '我'}
              className="shrink-0 text-base font-semibold"
            />
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate text-lg font-semibold text-foreground">{displayName}</h2>
                {profile &&
                  profile.targetRoles.slice(0, 2).map((role) => (
                    <Chip key={role} size="sm" variant="flat" color="primary">
                      {role}
                    </Chip>
                  ))}
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-small text-default-500">
                <span className="inline-flex items-center gap-1">
                  <GraduationCap className="h-3.5 w-3.5" />
                  <span>{schoolLine || '点击右侧补充学校、专业与毕业年份'}</span>
                </span>
                {profile && profile.targetCities.length > 0 && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" />
                    <span>{profile.targetCities.join(' / ')}</span>
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-4 text-center">
              <div>
                <p className="text-base font-semibold text-foreground">{experienceCount}</p>
                <p className="text-tiny text-default-500">经历库</p>
              </div>
              <Divider orientation="vertical" className="h-7" />
              <div>
                <p className="text-base font-semibold text-primary">{interviewCount}</p>
                <p className="text-tiny text-default-500">面试中</p>
              </div>
              <Divider orientation="vertical" className="h-7" />
              <div>
                <p className="text-base font-semibold text-success">{offerCount}</p>
                <p className="text-tiny text-default-500">Offer</p>
              </div>
            </div>

            <Button
              size="sm"
              color="primary"
              variant="flat"
              startContent={<Pencil className="h-3.5 w-3.5" />}
              onPress={onEdit}
            >
              编辑档案
            </Button>
          </div>
        </div>

        <div className="rounded-xl bg-default-100/70 px-4 py-3">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:gap-3">
            <span className="shrink-0 text-tiny font-semibold text-primary">自我介绍</span>
            <p className="text-small leading-relaxed text-default-700">
              {hasBio && profile
                ? profile.selfIntroduction
                : '写一段简短自我介绍，描述你的技术方向、代表项目与求职目标。系统会自动将它用于国内岗位排序和定制简历开头。'}
            </p>
          </div>
        </div>

        {profile && (profile.coreSkills.length > 0 || profile.links.length > 0) && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {profile.coreSkills.slice(0, 10).map((skill) => (
                <Chip key={skill} size="sm" variant="flat" color="default">
                  {skill}
                </Chip>
              ))}
            </div>
            {profile.links.length > 0 && (
              <div className="flex flex-wrap items-center gap-3">
                {profile.links.map((url) => (
                  <Link key={url} isExternal showAnchorIcon href={url} size="sm">
                    {url.replace(/^https?:\/\//, '')}
                  </Link>
                ))}
              </div>
            )}
          </div>
        )}
      </CardBody>
    </Card>
  );
}

interface ProfileDrawerProps {
  readonly open: boolean;
  readonly profile: StudentProfileResponse | null;
  readonly onClose: () => void;
  readonly onProfileSaved: (profile: StudentProfileResponse) => void;
}

export function ProfileDrawer({
  open,
  profile,
  onClose,
  onProfileSaved
}: ProfileDrawerProps) {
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
    if (!open) {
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
  }, [open, profile]);

  const handleSave = async () => {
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
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存个人资料失败。');
    } finally {
      setSaving(false);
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
      size="lg"
    >
      <DrawerContent>
        {(closeModal) => (
          <>
            <DrawerHeader className="flex flex-col gap-1 border-b border-default-200">
              <span>个人档案与自我介绍</span>
              <span className="text-tiny font-normal text-default-500">
                用于国内岗位匹配排序，并自动写入定制简历开头
              </span>
            </DrawerHeader>
            <DrawerBody className="gap-4 py-5">
              {error && <AlertBanner tone="error" message={error} />}

              <Input
                isRequired
                label="姓名"
                labelPlacement="outside"
                variant="bordered"
                placeholder="例如：罗振"
                value={fullName}
                onValueChange={setFullName}
              />

              <div className="grid gap-3 sm:grid-cols-2">
                <Input
                  label="学校"
                  labelPlacement="outside"
                  variant="bordered"
                  placeholder="同济大学"
                  value={university}
                  onValueChange={setUniversity}
                />
                <Input
                  label="专业"
                  labelPlacement="outside"
                  variant="bordered"
                  placeholder="计算机科学与技术"
                  value={major}
                  onValueChange={setMajor}
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <Input
                  type="number"
                  label="毕业年份"
                  labelPlacement="outside"
                  variant="bordered"
                  placeholder="2027"
                  value={graduationYear}
                  onValueChange={setGraduationYear}
                />
                <Input
                  label="意向城市"
                  labelPlacement="outside"
                  variant="bordered"
                  placeholder="上海，杭州，北京"
                  value={targetCitiesText}
                  onValueChange={setTargetCitiesText}
                />
              </div>

              <Input
                label="目标方向"
                labelPlacement="outside"
                variant="bordered"
                placeholder="Java 后端，分布式系统，AI 基础设施"
                value={targetRolesText}
                onValueChange={setTargetRolesText}
              />

              <Textarea
                label="自我介绍"
                labelPlacement="outside"
                variant="bordered"
                minRows={4}
                placeholder="简要描述你的技术方向、代表项目与实习或申研目标（最多 1500 字）..."
                value={selfIntroduction}
                onValueChange={setSelfIntroduction}
              />

              <Input
                label="核心技能"
                labelPlacement="outside"
                variant="bordered"
                placeholder="Java 21，Spring Boot，PostgreSQL，Redis，Docker"
                value={coreSkillsText}
                onValueChange={setCoreSkillsText}
              />

              <Textarea
                label="个人主页或 GitHub 链接"
                labelPlacement="outside"
                variant="bordered"
                minRows={2}
                placeholder="每行一条，最多 5 条，例如 https://github.com/your-handle"
                value={linksText}
                onValueChange={setLinksText}
              />
            </DrawerBody>
            <DrawerFooter className="border-t border-default-200">
              <Button variant="flat" onPress={closeModal}>
                取消
              </Button>
              <Button color="primary" isLoading={saving} onPress={() => void handleSave()}>
                保存档案
              </Button>
            </DrawerFooter>
          </>
        )}
      </DrawerContent>
    </Drawer>
  );
}
