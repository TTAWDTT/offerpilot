import { useCallback, useEffect, useState } from 'react';
import { Avatar, Button, Tab, Tabs } from '@heroui/react';
import { ChevronDown, Upload, UserRound } from 'lucide-react';
import {
  getStudentProfile,
  listApplications,
  listExperiences,
  resetDemoWorkspace,
  seedDemoWorkspace
} from './api/client';
import type { ApplicationSummaryResponse, ExperienceCardResponse, StudentProfileResponse } from './api/types';
import { AlertBanner } from './components/AlertBanner';
import { PaperPlane } from './components/EmptyState';
import { JobStatusStrip } from './components/JobStatusStrip';
import { ProfileDrawer } from './components/ProfileSection';
import { ResumeImportModal } from './components/ResumeImportModal';
import { useJobPoller } from './hooks/useJobPoller';
import { initialsForName } from './lib/validation';
import { AnalyticsObservabilityPage } from './pages/AnalyticsObservabilityPage';
import { ExperienceLibraryPage } from './pages/ExperienceLibraryPage';
import { JdMatchPage, type JobView } from './pages/JdMatchPage';
import { PipelinePrepPage } from './pages/PipelinePrepPage';

type TabId = 'match' | 'experiences' | 'pipeline' | 'analytics';
const ALL_TABS: readonly TabId[] = ['match', 'experiences', 'pipeline', 'analytics'];

const JOB_LIST: JobView = { applicationId: null, detailOpen: false };

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('match');
  const [visited, setVisited] = useState<readonly TabId[]>(['match']);
  const [selectedApplicationId, setSelectedApplicationId] = useState<number | null>(null);
  const [jobView, setJobView] = useState<JobView>(JOB_LIST);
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
    window.scrollTo(0, 0);
  };

  const browseJobs = () => {
    setJobView(JOB_LIST);
    navigate('match');
  };

  useEffect(() => {
    document.documentElement.lang = 'zh-CN';
    document.title = 'OfferPilot · 求职与申研';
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

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-30 border-b border-default-200 bg-white">
        <div className="workspace flex flex-wrap items-center justify-between md:grid md:h-[68px] md:grid-cols-[1fr_auto_1fr]">
          <button onClick={browseJobs} className="brand flex h-14 w-fit items-center gap-2">
            <span className="h-8 w-8"><PaperPlane /></span>OfferPilot
          </button>
          <Tabs
            aria-label="主导航"
            selectedKey={activeTab}
            onSelectionChange={(key) => {
              const tab = ALL_TABS.find((page) => page === key);
              if (tab) navigate(tab);
            }}
            variant="underlined"
            color="primary"
            classNames={{
              base: 'order-last w-full md:order-none',
              tabList: 'w-full gap-0 p-0 md:gap-7 lg:gap-10',
              tab: 'h-11 px-0 md:h-[68px] md:w-auto',
              cursor: 'w-full rounded-none',
              tabContent: 'text-sm text-default-600 group-data-[selected=true]:font-semibold md:text-[15px]'
            }}
          >
            <Tab key="match" title="岗位推荐" />
            <Tab key="experiences" title="经历库" />
            <Tab key="pipeline" title="投递看板" />
            <Tab key="analytics" title="数据复盘" />
          </Tabs>
          <div className="flex items-center justify-end gap-2 lg:gap-4">
            <Button
              variant="light"
              className="h-9 min-w-0 gap-1.5 px-2 text-sm text-default-700"
              startContent={<Upload size={16} />}
              onPress={() => setImportModalOpen(true)}
            >
              导入简历
            </Button>
            <Button
              aria-label="个人档案"
              variant="light"
              className="min-w-0 gap-2 px-0.5"
              onPress={() => setProfileDrawerOpen(true)}
            >
              <Avatar
                size="sm"
                className="bg-primary-100 text-xs font-semibold text-primary"
                name={profile?.fullName ? initialsForName(profile.fullName) : undefined}
                icon={<UserRound size={17} />}
              />
              <span className="hidden max-w-24 truncate lg:block">{profile?.fullName || '个人档案'}</span>
              <ChevronDown className="hidden text-default-500 lg:block" size={14} />
            </Button>
          </div>
        </div>
      </header>

      <main key={workspaceKey} className="workspace flex-1 space-y-5 py-6 sm:py-9">
        {banner && (
          <AlertBanner tone={banner.tone} message={banner.message} onDismiss={() => setBanner(null)} />
        )}
        <JobStatusStrip jobs={trackedJobs} onDismiss={dismissJob} />
        <div hidden={activeTab !== 'match'}>
          <JdMatchPage
            applications={applications ?? []}
            experiences={experiences ?? []}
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
        {activeTab === 'analytics' && (
          <AnalyticsObservabilityPage
            refreshToken={refreshToken}
            onDataChanged={bumpRefresh}
            onBrowseJobs={browseJobs}
          />
        )}
      </main>
      {profile && (
        <footer className="workspace flex justify-end gap-5 border-t border-default-200 py-5 text-xs text-default-500">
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
