import { memo, type ReactNode } from 'react';
import { Cable, CircleCheck, CircleCheckBig, Circle, Eraser, Gauge, Info, Power, Sparkles, TriangleAlert } from 'lucide-react';
import { LABS } from '../../data/labs';
import { SerialMonitor } from '../../components/SerialMonitor';
import { SENSOR_PINS, WIRE_COLORS } from './engine/parts';
import type { Issue, IssueLevel, SensorReading, TaskGroup } from './engine/types';

export type PanelTab = 'tasks' | 'diag' | 'serial' | 'guide';
const TABS: [PanelTab, string][] = [['tasks', 'Tarefas'], ['diag', 'Diagnóstico'], ['serial', 'Serial'], ['guide', 'Guia']];

const DIAG_STYLE: Record<IssueLevel, string> = {
  error: 'bg-rose-950/40 border-rose-500/40 text-rose-200',
  warn: 'bg-amber-950/30 border-amber-500/30 text-amber-200',
  info: 'bg-sky-950/30 border-sky-500/30 text-sky-200',
};
const DIAG_ICON: Record<IssueLevel, ReactNode> = {
  error: <TriangleAlert className="w-3.5 h-3.5 text-rose-400 shrink-0" aria-label="erro" />,
  warn: <TriangleAlert className="w-3.5 h-3.5 text-amber-400 shrink-0" aria-label="alerta" />,
  info: <Info className="w-3.5 h-3.5 text-sky-400 shrink-0" aria-label="informação" />,
};

export interface BenchSidePanelProps {
  activeLab: number;
  onChangeLab: (id: number) => void;
  tab: PanelTab;
  onTab: (t: PanelTab) => void;
  taskGroups: TaskGroup[];
  doneCount: number;
  totalCount: number;
  errorCount: number;
  warnCount: number;
  approved: boolean;
  wireCount: number;
  diagnostics: Issue[];
  hasRuntimeError: boolean;
  running: boolean;
  sensors: { list: SensorReading[]; position: number } | null;
  robotPos: number;
  setRobotPos: (v: number) => void;
  onFlash: (pins: string[], ms?: number) => void;
  onAutoWire: () => void;
  onClearWires: () => void;
}

