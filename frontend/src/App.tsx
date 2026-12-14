import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Briefcase,
  Database,
  FileText,
  Layers,
  Loader2,
  RotateCcw
} from 'lucide-react';
import {
  fetchHealthStatus,
  resetDemoWorkspace,
  seedDemoWorkspace
} from './api/client';
import { AlertBanner } from './components/AlertBanner';
import { JobStatusStrip } from './components/JobStatusStrip';
import { useJobPoller } from './hooks/useJobPoller';
import { AnalyticsObservabilityPage } from './pages/AnalyticsObservabilityPage';
import { ExperienceLibraryPage } from './pages/ExperienceLibraryPage';
import { JdMatchPage } from './pages/JdMatchPage';
import { PipelinePrepPage } from './pages/PipelinePrepPage';

type TabId = 'experiences' | 'match' | 'pipeline' | 'analytics';

interface TabConfig {
  readonly id: TabId;
  readonly label: string;
}

const TABS: readonly TabConfig[] = [
  { id: 'experiences', label: 'Experience Library' },
  { id: 'match', label: 'JD Match & Resume' },
  { id: 'pipeline', label: 'Pipeline & Prep' },
  { id: 'analytics', label: 'Funnel & Observability' }
];

function renderTabIcon(id: TabId) {
  switch (id) {
    case 'experiences':
      return <Layers className="h-4 w-4" />;
    case 'match':
      return <FileText className="h-4 w-4" />;
    case 'pipeline':
      return <Briefcase className="h-4 w-4" />;
    case 'analytics':
      return <Activity className="h-4 w-4" />;
    default: {
      const _exhaustive: never = id;
      return _exhaustive;
    }
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('experiences');
  const [backendStatus, setBackendStatus] = useState<string>('CHECKING');
  const [selectedApplicationId, setSelectedApplicationId] = useState<number | null>(null);
  const [refreshToken, setRefreshToken] = useState<number>(0);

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
    let active = true;
    fetchHealthStatus()
      .then((status) => {
        if (active) {
          setBackendStatus(status);
        }
      })
      .catch(() => {
        if (active) {
          setBackendStatus('OFFLINE');
        }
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

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-4">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-slate-900">OfferPilot</h1>
            <p className="text-xs text-slate-500">
              Job and Graduate Application Command Center · Jakarta EE + Artemis JMS + SE4AI
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
            {hasActiveJobs && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-50 px-3 py-1 text-sky-700 ring-1 ring-sky-200">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>JMS Jobs Running</span>
              </span>
            )}
            <span
              className={`rounded-full px-3 py-1 ${
                backendStatus === 'UP'
                  ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                  : 'bg-amber-50 text-amber-800 ring-1 ring-amber-200'
              }`}
            >
              Backend: {backendStatus}
            </span>
            <button
              type="button"
              onClick={() => void handleSeedDemo()}
              disabled={demoBusy}
              className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-white hover:bg-slate-800 disabled:opacity-50"
            >
              <Database className="h-3.5 w-3.5" />
              <span>Load Demo Data</span>
            </button>
            <button
              type="button"
              onClick={() => void handleResetDemo()}
              disabled={demoBusy}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 px-3 py-1.5 text-slate-700 hover:bg-slate-100 disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset</span>
            </button>
            <a
              href="/swagger-ui.html"
              target="_blank"
              rel="noreferrer"
              className="rounded-md border border-slate-200 px-3 py-1.5 text-slate-700 hover:bg-slate-100"
            >
              Swagger UI
            </a>
          </div>
        </div>
        <nav className="mx-auto flex max-w-7xl flex-wrap gap-2 px-6 pb-3">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition ${
                activeTab === tab.id
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              {renderTabIcon(tab.id)}
              <span>{tab.label}</span>
            </button>
          ))}
        </nav>
      </header>

      <main className="mx-auto max-w-7xl px-6 py-6">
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

        {activeTab === 'experiences' && (
          <ExperienceLibraryPage
            refreshToken={refreshToken}
            onTrackJob={trackJob}
            onDataChanged={bumpRefresh}
          />
        )}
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
      </main>
    </div>
  );
}
