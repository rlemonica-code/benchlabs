import { memo } from 'react';
import { CircleCheck, GraduationCap } from 'lucide-react';
import { fmtLap, fmtNum } from '../../lib/format';
import {
  CHEAT_SHEET, GUIDE_STEPS, coachGauges, fmtGain, lapScore, scoreClass,
  type Advice, type CoachAction, type Tone,
} from './engine/coach';
import type { GainSet, Lap, StatSummary } from './engine/physics';

export type CoachTab = 'live' | 'guide' | 'cheat';
export interface GuideState {
  on: boolean;
  step: number;
  kpOsc: number | null;
  speedLap?: number;
}

const TONE: Record<Tone, string> = {
  bad: 'bg-rose-950/50 border-rose-500/50 text-rose-100',
  warn: 'bg-amber-950/40 border-amber-500/50 text-amber-100',
  good: 'bg-emerald-950/40 border-emerald-500/50 text-emerald-100',
  idle: 'bg-slate-900/70 border-slate-700 text-slate-200',
};
const LVL = ['bg-emerald-500', 'bg-amber-400', 'bg-rose-500'];
const IDLE_GAUGES = coachGauges({ t: 0, straightT: 1, absE: 0, straightAbsE: 0, straightBias: 0, curveAbsE: 0, oscRate: 0, flipRate: 0, satPct: 0, jitter: 0, lostPct: 0, skidPct: 0, offs: 0 });
const TABS: [CoachTab, string][] = [['live', 'Ao vivo'], ['guide', 'Passo a passo'], ['cheat', 'Guia rápido']];

interface Props {
  tab: CoachTab;
  onTab: (t: CoachTab) => void;
  advice: Advice;
  onHold: (hold: boolean) => void;
  onApply: (a: CoachAction) => void;
  live: StatSummary | null;
  lastLap: Lap | null;
  guide: GuideState;
  gains: GainSet;
  running: boolean;
  onGuideStart: () => void;
  onGuideStop: () => void;
  onPrep: () => void;
  onKpStep: () => void;
  onKdStep: () => void;
  onSpeedStep: () => void;
  onCopy: () => void;
  onRun: () => void;
}

