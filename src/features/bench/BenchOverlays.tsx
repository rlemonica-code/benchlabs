// Painéis flutuantes sobre a área de montagem: multímetro, inspetores e tooltip.
import { memo, type ReactNode } from 'react';
import { Route, Spline, Trash2, X } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { cx } from '../../components/ui/cx';
import { fmtV } from '../../lib/format';
import { WIRE_COLORS, partDef, pinOf, pinShort } from './engine/parts';
import type { BoardId, Frame, JumperKey, Jumpers, NetVoltage, Nets, PartId, Wire } from './engine/types';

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
export function meterReading(meter: MeterState, nets: Nets, frame: Pick<Frame, 'netV'> | null, running: boolean, board: BoardId = 'nano'): MeterReading {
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
  return { text: `${v < 0 ? '−' : ''}${Math.abs(v).toFixed(2).replace('.', ',')} V`, sub: `Entre ${pinShort(meter.red, board)} e ${pinShort(meter.black, board)}${pwm}` };
}

export const Multimeter = memo(function Multimeter({ meter, reading, onMode, onRelease }: { meter: MeterState; reading: MeterReading; onMode: (m: 'V' | 'R') => void; onRelease: () => void }) {
  return (
    <div className="absolute bottom-3 right-3 z-20 w-72 rounded-2xl p-3 shadow-[0_12px_32px_rgb(0_0_0/0.45)] ring-2 ring-[#8a5a10]" style={{ background: 'linear-gradient(170deg, #ffc23d, #e59a12)' }} aria-label="Multímetro">
      <div className="flex justify-between items-center">
        <span className="font-display text-[15px] font-extrabold text-[#3b2604] -skew-x-6">MULTÍMETRO</span>
        <div className="flex bg-[#3b2604]/20 rounded-md p-0.5" role="radiogroup" aria-label="Escala">
          {([['V', 'V ⎓'], ['R', 'Ω bipe']] as const).map(([k, l]) => (
            <button key={k} role="radio" aria-checked={meter.mode === k} onClick={() => onMode(k)} className={cx('h-6 px-2 rounded text-[12px] font-bold', meter.mode === k ? 'bg-[#3b2604] text-sinal' : 'text-[#3b2604]')}>{l}</button>
          ))}
        </div>
      </div>
      <output className="block mt-2 bg-[#a9bc9c] rounded-lg px-3 py-2 font-mono text-right text-[28px] leading-none font-bold text-[#1d2a1a] shadow-[inset_0_2px_6px_rgb(0_0_0/0.35)] tracking-wider" aria-live="polite">{reading.text}</output>
      <div className="text-[12px] text-[#3b2604] mt-2 leading-snug min-h-[32px]">{reading.sub}</div>
      {reading.warn && <div className="text-[12px] text-[#8b1010] font-bold leading-snug">{reading.warn}</div>}
      <div className="mt-2 grid grid-cols-2 gap-1 text-[12px] font-mono">
        <div className="bg-zebra text-white rounded px-1.5 py-0.5 truncate">+ {meter.red ? pinShort(meter.red) : '—'}</div>
        <div className="bg-[#1d1d1d] text-white rounded px-1.5 py-0.5 truncate">COM {meter.black ? pinShort(meter.black) : '—'}</div>
      </div>
      <div className="flex items-center justify-between mt-2">
        <span className="text-[12px] text-[#3b2604]">Próximo clique: <b>{meter.next === 'red' ? 'ponta vermelha' : 'ponta preta'}</b></span>
        <button onClick={onRelease} className="text-[12px] h-6 px-2 rounded bg-[#3b2604] text-sinal font-semibold">Soltar</button>
      </div>
    </div>
  );
});

// ---------------------------------------------------------------------------
// Inspetores
// ---------------------------------------------------------------------------
const CARD = 'absolute top-3 right-3 z-20 w-72 rounded-xl bg-box/95 backdrop-blur ring-1 ring-line p-3.5 shadow-[0_12px_32px_rgb(0_0_0/0.4)] space-y-3';

function CardHead({ title, icon, onClose }: { title: string; icon?: ReactNode; onClose: () => void }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <h3 className="font-display text-[17px] font-bold text-chalk flex items-center gap-2">{icon}{title}</h3>
      <Button size="icon" variant="ghost" onClick={onClose} aria-label="Fechar" icon={<X className="w-4 h-4" />} />
    </div>
  );
}

export const WireInspector = memo(function WireInspector({ wire, board = 'nano', onClose, onColor, onRoute, onStraighten, onDelete }: {
  wire: Wire; board?: BoardId; onClose: () => void; onColor: (c: string) => void; onRoute: () => void; onStraighten: () => void; onDelete: () => void;
}) {
  return (
    <div className={CARD} role="dialog" aria-label="Fio selecionado">
      <CardHead title="Fio selecionado" icon={<Spline className="w-4 h-4 text-cobre" />} onClose={onClose} />
      <p className="font-mono text-[13px] text-chalk">{pinShort(wire.a, board)} <span className="text-dim">↔</span> {pinShort(wire.b, board)}</p>
      <div className="grid grid-cols-6 gap-2">
        {WIRE_COLORS.map((c) => (
          <button key={c.c} title={c.n} aria-label={`Cor ${c.n}`} aria-pressed={wire.color === c.c} onClick={() => onColor(c.c)}
            className={cx('h-6 rounded-full ring-2 transition-transform', wire.color === c.c ? 'ring-chalk scale-110' : 'ring-black/30 hover:scale-105')}
            style={{ background: c.c }} />
        ))}
      </div>
      <div className="grid grid-cols-3 gap-1.5">
        <Button size="xs" variant="outline" onClick={onRoute} title="Desenha o fio em ângulos retos" icon={<Route className="w-3.5 h-3.5" />}>Em L</Button>
        <Button size="xs" variant="outline" onClick={onStraighten} disabled={!wire.pts.length}>Sem dobras</Button>
        <Button size="xs" variant="stop" onClick={onDelete} icon={<Trash2 className="w-3.5 h-3.5" />}>Excluir</Button>
      </div>
      <p className="text-[12px] text-dim leading-snug">Duplo clique no fio cria uma dobra. Arraste as dobras; duplo clique numa dobra apaga.</p>
    </div>
  );
});

