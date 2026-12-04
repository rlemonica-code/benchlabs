import { Suspense, lazy, useEffect, useState, type ReactNode } from 'react';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { ViewLoading } from '../components/ViewLoading';
import { useHashRoute, type ViewId } from '../hooks/useHashRoute';
import { AppStateProvider } from '../state/labState';
import { SerialProvider } from '../state/serial';
import { BENCH_STORAGE_KEY } from '../features/bench/useCircuit';
import LessonsView from '../features/lessons/LessonsView';
import { Header } from './Header';
import { TEAM_LOGO_URL } from './config';

// Bancada, Pista e Telemetria são carregadas sob demanda (o primeiro acesso fica mais leve).
const loadBench = () => import('../features/bench/BenchView');
const loadTrack = () => import('../features/track/TrackView');
const loadTelemetry = () => import('../features/telemetry/TelemetryView');
const BenchView = lazy(loadBench);
const TrackView = lazy(loadTrack);
const TelemetryView = lazy(loadTelemetry);

/** Mantém a tela montada depois da primeira visita (não perde fiação nem corrida ao trocar de aba). */
function KeepAlive({ active, children }: { active: boolean; children: ReactNode }) {
  return (
    <div className={active ? 'flex-1 flex flex-col min-h-0' : 'hidden'} aria-hidden={!active}>
      {children}
    </div>
  );
}

function Shell() {
  const [view, setView] = useHashRoute('bancada');
  const [visited, setVisited] = useState<ReadonlySet<ViewId>>(() => new Set([view]));
  if (!visited.has(view)) setVisited(new Set(visited).add(view)); // atualização durante o render (padrão do React)

  // Pré-carrega as outras telas quando o navegador estiver ocioso
  useEffect(() => {
    const preload = () => {
      void loadBench();
      void loadTrack();
      void loadTelemetry();
    };
    const w = window as Window & { requestIdleCallback?: (cb: () => void) => number };
    if (w.requestIdleCallback) w.requestIdleCallback(preload);
    else window.setTimeout(preload, 1500);
  }, []);

  useEffect(() => {
    const titles: Record<ViewId, string> = { licoes: 'Lições', bancada: 'Bancada de Circuitos', pista: 'Pista F1 & PID', telemetria: 'Telemetria' };
    document.title = `${titles[view]} · CURUMIM RACING BENCH LABS`;
  }, [view]);

  return (
    <div className="min-h-screen lg:h-screen lg:overflow-hidden bg-asfalto text-chalk font-sans flex flex-col selection:bg-sinal/30 selection:text-white">
      <Header view={view} />
      {visited.has('licoes') && (
        <KeepAlive active={view === 'licoes'}>
          <ErrorBoundary name="Lições">
            <LessonsView onNavigate={setView} />
          </ErrorBoundary>
        </KeepAlive>
      )}
      {visited.has('bancada') && (
        <KeepAlive active={view === 'bancada'}>
          <ErrorBoundary name="Bancada de Circuitos" onReset={() => window.localStorage.removeItem(BENCH_STORAGE_KEY)}>
            <Suspense fallback={<ViewLoading label="a bancada" />}>
              <BenchView active={view === 'bancada'} />
            </Suspense>
          </ErrorBoundary>
        </KeepAlive>
      )}
      {visited.has('pista') && (
        <KeepAlive active={view === 'pista'}>
          <ErrorBoundary name="Pista F1 & PID">
            <Suspense fallback={<ViewLoading label="a pista" />}>
              <TrackView active={view === 'pista'} />
            </Suspense>
          </ErrorBoundary>
        </KeepAlive>
      )}
      {visited.has('telemetria') && (
        <KeepAlive active={view === 'telemetria'}>
          <ErrorBoundary name="Telemetria">
            <Suspense fallback={<ViewLoading label="a telemetria" />}>
              <TelemetryView active={view === 'telemetria'} />
            </Suspense>
          </ErrorBoundary>
        </KeepAlive>
      )}
    </div>
  );
}

export default function App() {
  return (
    <AppStateProvider initialLogo={TEAM_LOGO_URL}>
      <SerialProvider>
        <Shell />
      </SerialProvider>
    </AppStateProvider>
  );
}
