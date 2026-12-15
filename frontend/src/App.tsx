import { useCallback, useEffect, useState } from 'react';
import { Loader2, Upload } from 'lucide-react';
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
import { ProfileSidebar } from './components/ProfileSidebar';
import { ResumeImportModal } from './components/ResumeImportModal';
import { useJobPoller } from './hooks/useJobPoller';
import { AnalyticsObservabilityPage } from './pages/AnalyticsObservabilityPage';
import { ExperienceLibraryPage } from './pages/ExperienceLibraryPage';
import { JdMatchPage } from './pages/JdMatchPage';
import { PipelinePrepPage } from './pages/PipelinePrepPage';

type TabId = 'match' | 'experiences' | 'pipeline' | 'analytics';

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
        message: err instanceof Error ? err.message : '加载演示数据失败，请确认 8080 端口后端已启动。'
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
        message: '工作区已清空。'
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

  const tabs: ReadonlyArray<{ readonly id: TabId; readonly label: string; readonly count?: number }> = [
    { id: 'match', label: '岗位推荐' },
    { id: 'experiences', label: '经历库', count: counts.experienceCount },
    { id: 'pipeline', label: '投递看板', count: counts.applicationCount },
    { id: 'analytics', label: '数据复盘' }
  ];

  const backendLabel =
    backendStatus === 'UP' ? '服务在线' : backendStatus === 'CHECKING' ? '连接中' : '后端未启动';

  return (
    <div className="min-h-screen text-[#1f1e1a]">
      <div className="mx-auto max-w-[1240px] px-5 pb-10 pt-5 sm:px-7">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[rgba(38,33,24,0.09)] pb-4">
          <h1 className="font-editorial text-2xl font-semibold tracking-tight text-[#171613]">
            OfferPilot
          </h1>

          <nav
            aria-label="主导航"
            className="inline-flex flex-wrap items-center gap-1 rounded-full border border-[rgba(38,33,24,0.08)] bg-[rgba(38,33,24,0.05)] p-1"
          >
            {tabs.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs transition ${
                    active
                      ? 'bg-[#fcfbf8] font-semibold text-[#171613] shadow-[0_2px_8px_rgba(38,33,24,0.08)]'
                      : 'text-[#575249] hover:text-[#171613]'
                  }`}
                >
                  <span>{tab.label}</span>
                  {tab.count !== undefined && tab.count > 0 && (
                    <span className="text-[11px] text-[#857e72]">{tab.count}</span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            {hasActiveJobs && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#fbf4ea] px-2.5 py-1 text-xs font-medium text-[#8f531f]">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>处理中</span>
              </span>
            )}
            <button
              type="button"
              onClick={() => setImportModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#22201c] px-3.5 py-1.5 text-xs font-medium text-[#f8f6f0] transition hover:bg-[#c96442]"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>导入简历</span>
            </button>
          </div>
        </header>

        <div className="mt-6 grid items-start gap-6 lg:grid-cols-[268px_minmax(0,1fr)]">
          <div className="lg:sticky lg:top-5">
            <ProfileSidebar
              profile={profile}
              experienceCount={counts.experienceCount}
              interviewCount={counts.interviewCount}
              offerCount={counts.offerCount}
              onProfileSaved={(saved) => {
                setProfile(saved);
                bumpRefresh();
                setBanner({
                  tone: 'success',
                  message: '个人档案与自我介绍已更新。'
                });
              }}
            />
          </div>

          <main className="min-w-0">
            {banner && (
              <div className="mb-4">
                <AlertBanner
                  tone={banner.tone}
                  message={banner.message}
                  onDismiss={() => setBanner(null)}
                />
              </div>
            )}

            <JobStatusStrip jobs={trackedJobs} onDismiss={dismissJob} />

            {activeTab === 'match' && (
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

            <footer className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-[rgba(38,33,24,0.08)] pt-3.5 text-xs text-[#857e72]">
              <div className="flex items-center gap-2">
                <span
                  className={`inline-block h-2 w-2 rounded-full ${
                    backendStatus === 'UP' ? 'bg-[#266341]' : 'bg-[#b8743b]'
                  }`}
                />
                <span>{backendLabel}</span>
              </div>
              <div className="flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  disabled={demoBusy}
                  onClick={() => void handleSeedDemo()}
                  className="hover:text-[#171613] disabled:opacity-50"
                >
                  演示数据
                </button>
                <button
                  type="button"
                  disabled={demoBusy}
                  onClick={() => void handleResetDemo()}
                  className="hover:text-[#9c4724] disabled:opacity-50"
                >
                  清空
                </button>
                <a
                  href="/swagger-ui.html"
                  target="_blank"
                  rel="noreferrer"
                  className="hover:text-[#171613]"
                >
                  API 文档
                </a>
                <a
                  href="/actuator/prometheus"
                  target="_blank"
                  rel="noreferrer"
                  className="hover:text-[#171613]"
                >
                  监控指标
                </a>
              </div>
            </footer>
          </main>
        </div>
      </div>

      <ResumeImportModal
        open={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        onTrackJob={trackJob}
        onImported={bumpRefresh}
      />
    </div>
  );
}