export const CoachPanel = memo(function CoachPanel(p: Props) {
  const gauges = p.live ? coachGauges(p.live) : IDLE_GAUGES;
  const gStep = p.guide.on ? GUIDE_STEPS[p.guide.step] : null;
  const { kp, kd, base, brake } = p.gains;
  const lapSc = p.lastLap ? lapScore(p.lastLap.stats) : null;

  return (
    <aside className="order-3 lg:w-[300px] xl:w-[340px] shrink-0 border-t lg:border-t-0 lg:border-l border-slate-800 bg-[#0a0f1a] flex flex-col min-h-0" aria-label="Instrutor de PID">
      <div className="px-3 pt-3 pb-2 flex items-center gap-2">
        <div className="w-8 h-8 rounded-lg bg-violet-500/20 border border-violet-500/40 flex items-center justify-center"><GraduationCap className="w-4 h-4 text-violet-300" /></div>
        <div>
          <h2 className="text-sm font-black text-slate-100 leading-tight">Instrutor de PID</h2>
          <div className="text-[10px] text-slate-500">Lê a telemetria e diz o que ajustar</div>
        </div>
      </div>
      <div className="grid grid-cols-3 border-y border-slate-800 text-[11px] font-semibold" role="tablist" aria-label="Modos do instrutor">
        {TABS.map(([k, l]) => (
          <button key={k} role="tab" aria-selected={p.tab === k} onClick={() => p.onTab(k)}
            className={`py-2 ${p.tab === k ? 'text-violet-300 border-b-2 border-violet-400 bg-slate-900/60' : 'text-slate-500 hover:text-slate-300'}`}>{l}</button>
        ))}
      </div>
      <div className="flex-1 overflow-y-auto p-3 space-y-3 min-h-0" role="tabpanel">
        {(p.tab === 'live' || p.tab === 'guide') && (
          <div
            onMouseEnter={() => p.onHold(true)}
            onMouseLeave={() => p.onHold(false)}
            onFocus={() => p.onHold(true)}
            onBlur={() => p.onHold(false)}
            className={`rounded-xl border p-3 space-y-2 ${TONE[p.advice.tone]}`}
            aria-live="polite"
          >
            <div className="text-[10px] uppercase tracking-wider opacity-70 font-bold">{p.tab === 'guide' ? 'Diagnóstico agora' : 'O que fazer agora'}</div>
            <div className="font-black text-sm leading-tight">{p.advice.title}</div>
            <p className="text-[11px] leading-relaxed opacity-90">{p.advice.detail}</p>
            {p.advice.actions.length > 0 && (
              <div className="space-y-1.5 pt-1">
                {p.advice.actions.map((a, i) => (
                  <button key={`${a.key}-${i}`} onClick={() => p.onApply(a)}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-colors ${i === 0 ? 'bg-white/15 border-white/30 hover:bg-white/25' : 'bg-black/20 border-white/10 hover:bg-white/10'}`}>
                    <span className="font-mono">{a.label}</span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-black/30">{i === 0 ? 'Aplicar' : 'ou isto'}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {p.tab === 'live' && (
          <>
            <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-slate-200">Sintomas (últimos 2,5 s)</span>
                {!p.live && <span className="text-[10px] text-slate-500">aguardando…</span>}
              </div>
              {gauges.map((gg) => (
                <div key={gg.key} title={gg.hint} className={p.live ? '' : 'opacity-40'}>
                  <div className="flex justify-between text-[10px] font-mono"><span className="text-slate-400">{gg.label}</span><span className="text-slate-200 font-bold">{p.live ? gg.value : '—'}</span></div>
                  <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden" role="meter" aria-label={gg.label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(gg.pct * 100)}>
                    <div className={`h-full ${LVL[gg.level]}`} style={{ width: `${Math.max(4, gg.pct * 100)}%` }} />
                  </div>
                </div>
              ))}
            </div>
            {p.lastLap && (
              <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-3 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-slate-200">Relatório da volta {p.lastLap.n}</span>
                  <span className={`text-lg font-black font-mono ${scoreClass(lapSc)}`}>{lapSc}<span className="text-[10px] text-slate-500">/100</span></span>
                </div>
                <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 text-[10px] font-mono text-slate-400">
                  <span>Tempo <b className="text-slate-200">{fmtLap(p.lastLap.time)}</b></span>
                  <span>Saídas <b className={p.lastLap.offs ? 'text-rose-400' : 'text-slate-200'}>{p.lastLap.offs}</b></span>
                  <span>Zig-zag <b className="text-slate-200">{fmtNum(p.lastLap.stats.oscRate, 1)}/s</b></span>
                  <span>Erro curvas <b className="text-slate-200">{Math.round(p.lastLap.stats.curveAbsE)}</b></span>
                  <span>Tremedeira <b className="text-slate-200">{Math.round(p.lastLap.stats.jitter)}</b></span>
                  <span>PWM 255 <b className="text-slate-200">{Math.round(p.lastLap.stats.satPct * 100)}%</b></span>
                </div>
                <div className="text-[10px] text-slate-500 font-mono">Kp {fmtGain('kp', p.lastLap.cfg.kp)} · Kd {fmtGain('kd', p.lastLap.cfg.kd)} · velBase {p.lastLap.cfg.base}{p.lastLap.cfg.brake ? ` · freio ${fmtGain('brake', p.lastLap.cfg.brake)}` : ''}</div>
              </div>
            )}
          </>
        )}

        {p.tab === 'guide' && (
          !p.guide.on ? (
            <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-3 space-y-2 text-[11px] text-slate-300 leading-relaxed">
              <div className="font-bold text-slate-100 text-sm">Ajuste guiado em 6 passos</div>
              <p>O mesmo método usado por equipes de seguidor de linha: primeiro achar o Kp, depois amortecer com o Kd e só então ganhar velocidade. Eu confiro cada passo pela telemetria e libero o próximo.</p>
              <ol className="list-decimal pl-4 space-y-0.5 text-slate-400">{GUIDE_STEPS.map((st) => <li key={st.id}>{st.title} — <span className="text-slate-500">{st.short}</span></li>)}</ol>
              <p className="text-slate-500">Dica: as retas longas do Oval de Treino e de Interlagos mostram bem o zig-zag.</p>
              <button onClick={p.onGuideStart} className="w-full py-2 rounded-lg bg-violet-500 hover:bg-violet-400 text-white text-xs font-black">Começar o assistente</button>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex gap-1" role="progressbar" aria-label="Progresso do assistente" aria-valuemin={0} aria-valuemax={GUIDE_STEPS.length} aria-valuenow={p.guide.step}>
                {GUIDE_STEPS.map((st, i) => <div key={st.id} className={`flex-1 h-1.5 rounded-full ${i < p.guide.step ? 'bg-emerald-500' : i === p.guide.step ? 'bg-violet-400' : 'bg-slate-800'}`} />)}
              </div>
              <ol className="space-y-2">
                {GUIDE_STEPS.map((st, i) => (
                  <li key={st.id} aria-current={i === p.guide.step ? 'step' : undefined} className={`rounded-lg border px-2.5 py-1.5 text-[11px] flex items-center gap-2 ${i < p.guide.step ? 'border-emerald-800/60 bg-emerald-950/20 text-emerald-300' : i === p.guide.step ? 'border-violet-500/60 bg-violet-950/30 text-violet-100' : 'border-slate-800 text-slate-500'}`}>
                    {i < p.guide.step ? <CircleCheck className="w-3.5 h-3.5 shrink-0" aria-label="concluído" /> : <span className="w-3.5 h-3.5 shrink-0 rounded-full border border-current text-[8px] flex items-center justify-center">{i + 1}</span>}
                    <span className="font-semibold">{st.title}</span>
                  </li>
                ))}
              </ol>
              {gStep ? (
                <div className="rounded-xl border border-violet-500/50 bg-violet-950/30 p-3 space-y-2 text-[11px] text-violet-50 leading-relaxed">
                  <div className="font-black text-sm">Passo {p.guide.step + 1}: {gStep.title}</div>
                  {gStep.id === 'prep' && <p>Zere o Kd e o Ki, use Kp 0,02 e velBase 120. Devagar assim, você enxerga o efeito de cada ganho.</p>}
                  {gStep.id === 'kp' && <p>Clique em <b>Largar</b>. Suba o Kp de 0,01 em 0,01, esperando uns 3 s entre um ajuste e outro. Pare quando o robô começar a fazer <b>zig-zag nas retas</b> — eu aviso. Kp agora: <b className="font-mono">{fmtGain('kp', kp)}</b>.</p>}
                  {gStep.id === 'kd' && <p>O zig-zag apareceu com Kp = <b className="font-mono">{fmtGain('kp', p.guide.kpOsc ?? kp)}</b>. Mantenha esse Kp e suba o Kd de 0,5 em 0,5 até o zig-zag sumir. Regra prática para o loop de 4 ms: <b>Kd ≈ 15 × Kp ≈ {fmtNum(15 * kp, 2)}</b>.</p>}
                  {gStep.id === 'lap' && <p>Agora complete <b>uma volta inteira</b> sem sair da pista. Se sair, siga o diagnóstico acima.</p>}
                  {gStep.id === 'speed' && <p>Suba a velBase de 10 em 10 até fazer uma volta limpa com <b>velBase ≥ 180</b> (agora {base}). Zig-zag → mais Kd · escapou sem derrapar → mais Kp · derrapou → menos velBase ou freio em curva.</p>}
                  {gStep.id === 'copy' && <p>Copie os ganhos e cole no <span className="font-mono">firmware_lab04.ino</span>. No robô real, faça só o ajuste fino (±10%): pista, piso e bateria mudam um pouco o comportamento.</p>}
                  {gStep.id === 'prep' && <button onClick={p.onPrep} className="w-full py-1.5 rounded-lg bg-violet-500 hover:bg-violet-400 text-white font-bold">Aplicar Kp 0,02 · Kd 0 · Ki 0 · velBase 120</button>}
                  {gStep.id === 'kp' && <button onClick={p.onKpStep} className="w-full py-1.5 rounded-lg bg-violet-500 hover:bg-violet-400 text-white font-bold">+0,01 no Kp</button>}
                  {gStep.id === 'kd' && <button onClick={p.onKdStep} className="w-full py-1.5 rounded-lg bg-violet-500 hover:bg-violet-400 text-white font-bold">+0,5 no Kd</button>}
                  {gStep.id === 'speed' && <button onClick={p.onSpeedStep} className="w-full py-1.5 rounded-lg bg-violet-500 hover:bg-violet-400 text-white font-bold">+10 na velBase</button>}
                  {gStep.id === 'copy' && <button onClick={p.onCopy} className="w-full py-1.5 rounded-lg bg-violet-500 hover:bg-violet-400 text-white font-bold">Copiar ganhos para o .ino</button>}
                  {!p.running && gStep.id !== 'prep' && gStep.id !== 'copy' && <button onClick={p.onRun} className="w-full py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold">Largar / continuar</button>}
                </div>
              ) : (
                <div className="rounded-xl border border-emerald-500/50 bg-emerald-950/40 p-3 text-[11px] text-emerald-100 leading-relaxed space-y-1" role="status">
                  <div className="font-black text-sm">🏁 Ajuste concluído!</div>
                  <p>Ganhos finais: Kp {fmtGain('kp', kp)} · Kd {fmtGain('kd', kd)} · velBase {base}{brake ? ` · freio ${fmtGain('brake', brake)}` : ''}.{p.guide.speedLap ? ` Volta limpa em ${fmtLap(p.guide.speedLap)}.` : ''}</p>
                  <p>Desafio: baixe o tempo sem sair da pista, troque de circuito ou ligue o ruído e os motores desiguais.</p>
                </div>
              )}
              <button onClick={p.onGuideStop} className="w-full py-1 rounded bg-slate-900 border border-slate-800 text-slate-500 hover:text-slate-300 text-[10px]">Encerrar assistente</button>
            </div>
          )
        )}

        {p.tab === 'cheat' && (
          <div className="space-y-3 text-[11px] text-slate-300 leading-relaxed">
            <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-3 space-y-1.5">
              <div className="font-bold text-slate-100">O que cada ganho faz</div>
              <p><b className="text-emerald-400">Kp</b> — força da correção: quanto mais longe da linha, mais forte vira. Pouco = abre nas curvas. Demais = zig-zag.</p>
              <p><b className="text-cyan-400">Kd</b> — freio da correção: reage à <i>velocidade</i> com que o erro muda e evita passar do ponto. Pouco = zig-zag. Demais = PWM tremendo com o ruído.</p>
              <p><b className="text-violet-300">Ki</b> — corrige erro que fica parado do mesmo lado (motores desiguais). Em seguidor de linha, quase sempre 0.</p>
              <p className="text-slate-400">Regra prática neste firmware (D a cada loop de 4 ms): <b className="text-slate-200">Kd ≈ 15 × Kp</b>.</p>
            </div>
            <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-3 space-y-2">
              <div className="font-bold text-slate-100">Sintoma → causa → ajuste</div>
              {CHEAT_SHEET.map(([sym, cause, fix]) => (
                <div key={sym} className="border-t border-slate-800 pt-1.5 first:border-0 first:pt-0">
                  <div className="text-slate-100 font-semibold">{sym}</div>
                  <div className="text-slate-500">{cause}</div>
                  <div className="text-violet-300 font-mono text-[10px]">{fix}</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
});
