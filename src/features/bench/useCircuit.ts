// Estado da montagem com histórico (desfazer/refazer) num único reducer.
// - commit: alteração com histórico (ligar fio, trocar cor, jumper…)
// - preview: alteração "ao vivo" sem histórico (arrastar peça/dobra)
// - checkpoint: grava no histórico o estado de ANTES do arraste, ao soltar
import { useCallback, useEffect, useMemo, useReducer } from 'react';
import { readStorage, writeStorage } from '../../lib/browser';
import { ALL_PINS, DEFAULT_JUMPERS, INITIAL_POS, PART_ORDER, isBoardId } from './engine/parts';
import type { Circuit, Point, Wire } from './engine/types';

const HISTORY_LIMIT = 80;
export const BENCH_STORAGE_KEY = 'curumim-bench:circuit-v2';

type Updater = (c: Circuit) => Circuit;
interface HistoryState {
  past: Circuit[];
  present: Circuit;
  future: Circuit[];
}
type Action =
  | { type: 'commit'; update: Updater }
  | { type: 'preview'; update: Updater }
  | { type: 'checkpoint'; before: Circuit }
  | { type: 'undo' }
  | { type: 'redo' };

export function historyReducer(s: HistoryState, a: Action): HistoryState {
  switch (a.type) {
    case 'commit': {
      const next = a.update(s.present);
      if (next === s.present) return s;
      return { past: [...s.past, s.present].slice(-HISTORY_LIMIT), present: next, future: [] };
    }
    case 'preview': {
      const next = a.update(s.present);
      return next === s.present ? s : { ...s, present: next };
    }
    case 'checkpoint':
      if (a.before === s.present) return s;
      return { past: [...s.past, a.before].slice(-HISTORY_LIMIT), present: s.present, future: [] };
    case 'undo': {
      if (!s.past.length) return s;
      const prev = s.past[s.past.length - 1];
      return { past: s.past.slice(0, -1), present: prev, future: [s.present, ...s.future].slice(0, HISTORY_LIMIT) };
    }
    case 'redo': {
      if (!s.future.length) return s;
      const [next, ...rest] = s.future;
      return { past: [...s.past, s.present].slice(-HISTORY_LIMIT), present: next, future: rest };
    }
  }
}

const isPoint = (p: unknown): p is Point =>
  !!p && typeof p === 'object' && Number.isFinite((p as Point).x) && Number.isFinite((p as Point).y);

export const emptyCircuit = (): Circuit => ({ wires: [], jumpers: { ...DEFAULT_JUMPERS }, pos: { ...INITIAL_POS }, board: 'nano' });

/** Lê e valida a montagem salva (descarta fios para pinos que não existem mais). */
export function sanitizeCircuit(raw: unknown): Circuit {
  const base = emptyCircuit();
  if (!raw || typeof raw !== 'object') return base;
  const s = raw as Partial<Record<keyof Circuit, unknown>>;
  const wires: Wire[] = Array.isArray(s.wires)
    ? s.wires
        .filter((w): w is Wire => !!w && typeof w === 'object' && ALL_PINS[(w as Wire).a] !== undefined && ALL_PINS[(w as Wire).b] !== undefined && (w as Wire).a !== (w as Wire).b)
        .map((w, i) => ({
          id: String(w.id || `w${i}`),
          a: w.a,
          b: w.b,
          color: typeof w.color === 'string' && /^#[0-9a-f]{6}$/i.test(w.color) ? w.color : '#16a34a',
          pts: Array.isArray(w.pts) ? w.pts.filter(isPoint).map((p) => ({ x: p.x, y: p.y })) : [],
        }))
    : [];
  const j = (s.jumpers && typeof s.jumpers === 'object' ? s.jumpers : {}) as Record<string, unknown>;
  const jumpers = {
    EN5V: typeof j.EN5V === 'boolean' ? j.EN5V : DEFAULT_JUMPERS.EN5V,
    ENA: typeof j.ENA === 'boolean' ? j.ENA : DEFAULT_JUMPERS.ENA,
    ENB: typeof j.ENB === 'boolean' ? j.ENB : DEFAULT_JUMPERS.ENB,
  };
  const pos = { ...INITIAL_POS };
  const sp = (s.pos && typeof s.pos === 'object' ? s.pos : {}) as Record<string, unknown>;
  for (const id of PART_ORDER) if (isPoint(sp[id])) pos[id] = { x: (sp[id] as Point).x, y: (sp[id] as Point).y };
  return { wires, jumpers, pos, board: isBoardId(s.board) ? s.board : 'nano' };
}

export function useCircuit() {
  const [state, dispatch] = useReducer(historyReducer, undefined, () => ({
    past: [],
    present: sanitizeCircuit(readStorage<unknown>(BENCH_STORAGE_KEY, null)),
    future: [],
  }));

  // Salva a montagem no navegador (com atraso para não gravar a cada pixel de arraste)
  useEffect(() => {
    const id = window.setTimeout(() => writeStorage(BENCH_STORAGE_KEY, state.present), 300);
    return () => window.clearTimeout(id);
  }, [state.present]);

  const commit = useCallback((update: Updater) => dispatch({ type: 'commit', update }), []);
  const preview = useCallback((update: Updater) => dispatch({ type: 'preview', update }), []);
  const checkpoint = useCallback((before: Circuit) => dispatch({ type: 'checkpoint', before }), []);
  const undo = useCallback(() => dispatch({ type: 'undo' }), []);
  const redo = useCallback(() => dispatch({ type: 'redo' }), []);

  return useMemo(
    () => ({
      circ: state.present,
      canUndo: state.past.length > 0,
      canRedo: state.future.length > 0,
      commit, preview, checkpoint, undo, redo,
    }),
    [state, commit, preview, checkpoint, undo, redo],
  );
}
