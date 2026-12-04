// Desenho SVG das peças da bancada. Componentes puros e memoizados: só
// redesenham quando o estado visível da peça muda (não a cada quadro).
import { memo, type PointerEvent as ReactPointerEvent, type ReactNode, type SVGProps } from 'react';
import type { JumperKey, Jumpers, PartDef } from './engine/types';

export const MONO = 'ui-monospace, SFMono-Regular, Menlo, monospace';
type Anchor = 'start' | 'middle' | 'end';
const stopEv = (e: ReactPointerEvent) => e.stopPropagation();

export function HeaderPad({ x, y, small = false }: { x: number; y: number; small?: boolean }) {
  const s = small ? 5.5 : 7.2;
  return (
    <g pointerEvents="none">
      <rect x={x - s / 2} y={y - s / 2} width={s} height={s} rx={1} fill="#d4a72c" stroke="#8a6d1a" strokeWidth={0.5} />
      <circle cx={x} cy={y} r={small ? 1.2 : 1.7} fill="#3b2f0b" />
    </g>
  );
}

function Led({ x, y, on, color, label, lx = 5, anchor = 'start' }: { x: number; y: number; on: boolean; color: string; label?: string; lx?: number; anchor?: Anchor }) {
  return (
    <g pointerEvents="none">
      {on && <circle cx={x} cy={y} r={6} fill={color} opacity={0.55} filter="url(#ledGlow)" />}
      <rect x={x - 2.4} y={y - 1.7} width={4.8} height={3.4} rx={0.8} fill={on ? color : '#334155'} stroke="#0f172a" strokeWidth={0.4} />
      {label && <text x={x + lx} y={y + 2} fontSize={4.6} fill="#cbd5e1" textAnchor={anchor} fontFamily={MONO}>{label}</text>}
    </g>
  );
}

export function DamageMark({ x, y }: { x: number; y: number }) {
  const pts = Array.from({ length: 16 }, (_, i) => {
    const r = i % 2 === 0 ? 16 : 7;
    const a = (Math.PI * 2 * i) / 16;
    return `${x + Math.cos(a) * r},${y + Math.sin(a) * r}`;
  }).join(' ');
  return (
    <g pointerEvents="none">
      <circle cx={x} cy={y} r={24} fill="#ef4444" opacity={0.25} className="bench-blink" />
      <polygon points={pts} fill="#fbbf24" stroke="#b91c1c" strokeWidth={1.2} />
      <text x={x} y={y + 4} fontSize={11} textAnchor="middle" fontWeight={900} fill="#7f1d1d">!</text>
      <text x={x} y={y + 30} fontSize={8} textAnchor="middle" fontWeight={900} fill="#fecaca" stroke="#450a0a" strokeWidth={2} paintOrder="stroke">QUEIMADO</text>
    </g>
  );
}

