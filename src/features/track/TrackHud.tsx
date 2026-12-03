import { memo } from 'react';
import { fmtLap, fmtNum } from '../../lib/format';
import { lapScore, scoreClass } from './engine/coach';
import type { Lap } from './engine/physics';

export interface HudState {
  t: number;
  lap: number;
  lapT: number;
  last: Lap | null;
  best: Lap | null;
  bestSplits: (number | null)[];
  splits: number[];
  v: number;
  status: 'line' | 'off';
  onLine: boolean;
  skidding: boolean;
  pos: number;
  pwmL: number;
  pwmR: number;
  sensors: number[];
  offs: number;
  lost: number;
  finished: boolean;
  progress: number;
}

export const EMPTY_HUD: HudState = {
  t: 0, lap: 1, lapT: 0, last: null, best: null, bestSplits: [null, null, null], splits: [], v: 0, status: 'line', onLine: true,
  skidding: false, pos: 3500, pwmL: 0, pwmR: 0, sensors: [0, 0, 0, 0, 0, 0, 0, 0], offs: 0, lost: 0, finished: false, progress: 0,
};

/** Placar estilo transmissão de F1 + barra de sensores ao vivo. */
export const TrackHud = memo(function TrackHud({ h, running }: { h: HudState; running: boolean }) {
  const status: [string, string] = h.status === 'off' ? ['FORA DA PISTA', 'bg-rose-600 text-white']
    : !h.onLine ? ['PERDEU A LINHA', 'bg-amber-500 text-slate-950']
      : h.skidding ? ['DERRAPANDO', 'bg-orange-500 text-slate-950']
        : running ? ['NA LINHA', 'bg-emerald-500 text-slate-950'] : ['NO GRID', 'bg-slate-700 text-slate-200'];
  const curSplits = [h.splits[0] ?? null, h.splits[1] != null && h.splits[0] != null ? h.splits[1] - h.splits[0] : null];
  return (
    <>
      <div className="absolute top-2 left-2 sm:top-3 sm:left-3 z-10 w-40 sm:w-56 bg-slate-950/90 border border-slate-700 rounded-xl overflow-hidden shadow-2xl pointer-events-none" data-testid="track-hud">
        <div className="flex items-center justify-between px-3 py-1.5 bg-slate-900 border-b border-slate-800">
          <span className="text-[11px] font-black text-slate-100 tracking-wider">VOLTA {h.lap}</span>
          <span className={`text-[9px] font-black px-1.5 py-0.5 rounded ${status[1]}`} role="status">{status[0]}</span>
        </div>
        <div className="px-3 py-2 space-y-1.5">
          <div className="font-mono text-lg sm:text-2xl font-black text-white tracking-tight">{fmtLap(h.lapT)}</div>
          <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden"><div className="h-full bg-amber-400" style={{ width: `${h.progress * 100}%` }} /></div>
          <div className="hidden sm:grid grid-cols-3 gap-1 text-center font-mono text-[10px]">
            {[0, 1, 2].map((i) => {
              const val = i < 2 ? curSplits[i] : null;
              const best = h.bestSplits[i];
              const cls = val == null ? 'bg-slate-800 text-slate-500' : best != null && val <= best + 1e-6 ? 'bg-violet-600 text-white' : 'bg-amber-400 text-slate-950';
              return <div key={i} className={`rounded py-0.5 ${cls}`}>S{i + 1} {val != null ? fmtNum(val, 1) : '—'}</div>;
            })}
          </div>
          <div className="flex justify-between text-[10px] font-mono text-slate-400">
            <span>Última <b className="text-slate-200">{h.last ? fmtLap(h.last.time) : '—'}</b></span>
            <span>Melhor <b className="text-violet-300">{h.best ? fmtLap(h.best.time) : '—'}</b></span>
          </div>
          <div className="flex justify-between text-[10px] font-mono text-slate-400 pt-1 border-t border-slate-800">
            <span><b className="text-cyan-300 text-xs">{fmtNum(Math.abs(h.v))}</b> m/s</span>
            <span>saídas <b className={h.offs ? 'text-rose-400' : 'text-slate-300'}>{h.offs}</b></span>
            <span>perdas <b className={h.lost ? 'text-amber-300' : 'text-slate-300'}>{h.lost}</b></span>
          </div>
        </div>
      </div>

      <div className="absolute bottom-2 sm:bottom-3 left-1/2 -translate-x-1/2 z-10 bg-slate-950/90 border border-slate-700 rounded-xl px-2 sm:px-3 py-1.5 sm:py-2 shadow-xl pointer-events-none scale-90 sm:scale-100 origin-bottom" aria-label="Sensores ao vivo">
        <div className="flex items-end gap-1">
          {h.sensors.map((v, i) => (
            <div key={i} className="flex flex-col items-center gap-0.5">
              <div className="w-5 h-8 bg-slate-800 rounded-sm overflow-hidden flex items-end">
                <div className={`w-full ${v > 200 ? 'bg-rose-500' : 'bg-slate-500'}`} style={{ height: `${v / 10}%` }} />
              </div>
              <span className="text-[8px] font-mono text-slate-500">S{i + 1}</span>
            </div>
          ))}
          <div className="ml-2 text-[10px] font-mono text-slate-300 leading-tight">
            <div>pos <b className="text-cyan-300">{h.pos}</b></div>
            <div>erro <b className={Math.abs(h.pos - 3500) > 2500 ? 'text-rose-400' : 'text-slate-200'}>{h.pos - 3500}</b></div>
            <div>PWM <b className="text-emerald-300">{h.pwmL}</b>/<b className="text-amber-300">{h.pwmR}</b></div>
          </div>
        </div>
      </div>
    </>
  );
});

export const LapTable = memo(function LapTable({ laps, bestN }: { laps: Lap[]; bestN: number | null }) {
  return (
    <table className="w-full text-[10px] font-mono" aria-label="Tempos de volta">
      <thead className="text-slate-500">
        <tr><th className="text-left p-1">Volta</th><th className="text-right p-1">Tempo</th><th className="text-right p-1">S1</th><th className="text-right p-1">S2</th><th className="text-right p-1">S3</th><th className="text-right p-1">Nota</th></tr>
      </thead>
      <tbody>
        {laps.length === 0 && <tr><td colSpan={6} className="p-2 text-slate-600 text-center">Nenhuma volta completa ainda</td></tr>}
        {laps.slice().reverse().map((l) => {
          const best = bestN === l.n;
          const sc = lapScore(l.stats);
          return (
            <tr key={l.n} className={`border-t border-slate-800 ${!l.valid ? 'text-rose-300/80' : best ? 'text-violet-300' : 'text-slate-300'}`}>
              <td className="p-1">{l.n}{best ? ' ★' : ''}{!l.valid ? ' ✕' : ''}</td>
              <td className="p-1 text-right font-bold">{fmtLap(l.time)}</td>
              {l.sectors.map((s, i) => <td key={i} className="p-1 text-right">{s != null ? fmtNum(s, 1) : '—'}</td>)}
              <td className={`p-1 text-right font-bold ${scoreClass(sc)}`}>{sc}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
});
