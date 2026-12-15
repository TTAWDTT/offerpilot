import { useCallback, useEffect, useState } from 'react';
import {
  Database,
  Loader2,
  RefreshCw,
  RotateCcw,
  Upload
} from 'lucide-react';
import {
  fetchHealthStatus,
  getStudentProfile,
  listApplications,
  listExperiences,
  resetDemoWorkspace,
  seedDemoWorkspace,
  syncDomesticJobPool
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
  const [syncBusy, setSyncBusy] = useState<boolean>(false);
  const [banner, setBanner] = useState<{
    readonly tone: 'success' | 'error' | 'info';
    readonly message: string;
  } | null>(null);

  const { trackedJobs, hasActiveJobs, trackJob, dismissJob } = useJobPoller();

  const bumpRefresh = useCallback(() => {
    setRefreshToken((prev) => prev + 1);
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

  const handleSyncJobs = async () => {
    setSyncBusy(true);
    setBanner(null);
    try {
      const accepted = await syncDomesticJobPool(true);
      trackJob(
        accepted.jobId,
        accepted.jobType,
        'Syncing V2EX, RubyChina, and China campus tech roles',
        (result) => {
          if (result.status === 'COMPLETED') {
            bumpRefresh();
          }
        }
      );
      setActiveTab('match');
    } catch (err) {
      setBanner({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Failed to start domestic job sync.'
      });
    } finally {
      setSyncBusy(false);
    }
  };

  const handleSeedDemo = async () => {
    setDemoBusy(true);
    setBanner(null);
    try {
      const res = await seedDemoWorkspace();
      setSelectedApplicationId(null);
      bumpRefresh();
      setBanner({
        tone: 'success',
        message: `Loaded demo workspace: ${res.experienceCount} experience cards, ${res.applicationCount} applications, ${res.noteCount} retrospectives.`
      });
    } catch (err) {
      setBanner({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Failed to load demo dataset.'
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
        message: 'Workspace cleared. All experience cards, applications, and notes were removed.'
      });
    } catch (err) {
      setBanner({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Failed to reset workspace.'
      });
    } finally {
      setDemoBusy(false);
    }
  };

  const tabs: ReadonlyArray<{ readonly id: TabId; readonly label: string }> = [
    { id: 'match', label: 'Discover & Match' },
    {
      id: 'experiences',
      label:
        counts.experienceCount > 0
          ? `Experience Cards (${counts.experienceCount})`
          : 'Experience Cards'
    },
    {
      id: 'pipeline',
      label:
        counts.applicationCount > 0
          ? `Pipeline & Prep (${counts.applicationCount})`
          : 'Pipeline & Prep'
    },
    { id: 'analytics', label: 'Funnel Insights' }
  ];

  return (
    <div className="min-h-screen text-[#1f1e1a]">
      <div className="mx-auto max-w-[1320px] px-5 pb-10 pt-5 sm:px-7">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[rgba(38,33,24,0.1)] pb-4">
          <div className="flex items-baseline gap-3">
            <h1 className="font-editorial text-2xl font-semibold tracking-tight text-[#171613]">
              OfferPilot
            </h1>
            <span className="text-xs text-[#857e72]">Personal Career &amp; Grad Studio</span>
          </div>

          <nav
            aria-label="Primary sections"
            className="inline-flex flex-wrap items-center gap-1 rounded-full border border-[rgba(38,33,24,0.08)] bg-[rgba(38,33,24,0.055)] p-1"
          >
            {tabs.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`rounded-full px-3.5 py-1.5 text-xs transition ${
                    active
                      ? 'bg-[#fcfbf8] font-semibold text-[#171613] shadow-[0_2px_8px_rgba(38,33,24,0.08)]'
                      : 'text-[#575249] hover:text-[#171613]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>

          <div className="flex flex-wrap items-center gap-2">
            {hasActiveJobs && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#fbf4ea] px-2.5 py-1 text-xs font-medium text-[#8f531f] ring-1 ring-[#b8743b]/30">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Syncing</span>
              </span>
            )}
            <button
              type="button"
              onClick={() => void handleSyncJobs()}
              disabled={syncBusy}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[rgba(38,33,24,0.14)] bg-[#fcfbf8] px-3 py-1.5 text-xs font-medium text-[#3f3b34] transition hover:border-[#c96442]/50 hover:text-[#171613] disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncBusy ? 'animate-spin' : ''}`} />
              <span>Sync Jobs</span>
            </button>
            <button
              type="button"
              onClick={() => setImportModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#22201c] px-3.5 py-1.5 text-xs font-semibold text-[#f8f6f0] transition hover:bg-[#c96442]"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Import Resume</span>
            </button>
            <button
              type="button"
              onClick={() => void handleSeedDemo()}
              disabled={demoBusy}
              title="Load realistic domestic tech & grad demo data"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[rgba(38,33,24,0.14)] bg-[#fcfbf8] px-2.5 py-1.5 text-xs font-medium text-[#575249] transition hover:border-[rgba(38,33,24,0.28)] hover:text-[#171613] disabled:opacity-50"
            >
              <Database className="h-3.5 w-3.5" />
              <span>Demo</span>
            </button>
            <button
              type="button"
              onClick={() => void handleResetDemo()}
              disabled={demoBusy}
              aria-label="Reset workspace"
              title="Clear workspace data"
              className="rounded-lg border border-[rgba(38,33,24,0.14)] bg-[#fcfbf8] p-1.5 text-[#575249] transition hover:border-[#c96442]/50 hover:text-[#9c4724] disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </header>

        <div className="mt-6 grid items-start gap-6 lg:grid-cols-[300px_minmax(0,1fr)]">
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
                  message: 'Student profile and self-introduction updated.'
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

            <footer className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-[rgba(38,33,24,0.04)] px-4 py-2.5 text-xs text-[#6a5e52]">
              <div className="flex items-center gap-2">
                <span
                  className={`inline-block h-2 w-2 rounded-full ${
                    backendStatus === 'UP' ? 'bg-[#266341]' : 'bg-[#b8743b]'
                  }`}
                />
                <span>Backend: {backendStatus}</span>
                <span className="text-[#857e72]">·</span>
                <span>OfferPilot Workspace</span>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <a
                  href="/swagger-ui.html"
                  target="_blank"
                  rel="noreferrer"
                  className="hover:text-[#171613] hover:underline"
                >
                  Swagger UI
                </a>
                <a
                  href="/v3/api-docs"
                  target="_blank"
                  rel="noreferrer"
                  className="hover:text-[#171613] hover:underline"
                >
                  OpenAPI JSON
                </a>
                <a
                  href="/actuator/prometheus"
                  target="_blank"
                  rel="noreferrer"
                  className="hover:text-[#171613] hover:underline"
                >
                  Prometheus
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