export const NanoGraphic = memo(function NanoGraphic({ def, pwr, l, tx, usb, onUsb, esp = false }: { def: PartDef; pwr: boolean; l: boolean; tx: boolean; usb: boolean; onUsb: () => void; esp?: boolean }) {
  const W = def.w, H = def.h;
  // Nano ESP32: placa verde-azulada, USB-C e módulo blindado no lugar do chip ATmega
  const pcb = esp ? '#0b6e73' : '#0e5aa7', edge = esp ? '#06484c' : '#083b70';
  return (
    <g>
      {usb && (
        <g pointerEvents="none">
          <path d="M 48 -24 C 48 -62 28 -72 4 -100" stroke="#0f172a" strokeWidth={10} fill="none" strokeLinecap="round" />
          <path d="M 48 -24 C 48 -62 28 -72 4 -100" stroke="#475569" strokeWidth={6.5} fill="none" strokeLinecap="round" />
          <rect x={36} y={-32} width={24} height={20} rx={3} fill="#334155" stroke="#0f172a" />
          <text x={48} y={-19} fontSize={5} textAnchor="middle" fill="#cbd5e1" fontFamily={MONO}>USB</text>
        </g>
      )}
      <rect x={0} y={0} width={W} height={H} rx={5} fill={pcb} stroke={edge} strokeWidth={1.5} />
      <rect x={3} y={3} width={W - 6} height={H - 6} rx={3} fill="none" stroke="#7fb8f0" strokeOpacity={0.3} strokeWidth={0.8} />
      <g onPointerDown={stopEv} onClick={onUsb} style={{ cursor: 'pointer' }} role="button" aria-label={usb ? 'Desconectar cabo USB' : 'Conectar cabo USB'}>
        <title>{usb ? 'Clique para DESCONECTAR o cabo USB' : 'Clique para CONECTAR o cabo USB (alimenta a placa pela USB)'}</title>
        {esp ? (
          <>
            <rect x={37} y={-8} width={22} height={18} rx={4} fill="#d1d5db" stroke={usb ? '#22d3ee' : '#9ca3af'} strokeWidth={usb ? 1.4 : 1} />
            <rect x={41} y={-4} width={14} height={5} rx={2.5} fill="#4b5563" />
          </>
        ) : (
          <>
            <rect x={33} y={-10} width={30} height={22} rx={2} fill="#d1d5db" stroke={usb ? '#22d3ee' : '#9ca3af'} strokeWidth={usb ? 1.4 : 1} />
            <rect x={38} y={-6} width={20} height={7} rx={1} fill="#4b5563" />
          </>
        )}
      </g>
      {def.pins.map((p) => <HeaderPad key={p.key} x={p.x} y={p.y} />)}
      {def.pins.map((p) => (
        <text key={`t${p.key}`} x={p.x < W / 2 ? 16 : W - 16} y={p.y + 2.2} fontSize={6.2} fontWeight={700} fill="#e0f2fe"
          textAnchor={p.x < W / 2 ? 'start' : 'end'} fontFamily={MONO} pointerEvents="none">{p.label}</text>
      ))}
      <Led x={38} y={20} on={tx} color="#fbbf24" label="TX" lx={-4} anchor="end" />
      <Led x={38} y={27} on={false} color="#fbbf24" label="RX" lx={-4} anchor="end" />
      <Led x={58} y={20} on={pwr} color="#22c55e" label="ON" />
      <Led x={58} y={27} on={l} color="#f59e0b" label="L" />
      <g pointerEvents="none">
        <rect x={41} y={46} width={14} height={14} rx={2} fill="#e5e7eb" stroke="#9ca3af" />
        <circle cx={48} cy={53} r={4} fill="#9ca3af" />
        <rect x={42} y={76} width={12} height={6} rx={3} fill="#cbd5e1" stroke="#94a3b8" strokeWidth={0.5} />
        {esp ? (
          <g>
            <rect x={30} y={98} width={36} height={44} rx={2} fill="#c7ccd3" stroke="#8b95a1" />
            <rect x={34} y={102} width={28} height={36} rx={1} fill="none" stroke="#9aa3ae" strokeWidth={0.6} />
            <text x={48} y={123} fill="#3f4752" fontSize={5} fontWeight={800} textAnchor="middle" fontFamily={MONO}>ESP32-S3</text>
          </g>
        ) : (
          <g transform="translate(48 120) rotate(45)">
            <rect x={-13} y={-13} width={26} height={26} rx={1.5} fill="#111827" stroke="#374151" />
            <circle cx={-8} cy={-8} r={1.4} fill="#374151" />
          </g>
        )}
        <text x={48} y={166} fill="#e0f2fe" fontSize={esp ? 8 : 9} fontWeight={900} textAnchor="middle" fontFamily={MONO}>{esp ? 'NANO ESP32' : 'NANO'}</text>
        <text x={48} y={175} fill={esp ? '#99f6e4' : '#93c5fd'} fontSize={5} textAnchor="middle" fontFamily={MONO}>{esp ? '3,3 V · Wi-Fi · BLE' : 'ATmega328P'}</text>
        {[0, 1, 2].map((r) => [0, 1].map((c) => <circle key={`${r}${c}`} cx={43 + c * 10} cy={188 + r * 8} r={2} fill="#d4a72c" />))}
      </g>
    </g>
  );
});

