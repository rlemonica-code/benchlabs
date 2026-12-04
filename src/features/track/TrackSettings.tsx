import { memo } from 'react';
import { Check, Copy } from 'lucide-react';
import { RangeField } from '../../components/RangeField';
import { Button } from '../../components/ui/Button';
import { Panel } from '../../components/ui/Panel';
import { cx } from '../../components/ui/cx';
import { fmtNum } from '../../lib/format';
import { TRACK_DEFS, getTrack, type Track, type TrackId } from './engine/tracks';
import { GAIN_PRESETS, TRACK_MOTORS, baseToSpeed, type GainPreset, type GainSet, type MotorId } from './engine/physics';
import { trackMini } from './render';

export interface RealismOpts {
  noise: boolean;
  mismatch: boolean;
  dusty: boolean;
  estop: boolean;
}

const REALISM: [keyof RealismOpts, string][] = [
  ['noise', 'Ruído nos sensores (luz ambiente)'],
  ['mismatch', 'Motor direito 7% mais fraco'],
  ['dusty', 'Piso empoeirado (metade da aderência)'],
  ['estop', 'Parar ao perder a linha (como no Lab 04)'],
];

interface Props {
  T: Track;
  trackId: TrackId;
  onTrack: (id: TrackId) => void;
  gains: GainSet;
  onGain: (key: keyof GainSet, v: number) => void;
  onPreset: (p: GainPreset) => void;
  copied: boolean;
  onCopy: () => void;
  motor: MotorId;
  onMotor: (m: MotorId) => void;
  sensorD: number;
  onSensorD: (v: number) => void;
  opts: RealismOpts;
  onOpt: (k: keyof RealismOpts, v: boolean) => void;
  onOff: 'recover' | 'stop';
  onOnOff: (v: 'recover' | 'stop') => void;
}

const fmt3 = (v: number) => v.toFixed(3);
const fmt4 = (v: number) => v.toFixed(4);
const fmt2 = (v: number) => v.toFixed(2);
const fmtBrake = (v: number) => (v ? `${Math.round(v * 100)}%` : 'desligado');
const fmtCm = (v: number) => `${Math.round(v * 100)} cm`;
const selectCls = 'mt-1 w-full h-9 bg-poco ring-1 ring-line rounded-md px-2 text-[14px] text-chalk focus:outline-none focus:ring-sinal';