export const BenchSidePanel = memo(function BenchSidePanel(p: BenchSidePanelProps) {
  const usesSensors = p.activeLab === 1 || p.activeLab >= 3;
  const flashOn = (pins: string[]) => ({
    onMouseEnter: () => p.onFlash(pins),
    onMouseLeave: () => p.onFlash([]),
    onFocus: () => p.onFlash(pins),
    onBlur: () => p.onFlash([]),
    onClick: () => p.onFlash(pins, 2500),
  });

  return (
    <aside className="order-2 lg:order-1 lg:w-[340px] shrink-0 border-t lg:border-t-0 lg:border-r border-slate-800 bg-[#0a0f1a] flex flex-col min-h-0" aria-label="Painel da bancada">
      <div className="p-3 border-b border-slate-800 space-y-2.5">
        <label className="block">
          <span className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">Lab ativo (firmware gravado no Nano)</span>
          <select
            value={p.activeLab}
            onChange={(e) => p.onChangeLab(Number(e.target.value))}
            className="mt-1 w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-emerald-500"
          >
            {LABS.map((l) => <option key={l.id} value={l.id}>{l.title}</option>)}
          </select>
        </label>
        <div>
          <div className="flex items-center justify-between text-[11px] font-mono">
            <span className="text-slate-400">Ligações do Lab 0{p.activeLab}</span>
            <span className={p.approved ? 'text-emerald-400 font-bold' : 'text-amber-300 font-bold'}>{p.doneCount}/{p.totalCount}</span>
          </div>
          <div className="mt-1 h-2 rounded-full bg-slate-800 overflow-hidden border border-slate-700" role="progressbar" aria-label="Ligações concluídas" aria-valuemin={0} aria-valuemax={p.totalCount} aria-valuenow={p.doneCount}>
            <div className="h-full bg-gradient-to-r from-emerald-500 to-cyan-500 transition-all" style={{ width: `${p.totalCount ? (p.doneCount / p.totalCount) * 100 : 0}%` }} />
          </div>
          <div className="mt-2 flex gap-1.5 flex-wrap text-[10px] font-mono">
            <span className={`px-2 py-0.5 rounded border ${p.errorCount ? 'bg-rose-950/60 border-rose-500/50 text-rose-300' : 'bg-slate-900 border-slate-700 text-slate-500'}`}>{p.errorCount} erro(s)</span>
            <span className={`px-2 py-0.5 rounded border ${p.warnCount ? 'bg-amber-950/50 border-amber-500/40 text-amber-300' : 'bg-slate-900 border-slate-700 text-slate-500'}`}>{p.warnCount} alerta(s)</span>
            <span className="px-2 py-0.5 rounded border bg-slate-900 border-slate-700 text-slate-400">{p.wireCount} fio(s)</span>
          </div>
        </div>
        {p.approved && (
          <div className="p-2.5 rounded-lg bg-emerald-950/50 border border-emerald-500/50 text-emerald-200 text-[11px] flex items-start gap-2" role="status">
            <CircleCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <span><b>Montagem aprovada!</b> Todas as ligações do Lab estão corretas e sem curto. Simule aqui e depois repita na bancada real.</span>
          </div>
        )}
      </div>

      <div className="grid grid-cols-4 border-b border-slate-800 text-[11px] font-semibold" role="tablist" aria-label="Seções do painel">
        {TABS.map(([k, l]) => (
          <button
            key={k}
            role="tab"
            id={`bench-tab-${k}`}
            aria-selected={p.tab === k}
            aria-controls="bench-tabpanel"
            onClick={() => p.onTab(k)}
            className={`relative py-2 px-1 transition-colors ${p.tab === k ? 'text-emerald-300 border-b-2 border-emerald-400 bg-slate-900/60' : 'text-slate-500 hover:text-slate-300'}`}
          >
            {l}
            {k === 'diag' && p.diagnostics.length > 0 && (
              <span className={`absolute top-0.5 right-0.5 min-w-[15px] h-[15px] px-1 rounded-full text-[9px] leading-[15px] font-bold ${p.errorCount || p.hasRuntimeError ? 'bg-rose-600 text-white' : 'bg-amber-500 text-slate-950'}`}>{p.diagnostics.length}</span>
            )}
          </button>
        ))}
      </div>

      <div id="bench-tabpanel" role="tabpanel" aria-labelledby={`bench-tab-${p.tab}`} className="flex-1 overflow-y-auto p-3 space-y-3 min-h-0">
        {p.tab === 'tasks' && (
          <>
            {p.taskGroups.map((g) => (
              <div key={g.title}>
                <div className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold mb-1.5 flex justify-between">
                  <span>{g.title}</span>
                  <span className="font-mono">{g.items.filter((i) => i.done).length}/{g.items.length}</span>
                </div>
                <ul className="space-y-1">
                  {g.items.map((it) => (
                    <li key={it.id}>
                      <button
                        {...flashOn(it.pins)}
                        aria-label={`${it.label}: ${it.done ? 'feito' : 'pendente'}`}
                        className={`w-full text-left text-[11px] px-2 py-1.5 rounded-md border flex items-center gap-2 transition-colors ${it.done ? 'bg-emerald-950/30 border-emerald-800/50 text-emerald-300' : 'bg-slate-900/60 border-slate-800 text-slate-300 hover:border-amber-500/50'}`}
                      >
                        {it.done ? <CircleCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" /> : <Circle className="w-3.5 h-3.5 text-slate-600 shrink-0" />}
                        <span className="flex-1">{it.label}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            <p className="text-[10px] text-slate-500 leading-relaxed">Passe o mouse (ou o foco do teclado) numa tarefa para ver os pinos piscando na bancada. A validação é por ponto elétrico: passar pelo barramento também conta.</p>
            <div className="grid grid-cols-2 gap-2">
              <button onClick={p.onAutoWire} className="text-[11px] bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/40 px-2 py-2 rounded-lg font-semibold flex items-center justify-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" /> Auto-montar gabarito
              </button>
              <button onClick={p.onClearWires} className="text-[11px] bg-slate-800 hover:bg-rose-950/60 hover:text-rose-300 text-slate-300 border border-slate-700 px-2 py-2 rounded-lg font-semibold flex items-center justify-center gap-1.5">
                <Eraser className="w-3.5 h-3.5" /> Limpar fios
              </button>
            </div>
            {usesSensors && (
              <div className="bg-slate-950 p-3 rounded-lg border border-slate-800 space-y-1">
                <label htmlFor="bench-tape" className="flex justify-between text-[11px] font-mono">
                  <span className="text-slate-400">Fita preta sob o QRE-8D</span>
                  <span className="text-cyan-400 font-bold">{p.robotPos}</span>
                </label>
                <input id="bench-tape" type="range" min={0} max={7000} step={50} value={p.robotPos} onChange={(e) => p.setRobotPos(Number(e.target.value))} className="w-full accent-cyan-400" />
                <div className="flex justify-between text-[10px] text-slate-500 font-mono"><span>S1 (esq)</span><span>centro</span><span>S8 (dir)</span></div>
              </div>
            )}
          </>
        )}

        {p.tab === 'diag' && (
          <>
            {p.diagnostics.length === 0 ? (
              <div className="p-3 rounded-lg bg-emerald-950/30 border border-emerald-700/40 text-emerald-300 text-[11px] flex items-center gap-2">
                <CircleCheckBig className="w-4 h-4" /> Nenhum problema encontrado na montagem.
              </div>
            ) : (
              <ul className="space-y-2">
                {p.diagnostics.map((d, i) => (
                  <li key={`${d.title}-${i}`}>
                    <button {...flashOn(d.pins)} className={`w-full text-left p-2.5 rounded-lg border text-[11px] ${DIAG_STYLE[d.level]}`}>
                      <span className="font-bold flex items-center gap-1.5">{DIAG_ICON[d.level]}<span>{d.title}</span></span>
                      <span className="block mt-1 opacity-90 leading-relaxed">{d.detail}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {!p.running && (
              <p className="text-[10px] text-slate-500 leading-relaxed">Estes itens vêm da inspeção da montagem (sem energia). Inicie a simulação para ver também o que acontece com o circuito ligado: LEDs, motores, leituras e peças queimadas.</p>
            )}
          </>
        )}

        {p.tab === 'serial' && (
          <>
            {p.sensors && usesSensors && (
              <div className="bg-slate-950 rounded-lg border border-slate-800 p-2.5 space-y-1.5">
                <div className="text-[10px] font-mono text-slate-400 flex justify-between">
                  <span>O que o Nano está lendo (pinos do firmware)</span>
                  <span className="text-cyan-400">pos {p.sensors.position}</span>
                </div>
                <div className="grid grid-cols-8 gap-1">
                  {p.sensors.list.map((r, i) => (
                    <div key={i} className="flex flex-col items-center gap-0.5" title={r.st}>
                      <div className="w-full bg-slate-800 h-10 rounded overflow-hidden flex items-end">
                        <div className={`w-full ${r.st === 'ok' ? 'bg-cyan-500' : r.st === 'swap' || r.st === 'mix' ? 'bg-amber-500' : 'bg-slate-500'}`} style={{ height: `${(r.v / 1000) * 100}%` }} />
                      </div>
                      <span className="text-[8px] font-mono text-slate-400">{SENSOR_PINS[i]}</span>
                      <span className={`text-[8px] font-mono ${r.st === 'ok' ? 'text-emerald-400' : r.st === 'swap' ? 'text-amber-400' : 'text-slate-500'}`}>
                        {r.st === 'ok' ? 'ok' : r.st === 'swap' && r.ch != null ? `S${r.ch + 1}?` : r.st === 'float' ? 'solto' : r.st}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
            <SerialMonitor heightClass="h-72" />
          </>
        )}

        {p.tab === 'guide' && <BenchGuide />}
      </div>
    </aside>
  );
});

function BenchGuide() {
  return (
    <div className="space-y-3 text-[11px] text-slate-300 leading-relaxed">
      <div className="bg-slate-900/70 border border-slate-800 rounded-lg p-3 space-y-1.5">
        <div className="font-bold text-slate-100 flex items-center gap-1.5"><Cable className="w-3.5 h-3.5 text-emerald-400" /> Fios (igual ao Tinkercad)</div>
        <div>• Clique num pino e depois em outro para ligar. Também dá para arrastar de um pino até o outro.</div>
        <div>• Enquanto desenha, clique no vazio para criar dobras. <b>Esc</b> ou botão direito cancela.</div>
        <div>• Clique no fio para escolher a cor ou excluir (<b>Del</b>). Duplo clique no fio cria dobra; arraste as dobras.</div>
        <div>• <b>Ctrl+Z / Ctrl+Y</b> desfazem e refazem. A montagem fica salva neste navegador e pode ser exportada (.json) para outro computador.</div>
      </div>
      <div className="bg-slate-900/70 border border-slate-800 rounded-lg p-3 space-y-1.5">
        <div className="font-bold text-slate-100 flex items-center gap-1.5"><Power className="w-3.5 h-3.5 text-amber-400" /> Energia e simulação</div>
        <div>• Monte com a <b>bateria em OFF</b>. Clique na chave da bateria (ou no USB do Nano) para energizar.</div>
        <div>• <b>Iniciar simulação</b> roda o firmware do Lab: LEDs acendem, motores giram conforme a SUA fiação.</div>
        <div>• Clique nos jumpers da L298N (5V-EN, ENA, ENB) para colocar ou retirar.</div>
      </div>
      <div className="bg-slate-900/70 border border-slate-800 rounded-lg p-3 space-y-1.5">
        <div className="font-bold text-slate-100 flex items-center gap-1.5"><Gauge className="w-3.5 h-3.5 text-cyan-400" /> Multímetro</div>
        <div>• <b>V⎓</b>: mede tensão entre a ponta vermelha e a preta (com simulação ligada). Em PWM mostra a média.</div>
        <div>• <b>Ω🔊</b>: continuidade — apita quando os dois pontos estão ligados.</div>
      </div>
      <div className="bg-slate-900/70 border border-slate-800 rounded-lg p-3">
        <div className="font-bold text-slate-100 mb-1.5">Código de cores sugerido</div>
        <div className="grid grid-cols-2 gap-1.5">
          {WIRE_COLORS.slice(0, 8).map((c) => (
            <div key={c.c} className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-full border border-slate-600" style={{ background: c.c }} /><span className="text-[10px]">{c.n}</span></div>
          ))}
        </div>
      </div>
    </div>
  );
}
