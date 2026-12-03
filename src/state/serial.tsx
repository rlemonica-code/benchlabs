// Monitor Serial compartilhado: o log fica num contexto próprio (só os
// monitores re-renderizam quando chega linha nova) e as ações num contexto
// estável (quem só escreve no Serial nunca re-renderiza por causa do log).
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { clamp, fmtNum, serialStamp } from '../lib/format';
import { useLatest } from '../hooks/useLatest';
import { useGains, useLab, useProgress } from './labState';

export type SerialType = 'rx' | 'tx' | 'sys';
export interface SerialLine {
  id: number;
  time: string;
  text: string;
  type: SerialType;
}

interface SerialActions {
  push: (text: string, type?: SerialType) => void;
  send: (command: string) => void;
  clear: () => void;
}

export const SERIAL_MAX_LINES = 300;
const LogsContext = createContext<SerialLine[]>([]);
const ActionsContext = createContext<SerialActions | null>(null);

let nextId = 1;
const line = (text: string, type: SerialType): SerialLine => ({ id: nextId++, time: serialStamp(), text, type });

const parseNum = (s: string | undefined): number | null => {
  if (s == null) return null;
  const n = Number(s.replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};

export function SerialProvider({ children }: { children: ReactNode }) {
  const [logs, setLogs] = useState<SerialLine[]>(() => [
    line('[SYSTEM] CURUMIM RACING BENCH LABS — QRE-8D Bench System ready.', 'sys'),
    line('[INIT] Baudrate set to 115200 bps. Sensor type RC digital.', 'sys'),
  ]);
  const lab = useLab();
  const { gains, setGains } = useGains();
  const { bench } = useProgress();
  const ctx = useLatest({ lab, gains, setGains, bench });
  const timers = useRef(new Set<number>());

  useEffect(() => {
    const set = timers.current;
    return () => set.forEach((t) => window.clearTimeout(t));
  }, []);

  const push = useCallback((text: string, type: SerialType = 'rx') => {
    setLogs((prev) => {
      const next = prev.length >= SERIAL_MAX_LINES ? prev.slice(prev.length - SERIAL_MAX_LINES + 1) : prev.slice();
      next.push(line(text, type));
      return next;
    });
  }, []);

  const clear = useCallback(() => setLogs([]), []);

  const send = useCallback(
    (command: string) => {
      const cmd = command.trim();
      if (!cmd) return;
      push(`> ${cmd}`, 'tx');
      const lower = cmd.toLowerCase();
      if (lower === 'clear') {
        clear();
        return;
      }
      // pequena latência, como uma placa real respondendo
      const t = window.setTimeout(() => {
        timers.current.delete(t);
        const { lab: l, gains: g, setGains: sg, bench: b } = ctx.current;
        let resp: string;
        if (lower === 'help') resp = 'Comandos: status, ler, calibrar, bancada, pid <kp> <ki> <kd>, vel <0-255>, clear';
        else if (lower === 'status') resp = `[STATUS] Pos: ${l.robotPos} | Kp:${g.kp} Ki:${g.ki} Kd:${g.kd} | Speed:${g.base}`;
        else if (lower === 'ler') resp = `[QRE-8D] Posição Atual = ${l.robotPos} (Offset Erro = ${l.robotPos - 3500})`;
        else if (lower === 'calibrar') resp = '[CALIBRANDO] Medindo min/max RC... 100% concluído. OFFSET SENSOR OK.';
        else if (lower === 'bancada') resp = `[BANCADA] Lab 0${l.activeLab}: ${b.done}/${b.total} ligações OK | ${b.errors} erro(s) | ${b.approved ? 'APROVADA' : 'pendente'}`;
        else if (lower.startsWith('pid')) {
          const [, a, i, d] = lower.split(/\s+/);
          const kp = parseNum(a), ki = parseNum(i), kd = parseNum(d);
          if (kp == null && ki == null && kd == null) resp = 'Uso: pid <kp> <ki> <kd>   (ex.: pid 0.1 0 1.5)';
          else {
            const next = {
              kp: kp == null ? g.kp : clamp(kp, 0, 0.3),
              ki: ki == null ? g.ki : clamp(ki, 0, 0.002),
              kd: kd == null ? g.kd : clamp(kd, 0, 6),
            };
            sg(next);
            resp = `[PID OK] Novos ganhos aplicados: Kp=${fmtNum(next.kp, 3)} Ki=${fmtNum(next.ki, 4)} Kd=${fmtNum(next.kd, 2)}`;
          }
        } else if (lower.startsWith('vel')) {
          const v = parseNum(lower.split(/\s+/)[1]);
          if (v == null) resp = 'Uso: vel <0-255>   (ex.: vel 160)';
          else {
            const base = Math.round(clamp(v, 0, 255));
            sg({ base });
            resp = `[VEL OK] velBase = ${base}`;
          }
        } else resp = `Comando desconhecido: "${cmd}". Digite 'help' para ajuda.`;
        push(resp, 'rx');
      }, 150);
      timers.current.add(t);
    },
    [push, clear, ctx],
  );

  const actions = useMemo<SerialActions>(() => ({ push, send, clear }), [push, send, clear]);

  return (
    <ActionsContext.Provider value={actions}>
      <LogsContext.Provider value={logs}>{children}</LogsContext.Provider>
    </ActionsContext.Provider>
  );
}

export const useSerialLogs = () => useContext(LogsContext);
export function useSerial(): SerialActions {
  const v = useContext(ActionsContext);
  if (!v) throw new Error('useSerial precisa estar dentro de <SerialProvider>');
  return v;
}
