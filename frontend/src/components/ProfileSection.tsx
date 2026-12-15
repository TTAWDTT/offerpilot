import { useState } from 'react';
import {
  Avatar,
  Button,
  Drawer,
  DrawerBody,
  DrawerContent,
  DrawerFooter,
  DrawerHeader,
  Input,
  Link,
  Textarea
} from '@heroui/react';
import { ArrowUpRight, Pencil } from 'lucide-react';
import { updateStudentProfile } from '../api/client';
import type { ApplicationSummaryResponse, StudentProfileResponse } from '../api/types';
import {
  countCodePoints,
  initialsForName,
  parseLineList,
  parseTagList,
  validateProfileInput
} from '../lib/validation';
import { AlertBanner } from './AlertBanner';

interface ProfileDrawerProps {
  readonly open: boolean;
  readonly experienceCount?: number;
  readonly applications: readonly ApplicationSummaryResponse[] | null | undefined;
  readonly profile: StudentProfileResponse | null;
  readonly onClose: () => void;
  readonly onProfileSaved: (profile: StudentProfileResponse) => void;
}

export function ProfileDrawer(props: ProfileDrawerProps) {
  return (
    <Drawer isOpen={props.open} onClose={props.onClose} placement="right" size="lg">
      <DrawerContent>
        <ProfileContent {...props} />
      </DrawerContent>
    </Drawer>
  );
}

function ProfileContent({ profile, applications, experienceCount, onClose, onProfileSaved }: ProfileDrawerProps) {
  const [editing, setEditing] = useState(!profile?.fullName);
  const [fullName, setFullName] = useState(profile?.fullName ?? '');
  const [university, setUniversity] = useState(profile?.university ?? '');
  const [major, setMajor] = useState(profile?.major ?? '');
  const [graduationYear, setGraduationYear] = useState(profile?.graduationYear?.toString() ?? '');
  const [targetCitiesText, setTargetCitiesText] = useState(profile?.targetCities.join('，') ?? '');
  const [targetRolesText, setTargetRolesText] = useState(profile?.targetRoles.join('，') ?? '');
  const [selfIntroduction, setSelfIntroduction] = useState(profile?.selfIntroduction ?? '');
  const [coreSkillsText, setCoreSkillsText] = useState(profile?.coreSkills.join('，') ?? '');
  const [linksText, setLinksText] = useState(profile?.links.join('\n') ?? '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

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

  if (!editing && profile) {
    const school = [profile.university, profile.major, profile.graduationYear && `${profile.graduationYear} 届`];
    const interviews = applications?.filter((app) =>
      ['ONLINE_ASSESSMENT', 'INTERVIEW_1', 'INTERVIEW_2'].includes(app.stage)
    );
    return (
      <>
        <DrawerHeader>个人档案</DrawerHeader>
        <DrawerBody className="gap-6 py-5">
          <div className="flex items-center gap-4">
            <Avatar name={initialsForName(profile.fullName)} className="h-14 w-14 shrink-0 bg-primary-100 text-xl font-medium text-primary" />
            <div>
              <h2 className="text-2xl font-semibold">{profile.fullName}</h2>
              <p className="mt-1 text-sm text-default-500">{school.filter(Boolean).join(' · ')}</p>
            </div>
          </div>
          {applications && experienceCount !== undefined && (
            <dl className="flex justify-between border-y border-default-200 py-4">
              {[
                ['经历', experienceCount],
                ['跟进岗位', applications.length],
                ['笔面试中', interviews?.length],
                ['Offer', applications.filter((app) => app.stage === 'OFFER').length]
              ].map(([label, value]) => (
                <div key={label} className="space-y-1">
                  <dt className="text-xs text-default-500">{label}</dt>
                  <dd className="text-xl font-semibold">{value}</dd>
                </div>
              ))}
            </dl>
          )}
          {[
            ['求职意向', [profile.targetRoles.join('、'), profile.targetCities.join('、')].filter(Boolean).join(' · ')],
            ['自我介绍', profile.selfIntroduction],
            ['核心技能', profile.coreSkills.join('、')]
          ].map(([label, value]) => value && (
            <div key={label}>
              <h3 className="mb-2 text-sm font-semibold">{label}</h3>
              <p className="whitespace-pre-line text-[15px] leading-7 text-default-600">{value}</p>
            </div>
          ))}
          {profile.links.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-sm font-semibold">个人主页</h3>
              {profile.links.map((url) => (
                <Link key={url} isExternal href={url} className="flex w-fit gap-1 break-all text-sm">
                  {url.replace(/^https?:\/\//, '')} <ArrowUpRight size={15} className="shrink-0" />
                </Link>
              ))}
            </div>
          )}
        </DrawerBody>
        <DrawerFooter className="border-t border-default-200">
          <Button color="primary" onPress={() => setEditing(true)} startContent={<Pencil size={15} />}>
            编辑档案
          </Button>
        </DrawerFooter>
      </>
    );
  }

  return (
    <>
      <DrawerHeader className="border-b border-default-200">编辑个人档案</DrawerHeader>
      <DrawerBody className="gap-4 py-5">
        <Input
          isRequired
          label="姓名"
          labelPlacement="outside"
          variant="bordered"
          placeholder="你的姓名"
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
          minRows={3}
          description={`${countCodePoints(selfIntroduction)} / 1,500`}
          placeholder="你的技术方向、代表项目与求职目标"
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
          placeholder="每行一个链接，最多 5 个"
          value={linksText}
          onValueChange={setLinksText}
        />
      </DrawerBody>
      <DrawerFooter className="flex-wrap border-t border-default-200">
        {error && <AlertBanner tone="error" message={error} />}
        <Button variant="light" onPress={onClose}>取消</Button>
        <Button color="primary" isLoading={saving} onPress={() => void handleSave()}>保存档案</Button>
      </DrawerFooter>
    </>
  );
}
