import { memo, useState } from 'react';
import { Cable, Check, Flag, RotateCcw, ShieldAlert, Terminal } from 'lucide-react';
import { LABS, type Lab } from '../../data/labs';
import { RangeField } from '../../components/RangeField';
import { SerialMonitor } from '../../components/SerialMonitor';
import { Button } from '../../components/ui/Button';
import { Panel, Progress, Stat } from '../../components/ui/Panel';
import { Segmented } from '../../components/ui/Segmented';
import { cx } from '../../components/ui/cx';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { usePersistentState } from '../../hooks/usePersistentState';
import { fmtNum } from '../../lib/format';
import { checklistDone, useGains, useLab, useProgress } from '../../state/labState';
import type { ViewId } from '../../hooks/useHashRoute';
import { CodeReader } from './CodeReader';

const INVENTORY = [
  { key: 'nano', label: 'Arduino Nano (ATmega328P)' },
  { key: 'l298n', label: 'Ponte H L298N' },
  { key: 'qre8d', label: 'Barra de sensores QRE-8D (RoboCore)' },
  { key: 'motors', label: '2 motores DC com redução' },
  { key: 'battery', label: 'Bateria 7,4 V (2S) ou fonte até 9 V' },
  { key: 'jumpers', label: 'Jumpers macho-macho e macho-fêmea' },
] as const;
type InvKey = (typeof INVENTORY)[number]['key'];
const isInventory = (v: unknown): v is Record<InvKey, boolean> => !!v && typeof v === 'object' && INVENTORY.every((i) => typeof (v as Record<string, unknown>)[i.key] === 'boolean');

const LEVEL: Record<string, number> = { Iniciante: 1, Intermediário: 2, Avançado: 3, Especialista: 4 };
export const labName = (lab: Lab) => lab.title.split(':').slice(1).join(':').trim();

/** Nível do Lab em 4 marcas (como os compostos de pneu: quanto mais cheio, mais exigente). */
function LevelPips({ level, label }: { level: number; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5" title={`Nível: ${label}`}>
      <span className="inline-flex gap-0.5" aria-hidden="true">
        {[1, 2, 3, 4].map((i) => <span key={i} className={cx('w-1.5 h-3 rounded-[1px] -skew-x-12', i <= level ? 'bg-sinal' : 'bg-line')} />)}
      </span>
      <span>{label}</span>
    </span>
  );
}

