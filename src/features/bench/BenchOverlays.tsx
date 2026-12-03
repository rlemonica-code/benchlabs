// Painéis flutuantes sobre a área de montagem: multímetro, inspetores e tooltip.
import { memo } from 'react';
import { Spline, Trash2, X } from 'lucide-react';
import { fmtV } from '../../lib/format';
import { ALL_PINS, PART_DEFS, WIRE_COLORS, pinShort } from './engine/parts';
import type { Frame, JumperKey, Jumpers, NetVoltage, Nets, PartId, Wire } from './engine/types';

// ---------------------------------------------------------------------------
// Multímetro
// ---------------------------------------------------------------------------
export interface MeterState {
  mode: 'V' | 'R';
  red: string | null;
  black: string | null;
  next: 'red' | 'black';
}
export interface MeterReading {
  text: string;
  sub: string;
  warn?: string;
}

/** Cálculo puro da leitura (testável sem React). */
export function meterReading(meter: MeterState, nets: Nets, frame: Pick<Frame, 'netV'> | null, running: boolean): MeterReading {
  if (!meter.red || !meter.black) {
    return { text: meter.mode === 'V' ? '- - - V' : '- - - Ω', sub: 'Clique em dois pinos: primeiro a ponta VERMELHA (+), depois a PRETA (COM).' };
  }
  const nr = nets.netOf[meter.red], nb = nets.netOf[meter.black];
  if (meter.mode === 'R') {
    const cont = nr === nb;
    return {
      text: cont ? '0,0 Ω' : 'O.L.',
      sub: cont ? 'Continuidade! Os dois pontos estão ligados (BIP).' : 'Circuito aberto: não existe ligação entre as pontas.',
      warn: running ? 'Atenção: na bancada real, meça continuidade com tudo DESLIGADO.' : undefined,
    };
  }
  if (!frame) return { text: '0,00 V', sub: 'Inicie a simulação para medir tensão.' };
  if (nr === nb) return { text: '0,00 V', sub: 'As duas pontas estão no mesmo ponto elétrico.' };
  const a: NetVoltage | null = frame.netV(nr), b = frame.netV(nb);
  if (!a || !b || a.ref !== b.ref) return { text: '0,00 V', sub: 'Sem circuito fechado entre as pontas (ponto flutuante).' };
  const v = a.v - b.v;
  const pwm = a.pwm != null ? ` · PWM ${Math.round(a.pwm * 100)}% (o multímetro mostra a média)` : '';
  return { text: `${v < 0 ? '−' : ''}${Math.abs(v).toFixed(2).replace('.', ',')} V`, sub: `Entre ${pinShort(meter.red)} e ${pinShort(meter.black)}${pwm}` };
}

export const Multimeter = memo(function Multimeter({ meter, reading, onMode, onRelease }: { meter: MeterState; reading: MeterReading; onMode: (m: 'V' | 'R') => void; onRelease: () => void }) {
  return (
    <div className="absolute bottom-3 right-3 z-20 w-64 rounded-2xl p-3 shadow-2xl border-2 border-amber-700" style={{ background: 'linear-gradient(160deg, #fbbf24, #d97706)' }} aria-label="Multímetro">
      <div className="flex justify-between items-center">
        <span className="text-[10px] font-black text-amber-950 tracking-wider">MULTÍMETRO DIGITAL</span>
        <div className="flex bg-amber-950/25 rounded-md p-0.5" role="radiogroup" aria-label="Escala">
          {([['V', 'V ⎓'], ['R', 'Ω 🔊']] as const).map(([k, l]) => (
            <button key={k} role="radio" aria-checked={meter.mode === k} onClick={() => onMode(k)} className={`px-2 py-0.5 rounded text-[10px] font-black ${meter.mode === k ? 'bg-amber-950 text-amber-300' : 'text-amber-950'}`}>{l}</button>
          ))}
        </div>
      </div>
      <output className="block mt-2 bg-[#a3b899] rounded-lg px-3 py-2 font-mono text-right text-2xl font-bold text-slate-900 shadow-inner border border-amber-900/40 tracking-wider" aria-live="polite">{reading.text}</output>
      <div className="text-[10px] text-amber-950 mt-1.5 leading-snug min-h-[26px]">{reading.sub}</div>
      {reading.warn && <div className="text-[10px] text-red-900 font-bold leading-snug">{reading.warn}</div>}
      <div className="mt-1.5 grid grid-cols-2 gap-1 text-[10px] font-mono">
        <div className="bg-red-600 text-white rounded px-1.5 py-0.5 truncate">+ {meter.red ? pinShort(meter.red) : '—'}</div>
        <div className="bg-slate-900 text-white rounded px-1.5 py-0.5 truncate">COM {meter.black ? pinShort(meter.black) : '—'}</div>
      </div>
      <div className="flex items-center justify-between mt-1.5">
        <span className="text-[10px] text-amber-950">Próximo clique: <b>{meter.next === 'red' ? 'ponta VERMELHA' : 'ponta PRETA'}</b></span>
        <button onClick={onRelease} className="text-[10px] px-1.5 py-0.5 rounded bg-amber-950/80 text-amber-200">Soltar</button>
      </div>
    </div>
  );
});