const l298Txt = (x: number, y: number, t: string, anchor: Anchor = 'middle', size = 5.6, fill = '#fee2e2') => (
  <text x={x} y={y} fontSize={size} textAnchor={anchor} fill={fill} fontWeight={700} fontFamily={MONO} pointerEvents="none">{t}</text>
);
const l298Term = (x: number, y: number, w: number, h: number) => <rect x={x} y={y} width={w} height={h} rx={2} fill="#1d4ed8" stroke="#1e3a8a" />;
const l298Screw = (cx: number, cy: number) => (
  <g key={`s${cx}-${cy}`}>
    <circle cx={cx} cy={cy} r={5.5} fill="#cbd5e1" stroke="#64748b" />
    <line x1={cx - 3.5} y1={cy} x2={cx + 3.5} y2={cy} stroke="#475569" strokeWidth={1.4} />
  </g>
);

export const L298Graphic = memo(function L298Graphic({ def, jumpers, onJumper, pwr }: { def: PartDef; jumpers: Jumpers; onJumper: (k: JumperKey) => void; pwr: boolean }) {
  const W = def.w;
  const jumper = (k: JumperKey, title: string, children: ReactNode) => (
    <g key={`j${k}`} onPointerDown={stopEv} onClick={() => onJumper(k)} style={{ cursor: 'pointer' }} role="button" aria-label={title}>
      <title>{title}</title>
      {children}
    </g>
  );
  return (
    <g>
      <rect x={0} y={0} width={W} height={def.h} rx={6} fill="#b91c1c" stroke="#7f1d1d" strokeWidth={1.5} />
      <g pointerEvents="none">
        <rect x={46} y={-22} width={84} height={84} rx={3} fill="#0b0f17" stroke="#000" />
        {Array.from({ length: 10 }, (_, i) => <rect key={i} x={49 + i * 8} y={-22} width={4} height={84} fill="#1f2937" />)}
      </g>
      {l298Txt(88, 74, 'L298N DUAL H-BRIDGE', 'middle', 6, '#fecaca')}
      {l298Term(0, 76, 20, 44)}{l298Screw(12, 88)}{l298Screw(12, 108)}
      {l298Txt(24, 90, 'OUT1', 'start')}{l298Txt(24, 110, 'OUT2', 'start')}{l298Txt(12, 70, 'MOTOR A')}
      {l298Term(156, 76, 20, 44)}{l298Screw(164, 88)}{l298Screw(164, 108)}
      {l298Txt(152, 90, 'OUT3', 'end')}{l298Txt(152, 110, 'OUT4', 'end')}{l298Txt(164, 70, 'MOTOR B')}
      <g pointerEvents="none">
        <circle cx={70} cy={130} r={10} fill="#1e293b" stroke="#64748b" />
        <path d="M 62 124 A 10 10 0 0 1 78 124" stroke="#94a3b8" strokeWidth={2} fill="none" />
        <rect x={100} y={121} width={18} height={13} rx={1} fill="#111827" />
      </g>
      {l298Txt(70, 145, '470µF', 'middle', 4.6)}{l298Txt(109, 140, '78M05', 'middle', 4.6)}
      {l298Term(10, 160, 68, 30)}{l298Screw(22, 172)}{l298Screw(44, 172)}{l298Screw(66, 172)}
      {l298Txt(22, 156, '12V')}{l298Txt(44, 156, 'GND')}{l298Txt(66, 156, '5V')}
      {jumper('EN5V', jumpers.EN5V ? 'Jumper 5V-EN COLOCADO: o regulador gera 5V no borne 5V. Clique para retirar.' : 'Jumper 5V-EN RETIRADO: o borne 5V vira entrada. Clique para colocar.', (
        <>
          <rect x={10} y={127} width={28} height={20} fill="transparent" />
          <HeaderPad x={18} y={138} small /><HeaderPad x={30} y={138} small />
          {jumpers.EN5V && <rect x={13} y={133} width={22} height={10} rx={2} fill="#111827" stroke="#facc15" strokeWidth={0.7} />}
          {l298Txt(24, 129, '5V-EN', 'middle', 5)}
        </>
      ))}
      {['ENA', 'IN1', 'IN2', 'IN3', 'IN4', 'ENB'].map((k, i) => <g key={`lb${k}`}>{l298Txt(100 + i * 12, 163, k, 'middle', 5)}</g>)}
      {([['ENA', 100], ['ENB', 160]] as const).map(([k, x]) => jumper(k, jumpers[k] ? `Jumper ${k} COLOCADO (motor sempre a 100%). Clique para retirar e controlar pelo PWM do Nano.` : `Jumper ${k} RETIRADO. Clique para colocar.`, (
        <>
          <rect x={x - 7} y={166} width={14} height={12} fill="transparent" />
          <HeaderPad x={x} y={172} small />
          {jumpers[k] && <rect x={x - 5.5} y={166} width={11} height={14} rx={1.5} fill="#111827" stroke="#facc15" strokeWidth={0.7} />}
        </>
      )))}
      {def.pins.filter((p) => p.y === 184).map((p) => <HeaderPad key={p.key} x={p.x} y={p.y} />)}
      <Led x={150} y={140} on={pwr} color="#ef4444" label="PWR" lx={-4} anchor="end" />
    </g>
  );
});