export default function LessonsView({ onNavigate }: { onNavigate: (v: ViewId) => void }) {
  const { activeLab, setActiveLab } = useLab();
  const lab = LABS[activeLab];
  const wide = useMediaQuery('(min-width: 1280px)');
  return (
    <div className="flex-1 grid grid-cols-1 lg:grid-cols-[300px_minmax(0,1fr)] xl:grid-cols-[300px_minmax(0,1fr)_400px] lg:grid-rows-1 lg:overflow-hidden lg:min-h-0">
      <LessonSidebar activeLab={activeLab} onSelect={setActiveLab} />
      <main id="conteudo" tabIndex={-1} className="lg:overflow-y-auto lg:min-h-0 focus:outline-none">
        <div className="max-w-[860px] mx-auto px-5 py-6 lg:px-8 lg:py-8 space-y-6">
          <LessonHeader lab={lab} />
          <LessonChecklist lab={lab} />
          <WiringTable lab={lab} onBuild={() => onNavigate('bancada')} />
          <CodeReader lab={lab} />
        </div>
        {!wide && (
          <div className="px-5 pb-8 lg:px-8 max-w-[860px] mx-auto">
            <LessonDock activeLab={activeLab} onNavigate={onNavigate} />
          </div>
        )}
      </main>
      {wide && (
        <aside className="bg-poco/60 border-l border-line-soft p-4 overflow-y-auto min-h-0" aria-label="Simuladores e Monitor Serial">
          <LessonDock activeLab={activeLab} onNavigate={onNavigate} />
        </aside>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
const LessonSidebar = memo(function LessonSidebar({ activeLab, onSelect }: { activeLab: number; onSelect: (id: number) => void }) {
  const { checklist } = useProgress();
  const [inventory, setInventory] = usePersistentState<Record<InvKey, boolean>>(
    'inventory',
    () => Object.fromEntries(INVENTORY.map((i) => [i.key, true])) as Record<InvKey, boolean>,
    isInventory,
  );
  return (
    <aside className="bg-poco/60 border-r border-line-soft px-3 py-5 flex flex-col gap-6 lg:overflow-y-auto lg:min-h-0" aria-label="Lições">
      <nav aria-labelledby="lessons-title">
        <h2 id="lessons-title" className="px-2 font-display text-lg font-bold text-chalk">Lições</h2>
        <ol className="mt-2 space-y-1">
          {LABS.map((l) => {
            const on = l.id === activeLab;
            const done = checklistDone(checklist, l.id);
            const total = l.checklist.length;
            return (
              <li key={l.id}>
                <button
                  onClick={() => onSelect(l.id)}
                  aria-current={on ? 'step' : undefined}
                  className={cx(
                    'group w-full text-left rounded-lg pl-2 pr-3 py-2.5 flex gap-3 items-start transition-colors relative',
                    on ? 'bg-raised ring-1 ring-line' : 'hover:bg-box',
                  )}
                >
                  <span className={cx('num w-9 shrink-0 text-[28px] font-extrabold leading-none text-right -skew-x-6', on ? 'text-sinal' : 'text-dim group-hover:text-fog')}>
                    {String(l.id).padStart(2, '0')}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={cx('block text-[14px] font-semibold leading-snug', on ? 'text-chalk' : 'text-fog group-hover:text-chalk')}>{labName(l)}</span>
                    <span className="mt-1.5 flex items-center gap-2">
                      <Progress value={done} max={total} label={`Checklist do Lab ${l.id}`} className="flex-1" tone={done === total ? 'bg-go' : 'bg-fog/60'} />
                      <span className="num text-[12px] text-dim">{done}/{total}</span>
                      {done === total && <Check className="w-3.5 h-3.5 text-go" aria-label="concluído" />}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      <Panel title="Peças na bancada" variant="flat" className="px-2">
        <ul className="space-y-1.5">
          {INVENTORY.map((item) => (
            <li key={item.key}>
              <label className="flex items-center gap-2.5 cursor-pointer text-[14px] text-fog hover:text-chalk">
                <input type="checkbox" checked={inventory[item.key]} onChange={(e) => setInventory((inv) => ({ ...inv, [item.key]: e.target.checked }))} className="w-4 h-4 accent-go" />
                <span className={inventory[item.key] ? '' : 'line-through text-dim'}>{item.label}</span>
              </label>
            </li>
          ))}
        </ul>
      </Panel>

      <div className="mx-2 rounded-lg bg-sinal/10 text-[13px] leading-relaxed text-chalk overflow-hidden ring-1 ring-sinal/30" role="note">
        <div aria-hidden="true" className="h-1.5 bg-[repeating-linear-gradient(-45deg,var(--color-sinal)_0_8px,var(--color-poco)_8px_16px)]" />
        <div className="p-3 flex gap-2.5">
          <ShieldAlert className="w-5 h-5 text-sinal shrink-0" />
          <p>Nunca ligue motor nos pinos 5V ou 3V3 do Nano. Os motores vão nas saídas OUT da Ponte H L298N.</p>
        </div>
      </div>
    </aside>
  );
});

// ---------------------------------------------------------------------------
function LessonHeader({ lab }: { lab: Lab }) {
  return (
    <header>
      <div className="flex items-end gap-4">
        <span className="num text-[72px] sm:text-[88px] font-extrabold leading-[0.8] text-sinal -skew-x-6" aria-hidden="true">{String(lab.id).padStart(2, '0')}</span>
        <div className="pb-1 min-w-0">
          <p className="text-[13px] text-fog flex flex-wrap gap-x-4 gap-y-1">
            <LevelPips level={LEVEL[lab.difficulty] ?? 1} label={lab.difficulty} />
            <span>cerca de {lab.duration}</span>
          </p>
          <h2 className="mt-1 font-display text-[28px] sm:text-[34px] font-bold leading-[1.05] text-chalk">
            <span className="sr-only">Lab {lab.id}: </span>{labName(lab)}
          </h2>
        </div>
      </div>
      <p className="mt-4 text-[16px] leading-relaxed text-fog max-w-[68ch]">{lab.goal}</p>
    </header>
  );
}

const LessonChecklist = memo(function LessonChecklist({ lab }: { lab: Lab }) {
  const { checklist, toggleChecklist } = useProgress();
  const done = checklistDone(checklist, lab.id);
  return (
    <Panel
      title="Procedimento"
      actions={<span className="num text-[15px] font-bold text-fog">{done}<span className="text-dim">/{lab.checklist.length}</span></span>}
    >
      <ul className="divide-y divide-line-soft">
        {lab.checklist.map((item, idx) => {
          const on = !!checklist[`${lab.id}-${idx}`];
          return (
            <li key={idx}>
              <button
                role="checkbox"
                aria-checked={on}
                onClick={() => toggleChecklist(lab.id, idx)}
                className="w-full text-left py-2.5 flex items-start gap-3 group"
              >
                <span className={cx('mt-0.5 w-5 h-5 shrink-0 rounded-md grid place-items-center ring-1 transition-colors', on ? 'bg-go ring-go text-asfalto' : 'ring-line group-hover:ring-fog')}>
                  {on && <Check className="w-3.5 h-3.5" strokeWidth={3} />}
                </span>
                <span className={cx('text-[15px] leading-snug', on ? 'text-dim line-through' : 'text-chalk')}>{item}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-[12px] text-dim">Fica salvo neste navegador.</p>
    </Panel>
  );
});

function WiringTable({ lab, onBuild }: { lab: Lab; onBuild: () => void }) {
  const [hovered, setHovered] = useState<number | null>(null);
  return (
    <Panel title="Ligações do Lab" actions={<Button size="xs" variant="cobre" icon={<Cable className="w-3.5 h-3.5" />} onClick={onBuild}>Montar na bancada</Button>}>
      <div className="overflow-x-auto -mx-4">
        <table className="w-full text-[14px] text-left">
          <thead className="text-[12px] text-dim">
            <tr className="border-b border-line-soft">
              <th scope="col" className="font-semibold px-4 py-2">Componente</th>
              <th scope="col" className="font-semibold px-4 py-2">Pino do módulo</th>
              <th scope="col" className="font-semibold px-4 py-2">Pino do Nano</th>
              <th scope="col" className="font-semibold px-4 py-2">Observação</th>
            </tr>
          </thead>
          <tbody>
            {lab.wiring.map((w, idx) => {
              const hot = hovered != null && lab.wiring[hovered].arduinoPin === w.arduinoPin;
              return (
                <tr key={idx} onMouseEnter={() => setHovered(idx)} onMouseLeave={() => setHovered(null)}
                  className={cx('border-b border-line-soft/60 last:border-0 transition-colors', hot ? 'bg-cobre/10' : 'hover:bg-raised/50')}>
                  <td className="px-4 py-2.5 font-semibold text-chalk">{w.component}</td>
                  <td className="px-4 py-2.5 font-mono text-[13px] text-[#5ccfd6]">{w.pinComp}</td>
                  <td className="px-4 py-2.5 font-mono text-[13px] font-bold text-cobre">{w.arduinoPin}</td>
                  <td className="px-4 py-2.5 text-fog">{w.note}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

// ---------------------------------------------------------------------------
const fmt3 = (v: number) => v.toFixed(3);
const fmt4 = (v: number) => v.toFixed(4);
const fmt2 = (v: number) => v.toFixed(2);

function LessonDock({ activeLab, onNavigate }: { activeLab: number; onNavigate: (v: ViewId) => void }) {
  const [tab, setTab] = useState<'wiring' | 'track'>('wiring');
  const { bench, track } = useProgress();
  const { gains, setGains, resetGains } = useGains();
  return (
    <div className="space-y-4">
      <Segmented
        label="Simulador"
        variant="tabs"
        tone={tab === 'wiring' ? 'cobre' : 'roxo'}
        fill
        value={tab}
        onChange={setTab}
        controls="dock-panel"
        options={[
          { value: 'wiring', label: 'Bancada', icon: <Cable className="w-4 h-4" /> },
          { value: 'track', label: 'Pista e PID', icon: <Flag className="w-4 h-4" /> },
        ]}
      />

      <div id="dock-panel" role="tabpanel" className="space-y-3">
        {tab === 'wiring' ? (
          <>
            <p className="text-[14px] leading-relaxed text-fog">
              Monte os fios como no Tinkercad, ligue a bateria e inicie a simulação: o firmware do Lab {String(activeLab).padStart(2, '0')} roda no Nano virtual e o diagnóstico aponta curto, sobretensão e falta de GND comum.
            </p>
            {bench.total === 0 ? (
              <p className="text-[13px] text-dim rounded-lg bg-poco p-3 ring-1 ring-line-soft">Abra a bancada uma vez para acompanhar aqui as ligações deste Lab.</p>
            ) : (
              <>
                <div className="grid grid-cols-3 gap-2">
                  <Stat value={<>{bench.done}<span className="text-dim text-lg">/{bench.total}</span></>} label="ligações" tone="text-chalk" />
                  <Stat value={bench.errors} label="erros" tone={bench.errors ? 'text-zebra' : 'text-dim'} />
                  <Stat value={bench.approved ? 'OK' : '—'} label={bench.approved ? 'aprovada' : 'em montagem'} tone={bench.approved ? 'text-go' : 'text-sinal'} />
                </div>
                <ul className="max-h-60 overflow-y-auto rounded-lg bg-poco ring-1 ring-line-soft divide-y divide-line-soft/60">
                  {bench.items.map((it) => (
                    <li key={it.label} className={cx('text-[13px] px-3 py-1.5 flex items-center justify-between gap-2', it.done ? 'text-chalk' : 'text-dim')}>
                      <span className="truncate">{it.label}</span>
                      {it.done ? <Check className="w-4 h-4 text-go shrink-0" aria-label="feito" /> : <span className="text-[12px] shrink-0">pendente</span>}
                    </li>
                  ))}
                </ul>
              </>
            )}
            <Button variant="cobre" size="md" block icon={<Cable className="w-4 h-4" />} onClick={() => onNavigate('bancada')}>Abrir a bancada</Button>
          </>
        ) : (
          <>
            <p className="text-[14px] leading-relaxed text-fog">
              O robô lê a fita com os 8 sensores, roda o mesmo PID do firmware e pode derrapar e sair da pista. O instrutor diz quando mexer no Kp, no Kd e na velBase.
            </p>
            <div className="grid grid-cols-3 gap-2">
              <Stat value={track.best ? fmtNum(track.best) : '—'} label={`melhor volta (s), ${track.track}`} tone="text-roxo" />
              <Stat value={track.laps} label="voltas" />
              <Stat value={track.offs} label="saídas" tone={track.offs ? 'text-zebra' : 'text-dim'} />
            </div>
            <Panel
              variant="inset"
              title={<span className="text-[15px]">Ganhos do PID</span>}
              actions={<Button size="xs" variant="ghost" icon={<RotateCcw className="w-3 h-3" />} onClick={resetGains}>Padrão do Lab 04</Button>}
              bodyClassName="space-y-3"
            >
              <RangeField label="Kp (proporcional)" value={gains.kp} min={0} max={0.3} step={0.005} onChange={(kp) => setGains({ kp })} color="text-go" format={fmt3} />
              <RangeField label="Ki (integral)" value={gains.ki} min={0} max={0.002} step={0.0001} onChange={(ki) => setGains({ ki })} color="text-roxo" format={fmt4} />
              <RangeField label="Kd (derivativo)" value={gains.kd} min={0} max={6} step={0.05} onChange={(kd) => setGains({ kd })} color="text-[#5ccfd6]" format={fmt2} />
              <RangeField label="velBase (PWM)" value={gains.base} min={0} max={255} step={5} onChange={(base) => setGains({ base })} color="text-sinal" />
            </Panel>
            <Button variant="roxo" size="md" block icon={<Flag className="w-4 h-4" />} onClick={() => onNavigate('pista')}>Abrir a pista</Button>
          </>
        )}
      </div>

      <Panel title="Monitor Serial" icon={<Terminal className="w-4 h-4 text-go" />} actions={<span className="num text-[13px] text-dim">115200 baud</span>}>
        <SerialMonitor />
      </Panel>
    </div>
  );
}