export const TrackSettings = memo(function TrackSettings(p: Props) {
  const M = TRACK_MOTORS[p.motor];
  return (
    <aside className="order-2 lg:order-1 lg:w-[300px] xl:w-[320px] shrink-0 border-t lg:border-t-0 lg:border-r border-line-soft bg-poco/60 overflow-y-auto p-4 space-y-5 min-h-0" aria-label="Ajustes da pista e do robô">
      <Panel title="Circuito" variant="flat">
        <div className="grid grid-cols-2 gap-1.5" role="radiogroup" aria-label="Circuito">
          {TRACK_DEFS.map((d) => {
            const TT = getTrack(d.id);
            const sel = d.id === p.trackId;
            return (
              <button key={d.id} role="radio" aria-checked={sel} onClick={() => p.onTrack(d.id)}
                className={cx('text-left rounded-lg p-2 ring-1 transition-colors', sel ? 'bg-roxo/12 ring-roxo' : 'bg-box ring-line-soft hover:ring-line')}>
                <svg viewBox={`0 0 ${TT.W} ${TT.H}`} className="w-full h-12" aria-hidden="true">
                  <polyline points={trackMini(TT)} fill="none" stroke={sel ? 'var(--color-roxo)' : '#8794a3'} strokeWidth={Math.max(TT.W, TT.H) / 40} strokeLinejoin="round" />
                </svg>
                <div className={cx('mt-1 font-display text-[15px] font-bold leading-tight truncate', sel ? 'text-chalk' : 'text-fog')}>{d.name}</div>
                <div className="text-[12px] text-dim"><span className="num">{fmtNum(TT.L, 1)}</span> m, raio <span className="num">{Math.round(TT.minR * 100)}</span> cm</div>
              </button>
            );
          })}
        </div>
        <p className="mt-2 text-[12px] text-dim leading-snug">
          {p.T.def.name}{p.T.scale ? `, escala 1:${p.T.scale}` : ''}, sentido {p.T.def.dir}, fita de 19 mm. Traçado tirado das coordenadas do circuito real; só as curvas mais fechadas foram abertas para o raio mínimo de um seguidor de linha.
        </p>
      </Panel>

      <Panel
        title="Ganhos do PID"
        variant="flat"
        actions={<Button size="xs" variant="ghost" onClick={p.onCopy} icon={p.copied ? <Check className="w-3.5 h-3.5 text-go" /> : <Copy className="w-3.5 h-3.5" />}>{p.copied ? 'Copiado' : 'Copiar para o .ino'}</Button>}
        bodyClassName="space-y-3.5"
      >
        <div className="grid grid-cols-2 gap-1.5">
          {GAIN_PRESETS.map((pr) => (
            <Button key={pr.id} size="xs" variant="outline" title={pr.note} onClick={() => p.onPreset(pr)} className="justify-center">{pr.name}</Button>
          ))}
        </div>
        <RangeField label="Kp (proporcional)" value={p.gains.kp} min={0} max={0.3} step={0.005} onChange={(v) => p.onGain('kp', v)} color="text-go" format={fmt3} />
        <RangeField label="Ki (integral)" value={p.gains.ki} min={0} max={0.002} step={0.0001} onChange={(v) => p.onGain('ki', v)} color="text-roxo" format={fmt4} />
        <RangeField label="Kd (derivativo)" value={p.gains.kd} min={0} max={6} step={0.05} onChange={(v) => p.onGain('kd', v)} color="text-[#5ccfd6]" format={fmt2} />
        <RangeField label="velBase (PWM)" value={p.gains.base} min={0} max={255} step={5} onChange={(v) => p.onGain('base', v)} color="text-sinal" />
        <RangeField label="Freio em curva" value={p.gains.brake} min={0} max={0.9} step={0.05} onChange={(v) => p.onGain('brake', v)} color="text-zebra" format={fmtBrake} />
        <p className="text-[12px] text-dim leading-snug">
          Igual ao firmware: erro = posição − 3500 e D = erro − últimoErro a cada 4 ms. velBase {p.gains.base} dá cerca de <span className="num text-fog">{fmtNum(baseToSpeed(p.gains.base, M))}</span> m/s com este motor.
        </p>
      </Panel>

      <Panel title="Robô" variant="flat" bodyClassName="space-y-3">
        <label className="block text-[13px] text-fog">
          Motores
          <select value={p.motor} onChange={(e) => p.onMotor(e.target.value as MotorId)} className={selectCls}>
            {(Object.entries(TRACK_MOTORS) as [MotorId, typeof M][]).map(([k, m]) => <option key={k} value={k}>{m.name}, até {fmtNum(m.vmax)} m/s</option>)}
          </select>
        </label>
        <RangeField label="Braço do sensor (à frente do eixo)" value={p.sensorD} min={0.05} max={0.16} step={0.01} onChange={p.onSensorD} format={fmtCm} />
      </Panel>

      <Panel title="Realismo" variant="flat">
        <fieldset className="space-y-2 text-[14px] text-fog">
          <legend className="sr-only">Realismo</legend>
          {REALISM.map(([key, label]) => (
            <label key={key} className="flex items-center gap-2.5 cursor-pointer hover:text-chalk">
              <input type="checkbox" checked={p.opts[key]} onChange={(e) => p.onOpt(key, e.target.checked)} className="w-4 h-4 accent-roxo" />
              <span>{label}</span>
            </label>
          ))}
          <label className="block pt-1 text-[13px]">
            Quando sair da pista
            <select value={p.onOff} onChange={(e) => p.onOnOff(e.target.value as 'recover' | 'stop')} className={selectCls}>
              <option value="recover">Recolocar e continuar (volta inválida)</option>
              <option value="stop">Modo competição: encerra a tentativa</option>
            </select>
          </label>
        </fieldset>
      </Panel>
    </aside>
  );
});
