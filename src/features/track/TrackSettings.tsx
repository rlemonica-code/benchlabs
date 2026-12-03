import { memo } from 'react';
import { Check, Copy } from 'lucide-react';
import { RangeField } from '../../components/RangeField';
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
  ['mismatch', 'Motores desiguais (direito 7% mais fraco)'],
  ['dusty', 'Piso empoeirado (metade da aderência)'],
  ['estop', 'Parada de emergência ao perder a linha (Lab 04)'],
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

export const TrackSettings = memo(function TrackSettings(p: Props) {
  const M = TRACK_MOTORS[p.motor];
  return (
    <aside className="order-2 lg:order-1 lg:w-[280px] xl:w-[310px] shrink-0 border-t lg:border-t-0 lg:border-r border-slate-800 bg-[#0a0f1a] overflow-y-auto p-3 space-y-3 min-h-0" aria-label="Ajustes da pista e do robô">
      <div>
        <div className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold mb-1.5" id="track-picker">Pista (miniatura para seguidor de linha)</div>
        <div className="grid grid-cols-2 gap-1.5" role="radiogroup" aria-labelledby="track-picker">
          {TRACK_DEFS.map((d) => {
            const TT = getTrack(d.id);
            const sel = d.id === p.trackId;
            return (
              <button key={d.id} role="radio" aria-checked={sel} onClick={() => p.onTrack(d.id)}
                className={`text-left rounded-lg border p-1.5 transition-colors ${sel ? 'border-amber-400 bg-amber-400/10' : 'border-slate-800 bg-slate-900/60 hover:border-slate-600'}`}>
                <svg viewBox={`0 0 ${TT.W} ${TT.H}`} className="w-full h-12" aria-hidden="true">
                  <polyline points={trackMini(TT)} fill="none" stroke={sel ? '#fbbf24' : '#94a3b8'} strokeWidth={Math.max(TT.W, TT.H) / 45} strokeLinejoin="round" />
                </svg>
                <div className={`text-[11px] font-bold truncate ${sel ? 'text-amber-300' : 'text-slate-200'}`}>{d.name}</div>
                <div className="text-[9px] font-mono text-slate-500">{fmtNum(TT.L, 1)} m · raio mín {Math.round(TT.minR * 100)} cm</div>
              </button>
            );
          })}
        </div>
        <p className="mt-1.5 text-[10px] text-slate-500 leading-snug">
          {p.T.def.name}{p.T.scale ? ` · escala ≈ 1:${p.T.scale}` : ''} · sentido {p.T.def.dir} · fita de 19 mm. Traçados inspirados nos circuitos reais e adaptados ao raio mínimo de um seguidor de linha.
        </p>
      </div>

      <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-3 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-200">Ganhos do firmware (PID)</span>
          <button onClick={p.onCopy} className="text-[10px] px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-slate-300 hover:text-white flex items-center gap-1">
            {p.copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />} {p.copied ? 'Copiado' : 'Copiar p/ .ino'}
          </button>
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {GAIN_PRESETS.map((pr) => (
            <button key={pr.id} title={pr.note} onClick={() => p.onPreset(pr)}
              className="text-[10px] px-1.5 py-1 rounded-md border border-slate-700 bg-slate-950 text-slate-300 hover:border-emerald-500/60 hover:text-emerald-300 font-semibold">{pr.name}</button>
          ))}
        </div>
        <RangeField label="Kp (proporcional)" value={p.gains.kp} min={0} max={0.3} step={0.005} onChange={(v) => p.onGain('kp', v)} color="text-emerald-400" format={fmt3} />
        <RangeField label="Ki (integral)" value={p.gains.ki} min={0} max={0.002} step={0.0001} onChange={(v) => p.onGain('ki', v)} color="text-violet-300" format={fmt4} />
        <RangeField label="Kd (derivativo)" value={p.gains.kd} min={0} max={6} step={0.05} onChange={(v) => p.onGain('kd', v)} color="text-cyan-400" format={fmt2} />
        <RangeField label="velBase (PWM)" value={p.gains.base} min={0} max={255} step={5} onChange={(v) => p.onGain('base', v)} color="text-amber-400" />
        <RangeField label="Freio em curva (extra)" value={p.gains.brake} min={0} max={0.9} step={0.05} onChange={(v) => p.onGain('brake', v)} color="text-rose-300" format={fmtBrake} />
        <p className="text-[10px] text-slate-500 leading-snug">
          Igual ao firmware: erro = posição − 3500 · D = erro − últimoErro a cada loop de 4 ms · velBase {p.gains.base} ≈ {fmtNum(baseToSpeed(p.gains.base, M))} m/s com este motor.
        </p>
      </div>

      <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-3 space-y-2">
        <span className="text-xs font-semibold text-slate-200">Robô</span>
        <label className="block text-[11px] text-slate-400">
          Motores
          <select value={p.motor} onChange={(e) => p.onMotor(e.target.value as MotorId)} className="mt-1 w-full bg-slate-950 border border-slate-700 rounded-md px-2 py-1 text-[11px] text-slate-200">
            {(Object.entries(TRACK_MOTORS) as [MotorId, typeof M][]).map(([k, m]) => <option key={k} value={k}>{m.name} · até {fmtNum(m.vmax)} m/s</option>)}
          </select>
        </label>
        <RangeField label="Braço do sensor (à frente do eixo)" value={p.sensorD} min={0.05} max={0.16} step={0.01} onChange={p.onSensorD} color="text-cyan-300" format={fmtCm} />
      </div>

      <fieldset className="bg-slate-900/70 border border-slate-800 rounded-xl p-3 space-y-1.5 text-[11px] text-slate-300">
        <legend className="sr-only">Realismo</legend>
        <span className="text-xs font-semibold text-slate-200" aria-hidden="true">Realismo</span>
        {REALISM.map(([key, label]) => (
          <label key={key} className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={p.opts[key]} onChange={(e) => p.onOpt(key, e.target.checked)} className="accent-emerald-500" />
            <span>{label}</span>
          </label>
        ))}
        <label className="block pt-1 text-slate-400">
          Quando sair da pista
          <select value={p.onOff} onChange={(e) => p.onOnOff(e.target.value as 'recover' | 'stop')} className="mt-1 w-full bg-slate-950 border border-slate-700 rounded-md px-2 py-1 text-[11px] text-slate-200">
            <option value="recover">Recolocar na pista e continuar (volta inválida)</option>
            <option value="stop">Modo competição: encerra a tentativa</option>
          </select>
        </label>
      </fieldset>
    </aside>
  );
});