export const QreGraphic = memo(function QreGraphic({ def, robotPos, emit, phys, onTapeDown }: { def: PartDef; robotPos: number; emit: boolean; phys: number[] | null; onTapeDown: (e: ReactPointerEvent<SVGGElement>) => void }) {
  const W = def.w;
  const tapeX = 35 + (robotPos / 1000) * 50;
  return (
    <g>
      <g onPointerDown={onTapeDown} style={{ cursor: 'ew-resize' }}>
        <title>Arraste para mover a fita preta sob os sensores</title>
        <rect x={0} y={-42} width={W} height={34} rx={4} fill="#e2e8f0" stroke="#94a3b8" />
        <rect x={tapeX - 14} y={-42} width={28} height={34} fill="#0b0f17" />
        <text x={6} y={-33} fontSize={6} fill="#475569" fontFamily={MONO} pointerEvents="none">PISO · arraste a fita preta ↔</text>
        <text x={W - 6} y={-33} fontSize={6} fill="#475569" textAnchor="end" fontFamily={MONO} pointerEvents="none">posição {robotPos}</text>
      </g>
      <rect x={0} y={0} width={W} height={def.h} rx={5} fill="#101826" stroke="#0891b2" strokeWidth={1.5} />
      {Array.from({ length: 8 }, (_, i) => {
        const cx = 35 + i * 50;
        return (
          <g key={i} pointerEvents="none">
            {emit && <circle cx={cx - 4} cy={15} r={7} fill="#a855f7" opacity={0.5} filter="url(#ledGlow)" />}
            <rect x={cx - 10} y={7} width={20} height={16} rx={2} fill="#0a0a0a" stroke="#374151" />
            <circle cx={cx - 4} cy={15} r={2.8} fill={emit ? '#d8b4fe' : '#3b0764'} />
            <circle cx={cx + 4} cy={15} r={2.8} fill="#0f172a" stroke="#475569" strokeWidth={0.6} />
            <text x={cx} y={32} fontSize={6} fill="#67e8f9" textAnchor="middle" fontFamily={MONO} fontWeight={700}>S{i + 1}</text>
            {phys && (
              <g>
                <rect x={cx - 10} y={35} width={20} height={3} rx={1} fill="#1e293b" />
                <rect x={cx - 10} y={35} width={(phys[i] / 1000) * 20} height={3} rx={1} fill="#22d3ee" />
              </g>
            )}
          </g>
        );
      })}
      <text x={10} y={52} fontSize={8} fill="#e2e8f0" fontWeight={900} fontFamily={MONO} pointerEvents="none">QRE-8D</text>
      <text x={10} y={60} fontSize={5} fill="#94a3b8" fontFamily={MONO} pointerEvents="none">DIGITAL · RC</text>
      <text x={W - 10} y={52} fontSize={7} fill="#e2e8f0" fontWeight={800} textAnchor="end" fontFamily={MONO} pointerEvents="none">ROBOCORE</text>
      {def.pins.map((p) => (
        <g key={p.key}>
          <HeaderPad x={p.x} y={p.y} />
          <text x={p.x} y={p.y - 7} fontSize={5} textAnchor="middle" fill="#e0f2fe" fontWeight={700} fontFamily={MONO} pointerEvents="none">{p.label}</text>
        </g>
      ))}
    </g>
  );
});