// ---------------------------------------------------------------------------
// Inspetores
// ---------------------------------------------------------------------------
export const WireInspector = memo(function WireInspector({ wire, onClose, onColor, onRoute, onStraighten, onDelete }: {
  wire: Wire; onClose: () => void; onColor: (c: string) => void; onRoute: () => void; onStraighten: () => void; onDelete: () => void;
}) {
  return (
    <div className="absolute top-3 right-3 z-20 w-64 bg-slate-950/95 border border-slate-700 rounded-xl p-3 shadow-2xl text-xs space-y-2" role="dialog" aria-label="Fio selecionado">
      <div className="flex items-center justify-between">
        <span className="font-bold text-slate-100 flex items-center gap-1.5"><Spline className="w-3.5 h-3.5 text-emerald-400" /> Fio selecionado</span>
        <button onClick={onClose} aria-label="Fechar" className="text-slate-500 hover:text-slate-200"><X className="w-3.5 h-3.5" /></button>
      </div>
      <div className="font-mono text-[11px] text-slate-300">{pinShort(wire.a)} ↔ {pinShort(wire.b)}</div>
      <div className="grid grid-cols-6 gap-1.5">
        {WIRE_COLORS.map((c) => (
          <button key={c.c} title={c.n} aria-label={`Cor ${c.n}`} aria-pressed={wire.color === c.c} onClick={() => onColor(c.c)} className="w-6 h-6 rounded-full border-2"
            style={{ background: c.c, borderColor: wire.color === c.c ? '#ffffff' : '#334155' }} />
        ))}
      </div>
      <div className="grid grid-cols-3 gap-1.5">
        <button onClick={onRoute} title="Desenha o fio em ângulos retos" className="px-1.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-[10px]">Rota em L</button>
        <button onClick={onStraighten} disabled={!wire.pts.length} className="px-1.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 disabled:opacity-30 text-[10px]">Tirar dobras</button>
        <button onClick={onDelete} className="px-1.5 py-1 rounded bg-rose-600 hover:bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center gap-1"><Trash2 className="w-3 h-3" /> Excluir</button>
      </div>
      <p className="text-[10px] text-slate-500 leading-snug">Duplo clique no fio cria uma dobra. Arraste as dobras; duplo clique numa dobra apaga.</p>
    </div>
  );
});

