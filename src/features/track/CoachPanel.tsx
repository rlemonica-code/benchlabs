import { memo } from 'react';
import { Check, GraduationCap, Play } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Panel } from '../../components/ui/Panel';
import { Segmented } from '../../components/ui/Segmented';
import { cx } from '../../components/ui/cx';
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

const TONE: Record<Tone, { box: string; bar: string }> = {
  bad: { box: 'bg-zebra/10 ring-zebra/50', bar: 'bg-zebra' },
  warn: { box: 'bg-sinal/10 ring-sinal/40', bar: 'bg-sinal' },
  good: { box: 'bg-go/10 ring-go/40', bar: 'bg-go' },
  idle: { box: 'bg-box ring-line-soft', bar: 'bg-dim' },
};
const LVL = ['bg-go', 'bg-sinal', 'bg-zebra'];
const IDLE_GAUGES = coachGauges({ t: 0, straightT: 1, absE: 0, straightAbsE: 0, straightBias: 0, curveAbsE: 0, oscRate: 0, flipRate: 0, satPct: 0, jitter: 0, lostPct: 0, skidPct: 0, offs: 0 });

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
  const tone = TONE[p.advice.tone];

  return (
    <aside className="order-3 lg:w-[320px] xl:w-[360px] shrink-0 border-t lg:border-t-0 lg:border-l border-line-soft bg-poco/60 flex flex-col min-h-0" aria-label="Instrutor de PID">
      <div className="px-4 pt-4 pb-1 flex items-center gap-3">
        <span className="w-9 h-9 rounded-lg bg-roxo text-asfalto grid place-items-center"><GraduationCap className="w-5 h-5" /></span>
        <div>
          <h2 className="font-display text-[20px] font-bold leading-none text-chalk">Instrutor de PID</h2>
          <p className="mt-0.5 text-[13px] text-dim">Lê a telemetria e diz o que ajustar</p>
        </div>
      </div>
      <Segmented
        label="Modos do instrutor"
        variant="tabs"
        tone="roxo"
        fill
        className="px-2 mt-2"
        value={p.tab}
        onChange={p.onTab}
        controls="coach-panel"
        options={[{ value: 'live', label: 'Ao vivo' }, { value: 'guide', label: 'Passo a passo' }, { value: 'cheat', label: 'Guia rápido' }]}
      />
      <div id="coach-panel" className="flex-1 overflow-y-auto p-4 space-y-4 min-h-0" role="tabpanel">
        {(p.tab === 'live' || p.tab === 'guide') && (
          <div
            onMouseEnter={() => p.onHold(true)}
            onMouseLeave={() => p.onHold(false)}
            onFocus={() => p.onHold(true)}
            onBlur={() => p.onHold(false)}
            className={cx('relative rounded-xl ring-1 pl-4 pr-3.5 py-3.5 overflow-hidden', tone.box)}
            aria-live="polite"
          >
            <span aria-hidden="true" className={cx('absolute left-0 inset-y-0 w-1', tone.bar)} />
            <p className="text-[12px] text-fog">{p.tab === 'guide' ? 'Diagnóstico agora' : 'O que fazer agora'}</p>
            <h3 className="mt-0.5 font-display text-[21px] font-bold leading-tight text-chalk">{p.advice.title}</h3>
            <p className="mt-1.5 text-[14px] leading-relaxed text-fog">{p.advice.detail}</p>
            {p.advice.actions.length > 0 && (
              <div className="mt-3 space-y-1.5">
                {p.advice.actions.map((a, i) => (
                  <button key={`${a.key}-${i}`} onClick={() => p.onApply(a)}
                    className={cx('w-full flex items-center justify-between gap-2 h-9 px-3 rounded-lg text-[14px] font-semibold transition-colors',
                      i === 0 ? 'bg-chalk text-asfalto hover:bg-white' : 'bg-raised text-chalk ring-1 ring-line hover:bg-line/60')}>
                    <span className="num text-[15px]">{a.label}</span>
                    <span className="text-[12px] font-semibold opacity-70">{i === 0 ? 'Aplicar' : 'ou isto'}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {p.tab === 'live' && (
          <>
            <Panel title="Sintomas nos últimos 2,5 s" variant="flat" actions={!p.live ? <span className="text-[12px] text-dim">aguardando largada</span> : null}>
              <ul className="space-y-2.5">
                {gauges.map((gg) => (
                  <li key={gg.key} title={gg.hint} className={p.live ? '' : 'opacity-40'}>
                    <div className="flex items-baseline justify-between text-[13px]">
                      <span className="text-fog">{gg.label}</span>
                      <span className="num text-[16px] font-bold text-chalk">{p.live ? gg.value : '—'}</span>
                    </div>
                    <div className="mt-1 h-1.5 rounded-full bg-raised overflow-hidden" role="meter" aria-label={gg.label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(gg.pct * 100)}>
                      <div className={cx('h-full rounded-full', LVL[gg.level])} style={{ width: `${Math.max(4, gg.pct * 100)}%` }} />
                    </div>
                  </li>
                ))}
              </ul>
            </Panel>
            {p.lastLap && (
              <Panel
                title={`Volta ${p.lastLap.n}`}
                variant="inset"
                actions={<span className={cx('num text-[28px] font-extrabold leading-none', scoreClass(lapSc))}>{lapSc}<span className="text-[13px] text-dim font-semibold">/100</span></span>}
              >
                <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-[13px] text-fog">
                  <div className="flex justify-between"><dt>Tempo</dt><dd className="num text-[15px] text-chalk">{fmtLap(p.lastLap.time)}</dd></div>
                  <div className="flex justify-between"><dt>Saídas</dt><dd className={cx('num text-[15px]', p.lastLap.offs ? 'text-zebra' : 'text-chalk')}>{p.lastLap.offs}</dd></div>
                  <div className="flex justify-between"><dt>Zig-zag</dt><dd className="num text-[15px] text-chalk">{fmtNum(p.lastLap.stats.oscRate, 1)}/s</dd></div>
                  <div className="flex justify-between"><dt>Erro nas curvas</dt><dd className="num text-[15px] text-chalk">{Math.round(p.lastLap.stats.curveAbsE)}</dd></div>
                  <div className="flex justify-between"><dt>Tremedeira</dt><dd className="num text-[15px] text-chalk">{Math.round(p.lastLap.stats.jitter)}</dd></div>
                  <div className="flex justify-between"><dt>PWM em 255</dt><dd className="num text-[15px] text-chalk">{Math.round(p.lastLap.stats.satPct * 100)}%</dd></div>
                </dl>
                <p className="mt-2 text-[12px] text-dim">Kp {fmtGain('kp', p.lastLap.cfg.kp)}, Kd {fmtGain('kd', p.lastLap.cfg.kd)}, velBase {p.lastLap.cfg.base}{p.lastLap.cfg.brake ? `, freio ${fmtGain('brake', p.lastLap.cfg.brake)}` : ''}</p>
              </Panel>
            )}
          </>
        )}

        {p.tab === 'guide' && (
          !p.guide.on ? (
            <div className="space-y-3 text-[14px] text-fog leading-relaxed">
              <h3 className="font-display text-[19px] font-bold text-chalk">Ajuste guiado em 6 passos</h3>
              <p>O método das equipes de seguidor de linha: achar o Kp, amortecer com o Kd e só então ganhar velocidade. Cada passo é conferido pela telemetria.</p>
              <ol className="space-y-1">
                {GUIDE_STEPS.map((st, i) => (
                  <li key={st.id} className="flex gap-2.5"><span className="num w-4 text-right text-[15px] font-bold text-roxo">{i + 1}</span><span><b className="text-chalk font-semibold">{st.title}</b>, {st.short.charAt(0).toLowerCase() + st.short.slice(1)}</span></li>
                ))}
              </ol>
              <p className="text-[13px] text-dim">As retas longas do Oval de Treino e de Interlagos mostram bem o zig-zag.</p>
              <Button variant="roxo" size="md" block onClick={p.onGuideStart}>Começar o assistente</Button>
            </div>
          ) : (
            <div className="space-y-3">
              <ol className="space-y-1" aria-label="Passos do assistente">
                {GUIDE_STEPS.map((st, i) => {
                  const done = i < p.guide.step, cur = i === p.guide.step;
                  return (
                    <li key={st.id} aria-current={cur ? 'step' : undefined}
                      className={cx('rounded-md px-2.5 py-1.5 text-[14px] flex items-center gap-2.5', cur ? 'bg-roxo/15 ring-1 ring-roxo/60 text-chalk' : done ? 'text-fog' : 'text-dim')}>
                      <span className={cx('w-5 h-5 shrink-0 rounded-full grid place-items-center text-[12px] font-bold', done ? 'bg-go text-asfalto' : cur ? 'bg-roxo text-asfalto' : 'ring-1 ring-line')}>
                        {done ? <Check className="w-3 h-3" strokeWidth={3} aria-label="concluído" /> : <span className="num">{i + 1}</span>}
                      </span>
                      <span className="font-semibold">{st.title}</span>
                    </li>
                  );
                })}
              </ol>
              {gStep ? (
                <div className="rounded-xl bg-box ring-1 ring-roxo/50 p-3.5 space-y-3 text-[14px] text-fog leading-relaxed">
                  <h3 className="font-display text-[19px] font-bold text-chalk leading-tight">Passo {p.guide.step + 1}: {gStep.title}</h3>
                  {gStep.id === 'prep' && <p>Zere o Kd e o Ki, use Kp 0,02 e velBase 120. Devagar assim, dá para ver o efeito de cada ganho.</p>}
                  {gStep.id === 'kp' && <p>Largue e suba o Kp de 0,01 em 0,01, esperando uns 3 s entre um ajuste e outro. Pare quando aparecer zig-zag nas retas: eu aviso. Kp agora: <b className="num text-[16px] text-chalk">{fmtGain('kp', kp)}</b>.</p>}
                  {gStep.id === 'kd' && <p>O zig-zag apareceu com Kp <b className="num text-[16px] text-chalk">{fmtGain('kp', p.guide.kpOsc ?? kp)}</b>. Mantenha esse Kp e suba o Kd de 0,5 em 0,5 até o zig-zag sumir. Regra prática para o loop de 4 ms: Kd perto de 15 × Kp, ou seja <b className="num text-[16px] text-chalk">{fmtNum(15 * kp, 2)}</b>.</p>}
                  {gStep.id === 'lap' && <p>Complete uma volta inteira sem sair da pista. Se sair, siga o diagnóstico acima.</p>}
                  {gStep.id === 'speed' && <p>Suba a velBase de 10 em 10 até fechar uma volta limpa com velBase 180 ou mais (agora <b className="num text-[16px] text-chalk">{base}</b>). Zig-zag pede mais Kd; escapar sem derrapar pede mais Kp; derrapar pede menos velBase ou freio em curva.</p>}
                  {gStep.id === 'copy' && <p>Copie os ganhos e cole no <span className="font-mono text-chalk">firmware_lab04.ino</span>. No robô real, faça só o ajuste fino (±10%): pista, piso e bateria mudam um pouco o comportamento.</p>}
                  {gStep.id === 'prep' && <Button variant="roxo" block onClick={p.onPrep}>Usar Kp 0,02, Kd 0, Ki 0 e velBase 120</Button>}
                  {gStep.id === 'kp' && <Button variant="roxo" block onClick={p.onKpStep}>+0,01 no Kp</Button>}
                  {gStep.id === 'kd' && <Button variant="roxo" block onClick={p.onKdStep}>+0,5 no Kd</Button>}
                  {gStep.id === 'speed' && <Button variant="roxo" block onClick={p.onSpeedStep}>+10 na velBase</Button>}
                  {gStep.id === 'copy' && <Button variant="roxo" block onClick={p.onCopy}>Copiar ganhos para o .ino</Button>}
                  {!p.running && gStep.id !== 'prep' && gStep.id !== 'copy' && <Button variant="go" block onClick={p.onRun} icon={<Play className="w-4 h-4" />}>Largar / continuar</Button>}
                </div>
              ) : (
                <div className="rounded-xl bg-go/10 ring-1 ring-go/40 p-3.5 text-[14px] text-fog leading-relaxed space-y-1.5" role="status">
                  <h3 className="font-display text-[20px] font-bold text-chalk">Ajuste concluído</h3>
                  <p>Ganhos finais: Kp {fmtGain('kp', kp)}, Kd {fmtGain('kd', kd)}, velBase {base}{brake ? `, freio ${fmtGain('brake', brake)}` : ''}.{p.guide.speedLap ? ` Volta limpa em ${fmtLap(p.guide.speedLap)}.` : ''}</p>
                  <p>Desafio: baixe o tempo sem sair da pista, troque de circuito ou ligue o ruído e os motores desiguais.</p>
                </div>
              )}
              <Button variant="ghost" size="xs" block onClick={p.onGuideStop}>Encerrar assistente</Button>
            </div>
          )
        )}

        {p.tab === 'cheat' && (
          <div className="space-y-5 text-[14px] text-fog leading-relaxed">
            <section>
              <h3 className="font-display text-[18px] font-bold text-chalk">O que cada ganho faz</h3>
              <dl className="mt-2 space-y-2">
                <div><dt className="font-semibold text-go">Kp</dt><dd>Força da correção: quanto mais longe da linha, mais forte vira. Pouco abre nas curvas; demais faz zig-zag.</dd></div>
                <div><dt className="font-semibold text-[#5ccfd6]">Kd</dt><dd>Freio da correção: reage à velocidade com que o erro muda e evita passar do ponto. Pouco faz zig-zag; demais faz o PWM tremer com o ruído.</dd></div>
                <div><dt className="font-semibold text-roxo">Ki</dt><dd>Corrige um erro que fica parado do mesmo lado (motores desiguais). Em seguidor de linha, quase sempre 0.</dd></div>
              </dl>
              <p className="mt-2 text-[13px] text-dim">Regra prática neste firmware (D a cada loop de 4 ms): Kd perto de 15 × Kp.</p>
            </section>
            <section>
              <h3 className="font-display text-[18px] font-bold text-chalk">Sintoma, causa e ajuste</h3>
              <ul className="mt-2 divide-y divide-line-soft">
                {CHEAT_SHEET.map(([sym, cause, fix]) => (
                  <li key={sym} className="py-2">
                    <p className="text-chalk font-semibold">{sym}</p>
                    <p className="text-[13px] text-dim">{cause}</p>
                    <p className="text-[13px] text-roxo">{fix}</p>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        )}
      </div>
    </aside>
  );
});
