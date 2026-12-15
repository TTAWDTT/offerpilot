import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Avatar, Button, Chip, Navbar, NavbarBrand, NavbarContent, NavbarItem, Tab, Tabs, Tooltip } from '@heroui/react';
import { ChevronDown, Upload, UserRound } from 'lucide-react';
import {
  getStudentProfile,
  listApplications,
  listExperiences,
  requestJson,
  resetDemoWorkspace,
  seedDemoWorkspace
} from './api/client';
import type { ApplicationSummaryResponse, ExperienceCardResponse, StudentProfileResponse } from './api/types';
import { AlertBanner } from './components/AlertBanner';
import { JobStatusStrip } from './components/JobStatusStrip';
import { ProfileDrawer } from './components/ProfileSection';
import { ResumeImportModal } from './components/ResumeImportModal';
import { useJobPoller } from './hooks/useJobPoller';
import { isRecord } from './api/parsers';
import { reveal } from './lib/motion';
import { initialsForName } from './lib/validation';
import { AnalyticsObservabilityPage } from './pages/AnalyticsObservabilityPage';
import { ExperienceLibraryPage } from './pages/ExperienceLibraryPage';
import { JdMatchPage, type JobView } from './pages/JdMatchPage';
import { PipelinePrepPage } from './pages/PipelinePrepPage';

type TabId = 'match' | 'experiences' | 'pipeline' | 'analytics';
const ALL_TABS: readonly TabId[] = ['match', 'experiences', 'pipeline', 'analytics'];

const JOB_LIST: JobView = { applicationId: null, detailOpen: false };

function parseRuntime(value: unknown) {
  if (!isRecord(value) || typeof value.sample !== 'boolean') throw new Error('无法读取当前工作区');
  return {
    sample: value.sample,
    model: value.mode === 'LLM' && typeof value.model === 'string' ? value.model : null,
    companionPort: typeof value.companionPort === 'number' ? value.companionPort : null
  };
}

