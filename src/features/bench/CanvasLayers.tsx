// Camadas do SVG da bancada separadas e memoizadas: durante a simulação
// (60 quadros/s) só redesenham quando algo visível delas muda.
import { memo, type PointerEvent as RPE, type MouseEvent as RME } from 'react';
import { ALL_PINS, PIN_IDS } from './engine/parts';
import { pinWorld, shadeColor, wirePathD } from './engine/wires';
import type { Nets, PartPositions, Wire } from './engine/types';

/** Estado elétrico de cada rede para a animação de corrente: 1 = lógica, 2 = potência (> 6V). */
export type FlowMap = Record<string, 1 | 2>;

interface WireLayerProps {
  wires: Wire[];
  pos: PartPositions;
  netOf: Record<string, string>;
  selWire: string | null;
  blinkNets: Set<string>;
  flow: FlowMap;
  onWireDown: (e: RPE<SVGGElement>, id: string) => void;
  onWireDouble: (e: RME<SVGGElement>, id: string) => void;
  onWpDown: (e: RPE<SVGRectElement>, id: string, idx: number) => void;
  onWpDouble: (e: RME<SVGRectElement>, id: string, idx: number) => void;
}

export const WireLayer = memo(function WireLayer({ wires, pos, netOf, selWire, blinkNets, flow, onWireDown, onWireDouble, onWpDown, onWpDouble }: WireLayerProps) {
  return (
    <g>
      {wires.map((w) => {
        const A = pinWorld(w.a, pos), B = pinWorld(w.b, pos);
        const d = wirePathD(A, ALL_PINS[w.a].dir, B, ALL_PINS[w.b].dir, w.pts);
        const sel = selWire === w.id;
        const net = netOf[w.a];
        const live = flow[net];
        const edge = shadeColor(w.color);
        return (
          <g key={w.id} onPointerDown={(e) => onWireDown(e, w.id)} onDoubleClick={(e) => onWireDouble(e, w.id)} style={{ cursor: 'pointer' }}>
            <path d={d} stroke="transparent" strokeWidth={12} fill="none" />
            {sel && <path d={d} stroke="#fde047" strokeWidth={9} strokeOpacity={0.55} fill="none" strokeLinecap="round" strokeLinejoin="round" />}
            <path d={d} stroke={edge} strokeWidth={5.4} fill="none" strokeLinecap="round" strokeLinejoin="round" />
            <path d={d} stroke={w.color} strokeWidth={3.6} fill="none" strokeLinecap="round" strokeLinejoin="round" />
            <path d={d} stroke="#ffffff" strokeOpacity={0.25} strokeWidth={1} fill="none" strokeLinecap="round" strokeLinejoin="round" pointerEvents="none" />
            {blinkNets.has(net) && <path d={d} stroke="#ef4444" strokeWidth={6} fill="none" strokeLinecap="round" className="bench-blink" pointerEvents="none" />}
            {live && (
              <path d={d} stroke={live === 2 ? '#fdba74' : '#fef9c3'} strokeOpacity={0.9} strokeWidth={1.6} strokeDasharray="3 7" fill="none" className="bench-flow" pointerEvents="none" />
            )}
            <circle cx={A.x} cy={A.y} r={3} fill={w.color} stroke={edge} strokeWidth={1} />
            <circle cx={B.x} cy={B.y} r={3} fill={w.color} stroke={edge} strokeWidth={1} />
            {sel && w.pts.map((p, i) => (
              <rect key={i} x={p.x - 4} y={p.y - 4} width={8} height={8} rx={1.5} fill="#fff" stroke="#0f172a" strokeWidth={1.2}
                style={{ cursor: 'move' }} onPointerDown={(e) => onWpDown(e, w.id, i)} onDoubleClick={(e) => onWpDouble(e, w.id, i)} />
            ))}
          </g>
        );
      })}
    </g>
  );
});

interface PinLayerProps {
  pos: PartPositions;
  nets: Nets;
  hoverPin: string | null;
  drawingFrom: string | null;
  meterMode: boolean;
  onPinDown: (e: RPE<SVGCircleElement>, id: string) => void;
  onPinUp: (e: RPE<SVGCircleElement>, id: string) => void;
  onHover: (id: string, entering: boolean) => void;
}

export const PinLayer = memo(function PinLayer({ pos, nets, hoverPin, drawingFrom, meterMode, onPinDown, onPinUp, onHover }: PinLayerProps) {
  const hoverNet = hoverPin ? nets.netOf[hoverPin] : null;
  const hoverNetSize = hoverNet ? (nets.members[hoverNet]?.length ?? 0) : 0;
  return (
    <g>
      {PIN_IDS.map((id) => {
        const P = pinWorld(id, pos);
        const isHover = hoverPin === id;
        const mate = hoverNetSize > 1 && nets.netOf[id] === hoverNet && !isHover;
        const isStart = drawingFrom === id;
        return (
          <g key={id}>
            {mate && <circle cx={P.x} cy={P.y} r={5.6} fill="#4ade80" fillOpacity={0.2} stroke="#4ade80" strokeWidth={1.6} pointerEvents="none" />}
            {(isHover || isStart) && <circle cx={P.x} cy={P.y} r={6.8} fill="#22d3ee" fillOpacity={0.25} stroke="#22d3ee" strokeWidth={1.8} pointerEvents="none" />}
            <circle
              data-pin={id}
              cx={P.x}
              cy={P.y}
              r={6}
              fill="transparent"
              style={{ cursor: meterMode ? 'cell' : 'crosshair' }}
              onPointerDown={(e) => onPinDown(e, id)}
              onPointerUp={(e) => onPinUp(e, id)}
              onPointerEnter={() => onHover(id, true)}
              onPointerLeave={() => onHover(id, false)}
            />
          </g>
        );
      })}
    </g>
  );
});
