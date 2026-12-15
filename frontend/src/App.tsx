import { useCallback, useEffect, useState } from 'react';
import {
  Avatar,
  Button,
  Chip,
  Link,
  Navbar,
  NavbarBrand,
  NavbarContent,
  NavbarItem,
  Spinner,
  Tab,
  Tabs
} from '@heroui/react';
import { Compass, Upload } from 'lucide-react';
import {
  fetchHealthStatus,
  getStudentProfile,
  listApplications,
  listExperiences,
  resetDemoWorkspace,
  seedDemoWorkspace
} from './api/client';
import type { StudentProfileResponse } from './api/types';
import { AlertBanner } from './components/AlertBanner';
import { JobStatusStrip } from './components/JobStatusStrip';
import { ProfileDrawer, ProfileHeaderCard } from './components/ProfileSection';
import { ResumeImportModal } from './components/ResumeImportModal';
import { useJobPoller } from './hooks/useJobPoller';
import { initialsForName } from './lib/validation';
import { AnalyticsObservabilityPage } from './pages/AnalyticsObservabilityPage';
import { ExperienceLibraryPage } from './pages/ExperienceLibraryPage';
import { JdMatchPage } from './pages/JdMatchPage';
import { PipelinePrepPage } from './pages/PipelinePrepPage';

type TabId = 'match' | 'experiences' | 'pipeline' | 'analytics';

const ALL_TABS: readonly TabId[] = ['match', 'experiences', 'pipeline', 'analytics'];

interface WorkspaceCounts {
  readonly experienceCount: number;
  readonly applicationCount: number;
  readonly interviewCount: number;
  readonly offerCount: number;
}