export function PartInspector({ part, board = 'nano', onClose, batOn, usb, onBat, onUsb, jumpers, onJumper, robotPos, setRobotPos, motor, onResetLayout }: {
  part: PartId; board?: BoardId; onClose: () => void; batOn: boolean; usb: boolean; onBat: () => void; onUsb: () => void;
  jumpers: Jumpers; onJumper: (k: JumperKey) => void; robotPos: number; setRobotPos: (v: number) => void;
  motor: { v: number; rpm: number } | null; onResetLayout: () => void;
}) {
  const def = partDef(part, board);
  return (
    <div className={CARD} role="dialog" aria-label={def.name}>
      <CardHead title={def.name} onClose={onClose} />
      <p className="text-[13px] text-fog leading-relaxed">{def.desc}</p>
      {part === 'bat' && (
        <Button block variant={batOn ? 'go' : 'outline'} onClick={onBat} aria-pressed={batOn}>Chave {batOn ? 'ligada' : 'desligada'}</Button>
      )}
      {part === 'nano' && (
        <Button block variant={usb ? 'primary' : 'outline'} onClick={onUsb} aria-pressed={usb}>Cabo USB {usb ? 'conectado' : 'desconectado'}</Button>
      )}
      {part === 'l298' && (
        <div className="grid grid-cols-3 gap-1.5">
          {(['EN5V', 'ENA', 'ENB'] as const).map((k) => (
            <button key={k} onClick={() => onJumper(k)} aria-pressed={jumpers[k]}
              className={cx('py-1.5 rounded-md text-[12px] font-semibold ring-1 leading-tight', jumpers[k] ? 'bg-sinal/15 ring-sinal/60 text-sinal' : 'bg-poco ring-line text-dim')}>
              <span className="block font-mono">{k === 'EN5V' ? '5V-EN' : k}</span>{jumpers[k] ? 'colocado' : 'retirado'}
            </button>
          ))}
        </div>
      )}
      {part === 'qre' && (
        <div>
          <label htmlFor="insp-tape" className="flex justify-between text-[13px] text-fog"><span>Posição da fita</span><span className="num text-[16px] font-bold text-chalk">{robotPos}</span></label>
          <input id="insp-tape" type="range" min={0} max={7000} step={50} value={robotPos} onChange={(e) => setRobotPos(Number(e.target.value))} className="w-full accent-chalk" />
        </div>
      )}
      {motor && <p className="text-[13px] text-fog">Tensão <b className="num text-[16px] text-chalk">{fmtV(motor.v)}</b>, <b className="num text-[16px] text-chalk">{motor.rpm}</b> RPM</p>}
      <Button block size="xs" variant="ghost" onClick={onResetLayout}>Reorganizar todas as peças</Button>
    </div>
  );
}

export function PinTooltip({ pinId, board = 'nano', nets, screen, box, running, voltage }: {
  pinId: string; board?: BoardId; nets: Nets; screen: { x: number; y: number }; box: { w: number; h: number }; running: boolean; voltage: NetVoltage | null;
}) {
  const p = pinOf(pinId, board);
  const own = pinShort(pinId, board);
  const mates = Array.from(new Set((nets.members[nets.netOf[pinId]] ?? []).filter((x) => x !== pinId).map((x) => pinShort(x, board)))).filter((n) => n !== own);
  const left = screen.x + 270 > box.w ? Math.max(4, screen.x - 264) : screen.x + 14;
  const top = screen.y + 160 > box.h ? Math.max(4, screen.y - 150) : screen.y + 14;
  return (
    <div className="absolute z-30 pointer-events-none w-[250px] rounded-lg bg-poco/95 ring-1 ring-line p-3 shadow-[0_10px_28px_rgb(0_0_0/0.5)] text-[13px] space-y-1.5" style={{ left, top }} role="tooltip">
      <div className="font-semibold text-chalk">{p.partName} <span className="font-mono text-cobre">{p.label}</span></div>
      <div className="text-fog leading-snug">{p.desc}</div>
      <div className="text-fog"><span className="text-dim">Ligado a</span> {mates.length ? mates.slice(0, 6).join(', ') : 'nada (livre)'}</div>
      <div className="text-[12px]">
        {!running ? <span className="text-dim">Inicie a simulação para ver a tensão.</span>
          : voltage ? (voltage.pwm != null ? <span className="text-sinal">PWM {Math.round(voltage.pwm * 100)}%, média <b className="num text-[15px]">{fmtV(voltage.v)}</b></span> : <span className="text-go">Tensão <b className="num text-[15px]">{fmtV(voltage.v)}</b></span>)
            : <span className="text-dim">Sem tensão (ponto flutuante)</span>}
      </div>
    </div>
  );
}