export function PartInspector({ part, onClose, batOn, usb, onBat, onUsb, jumpers, onJumper, robotPos, setRobotPos, motor, onResetLayout }: {
  part: PartId; onClose: () => void; batOn: boolean; usb: boolean; onBat: () => void; onUsb: () => void;
  jumpers: Jumpers; onJumper: (k: JumperKey) => void; robotPos: number; setRobotPos: (v: number) => void;
  motor: { v: number; rpm: number } | null; onResetLayout: () => void;
}) {
  const def = PART_DEFS[part];
  return (
    <div className="absolute top-3 right-3 z-20 w-64 bg-slate-950/95 border border-slate-700 rounded-xl p-3 shadow-2xl text-xs space-y-2" role="dialog" aria-label={def.name}>
      <div className="flex items-center justify-between">
        <span className="font-bold text-slate-100">{def.name}</span>
        <button onClick={onClose} aria-label="Fechar" className="text-slate-500 hover:text-slate-200"><X className="w-3.5 h-3.5" /></button>
      </div>
      <p className="text-[11px] text-slate-400 leading-relaxed">{def.desc}</p>
      {part === 'bat' && (
        <button onClick={onBat} aria-pressed={batOn} className={`w-full py-1.5 rounded font-bold text-[11px] ${batOn ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-300'}`}>Chave: {batOn ? 'LIGADA' : 'DESLIGADA'}</button>
      )}
      {part === 'nano' && (
        <button onClick={onUsb} aria-pressed={usb} className={`w-full py-1.5 rounded font-bold text-[11px] ${usb ? 'bg-cyan-500 text-slate-950' : 'bg-slate-800 text-slate-300'}`}>Cabo USB: {usb ? 'CONECTADO' : 'DESCONECTADO'}</button>
      )}
      {part === 'l298' && (
        <div className="grid grid-cols-3 gap-1.5">
          {(['EN5V', 'ENA', 'ENB'] as const).map((k) => (
            <button key={k} onClick={() => onJumper(k)} aria-pressed={jumpers[k]} className={`py-1.5 rounded text-[10px] font-bold border ${jumpers[k] ? 'bg-amber-500/20 border-amber-500/60 text-amber-300' : 'bg-slate-900 border-slate-700 text-slate-500'}`}>
              {k === 'EN5V' ? '5V-EN' : k}<br />{jumpers[k] ? 'colocado' : 'retirado'}
            </button>
          ))}
        </div>
      )}
      {part === 'qre' && (
        <div className="space-y-1">
          <label htmlFor="insp-tape" className="flex justify-between text-[10px] font-mono text-slate-400"><span>Posição da fita</span><span className="text-cyan-400">{robotPos}</span></label>
          <input id="insp-tape" type="range" min={0} max={7000} step={50} value={robotPos} onChange={(e) => setRobotPos(Number(e.target.value))} className="w-full accent-cyan-400" />
        </div>
      )}
      {motor && <div className="font-mono text-[11px] text-slate-300">Tensão: {fmtV(motor.v)} · {motor.rpm} RPM</div>}
      <button onClick={onResetLayout} className="w-full py-1 rounded bg-slate-900 border border-slate-800 text-slate-400 hover:text-slate-200 text-[10px]">Reorganizar todas as peças</button>
    </div>
  );
}

export function PinTooltip({ pinId, nets, screen, box, running, voltage }: {
  pinId: string; nets: Nets; screen: { x: number; y: number }; box: { w: number; h: number }; running: boolean; voltage: NetVoltage | null;
}) {
  const p = ALL_PINS[pinId];
  const own = pinShort(pinId);
  const mates = Array.from(new Set((nets.members[nets.netOf[pinId]] ?? []).filter((x) => x !== pinId).map(pinShort))).filter((n) => n !== own);
  const left = screen.x + 260 > box.w ? Math.max(4, screen.x - 254) : screen.x + 14;
  const top = screen.y + 150 > box.h ? Math.max(4, screen.y - 140) : screen.y + 14;
  return (
    <div className="absolute z-30 pointer-events-none w-[240px] bg-slate-950/95 border border-cyan-500/40 rounded-lg p-2.5 shadow-2xl text-[11px] space-y-1" style={{ left, top }} role="tooltip">
      <div className="font-bold text-cyan-300">{p.partName} · <span className="font-mono">{p.label}</span></div>
      <div className="text-slate-300 leading-snug">{p.desc}</div>
      <div className="text-slate-400"><span className="text-slate-500">Ligado a:</span> {mates.length ? mates.slice(0, 6).join(', ') : 'nada (livre)'}</div>
      <div className="font-mono text-[10px]">
        {!running ? <span className="text-slate-500">Inicie a simulação para ver a tensão.</span>
          : voltage ? (voltage.pwm != null ? <span className="text-amber-300">PWM {Math.round(voltage.pwm * 100)}% · média {fmtV(voltage.v)}</span> : <span className="text-emerald-300">Tensão: {fmtV(voltage.v)}</span>)
            : <span className="text-slate-500">Sem tensão (ponto flutuante)</span>}
      </div>
    </div>
  );
}
