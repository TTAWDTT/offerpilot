import { useEffect, useState } from 'react';
import { Activity, Briefcase, FileText, Layers } from 'lucide-react';
import { fetchHealthStatus } from './api/client';

type TabId = 'experiences' | 'match' | 'pipeline' | 'analytics';

interface TabConfig {
  readonly id: TabId;
  readonly label: string;
  readonly summary: string;
}

const TABS: readonly TabConfig[] = [
  {
    id: 'experiences',
    label: 'Experience Library',
    summary: 'Store modular project, internship, course, and research cards or import a resume asynchronously.'
  },
  {
    id: 'match',
    label: 'JD Match & Resume',
    summary: 'Evaluate skill overlap, highlight missing requirements, and export a tailored Markdown resume.'
  },
  {
    id: 'pipeline',
    label: 'Pipeline & Prep',
    summary: 'Track Kanban stages with optimistic locking and automatic stage-triggered interview prep packs.'
  },
  {
    id: 'analytics',
    label: 'Funnel & Observability',
    summary: 'Inspect stage conversion funnels, recurring weak topics, and live JMS and Actuator metrics.'
  }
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
  }, []);

  const currentTab = TABS.find((tab) => tab.id === activeTab) ?? TABS[0];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-slate-900">OfferPilot</h1>
            <p className="text-sm text-slate-500">Job and Graduate Application Command Center</p>
          </div>
          <div className="flex items-center gap-3 text-xs font-medium">
            <span
              className={`rounded-full px-3 py-1 ${
                backendStatus === 'UP'
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-amber-50 text-amber-700'
              }`}
            >
              Backend: {backendStatus}
            </span>
            <a
              href="/swagger-ui.html"
              className="rounded-md border border-slate-200 px-3 py-1 text-slate-700 hover:bg-slate-100"
            >
              Swagger UI
            </a>
          </div>
        </div>
        <nav className="mx-auto flex max-w-6xl gap-2 px-6 pb-3">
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

      <main className="mx-auto max-w-6xl px-6 py-8">
        {currentTab && (
          <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-semibold text-slate-900">{currentTab.label}</h2>
            <p className="mt-2 text-sm text-slate-600">{currentTab.summary}</p>
            <p className="mt-4 text-xs text-slate-400">
              Shared scaffold ready on main. Member C builds page views in feat/frontend-qa against docs/openapi.yaml.
            </p>
          </section>
        )}
      </main>
    </div>
  );
}
