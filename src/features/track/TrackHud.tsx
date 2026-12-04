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

/**
 * Placar de cronometragem + sensores ao vivo, numa faixa ACIMA do mapa
 * (nada fica por cima do traçado).
 */
export const TrackHud = memo(function TrackHud({ h, running, banner, trackName }: {
  h: HudState; running: boolean; banner: { text: string; type: 'off' | 'best' | 'lap' } | null; trackName: string;
}) {
  const status: [string, string] = h.status === 'off' ? ['Fora da pista', 'bg-zebra text-white']
    : !h.onLine ? ['Perdeu a linha', 'bg-sinal text-asfalto']
      : h.skidding ? ['Derrapando', 'bg-cobre text-asfalto']
        : running ? ['Na linha', 'bg-go text-asfalto'] : ['No grid', 'bg-raised text-fog'];
  const curSplits = [h.splits[0] ?? null, h.splits[1] != null && h.splits[0] != null ? h.splits[1] - h.splits[0] : null];
  const idle = !running && h.t === 0;
  return (
    <div className="shrink-0 border-b border-line-soft bg-box" data-testid="track-hud">
      <div className="flex flex-wrap items-stretch gap-x-4 gap-y-2 px-3 py-2">
        {/* volta + tempo */}
        <div className="flex items-stretch rounded-md overflow-hidden ring-1 ring-line">
          <div className="bg-roxo text-asfalto px-2 grid place-items-center">
            <span className="num text-[10px] font-bold leading-none">VOLTA</span>
            <span className="num text-[20px] font-extrabold leading-none">{h.lap}</span>
          </div>
          <div className="px-2.5 py-1 bg-poco min-w-[7.5rem]">
            <div className="num text-[24px] font-bold leading-none text-chalk">{fmtLap(h.lapT)}</div>
            <div className="mt-1 h-1 rounded bg-raised"><div className="h-full rounded bg-roxo" style={{ width: `${h.progress * 100}%` }} /></div>
          </div>
        </div>
        {/* setores */}
        <div className="hidden sm:flex items-center gap-1">
          {[0, 1, 2].map((i) => {
            const val = i < 2 ? curSplits[i] : null;
            const best = h.bestSplits[i];
            const cls = val == null ? 'bg-raised text-dim' : best != null && val <= best + 1e-6 ? 'bg-roxo text-asfalto' : 'bg-sinal text-asfalto';
            return (
              <div key={i} className={cx('rounded-sm px-1.5 py-1 w-14 flex flex-col leading-none', cls)}>
                <span className="text-[10px] font-bold">S{i + 1}</span>
                <span className="num text-[14px] font-bold mt-0.5">{val != null ? fmtNum(val, 1) : '—'}</span>
              </div>
            );
          })}
        </div>
        {/* última / melhor */}
        <dl className="grid grid-cols-[auto_auto] gap-x-2 items-center text-[12px] text-fog leading-tight">
          <dt>Última</dt><dd className="num text-[15px] text-chalk">{h.last ? fmtLap(h.last.time) : '—'}</dd>
          <dt>Melhor</dt><dd className="num text-[15px] text-roxo font-bold">{h.best ? fmtLap(h.best.time) : '—'}</dd>
        </dl>
        {/* velocidade e incidentes */}
        <dl className="grid grid-cols-3 gap-x-3 items-center text-[11px] text-fog leading-tight">
          <dt>m/s</dt><dt>saídas</dt><dt>perdas</dt>
          <dd className="num text-[17px] text-chalk">{fmtNum(Math.abs(h.v))}</dd>
          <dd className={cx('num text-[17px]', h.offs ? 'text-zebra' : 'text-chalk')}>{h.offs}</dd>
          <dd className={cx('num text-[17px]', h.lost ? 'text-sinal' : 'text-chalk')}>{h.lost}</dd>
        </dl>
        {/* sensores ao vivo */}
        <div className="flex items-center gap-2 lg:ml-auto" aria-label="Sensores ao vivo">
          <div className="flex items-end gap-0.5">
            {h.sensors.map((v, i) => (
              <div key={i} className="w-3 h-7 bg-raised rounded-sm overflow-hidden flex items-end" title={`S${i + 1}: ${v}`}>
                <div className={v > 200 ? 'w-full bg-zebra' : 'w-full bg-dim'} style={{ height: `${v / 10}%` }} />
              </div>
            ))}
          </div>
          <dl className="grid grid-cols-[auto_auto] gap-x-1.5 text-[11px] leading-tight text-fog">
            <dt>erro</dt><dd className={cx('num text-[13px] text-right', Math.abs(h.pos - 3500) > 2500 ? 'text-zebra' : 'text-chalk')}>{h.pos - 3500}</dd>
            <dt>PWM</dt><dd className="num text-[13px] text-right"><span className="text-go">{h.pwmL}</span>/<span className="text-sinal">{h.pwmR}</span></dd>
          </dl>
        </div>
      </div>
      {/* linha de status: aviso do momento, sem cobrir a pista */}
      <div className="flex items-center gap-2 px-3 pb-2 min-h-[26px]" role="status" aria-live="polite">
        {banner ? (
          <span className={cx('rounded px-2 py-0.5 text-[13px] font-bold', banner.type === 'off' ? 'bg-zebra text-white' : banner.type === 'best' ? 'bg-roxo text-asfalto' : 'bg-chalk text-asfalto')}>{banner.text}</span>
        ) : (
          <span className={cx('rounded px-2 py-0.5 text-[12px] font-bold', status[1])}>{status[0]}</span>
        )}
        {idle && <span className="text-[13px] text-fog truncate"><b className="text-chalk">{trackName}</b>: ajuste os ganhos e clique em Largar (ou aperte espaço).</span>}
      </div>
    </div>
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