const EMPTY_COUNTS: WorkspaceCounts = {
  experienceCount: 0,
  applicationCount: 0,
  interviewCount: 0,
  offerCount: 0
};

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('match');
  const [backendStatus, setBackendStatus] = useState<string>('CHECKING');
  const [selectedApplicationId, setSelectedApplicationId] = useState<number | null>(null);
  const [refreshToken, setRefreshToken] = useState<number>(0);

  const [profile, setProfile] = useState<StudentProfileResponse | null>(null);
  const [counts, setCounts] = useState<WorkspaceCounts>(EMPTY_COUNTS);
  const [importModalOpen, setImportModalOpen] = useState<boolean>(false);
  const [profileDrawerOpen, setProfileDrawerOpen] = useState<boolean>(false);

  const [demoBusy, setDemoBusy] = useState<boolean>(false);
  const [banner, setBanner] = useState<{
    readonly tone: 'success' | 'error' | 'info';
    readonly message: string;
  } | null>(null);

  const { trackedJobs, hasActiveJobs, trackJob, dismissJob } = useJobPoller();

  const bumpRefresh = useCallback(() => {
    setRefreshToken((prev) => prev + 1);
  }, []);

  useEffect(() => {
    document.title = 'OfferPilot · 求职与申研工作台';
  }, []);

  useEffect(() => {
    let active = true;
    void Promise.allSettled([
      fetchHealthStatus(),
      getStudentProfile(),
      listExperiences(),
      listApplications()
    ]).then(([healthRes, profileRes, expRes, appRes]) => {
      if (!active) {
        return;
      }
      setBackendStatus(healthRes.status === 'fulfilled' ? healthRes.value : 'OFFLINE');
      if (profileRes.status === 'fulfilled') {
        setProfile(profileRes.value);
      }
      const nextCards = expRes.status === 'fulfilled' ? expRes.value : [];
      const nextApps = appRes.status === 'fulfilled' ? appRes.value : [];
      const interviews = nextApps.filter(
        (item) =>
          item.stage === 'ONLINE_ASSESSMENT' ||
          item.stage === 'INTERVIEW_1' ||
          item.stage === 'INTERVIEW_2'
      ).length;
      const offers = nextApps.filter((item) => item.stage === 'OFFER').length;
      setCounts({
        experienceCount: nextCards.length,
        applicationCount: nextApps.length,
        interviewCount: interviews,
        offerCount: offers
      });
    });

    return () => {
      active = false;
    };
  }, [refreshToken]);

  const handleSeedDemo = async () => {
    setDemoBusy(true);
    setBanner(null);
    try {
      const res = await seedDemoWorkspace();
      setSelectedApplicationId(null);
      bumpRefresh();
      setBanner({
        tone: 'success',
        message: `已加载演示数据：${res.experienceCount} 张经历卡片、${res.applicationCount} 条投递记录、${res.noteCount} 条复盘。`
      });
    } catch (err) {
      setBanner({
        tone: 'error',
        message: err instanceof Error ? err.message : '加载演示数据失败，请先启动 8080 端口后端。'
      });
    } finally {
      setDemoBusy(false);
    }
  };

  const handleResetDemo = async () => {
    setDemoBusy(true);
    setBanner(null);
    try {
      await resetDemoWorkspace();
      setSelectedApplicationId(null);
      setProfile(null);
      bumpRefresh();
      setBanner({
        tone: 'info',
        message: '工作区数据已清空。'
      });
    } catch (err) {
      setBanner({
        tone: 'error',
        message: err instanceof Error ? err.message : '清空工作区失败。'
      });
    } finally {
      setDemoBusy(false);
    }
  };

  const profileName = profile?.fullName.trim() ? profile.fullName : '个人档案';
  const backendLabel =
    backendStatus === 'UP' ? '服务在线' : backendStatus === 'CHECKING' ? '连接中' : '后端未启动';

  return (
    <div className="min-h-screen bg-default-50 text-foreground">
      <Navbar isBordered maxWidth="xl" className="bg-background/85 backdrop-blur-md">
        <NavbarBrand className="gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
            <Compass className="h-4 w-4" />
          </div>
          <span className="text-lg font-bold tracking-tight text-foreground">OfferPilot</span>
        </NavbarBrand>

        <NavbarContent justify="center" className="hidden md:flex">
          <Tabs
            aria-label="主导航"
            color="primary"
            variant="light"
            radius="full"
            selectedKey={activeTab}
            onSelectionChange={(key) => {
              const next = ALL_TABS.find((tab) => tab === String(key));
              if (next) {
                setActiveTab(next);
              }
            }}
          >
            <Tab key="match" title="岗位推荐" />
            <Tab
              key="experiences"
              title={
                <div className="flex items-center gap-1.5">
                  <span>经历库</span>
                  {counts.experienceCount > 0 && (
                    <Chip size="sm" variant="flat" className="h-5 px-1 text-tiny">
                      {counts.experienceCount}
                    </Chip>
                  )}
                </div>
              }
            />
            <Tab
              key="pipeline"
              title={
                <div className="flex items-center gap-1.5">
                  <span>投递看板</span>
                  {counts.applicationCount > 0 && (
                    <Chip size="sm" variant="flat" className="h-5 px-1 text-tiny">
                      {counts.applicationCount}
                    </Chip>
                  )}
                </div>
              }
            />
            <Tab key="analytics" title="数据复盘" />
          </Tabs>
        </NavbarContent>

        <NavbarContent justify="end" className="gap-2">
          {hasActiveJobs && (
            <NavbarItem>
              <Chip
                size="sm"
                variant="flat"
                color="primary"
                startContent={<Spinner size="sm" className="scale-75" />}
              >
                处理中
              </Chip>
            </NavbarItem>
          )}
          <NavbarItem>
            <Button
              size="sm"
              color="primary"
              variant="flat"
              startContent={<Upload className="h-3.5 w-3.5" />}
              onPress={() => setImportModalOpen(true)}
            >
              导入简历
            </Button>
          </NavbarItem>
          <NavbarItem>
            <Button
              size="sm"
              variant="light"
              radius="full"
              className="gap-2 pl-1 pr-3"
              onPress={() => setProfileDrawerOpen(true)}
            >
              <Avatar
                size="sm"
                color="primary"
                name={profile?.fullName.trim() ? initialsForName(profile.fullName) : '我'}
                className="h-6 w-6 text-tiny"
              />
              <span className="max-w-[96px] truncate text-small font-medium text-default-700">
                {profileName}
              </span>
            </Button>
          </NavbarItem>
        </NavbarContent>
      </Navbar>

      <div className="mx-auto max-w-6xl px-4 pt-3 sm:px-6 md:hidden">
        <Tabs
          fullWidth
          aria-label="移动端导航"
          color="primary"
          variant="solid"
          selectedKey={activeTab}
          onSelectionChange={(key) => {
            const next = ALL_TABS.find((tab) => tab === String(key));
            if (next) {
              setActiveTab(next);
            }
          }}
        >
          <Tab key="match" title="岗位推荐" />
          <Tab key="experiences" title="经历库" />
          <Tab key="pipeline" title="投递看板" />
          <Tab key="analytics" title="数据复盘" />
        </Tabs>
      </div>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
        {banner && (
          <AlertBanner
            tone={banner.tone}
            message={banner.message}
            onDismiss={() => setBanner(null)}
          />
        )}

        <JobStatusStrip jobs={trackedJobs} onDismiss={dismissJob} />

        {activeTab === 'match' && (
          <div className="space-y-6">
            <ProfileHeaderCard
              profile={profile}
              experienceCount={counts.experienceCount}
              interviewCount={counts.interviewCount}
              offerCount={counts.offerCount}
              onEdit={() => setProfileDrawerOpen(true)}
            />
            <JdMatchPage
              refreshToken={refreshToken}
              selectedApplicationId={selectedApplicationId}
              onSelectApplication={setSelectedApplicationId}
              onOpenInPipeline={(id) => {
                setSelectedApplicationId(id);
                setActiveTab('pipeline');
              }}
              onTrackJob={trackJob}
              onDataChanged={bumpRefresh}
            />
          </div>
        )}

        {activeTab === 'experiences' && (
          <ExperienceLibraryPage
            refreshToken={refreshToken}
            onOpenResumeImport={() => setImportModalOpen(true)}
            onDataChanged={bumpRefresh}
          />
        )}

        {activeTab === 'pipeline' && (
          <PipelinePrepPage
            refreshToken={refreshToken}
            selectedApplicationId={selectedApplicationId}
            onSelectApplication={setSelectedApplicationId}
            onOpenInMatch={(id) => {
              setSelectedApplicationId(id);
              setActiveTab('match');
            }}
            onTrackJob={trackJob}
            onDataChanged={bumpRefresh}
          />
        )}

        {activeTab === 'analytics' && <AnalyticsObservabilityPage refreshToken={refreshToken} />}

        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-default-200/80 pt-4 text-tiny text-default-500">
          <Chip
            size="sm"
            variant="dot"
            color={backendStatus === 'UP' ? 'success' : 'warning'}
            className="border-none px-0"
          >
            {backendLabel}
          </Chip>

          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              disabled={demoBusy}
              onClick={() => void handleSeedDemo()}
              className="transition hover:text-foreground disabled:opacity-50"
            >
              演示数据
            </button>
            <button
              type="button"
              disabled={demoBusy}
              onClick={() => void handleResetDemo()}
              className="transition hover:text-danger disabled:opacity-50"
            >
              清空
            </button>
            <Link isExternal href="/swagger-ui.html" size="sm" color="foreground" className="text-tiny text-default-500">
              API 文档
            </Link>
            <Link isExternal href="/actuator/prometheus" size="sm" color="foreground" className="text-tiny text-default-500">
              监控指标
            </Link>
          </div>
        </footer>
      </main>

      <ProfileDrawer
        open={profileDrawerOpen}
        profile={profile}
        onClose={() => setProfileDrawerOpen(false)}
        onProfileSaved={(saved) => {
          setProfile(saved);
          bumpRefresh();
          setBanner({
            tone: 'success',
            message: '个人档案与自我介绍已更新。'
          });
        }}
      />

      <ResumeImportModal
        open={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        onTrackJob={trackJob}
        onImported={bumpRefresh}
      />
    </div>
  );
}
