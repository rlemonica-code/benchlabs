import { memo, type ReactNode } from 'react';
import { Cable, Check, CircleCheckBig, Eraser, Gauge, Info, Power, Sparkles, TriangleAlert } from 'lucide-react';
import { LABS } from '../../data/labs';
import { SerialMonitor } from '../../components/SerialMonitor';
import { Button } from '../../components/ui/Button';
import { Progress } from '../../components/ui/Panel';
import { Segmented } from '../../components/ui/Segmented';
import { cx } from '../../components/ui/cx';
import { BOARDS, SENSOR_PINS, WIRE_COLORS } from './engine/parts';
import type { BoardId, Issue, IssueLevel, SensorReading, TaskGroup } from './engine/types';

export type PanelTab = 'tasks' | 'diag' | 'serial' | 'guide';

const DIAG_STYLE: Record<IssueLevel, string> = {
  error: 'bg-zebra/10 ring-zebra/40',
  warn: 'bg-sinal/10 ring-sinal/30',
  info: 'bg-raised/60 ring-line',
};
const DIAG_ICON: Record<IssueLevel, ReactNode> = {
  error: <TriangleAlert className="w-4 h-4 text-zebra shrink-0" aria-label="erro" />,
  warn: <TriangleAlert className="w-4 h-4 text-sinal shrink-0" aria-label="alerta" />,
  info: <Info className="w-4 h-4 text-[#5ccfd6] shrink-0" aria-label="informação" />,
};

export interface BenchSidePanelProps {
  board: BoardId;
  onBoard: (b: BoardId) => void;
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
  const diagBadge = p.diagnostics.length > 0 && (
    <span className={cx('num min-w-5 h-5 px-1 rounded-full text-[12px] grid place-items-center', p.errorCount || p.hasRuntimeError ? 'bg-zebra text-white' : 'bg-sinal text-asfalto')}>{p.diagnostics.length}</span>
  );

