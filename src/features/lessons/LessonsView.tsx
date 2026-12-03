import { memo, useState } from 'react';
import {
  BookOpen, Cable, Check, ChevronRight, CircleCheck, Circle, Flag, Gauge, ListChecks, PlugZap, RotateCcw, ShieldAlert, Terminal, Wrench, Zap,
} from 'lucide-react';
import { LABS, type Lab } from '../../data/labs';
import { RangeField } from '../../components/RangeField';
import { SerialMonitor } from '../../components/SerialMonitor';
import { usePersistentState } from '../../hooks/usePersistentState';
import { fmtNum } from '../../lib/format';
import { checklistDone, useGains, useLab, useProgress } from '../../state/labState';
import type { ViewId } from '../../hooks/useHashRoute';
import { CodeReader } from './CodeReader';

const INVENTORY = [
  { key: 'nano', label: 'Arduino Nano (ATmega328P)' },
  { key: 'l298n', label: 'Driver Ponte H L298N' },
  { key: 'qre8d', label: 'Módulo QRE-8D Digital RoboCore' },
  { key: 'motors', label: '2x Motores DC com Caixa Redução' },
  { key: 'battery', label: 'Fonte / Bateria (7.4V - 9V)' },
  { key: 'jumpers', label: 'Kit de Jumpers M-M e M-F' },
] as const;
type InvKey = (typeof INVENTORY)[number]['key'];
const isInventory = (v: unknown): v is Record<InvKey, boolean> => !!v && typeof v === 'object' && INVENTORY.every((i) => typeof (v as Record<string, unknown>)[i.key] === 'boolean');

