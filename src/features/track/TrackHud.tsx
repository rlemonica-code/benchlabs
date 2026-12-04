import { memo } from 'react';
import { cx } from '../../components/ui/cx';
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
  const status: [string, string] = h.status === 'off' ? ['Fora da pista', 'bg-zebra text-white']
    : !h.onLine ? ['Perdeu a linha', 'bg-sinal text-asfalto']
      : h.skidding ? ['Derrapando', 'bg-cobre text-asfalto']
        : running ? ['Na linha', 'bg-go text-asfalto'] : ['No grid', 'bg-raised text-fog'];
  const curSplits = [h.splits[0] ?? null, h.splits[1] != null && h.splits[0] != null ? h.splits[1] - h.splits[0] : null];
  return (
    <>
      <div data-overlay className="absolute top-2 left-2 sm:top-3 sm:left-3 z-10 w-44 sm:w-60 rounded-lg overflow-hidden bg-poco/92 backdrop-blur ring-1 ring-line shadow-[0_10px_28px_rgb(0_0_0/0.45)] pointer-events-none" data-testid="track-hud">
        <div className="flex items-stretch">
          <div className="bg-roxo text-asfalto px-2.5 grid place-items-center">
            <span className="num text-[11px] font-bold leading-none">VOLTA</span>
            <span className="num text-[26px] font-extrabold leading-none -mt-0.5">{h.lap}</span>
          </div>
          <div className="flex-1 px-3 py-1.5 min-w-0">
            <div className="num text-[30px] sm:text-[34px] font-bold leading-none text-chalk">{fmtLap(h.lapT)}</div>
            <span className={cx('mt-1 inline-block rounded px-1.5 text-[11px] font-bold leading-[18px]', status[1])} role="status">{status[0]}</span>
          </div>
        </div>
        <div className="h-1 bg-raised"><div className="h-full bg-roxo" style={{ width: `${h.progress * 100}%` }} /></div>
        <div className="px-3 py-2 space-y-1.5">
          <div className="hidden sm:grid grid-cols-3 gap-1">
            {[0, 1, 2].map((i) => {
              const val = i < 2 ? curSplits[i] : null;
              const best = h.bestSplits[i];
              const cls = val == null ? 'bg-raised text-dim' : best != null && val <= best + 1e-6 ? 'bg-roxo text-asfalto' : 'bg-sinal text-asfalto';
              return (
                <div key={i} className={cx('rounded-sm px-1.5 py-0.5 flex items-baseline justify-between', cls)}>
                  <span className="text-[10px] font-bold">S{i + 1}</span>
                  <span className="num text-[14px] font-bold">{val != null ? fmtNum(val, 1) : '—'}</span>
                </div>
              );
            })}
          </div>
          <dl className="grid grid-cols-2 gap-x-2 text-[12px] text-fog">
            <dt>Última</dt><dd className="num text-right text-[15px] text-chalk">{h.last ? fmtLap(h.last.time) : '—'}</dd>
            <dt>Melhor</dt><dd className="num text-right text-[15px] text-roxo font-bold">{h.best ? fmtLap(h.best.time) : '—'}</dd>
          </dl>
          <div className="flex items-baseline justify-between pt-1.5 border-t border-line-soft text-[12px] text-fog">
            <span><b className="num text-[18px] text-chalk">{fmtNum(Math.abs(h.v))}</b> m/s</span>
            <span>saídas <b className={cx('num text-[15px]', h.offs ? 'text-zebra' : 'text-chalk')}>{h.offs}</b></span>
            <span>perdas <b className={cx('num text-[15px]', h.lost ? 'text-sinal' : 'text-chalk')}>{h.lost}</b></span>
          </div>
        </div>
      </div>

      <div data-overlay className="absolute bottom-2 sm:bottom-3 left-1/2 -translate-x-1/2 z-10 rounded-lg bg-poco/92 backdrop-blur ring-1 ring-line px-3 py-2 shadow-[0_10px_28px_rgb(0_0_0/0.45)] pointer-events-none scale-90 sm:scale-100 origin-bottom" aria-label="Sensores ao vivo">
        <div className="flex items-end gap-1">
          {h.sensors.map((v, i) => (
            <div key={i} className="flex flex-col items-center gap-0.5">
              <div className="w-5 h-8 bg-raised rounded-sm overflow-hidden flex items-end">
                <div className={v > 200 ? 'w-full bg-zebra' : 'w-full bg-dim'} style={{ height: `${v / 10}%` }} />
              </div>
              <span className="text-[10px] text-dim">S{i + 1}</span>
            </div>
          ))}
          <dl className="ml-2.5 grid grid-cols-[auto_auto] gap-x-2 text-[12px] leading-tight text-fog">
            <dt>pos</dt><dd className="num text-[15px] text-chalk text-right">{h.pos}</dd>
            <dt>erro</dt><dd className={cx('num text-[15px] text-right', Math.abs(h.pos - 3500) > 2500 ? 'text-zebra' : 'text-chalk')}>{h.pos - 3500}</dd>
            <dt>PWM</dt><dd className="num text-[15px] text-right"><span className="text-go">{h.pwmL}</span>/<span className="text-sinal">{h.pwmR}</span></dd>
          </dl>
        </div>
      </div>
    </>
  );
});

export const LapTable = memo(function LapTable({ laps, bestN }: { laps: Lap[]; bestN: number | null }) {
  return (
    <table className="w-full text-[13px]" aria-label="Tempos de volta">
      <thead className="text-[12px] text-dim">
        <tr className="border-b border-line-soft">
          <th className="text-left font-semibold py-1 pr-1">Volta</th><th className="text-right font-semibold py-1 px-1">Tempo</th>
          <th className="text-right font-semibold py-1 px-1">S1</th><th className="text-right font-semibold py-1 px-1">S2</th><th className="text-right font-semibold py-1 px-1">S3</th>
          <th className="text-right font-semibold py-1 pl-1">Nota</th>
        </tr>
      </thead>
      <tbody>
        {laps.length === 0 && <tr><td colSpan={6} className="py-3 text-dim text-center">As voltas completas aparecem aqui.</td></tr>}
        {laps.slice().reverse().map((l) => {
          const best = bestN === l.n;
          const sc = lapScore(l.stats);
          return (
            <tr key={l.n} className={cx('border-b border-line-soft/60', !l.valid ? 'text-zebra/90' : best ? 'text-roxo' : 'text-chalk')}>
              <td className="py-1 pr-1 num text-[15px]">{l.n}{best ? ' ★' : ''}{!l.valid ? ' ✕' : ''}</td>
              <td className="py-1 px-1 text-right num text-[15px] font-bold">{fmtLap(l.time)}</td>
              {l.sectors.map((s, i) => <td key={i} className="py-1 px-1 text-right num text-[14px] text-fog">{s != null ? fmtNum(s, 1) : '—'}</td>)}
              <td className={cx('py-1 pl-1 text-right num text-[15px] font-bold', scoreClass(sc))}>{sc}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
});
