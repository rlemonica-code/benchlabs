// Estado global do app dividido em contextos pequenos: cada tela só
// re-renderiza quando o pedaço que ela usa muda.
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { LABS } from '../data/labs';
import { usePersistentState } from '../hooks/usePersistentState';
import type { Gains } from '../features/bench/engine/types';

export const DEFAULT_GAINS: Gains = { kp: 0.085, ki: 0.0002, kd: 0.45, base: 180 };

export interface BenchSummary {
  done: number;
  total: number;
  errors: number;
  warns: number;
  approved: boolean;
  running: boolean;
  items: { label: string; done: boolean }[];
}
export interface TrackSummary {
  track: string;
  best: number | null;
  laps: number;
  offs: number;
}

/** Resumo da aba Telemetria (para o contador de falhas no cabeçalho). */
export interface TeleSummary {
  connected: boolean;
  faults: number;
}

const EMPTY_TELE: TeleSummary = { connected: false, faults: 0 };
const EMPTY_BENCH: BenchSummary = { done: 0, total: 0, errors: 0, warns: 0, approved: false, running: false, items: [] };
const EMPTY_TRACK: TrackSummary = { track: 'Interlagos', best: null, laps: 0, offs: 0 };

// ---------------------------------------------------------------------------
interface LabCtx {
  activeLab: number;
  setActiveLab: (id: number) => void;
  robotPos: number;
  setRobotPos: (v: number) => void;
}
interface GainsCtx {
  gains: Gains;
  setGains: (patch: Partial<Gains>) => void;
  resetGains: () => void;
}
interface ProgressCtx {
  checklist: Record<string, boolean>;
  toggleChecklist: (labId: number, index: number) => void;
  bench: BenchSummary;
  setBench: (s: BenchSummary) => void;
  track: TrackSummary;
  setTrack: (s: TrackSummary) => void;
  tele: TeleSummary;
  setTele: (s: TeleSummary) => void;
  logo: string | null;
  setLogo: (dataUrl: string | null) => void;
}

const LabContext = createContext<LabCtx | null>(null);
const GainsContext = createContext<GainsCtx | null>(null);
const ProgressContext = createContext<ProgressCtx | null>(null);

const isLabId = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < LABS.length;
const isGains = (v: unknown): v is Gains => {
  if (!v || typeof v !== 'object') return false;
  const g = v as Record<string, unknown>;
  return ['kp', 'ki', 'kd', 'base'].every((k) => typeof g[k] === 'number' && Number.isFinite(g[k]));
};
const isChecklist = (v: unknown): v is Record<string, boolean> => !!v && typeof v === 'object' && !Array.isArray(v);
const isLogo = (v: unknown): v is string | null => v === null || (typeof v === 'string' && v.startsWith('data:image/'));

export function AppStateProvider({ children, initialLogo = null }: { children: ReactNode; initialLogo?: string | null }) {
  const [activeLab, setActiveLab] = usePersistentState<number>('lab', 0, isLabId);
  const [robotPos, setRobotPos] = useState(3500);
  const [gains, setGainsState] = usePersistentState<Gains>('gains', DEFAULT_GAINS, isGains);
  const [checklist, setChecklist] = usePersistentState<Record<string, boolean>>('checklist', {}, isChecklist);
  const [logo, setLogo] = usePersistentState<string | null>('logo', initialLogo, isLogo);
  const [bench, setBench] = useState<BenchSummary>(EMPTY_BENCH);
  const [track, setTrack] = useState<TrackSummary>(EMPTY_TRACK);
  const [tele, setTele] = useState<TeleSummary>(EMPTY_TELE);

  const setGains = useCallback((patch: Partial<Gains>) => setGainsState((g) => ({ ...g, ...patch })), [setGainsState]);
  const resetGains = useCallback(() => setGainsState(DEFAULT_GAINS), [setGainsState]);
  const toggleChecklist = useCallback(
    (labId: number, index: number) => setChecklist((c) => ({ ...c, [`${labId}-${index}`]: !c[`${labId}-${index}`] })),
    [setChecklist],
  );

  const lab = useMemo<LabCtx>(() => ({ activeLab, setActiveLab, robotPos, setRobotPos }), [activeLab, setActiveLab, robotPos]);
  const gainsValue = useMemo<GainsCtx>(() => ({ gains, setGains, resetGains }), [gains, setGains, resetGains]);
  const progress = useMemo<ProgressCtx>(
    () => ({ checklist, toggleChecklist, bench, setBench, track, setTrack, tele, setTele, logo, setLogo }),
    [checklist, toggleChecklist, bench, track, tele, logo, setLogo],
  );

  return (
    <LabContext.Provider value={lab}>
      <GainsContext.Provider value={gainsValue}>
        <ProgressContext.Provider value={progress}>{children}</ProgressContext.Provider>
      </GainsContext.Provider>
    </LabContext.Provider>
  );
}

function must<T>(v: T | null, name: string): T {
  if (!v) throw new Error(`${name} precisa estar dentro de <AppStateProvider>`);
  return v;
}
export const useLab = () => must(useContext(LabContext), 'useLab');
export const useGains = () => must(useContext(GainsContext), 'useGains');
export const useProgress = () => must(useContext(ProgressContext), 'useProgress');

/** Quantos itens do checklist de um Lab foram marcados. */
export const checklistDone = (checklist: Record<string, boolean>, labId: number): number =>
  LABS[labId].checklist.filter((_, i) => checklist[`${labId}-${i}`]).length;