export default function LessonsView({ onNavigate }: { onNavigate: (v: ViewId) => void }) {
  const { activeLab, setActiveLab } = useLab();
  const lab = LABS[activeLab];
  return (
    <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 lg:grid-rows-1 gap-0 lg:overflow-hidden lg:min-h-0">
      <LessonSidebar activeLab={activeLab} onSelect={setActiveLab} />
      <main id="conteudo" className="lg:col-span-5 border-r border-slate-800 bg-[#090d16] p-4 lg:p-6 lg:overflow-y-auto lg:min-h-0 space-y-6 focus:outline-none" tabIndex={-1}>
        <LessonHeader lab={lab} />
        <LessonChecklist lab={lab} />
        <WiringTable lab={lab} onBuild={() => onNavigate('bancada')} />
        <CodeReader lab={lab} />
      </main>
      <LessonDock activeLab={activeLab} onNavigate={onNavigate} />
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
    <aside className="lg:col-span-3 border-r border-slate-800 bg-[#0a0f1a] p-4 flex flex-col gap-6 lg:overflow-y-auto lg:min-h-0" aria-label="Lições">
      <nav aria-labelledby="lessons-title">
        <h2 id="lessons-title" className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3 flex items-center gap-2">
          <BookOpen className="w-4 h-4 text-emerald-400" /> Lições da Bancada
        </h2>
        <ul className="flex flex-col gap-2">
          {LABS.map((l) => {
            const isActive = l.id === activeLab;
            const done = checklistDone(checklist, l.id);
            const total = l.checklist.length;
            return (
              <li key={l.id}>
                <button
                  onClick={() => onSelect(l.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`w-full text-left p-3 rounded-lg border transition-all relative overflow-hidden flex items-start gap-3 ${isActive ? 'bg-slate-800/80 border-emerald-500/50 shadow-lg shadow-emerald-950/20 text-slate-100' : 'bg-slate-900/40 border-slate-800/80 text-slate-400 hover:bg-slate-800/40 hover:text-slate-200'}`}
                >
                  {isActive && <div className="absolute left-0 top-0 bottom-0 w-1 bg-emerald-500" />}
                  <div className={`text-xs font-mono font-bold px-2 py-1 rounded border mt-0.5 ${l.badgeColor}`}>Lab 0{l.id}</div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-semibold truncate">{l.title.split(':')[1]}</div>
                    <div className="text-xs text-slate-400 truncate mt-0.5">{l.subtitle}</div>
                    <div className="mt-1.5 h-1 rounded-full bg-slate-800 overflow-hidden" aria-label={`Checklist: ${done} de ${total}`}>
                      <div className={`h-full ${done === total ? 'bg-emerald-400' : 'bg-emerald-600/70'}`} style={{ width: `${(done / total) * 100}%` }} />
                    </div>
                  </div>
                  {done === total && <CircleCheck className="w-4 h-4 text-emerald-400 shrink-0" aria-label="Lab concluído" />}
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="bg-slate-900/60 rounded-xl p-4 border border-slate-800">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300 mb-3 flex items-center gap-2">
          <Wrench className="w-4 h-4 text-cyan-400" /> Peças na Bancada
        </h3>
        <div className="space-y-2 text-xs">
          {INVENTORY.map((item) => (
            <label key={item.key} className="flex items-center gap-2 cursor-pointer text-slate-300 hover:text-white">
              <input type="checkbox" checked={inventory[item.key]} onChange={(e) => setInventory((inv) => ({ ...inv, [item.key]: e.target.checked }))} className="rounded accent-emerald-500" />
              <span>{item.label}</span>
            </label>
          ))}
        </div>
      </div>

      <div className="bg-amber-950/20 border border-amber-500/30 rounded-xl p-3 text-xs text-amber-300 flex items-start gap-2.5" role="note">
        <ShieldAlert className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
        <div>
          <span className="font-semibold text-amber-200">Aviso de Bancada:</span> Nunca alimente o motor diretamente pelos pinos 5V ou 3.3V do Arduino Nano! Conecte os motores na saída da Ponte H L298N.
        </div>
      </div>
    </aside>
  );
});

// ---------------------------------------------------------------------------
function LessonHeader({ lab }: { lab: Lab }) {
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <span className={`text-xs font-mono font-bold px-2.5 py-1 rounded-full border ${lab.badgeColor}`}>{lab.difficulty}</span>
        <span className="text-xs text-slate-400 font-mono">Duração estimada: {lab.duration}</span>
      </div>
      <h2 className="text-2xl font-bold text-slate-100">{lab.title}</h2>
      <p className="text-sm text-slate-400 leading-relaxed">{lab.goal}</p>
    </div>
  );
}

const LessonChecklist = memo(function LessonChecklist({ lab }: { lab: Lab }) {
  const { checklist, toggleChecklist } = useProgress();
  const done = checklistDone(checklist, lab.id);
  return (
    <section className="bg-slate-900/70 border border-slate-800 rounded-xl p-4 space-y-3" aria-labelledby="checklist-title">
      <h3 id="checklist-title" className="text-sm font-semibold text-slate-200 flex items-center gap-2">
        <ListChecks className="w-4 h-4 text-emerald-400" /> Checklist de Procedimento ({done}/{lab.checklist.length})
      </h3>
      <ul className="space-y-2">
        {lab.checklist.map((item, idx) => {
          const isChecked = !!checklist[`${lab.id}-${idx}`];
          return (
            <li key={idx}>
              <button
                role="checkbox"
                aria-checked={isChecked}
                onClick={() => toggleChecklist(lab.id, idx)}
                className={`w-full text-left p-2.5 rounded-lg border text-xs flex items-start gap-2.5 transition-all ${isChecked ? 'bg-emerald-950/20 border-emerald-500/40 text-emerald-200' : 'bg-slate-800/40 border-slate-700/60 text-slate-300 hover:bg-slate-800'}`}
              >
                {isChecked ? <CircleCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" /> : <Circle className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />}
                <span className={isChecked ? 'line-through opacity-80' : ''}>{item}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="text-[10px] text-slate-500">O progresso fica salvo neste navegador.</p>
    </section>
  );
});

function WiringTable({ lab, onBuild }: { lab: Lab; onBuild: () => void }) {
  const [hovered, setHovered] = useState<number | null>(null);
  return (
    <section className="bg-slate-900/70 border border-slate-800 rounded-xl p-4 space-y-3" aria-labelledby="wiring-title">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h3 id="wiring-title" className="text-sm font-semibold text-slate-200 flex items-center gap-2">
          <Zap className="w-4 h-4 text-amber-400" /> Tabela de Ligações (Esquema elétrico do Lab)
        </h3>
        <button onClick={onBuild} className="text-[11px] bg-amber-400/15 hover:bg-amber-400/25 text-amber-300 border border-amber-400/40 px-2 py-1 rounded font-semibold flex items-center gap-1">
          <Cable className="w-3.5 h-3.5" /> Montar na bancada
        </button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-xs text-left">
          <thead className="bg-slate-800/80 text-slate-400 font-mono border-b border-slate-700">
            <tr>
              <th scope="col" className="p-2">Componente</th>
              <th scope="col" className="p-2">Pino Módulo</th>
              <th scope="col" className="p-2">Pino Arduino Nano</th>
              <th scope="col" className="p-2">Notas</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800 font-mono">
            {lab.wiring.map((w, idx) => {
              const hot = hovered != null && lab.wiring[hovered].arduinoPin === w.arduinoPin;
              return (
                <tr key={idx} onMouseEnter={() => setHovered(idx)} onMouseLeave={() => setHovered(null)}
                  className={`hover:bg-slate-800/60 transition-colors ${hot ? 'bg-emerald-950/40 text-emerald-300' : 'text-slate-300'}`}>
                  <td className="p-2 font-semibold text-slate-200">{w.component}</td>
                  <td className="p-2 text-cyan-400">{w.pinComp}</td>
                  <td className="p-2 text-emerald-400 font-bold">{w.arduinoPin}</td>
                  <td className="p-2 text-slate-400 font-sans">{w.note}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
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
    <aside className="lg:col-span-4 border-l border-slate-800 bg-[#0a0f1a] p-4 flex flex-col gap-4 lg:overflow-y-auto lg:min-h-0" aria-label="Simuladores e Monitor Serial">
      <div className="grid grid-cols-2 gap-1.5 bg-slate-950 p-1.5 rounded-xl border border-slate-800" role="tablist">
        <button role="tab" aria-selected={tab === 'wiring'} onClick={() => setTab('wiring')}
          className={`py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-2 transition-all ${tab === 'wiring' ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-950/50' : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'}`}>
          <Cable className="w-4 h-4" /> <span>1. Bancada de Cabos</span>
        </button>
        <button role="tab" aria-selected={tab === 'track'} onClick={() => setTab('track')}
          className={`py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-2 transition-all ${tab === 'track' ? 'bg-cyan-500 text-slate-950 shadow-md shadow-cyan-950/50' : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'}`}>
          <Gauge className="w-4 h-4" /> <span>2. Pista F1 & PID</span>
        </button>
      </div>

      {tab === 'wiring' ? (
        <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-4 space-y-3" role="tabpanel">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-200 flex items-center gap-2">
            <Cable className="w-4 h-4 text-emerald-400" /> Bancada de Circuitos · Lab 0{activeLab}
          </h3>
          <p className="text-[11px] text-slate-400 leading-relaxed">
            Monte os fios como no Tinkercad, ligue a bateria e clique em <b className="text-slate-200">Iniciar simulação</b>: o firmware do Lab roda no Nano virtual, os motores giram e o diagnóstico aponta curto, sobretensão e falta de GND comum.
          </p>
          {bench.total === 0 ? (
            <p className="text-[11px] text-slate-500 bg-slate-950 rounded-lg border border-slate-800 p-2">Abra a bancada uma vez para ver aqui o andamento das ligações deste Lab.</p>
          ) : (
            <>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="bg-slate-950 rounded-lg border border-slate-800 p-2">
                  <div className="text-lg font-mono font-bold text-emerald-400">{bench.done}/{bench.total}</div>
                  <div className="text-[10px] text-slate-500">ligações</div>
                </div>
                <div className={`rounded-lg border p-2 ${bench.errors ? 'bg-rose-950/40 border-rose-500/40' : 'bg-slate-950 border-slate-800'}`}>
                  <div className={`text-lg font-mono font-bold ${bench.errors ? 'text-rose-400' : 'text-slate-500'}`}>{bench.errors}</div>
                  <div className="text-[10px] text-slate-500">erros</div>
                </div>
                <div className="bg-slate-950 rounded-lg border border-slate-800 p-2">
                  <div className={`text-lg font-mono font-bold ${bench.approved ? 'text-emerald-400' : 'text-amber-300'}`}>{bench.approved ? 'OK' : '...'}</div>
                  <div className="text-[10px] text-slate-500">{bench.approved ? 'aprovada' : 'em montagem'}</div>
                </div>
              </div>
              <ul className="max-h-56 overflow-y-auto space-y-1 pr-1">
                {bench.items.map((it) => (
                  <li key={it.label} className={`text-[11px] font-mono px-2 py-1 rounded flex items-center justify-between gap-2 ${it.done ? 'bg-emerald-950/30 text-emerald-300' : 'bg-slate-900/60 text-slate-400'}`}>
                    <span className="truncate">{it.label}</span>
                    {it.done ? <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-label="feito" /> : <span className="text-[10px] text-slate-500 shrink-0">Pendente</span>}
                  </li>
                ))}
              </ul>
            </>
          )}
          <button onClick={() => onNavigate('bancada')} className="w-full py-2.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black flex items-center justify-center gap-2">
            <PlugZap className="w-4 h-4" /> Abrir Bancada de Circuitos <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      ) : (
        <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-4 space-y-3" role="tabpanel">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-2">
            <Flag className="w-4 h-4 text-violet-400" /> Pista F1 & PID · {track.track}
          </h3>
          <p className="text-[11px] text-slate-400 leading-relaxed">
            Simulador físico: o robô lê a fita com os 8 sensores, roda o mesmo PID do firmware e pode <b className="text-slate-200">derrapar e sair da pista</b>. O <b className="text-violet-300">Instrutor de PID</b> analisa cada volta e diz quando subir ou baixar o Kp, o Kd e a velBase.
          </p>
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="bg-slate-950 rounded-lg border border-slate-800 p-2">
              <div className="text-sm font-mono font-bold text-violet-300">{track.best ? `${fmtNum(track.best)} s` : '—'}</div>
              <div className="text-[10px] text-slate-500">melhor volta</div>
            </div>
            <div className="bg-slate-950 rounded-lg border border-slate-800 p-2">
              <div className="text-sm font-mono font-bold text-slate-200">{track.laps}</div>
              <div className="text-[10px] text-slate-500">voltas</div>
            </div>
            <div className={`rounded-lg border p-2 ${track.offs ? 'bg-rose-950/40 border-rose-500/40' : 'bg-slate-950 border-slate-800'}`}>
              <div className={`text-sm font-mono font-bold ${track.offs ? 'text-rose-400' : 'text-slate-500'}`}>{track.offs}</div>
              <div className="text-[10px] text-slate-500">saídas</div>
            </div>
          </div>
          <div className="space-y-3 bg-slate-950 p-3 rounded-lg border border-slate-800 text-xs">
            <div className="font-semibold text-slate-300 flex items-center justify-between">
              <span>Ganhos PID (usados no Lab 04 e na pista)</span>
              <button onClick={resetGains} className="text-[10px] text-slate-400 hover:text-cyan-400 flex items-center gap-1"><RotateCcw className="w-3 h-3" /> Reset</button>
            </div>
            <RangeField label="Kp (Proporcional)" value={gains.kp} min={0} max={0.3} step={0.005} onChange={(kp) => setGains({ kp })} color="text-emerald-400" format={fmt3} />
            <RangeField label="Ki (Integral)" value={gains.ki} min={0} max={0.002} step={0.0001} onChange={(ki) => setGains({ ki })} color="text-violet-300" format={fmt4} />
            <RangeField label="Kd (Derivativo)" value={gains.kd} min={0} max={6} step={0.05} onChange={(kd) => setGains({ kd })} color="text-cyan-400" format={fmt2} />
            <RangeField label="Velocidade Base (PWM)" value={gains.base} min={0} max={255} step={5} onChange={(base) => setGains({ base })} color="text-amber-400" />
          </div>
          <button onClick={() => onNavigate('pista')} className="w-full py-2.5 rounded-lg bg-violet-500 hover:bg-violet-400 text-white text-xs font-black flex items-center justify-center gap-2">
            <Flag className="w-4 h-4" /> Abrir Pista F1 & PID <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}

      <section className="bg-slate-900/80 border border-slate-800 rounded-xl p-4 space-y-3 flex flex-col" aria-labelledby="serial-title">
        <h3 id="serial-title" className="text-xs font-semibold uppercase tracking-wider text-slate-300 flex items-center justify-between">
          <span className="flex items-center gap-2"><Terminal className="w-4 h-4 text-emerald-400" /> Monitor Serial IDE</span>
          <span className="text-[10px] font-mono text-slate-400">115200 baud</span>
        </h3>
        <SerialMonitor />
      </section>
    </aside>
  );
}