  return (
    <aside className="order-2 lg:order-1 lg:w-[350px] shrink-0 border-t lg:border-t-0 lg:border-r border-line-soft bg-poco/60 flex flex-col min-h-0" aria-label="Painel da bancada">
      <div className="p-4 space-y-3 border-b border-line-soft">
        <div>
          <span id="bench-board-label" className="text-[13px] text-fog">Placa na bancada</span>
          <div className="mt-1" role="radiogroup" aria-labelledby="bench-board-label">
            <div className="grid grid-cols-2 gap-1.5">
              {(Object.keys(BOARDS) as BoardId[]).map((b) => (
                <button key={b} role="radio" aria-checked={p.board === b} onClick={() => p.onBoard(b)}
                  className={cx('py-1.5 px-2 rounded-md ring-1 text-left leading-tight transition-colors', p.board === b ? 'bg-cobre/15 ring-cobre/70 text-chalk' : 'bg-box ring-line text-fog hover:text-chalk')}>
                  <span className="block text-[14px] font-semibold">{BOARDS[b].short}</span>
                  <span className="block text-[12px] text-dim">lógica <span className="num">{BOARDS[b].logic}</span>{b === 'esp32' ? ' · Wi-Fi/BLE' : ''}</span>
                </button>
              ))}
            </div>
          </div>
          {p.board === 'esp32' && (
            <p className="mt-1.5 text-[12px] text-sinal leading-snug">Nano ESP32: bateria (+) no VIN e QRE-8D no 3V3. Os pinos não aguentam 5 V.</p>
          )}
        </div>
        <label className="block">
          <span className="text-[13px] text-fog">Firmware gravado no {BOARDS[p.board].short}</span>
          <select
            value={p.activeLab}
            onChange={(e) => p.onChangeLab(Number(e.target.value))}
            className="mt-1 w-full h-9 bg-box ring-1 ring-line rounded-md px-2 text-[14px] font-semibold text-chalk focus:outline-none focus:ring-sinal"
          >
            {LABS.map((l) => <option key={l.id} value={l.id}>{l.title}</option>)}
          </select>
        </label>
        <div>
          <div className="flex items-baseline justify-between">
            <span className="font-display text-[17px] font-bold text-chalk">Ligações</span>
            <span className={cx('num text-[22px] font-bold leading-none', p.approved ? 'text-go' : 'text-chalk')}>
              {p.doneCount}<span className="text-dim text-base">/{p.totalCount}</span>
            </span>
          </div>
          <Progress value={p.doneCount} max={p.totalCount} label="Ligações concluídas" tone={p.approved ? 'bg-go' : 'bg-cobre'} className="mt-1.5" />
          <p className="mt-2 flex gap-3 text-[13px]">
            <span className={p.errorCount ? 'text-zebra font-semibold' : 'text-dim'}><span className="num font-bold">{p.errorCount}</span> erro{p.errorCount === 1 ? '' : 's'}</span>
            <span className={p.warnCount ? 'text-sinal font-semibold' : 'text-dim'}><span className="num font-bold">{p.warnCount}</span> alerta{p.warnCount === 1 ? '' : 's'}</span>
            <span className="text-dim"><span className="num font-bold">{p.wireCount}</span> fio{p.wireCount === 1 ? '' : 's'}</span>
          </p>
        </div>
        {p.approved && (
          <div className="rounded-lg bg-go/10 ring-1 ring-go/40 p-3 text-[13px] text-chalk flex items-start gap-2" role="status">
            <CircleCheckBig className="w-5 h-5 text-go shrink-0" />
            <span><b>Montagem aprovada.</b> Todas as ligações estão certas e sem curto. Simule aqui e depois repita na bancada real.</span>
          </div>
        )}
      </div>

      <Segmented
        label="Seções do painel"
        variant="tabs"
        tone="cobre"
        fill
        value={p.tab}
        onChange={p.onTab}
        controls="bench-tabpanel"
        className="px-2"
        options={[
          { value: 'tasks', label: 'Tarefas' },
          { value: 'diag', label: 'Diagnóstico', badge: diagBadge },
          { value: 'serial', label: 'Serial' },
          { value: 'guide', label: 'Guia' },
        ]}
      />

      <div id="bench-tabpanel" role="tabpanel" className="flex-1 overflow-y-auto p-4 space-y-4 min-h-0">
        {p.tab === 'tasks' && (
          <>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="cobre" icon={<Sparkles className="w-4 h-4" />} onClick={p.onAutoWire} block>Montar gabarito</Button>
              <Button variant="outline" icon={<Eraser className="w-4 h-4" />} onClick={p.onClearWires} block>Limpar fios</Button>
            </div>
            {p.taskGroups.map((g) => (
              <section key={g.title} aria-label={g.title}>
                <h3 className="flex items-baseline justify-between text-[14px] font-semibold text-fog mb-1">
                  <span>{g.title}</span>
                  <span className="num text-[14px] text-dim">{g.items.filter((i) => i.done).length}/{g.items.length}</span>
                </h3>
                <ul>
                  {g.items.map((it) => (
                    <li key={it.id}>
                      <button
                        {...flashOn(it.pins)}
                        aria-label={`${it.label}: ${it.done ? 'feito' : 'pendente'}`}
                        className="w-full text-left text-[13.5px] px-2 py-1.5 -mx-2 rounded-md flex items-center gap-2.5 hover:bg-raised/70 transition-colors"
                      >
                        <span className={cx('w-4 h-4 shrink-0 rounded grid place-items-center ring-1', it.done ? 'bg-go ring-go text-asfalto' : 'ring-line')}>
                          {it.done && <Check className="w-3 h-3" strokeWidth={3} />}
                        </span>
                        <span className={it.done ? 'text-fog' : 'text-chalk'}>{it.label}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
            <p className="text-[12px] text-dim leading-relaxed">Passe o mouse numa tarefa para ver os pinos piscando. Vale o ponto elétrico: ligar pelo barramento também conta.</p>
            {usesSensors && (
              <div className="rounded-lg bg-box ring-1 ring-line-soft p-3">
                <label htmlFor="bench-tape" className="flex items-baseline justify-between text-[13px]">
                  <span className="text-fog">Fita preta sob o QRE-8D</span>
                  <span className="num text-[17px] font-bold text-chalk">{p.robotPos}</span>
                </label>
                <input id="bench-tape" type="range" min={0} max={7000} step={50} value={p.robotPos} onChange={(e) => p.setRobotPos(Number(e.target.value))} className="mt-1 w-full accent-chalk" />
                <div className="flex justify-between text-[12px] text-dim"><span>S1, esquerda</span><span>centro</span><span>S8, direita</span></div>
              </div>
            )}
          </>
        )}

        {p.tab === 'diag' && (
          <>
            {p.diagnostics.length === 0 ? (
              <p className="rounded-lg bg-go/10 ring-1 ring-go/30 p-3 text-[14px] text-chalk flex items-center gap-2">
                <CircleCheckBig className="w-5 h-5 text-go" /> Nenhum problema na montagem.
              </p>
            ) : (
              <ul className="space-y-2">
                {p.diagnostics.map((d, i) => (
                  <li key={`${d.title}-${i}`}>
                    <button {...flashOn(d.pins)} className={cx('w-full text-left p-3 rounded-lg ring-1', DIAG_STYLE[d.level])}>
                      <span className="font-semibold text-[14px] text-chalk flex items-start gap-2">{DIAG_ICON[d.level]}<span>{d.title}</span></span>
                      <span className="block mt-1 pl-6 text-[13px] text-fog leading-relaxed">{d.detail}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {!p.running && (
              <p className="text-[12px] text-dim leading-relaxed">Isto é a inspeção sem energia. Inicie a simulação para ver também LEDs, motores, leituras e peças queimadas.</p>
            )}
          </>
        )}

        {p.tab === 'serial' && (
          <>
            {p.sensors && usesSensors && (
              <div className="rounded-lg bg-box ring-1 ring-line-soft p-3">
                <div className="flex items-baseline justify-between text-[13px] text-fog">
                  <span>Leitura nos pinos do firmware</span>
                  <span>posição <b className="num text-[16px] text-chalk">{p.sensors.position}</b></span>
                </div>
                <div className="mt-2 grid grid-cols-8 gap-1">
                  {p.sensors.list.map((r, i) => (
                    <div key={i} className="flex flex-col items-center gap-0.5" title={r.st}>
                      <div className="w-full bg-poco h-10 rounded-sm overflow-hidden flex items-end">
                        <div className={cx('w-full', r.st === 'ok' ? 'bg-[#5ccfd6]' : r.st === 'swap' || r.st === 'mix' ? 'bg-sinal' : 'bg-dim')} style={{ height: `${(r.v / 1000) * 100}%` }} />
                      </div>
                      <span className="font-mono text-[10px] text-fog">{SENSOR_PINS[i]}</span>
                      <span className={cx('text-[10px]', r.st === 'ok' ? 'text-go' : r.st === 'swap' ? 'text-sinal' : 'text-dim')}>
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

function GuideBlock({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="font-display text-[16px] font-bold text-chalk flex items-center gap-2">{icon}{title}</h3>
      <ul className="mt-1.5 space-y-1 text-[13.5px] text-fog leading-relaxed list-disc pl-5 marker:text-dim">{children}</ul>
    </section>
  );
}

function BenchGuide() {
  return (
    <div className="space-y-5">
      <GuideBlock icon={<Cable className="w-4 h-4 text-cobre" />} title="Fios, igual ao Tinkercad">
        <li>Clique num pino e depois em outro para ligar. Arrastar de um pino ao outro também funciona.</li>
        <li>Enquanto desenha, clique no vazio para criar dobras. <kbd className="font-mono text-chalk">Esc</kbd> ou botão direito cancela.</li>
        <li>Clique no fio para trocar a cor ou excluir (<kbd className="font-mono text-chalk">Del</kbd>). Duplo clique cria dobra.</li>
        <li><kbd className="font-mono text-chalk">Ctrl+Z</kbd> e <kbd className="font-mono text-chalk">Ctrl+Y</kbd> desfazem e refazem. A montagem fica salva e pode ser exportada em .json.</li>
      </GuideBlock>
      <GuideBlock icon={<Power className="w-4 h-4 text-sinal" />} title="Energia e simulação">
        <li>Monte com a bateria desligada. A chave da bateria e o USB do Nano energizam o circuito.</li>
        <li>A simulação roda o firmware do Lab com a sua fiação: LEDs acendem e motores giram.</li>
        <li>Clique nos jumpers da L298N (5V-EN, ENA, ENB) para colocar ou retirar.</li>
      </GuideBlock>
      <GuideBlock icon={<Gauge className="w-4 h-4 text-[#5ccfd6]" />} title="Multímetro">
        <li>V⎓ mede tensão entre a ponta vermelha e a preta. Em PWM mostra a média.</li>
        <li>Ω com bipe testa continuidade: apita quando os dois pontos estão ligados.</li>
      </GuideBlock>
      <section>
        <h3 className="font-display text-[16px] font-bold text-chalk">Código de cores</h3>
        <ul className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5">
          {WIRE_COLORS.slice(0, 8).map((c) => (
            <li key={c.c} className="flex items-center gap-2 text-[13px] text-fog">
              <span className="w-5 h-1.5 rounded-full ring-1 ring-line" style={{ background: c.c }} />
              {c.n}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