export const BatteryGraphic = memo(function BatteryGraphic({ def, on, onToggle }: { def: PartDef; on: boolean; onToggle: () => void }) {
  return (
    <g>
      <g pointerEvents="none">
        <rect x={14} y={-6} width={52} height={14} rx={2} fill="#f8fafc" stroke="#94a3b8" />
        <path d="M 26 8 L 26 16" stroke="#dc2626" strokeWidth={3} />
        <path d="M 54 8 L 54 16" stroke="#111827" strokeWidth={3} />
        <rect x={0} y={14} width={def.w} height={def.h - 14} rx={6} fill="#0f172a" stroke="#334155" />
        {([[22, '#2563eb'], [52, '#0d9488']] as const).map(([y, c], i) => (
          <g key={i}>
            <rect x={8} y={y} width={108} height={24} rx={11} fill={c} stroke="#0b1220" />
            <rect x={116} y={y + 7} width={5} height={10} rx={1} fill="#cbd5e1" />
            <text x={60} y={y + 15} fontSize={7} fill="#f8fafc" textAnchor="middle" fontWeight={800} fontFamily={MONO}>18650 · 3,7V</text>
          </g>
        ))}
        <text x={140} y={86} fontSize={8} fill="#fbbf24" textAnchor="middle" fontWeight={900} fontFamily={MONO}>7,4V</text>
      </g>
      <g onPointerDown={stopEv} onClick={onToggle} style={{ cursor: 'pointer' }} role="switch" aria-checked={on} aria-label="Chave da bateria">
        <title>{on ? 'Bateria LIGADA — clique para desligar' : 'Bateria DESLIGADA — clique para ligar'}</title>
        <rect x={127} y={22} width={26} height={40} rx={4} fill="#1e293b" stroke={on ? '#22c55e' : '#64748b'} strokeWidth={1.4} />
        <rect x={132} y={on ? 26 : 42} width={16} height={16} rx={2} fill={on ? '#22c55e' : '#94a3b8'} />
        <text x={140} y={on ? 37 : 53} fontSize={5.5} textAnchor="middle" fontWeight={900} fill="#0f172a" fontFamily={MONO}>{on ? 'ON' : 'OFF'}</text>
        <circle cx={140} cy={70} r={2.6} fill={on ? '#22c55e' : '#334155'} />
        {on && <circle cx={140} cy={70} r={6} fill="#22c55e" opacity={0.5} filter="url(#ledGlow)" />}
      </g>
      <text x={26} y={-10} fontSize={6} textAnchor="middle" fill="#fca5a5" fontWeight={800} fontFamily={MONO} pointerEvents="none">+</text>
      <text x={54} y={-10} fontSize={6} textAnchor="middle" fill="#cbd5e1" fontWeight={800} fontFamily={MONO} pointerEvents="none">−</text>
    </g>
  );
});

