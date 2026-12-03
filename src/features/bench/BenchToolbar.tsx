import { memo, useRef } from 'react';
import { Download, Gauge, Maximize, MousePointer2, Play, Power, Redo2, Spline, Square, Trash2, Undo2, Upload, Usb, ZoomIn, ZoomOut } from 'lucide-react';
import { WIRE_COLORS } from './engine/parts';

export type Tool = 'select' | 'meter';

interface Props {
  running: boolean;
  onStart: () => void;
  onStop: () => void;
  tool: Tool;
  onTool: (t: Tool) => void;
  /** Cor do fio selecionado (se houver) — a paleta passa a recolorir esse fio. */
  selectedColor: string | null;
  wireColor: string;
  onPickColor: (c: string) => void;
  canUndo: boolean;
  canRedo: boolean;
  hasSelection: boolean;
  hasWires: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onDelete: () => void;
  onTidy: () => void;
  zoom: number;
  onZoom: (f: number) => void;
  onFit: () => void;
  batOn: boolean;
  usb: boolean;
  onBat: () => void;
  onUsb: () => void;
  onExport: () => void;
  onImport: (file: File) => void;
}

const btn = 'p-1.5 rounded text-slate-300 hover:bg-slate-800 disabled:opacity-30';

export const BenchToolbar = memo(function BenchToolbar(p: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  return (
    <div className="flex items-center gap-2 flex-wrap px-3 py-2 border-b border-slate-800 bg-[#0c121e]" role="toolbar" aria-label="Ferramentas da bancada">
      {p.running ? (
        <button onClick={p.onStop} className="px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 bg-rose-500 hover:bg-rose-400 text-slate-950">
          <Square className="w-3.5 h-3.5" /> Parar simulação
        </button>
      ) : (
        <button onClick={p.onStart} className="px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow shadow-emerald-900/50">
          <Play className="w-3.5 h-3.5" /> Iniciar simulação
        </button>
      )}
      <div className="flex items-center bg-slate-900 p-0.5 rounded-lg border border-slate-800 text-[11px]" role="radiogroup" aria-label="Ferramenta">
        <button role="radio" aria-checked={p.tool === 'select'} onClick={() => p.onTool('select')} className={`px-2 py-1 rounded-md flex items-center gap-1 ${p.tool === 'select' ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-slate-200'}`}>
          <MousePointer2 className="w-3.5 h-3.5" /> Fios
        </button>
        <button role="radio" aria-checked={p.tool === 'meter'} onClick={() => p.onTool('meter')} className={`px-2 py-1 rounded-md flex items-center gap-1 ${p.tool === 'meter' ? 'bg-amber-500 text-slate-950 font-bold' : 'text-slate-400 hover:text-slate-200'}`}>
          <Gauge className="w-3.5 h-3.5" /> Multímetro
        </button>
      </div>
      <div className="flex items-center gap-1.5 bg-slate-900 px-2 py-1 rounded-lg border border-slate-800">
        <span className="text-[10px] text-slate-400">{p.selectedColor ? 'Cor do fio:' : 'Novo fio:'}</span>
        {!p.selectedColor && (
          <button onClick={() => p.onPickColor('auto')} title="Cor automática: preto p/ GND, vermelho p/ VCC, etc." aria-pressed={p.wireColor === 'auto'}
            className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${p.wireColor === 'auto' ? 'bg-gradient-to-r from-rose-500 via-amber-400 to-cyan-400 text-slate-950' : 'bg-slate-800 text-slate-400'}`}>AUTO</button>
        )}
        {WIRE_COLORS.map((c) => {
          const on = (p.selectedColor ?? p.wireColor) === c.c;
          return (
            <button key={c.c} title={c.n} aria-label={`Cor ${c.n}`} aria-pressed={on} onClick={() => p.onPickColor(c.c)}
              className={`w-3.5 h-3.5 rounded-full border transition-transform ${on ? 'scale-125 ring-2 ring-white border-white' : 'border-slate-600 hover:scale-110'}`}
              style={{ backgroundColor: c.c }} />
          );
        })}
      </div>
      <div className="flex items-center gap-0.5 bg-slate-900 p-0.5 rounded-lg border border-slate-800">
        <button onClick={p.onUndo} disabled={!p.canUndo} title="Desfazer (Ctrl+Z)" aria-label="Desfazer" className={btn}><Undo2 className="w-3.5 h-3.5" /></button>
        <button onClick={p.onRedo} disabled={!p.canRedo} title="Refazer (Ctrl+Y)" aria-label="Refazer" className={btn}><Redo2 className="w-3.5 h-3.5" /></button>
        <button onClick={p.onDelete} disabled={!p.hasSelection} title="Excluir fio selecionado (Del)" aria-label="Excluir fio selecionado" className="p-1.5 rounded text-slate-300 hover:bg-rose-950 hover:text-rose-300 disabled:opacity-30"><Trash2 className="w-3.5 h-3.5" /></button>
        <button onClick={p.onTidy} disabled={!p.hasWires} title="Organizar todos os fios em ângulo reto (depois de mover peças)" aria-label="Organizar fios" className={btn}><Spline className="w-3.5 h-3.5" /></button>
      </div>
      <div className="flex items-center gap-0.5 bg-slate-900 p-0.5 rounded-lg border border-slate-800">
        <button onClick={() => p.onZoom(1 / 1.2)} title="Afastar" aria-label="Afastar" className={btn}><ZoomOut className="w-3.5 h-3.5" /></button>
        <span className="text-[10px] font-mono text-slate-400 w-9 text-center" aria-live="polite">{Math.round(p.zoom * 100)}%</span>
        <button onClick={() => p.onZoom(1.2)} title="Aproximar" aria-label="Aproximar" className={btn}><ZoomIn className="w-3.5 h-3.5" /></button>
        <button onClick={p.onFit} title="Enquadrar tudo" aria-label="Enquadrar tudo" className={btn}><Maximize className="w-3.5 h-3.5" /></button>
      </div>
      <div className="flex items-center gap-0.5 bg-slate-900 p-0.5 rounded-lg border border-slate-800">
        <button onClick={p.onExport} disabled={!p.hasWires} title="Baixar a montagem (.json) para continuar em outro computador" aria-label="Exportar montagem" className={btn}><Download className="w-3.5 h-3.5" /></button>
        <button onClick={() => fileRef.current?.click()} title="Abrir uma montagem salva (.json)" aria-label="Importar montagem" className={btn}><Upload className="w-3.5 h-3.5" /></button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) p.onImport(f);
            e.target.value = '';
          }}
        />
      </div>
      <div className="flex items-center gap-1.5 ml-auto">
        <button onClick={p.onBat} title="Chave da bateria" aria-pressed={p.batOn}
          className={`px-2 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 border ${p.batOn ? 'bg-emerald-500/20 border-emerald-500/60 text-emerald-300' : 'bg-slate-900 border-slate-700 text-slate-400'}`}>
          <Power className="w-3.5 h-3.5" /> Bateria {p.batOn ? 'ON' : 'OFF'}
        </button>
        <button onClick={p.onUsb} title="Cabo USB do Nano" aria-pressed={p.usb}
          className={`px-2 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 border ${p.usb ? 'bg-cyan-500/20 border-cyan-500/60 text-cyan-300' : 'bg-slate-900 border-slate-700 text-slate-400'}`}>
          <Usb className="w-3.5 h-3.5" /> USB {p.usb ? 'ON' : 'OFF'}
        </button>
      </div>
    </div>
  );
});