export default function App() {
  const [runtime, setRuntime] = useState<ReturnType<typeof parseRuntime>>();
  const [activeTab, setActiveTab] = useState<TabId>('match');
  const previousTab = useRef(activeTab);
  const workspace = useRef<HTMLElement>(null);
  const [visited, setVisited] = useState<readonly TabId[]>(['match']);
  const [selectedApplicationId, setSelectedApplicationId] = useState<number | null>(null);
  const [jobView, setJobView] = useState<JobView>(() => {
    const applicationId = Number(new URLSearchParams(location.search).get('application'));
    return Number.isSafeInteger(applicationId) && applicationId > 0 ? { applicationId, detailOpen: true } : JOB_LIST;
  });
  const [refreshToken, setRefreshToken] = useState(0);
  const [workspaceKey, setWorkspaceKey] = useState(0);
  const [profile, setProfile] = useState<StudentProfileResponse | null>(null);
  const [experiences, setExperiences] = useState<readonly ExperienceCardResponse[] | null>();
  const [applications, setApplications] = useState<readonly ApplicationSummaryResponse[] | null>();
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [profileDrawerOpen, setProfileDrawerOpen] = useState(false);
  const [demoBusy, setDemoBusy] = useState(false);
  const [banner, setBanner] = useState<{
    readonly tone: 'success' | 'error' | 'info';
    readonly message: string;
  } | null>(null);

  const bumpRefresh = useCallback(() => setRefreshToken((prev) => prev + 1), []);

  const { trackedJobs, trackJob, dismissJob } = useJobPoller(bumpRefresh);

  const navigate = (page: TabId) => {
    setActiveTab(page);
    if (!visited.includes(page)) {
      setVisited([...visited, page]);
    }
  };

  useLayoutEffect(() => {
    const previous = previousTab.current;
    if (previous === activeTab) return;
    previousTab.current = activeTab;
    window.scrollTo(0, 0);
    const panel = workspace.current?.querySelector<HTMLElement>(':scope > div:not([hidden]) [data-page-body]');
    const direction = Math.sign(ALL_TABS.indexOf(activeTab) - ALL_TABS.indexOf(previous));
    const animation = reveal(panel ?? null, direction * 14);
    return () => animation?.cancel();
  }, [activeTab]);

  const browseJobs = () => {
    setJobView(JOB_LIST);
    navigate('match');
  };

  useEffect(() => {
    document.documentElement.lang = 'zh-CN';
    document.title = 'OfferPilot · 求职与申研';
    void requestJson('/api/ai/status', parseRuntime).then(setRuntime).catch(() => setRuntime(undefined));
  }, []);

  useEffect(() => {
    let active = true;
    void Promise.allSettled([
      getStudentProfile(), listExperiences(), listApplications()
    ]).then(([student, cards, apps]) => {
      if (!active) return;
      setProfile(student.status === 'fulfilled' ? student.value : null);
      setExperiences(cards.status === 'fulfilled' ? cards.value : null);
      setApplications(apps.status === 'fulfilled' ? apps.value : null);
    });
    return () => { active = false; };
  }, [refreshToken]);

  useEffect(() => {
    if (banner?.tone !== 'success') return;
    const timer = window.setTimeout(() => setBanner(null), 3500);
    return () => window.clearTimeout(timer);
  }, [banner]);

  const changeWorkspace = async (seed: boolean) => {
    if (!window.confirm(seed
      ? '载入演示数据会覆盖当前工作区的全部记录。确定继续？'
      : '确定清空工作区？个人档案、经历和投递记录将无法恢复。')) return;
    setDemoBusy(true);
    setBanner(null);
    try {
      if (seed) {
        await seedDemoWorkspace();
      } else {
        await resetDemoWorkspace();
      }
      setSelectedApplicationId(null);
      setJobView(JOB_LIST);
      setWorkspaceKey((key) => key + 1);
      bumpRefresh();
      setBanner({ tone: 'success', message: seed ? '已载入演示数据' : '已清空工作区' });
    } catch (err) {
      setBanner({ tone: 'error', message: err instanceof Error ? err.message : '操作失败，请重试。' });
    } finally {
      setDemoBusy(false);
    }
  };

  const navigation = (
    <Tabs
      aria-label="主导航"
      color="primary"
      radius="full"
      selectedKey={activeTab}
      onSelectionChange={(key) => {
        const tab = ALL_TABS.find((page) => page === key);
        if (tab) navigate(tab);
      }}
      classNames={{ tab: 'max-sm:px-2' }}
    >
      <Tab key="match" title="岗位推荐" />
      <Tab key="experiences" title="经历库" />
      <Tab key="pipeline" title="投递看板" />
      <Tab key="analytics" title="数据复盘" />
    </Tabs>
  );

  return (
    <div className="flex min-h-dvh flex-col bg-default-50 text-foreground">
      <Navbar maxWidth="full" classNames={{ wrapper: 'workspace px-0' }}>
        <NavbarBrand>
          <button type="button" onClick={browseJobs} className="brand flex items-center gap-2">
            <span className="h-8 w-8">
              <svg aria-hidden="true" viewBox="0 0 36 36" fill="none">
                <path d="M1 15 35 3 22 32l-7-11Z" fill="#006fee" />
                <path d="M1 15 35 3 11 19Z" fill="#4ca9ff" />
                <path d="M11 19 35 3 15 21 11 30Z" fill="#003995" />
                <path d="M11 30 15 21l3 5Z" fill="#0055bd" />
              </svg>
            </span>
            OfferPilot
          </button>
          {runtime?.sample ? (
            <Chip size="sm" color="secondary" variant="flat" className="ml-2">示例</Chip>
          ) : runtime?.companionPort && (
            <a className="ml-3 hidden text-small text-primary lg:inline" target="_blank" rel="noreferrer"
              href={`http://127.0.0.1:${runtime.companionPort}/?application=1`}>体验 AI 示例</a>
          )}
        </NavbarBrand>
        <NavbarContent justify="center" className="hidden md:flex">
          <NavbarItem>{navigation}</NavbarItem>
        </NavbarContent>
        <NavbarContent justify="end" className="gap-1 sm:gap-3">
          <NavbarItem>
            <Button color="primary" variant="flat" size="sm" startContent={<Upload size={15} />}
              onPress={() => setImportModalOpen(true)}>
              导入简历
            </Button>
          </NavbarItem>
          <NavbarItem>
            <Button aria-label="个人档案" variant="light" radius="full" className="min-w-0 px-1"
              onPress={() => setProfileDrawerOpen(true)}>
              <Avatar
                size="sm"
                color="primary"
                name={profile?.fullName ? initialsForName(profile.fullName) : undefined}
                icon={<UserRound size={17} />}
              />
              <span className="hidden max-w-24 truncate lg:block">{profile?.fullName || '个人档案'}</span>
              <ChevronDown className="hidden text-default-500 lg:block" size={14} />
            </Button>
          </NavbarItem>
        </NavbarContent>
      </Navbar>
      <div className="sticky top-16 z-30 flex justify-center bg-background pb-3 md:hidden">{navigation}</div>

      {(banner || trackedJobs.length > 0) && (
        <aside aria-label="工作区通知" className="workspace-notices fixed inset-x-4 bottom-4 z-30 space-y-2 sm:left-auto sm:w-96">
          {banner && (
            <div className="rounded-medium bg-background shadow-medium">
              <AlertBanner tone={banner.tone} message={banner.message} onDismiss={() => setBanner(null)} />
            </div>
          )}
          <JobStatusStrip jobs={trackedJobs} onDismiss={dismissJob} />
        </aside>
      )}
      <main ref={workspace} key={workspaceKey} className="workspace min-h-[calc(100svh-7.25rem)] flex-1 py-4 sm:py-7 md:min-h-[calc(100svh-4rem)]">
        <div hidden={activeTab !== 'match'}>
          <JdMatchPage
            active={activeTab === 'match'}
            applicationsLoading={applications === undefined}
            applications={applications ?? []}
            experiences={experiences}
            pendingJob={trackedJobs.find(job => job.targetId === jobView.applicationId &&
              (job.status === 'QUEUED' || job.status === 'PROCESSING'))?.jobType}
            refreshToken={refreshToken}
            view={jobView}
            syncPending={trackedJobs.some((job) => job.jobType === 'JOB_FEED_SYNC' &&
              (job.status === 'QUEUED' || job.status === 'PROCESSING'))}
            onViewChange={setJobView}
            onCreated={(application) => {
              setApplications((prev) => [application, ...(prev ?? [])]);
              setJobView({ applicationId: application.id, detailOpen: true });
            }}
            onOpenInPipeline={(id) => {
              setSelectedApplicationId(id);
              navigate('pipeline');
            }}
            onTrackJob={trackJob}
            onDataChanged={bumpRefresh}
          />
        </div>
        {visited.includes('experiences') && (
          <div hidden={activeTab !== 'experiences'}>
            <ExperienceLibraryPage
              experiences={experiences}
              onOpenResumeImport={() => setImportModalOpen(true)}
              onDataChanged={bumpRefresh}
            />
          </div>
        )}
        {visited.includes('pipeline') && (
          <div hidden={activeTab !== 'pipeline'}>
            <PipelinePrepPage
              applications={applications}
              refreshToken={refreshToken}
              selectedApplicationId={selectedApplicationId}
              onSelectApplication={setSelectedApplicationId}
              onBrowseJobs={browseJobs}
              onOpenInMatch={(id) => {
                setJobView({ applicationId: id, detailOpen: true });
                navigate('match');
              }}
              onTrackJob={trackJob}
              onDataChanged={bumpRefresh}
            />
          </div>
        )}
        <div hidden={activeTab !== 'analytics'}>
          <AnalyticsObservabilityPage
            active={activeTab === 'analytics'}
            refreshToken={refreshToken}
            onDataChanged={bumpRefresh}
            onBrowseJobs={browseJobs}
          />
        </div>
      </main>
      {profile && (
        <footer className="workspace flex flex-wrap items-center justify-end gap-4 border-t border-default-200 py-5 text-xs text-default-500">
          {runtime?.model && (
            <Tooltip content="简历、岗位和练习所需内容会交给配置的模型处理">
              <span className="mr-auto">{runtime.model}</span>
            </Tooltip>
          )}
          {runtime?.companionPort && (
            <a href={`http://127.0.0.1:${runtime.companionPort}/`} target="_blank" rel="noreferrer" className="text-primary">
              {runtime.sample ? '打开个人工作区' : '打开示例工作区'}
            </a>
          )}
          <button disabled={demoBusy} onClick={() => void changeWorkspace(true)} className="hover:text-foreground">
            载入演示数据
          </button>
          <button disabled={demoBusy} onClick={() => void changeWorkspace(false)} className="hover:text-danger">
            清空工作区
          </button>
        </footer>
      )}
      <ProfileDrawer
        open={profileDrawerOpen}
        profile={profile}
        experienceCount={experiences?.length}
        applications={applications}
        onClose={() => setProfileDrawerOpen(false)}
        onProfileSaved={(saved) => {
          setProfile(saved);
          bumpRefresh();
          setBanner({ tone: 'success', message: '个人档案已更新' });
        }}
      />
      <ResumeImportModal
        open={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        onTrackJob={trackJob}
      />
    </div>
  );
}