export function MotorGraphic({ def, angle, rpm, running }: { def: PartDef; angle: number; rpm: number; running: boolean }) {
  const m = !!def.mirror, W = def.w;
  const mx = (x: number) => (m ? W - x : x);
  const R = (x: number, y: number, w: number, h: number, props: SVGProps<SVGRectElement>) => <rect x={m ? W - x - w : x} y={y} width={w} height={h} {...props} />;
  const dirTxt = rpm > 0 ? '▲ FRENTE' : rpm < 0 ? '▼ RÉ' : 'parado';
  return (
    <g>
      <g pointerEvents="none">
        {R(56, 22, 76, 34, { rx: 3, fill: '#facc15', stroke: '#a16207' })}
        {R(132, 25, 20, 28, { rx: 4, fill: '#cbd5e1', stroke: '#64748b' })}
        {R(151, 28, 7, 6, { fill: '#d97706' })}
        {R(151, 44, 7, 6, { fill: '#d97706' })}
        <text x={mx(96)} y={42} fontSize={7} textAnchor="middle" fill="#713f12" fontWeight={800} fontFamily={MONO}>TT 1:48</text>
        <text x={mx(144)} y={22} fontSize={5} textAnchor="middle" fill="#fde68a" fontFamily={MONO}>M+</text>
        <text x={mx(144)} y={60} fontSize={5} textAnchor="middle" fill="#fde68a" fontFamily={MONO}>M−</text>
        <g transform={`translate(${mx(34)} 39) rotate(${angle})`}>
          <circle r={34} fill="#111827" stroke="#000" />
          {Array.from({ length: 18 }, (_, i) => <rect key={i} x={-2} y={-34} width={4} height={5} fill="#374151" transform={`rotate(${i * 20})`} />)}
          <circle r={24} fill="#facc15" stroke="#a16207" />
          {Array.from({ length: 6 }, (_, i) => <rect key={i} x={-2.5} y={-23} width={5} height={23} fill="#ca8a04" transform={`rotate(${i * 60})`} />)}
          <circle r={6} fill="#a16207" />
          <circle r={2} fill="#111" />
        </g>
      </g>
      {running && (
        <text x={W / 2} y={-6} fontSize={8.5} textAnchor="middle" fontWeight={900} fontFamily={MONO} pointerEvents="none"
          fill={rpm > 0 ? '#4ade80' : rpm < 0 ? '#f87171' : '#94a3b8'}>{dirTxt}{rpm !== 0 ? ` · ${Math.abs(rpm)} RPM` : ''}</text>
      )}
    </g>
  );
}

export const RailGraphic = memo(function RailGraphic({ def }: { def: PartDef }) {
  return (
    <g>
      <rect width={def.w} height={def.h} rx={4} fill="#f1f5f9" stroke="#cbd5e1" />
      <line x1={10} y1={5} x2={def.w - 10} y2={5} stroke="#dc2626" strokeWidth={1.5} />
      <line x1={10} y1={47} x2={def.w - 10} y2={47} stroke="#2563eb" strokeWidth={1.5} />
      <text x={8} y={18} fill="#dc2626" fontSize={11} fontWeight={900} pointerEvents="none">+</text>
      <text x={8} y={42} fill="#2563eb" fontSize={11} fontWeight={900} pointerEvents="none">−</text>
      {def.pins.map((p) => <rect key={p.key} x={p.x - 2.6} y={p.y - 2.6} width={5.2} height={5.2} rx={1} fill="#334155" pointerEvents="none" />)}
      <text x={def.w / 2} y={29} textAnchor="middle" fontSize={5.6} fill="#64748b" fontWeight={700} fontFamily={MONO} pointerEvents="none">BARRAMENTO DE ALIMENTAÇÃO</text>
    </g>
  );
});
