import { memo, useRef, type ReactNode } from 'react';
import { Download, Gauge, Maximize, MousePointer2, Play, Power, Redo2, Spline, Square, Trash2, Undo2, Upload, Usb, ZoomIn, ZoomOut } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Segmented } from '../../components/ui/Segmented';
import { cx } from '../../components/ui/cx';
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

const Group = ({ children, label }: { children: ReactNode; label: string }) => (
  <div role="group" aria-label={label} className="flex items-center gap-0.5 rounded-lg bg-poco p-0.5 ring-1 ring-line-soft">{children}</div>
);
const ic = 'w-4 h-4';

/** Chave liga/desliga com LED, como na bancada real. */
function PowerSwitch({ on, onClick, icon, label, color }: { on: boolean; onClick: () => void; icon: ReactNode; label: string; color: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={onClick} title={label}
      className={cx('h-8 pl-2 pr-2.5 rounded-md inline-flex items-center gap-2 text-xs font-semibold ring-1 transition-colors', on ? 'bg-raised ring-line text-chalk' : 'bg-poco ring-line-soft text-fog hover:text-chalk')}>
      <span className={cx('w-2 h-2 rounded-full', on ? color : 'bg-line')} style={on ? { boxShadow: '0 0 8px currentColor' } : undefined} />
      {icon}
      {label}
    </button>
  );
}

export const BenchToolbar = memo(function BenchToolbar(p: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  return (
    <div className="flex items-center gap-1.5 flex-wrap px-3 py-2 border-b border-line-soft bg-box" role="toolbar" aria-label="Ferramentas da bancada">
      {p.running ? (
        <Button variant="stop" size="md" onClick={p.onStop} icon={<Square className={ic} />}>Parar simulação</Button>
      ) : (
        <Button variant="go" size="md" onClick={p.onStart} icon={<Play className={ic} />}>Iniciar simulação</Button>
      )}
      <Segmented
        label="Ferramenta"
        tone="chalk"
        value={p.tool}
        onChange={p.onTool}
        options={[
          { value: 'select', label: 'Fios', icon: <MousePointer2 className="w-3.5 h-3.5" /> },
          { value: 'meter', label: 'Multímetro', icon: <Gauge className="w-3.5 h-3.5" /> },
        ]}
      />
      <div className="flex items-center gap-1 rounded-lg bg-poco px-2 h-8 ring-1 ring-line-soft" role="group" aria-label={p.selectedColor ? 'Cor do fio selecionado' : 'Cor do novo fio'}>
        <span className="hidden 2xl:inline text-[12px] text-fog mr-0.5">{p.selectedColor ? 'Fio' : 'Novo fio'}</span>
        {!p.selectedColor && (
          <button onClick={() => p.onPickColor('auto')} title="Cor automática: preto no GND, vermelho no VCC…" aria-pressed={p.wireColor === 'auto'}
            className={cx('h-5 px-1.5 rounded text-[11px] font-bold', p.wireColor === 'auto' ? 'bg-chalk text-asfalto' : 'text-fog hover:text-chalk')}>auto</button>
        )}
        {WIRE_COLORS.map((c) => {
          const on = (p.selectedColor ?? p.wireColor) === c.c;
          return (
            <button key={c.c} title={c.n} aria-label={`Cor ${c.n}`} aria-pressed={on} onClick={() => p.onPickColor(c.c)}
              className={cx('w-3.5 h-3.5 rounded-full ring-1 transition-transform', on ? 'scale-125 ring-2 ring-chalk' : 'ring-black/40 hover:scale-110')}
              style={{ backgroundColor: c.c }} />
          );
        })}
      </div>
      <Group label="Editar">
        <Button size="icon" variant="ghost" onClick={p.onUndo} disabled={!p.canUndo} title="Desfazer (Ctrl+Z)" aria-label="Desfazer" icon={<Undo2 className={ic} />} />
        <Button size="icon" variant="ghost" onClick={p.onRedo} disabled={!p.canRedo} title="Refazer (Ctrl+Y)" aria-label="Refazer" icon={<Redo2 className={ic} />} />
        <Button size="icon" variant="danger" onClick={p.onDelete} disabled={!p.hasSelection} title="Excluir fio selecionado (Del)" aria-label="Excluir fio selecionado" icon={<Trash2 className={ic} />} />
        <Button size="icon" variant="ghost" onClick={p.onTidy} disabled={!p.hasWires} title="Organizar todos os fios em ângulo reto" aria-label="Organizar fios" icon={<Spline className={ic} />} />
      </Group>
      <Group label="Zoom">
        <Button size="icon" variant="ghost" onClick={() => p.onZoom(1 / 1.2)} title="Afastar" aria-label="Afastar" icon={<ZoomOut className={ic} />} />
        <span className="num w-10 text-center text-[14px] text-fog" aria-live="polite">{Math.round(p.zoom * 100)}%</span>
        <Button size="icon" variant="ghost" onClick={() => p.onZoom(1.2)} title="Aproximar" aria-label="Aproximar" icon={<ZoomIn className={ic} />} />
        <Button size="icon" variant="ghost" onClick={p.onFit} title="Enquadrar tudo" aria-label="Enquadrar tudo" icon={<Maximize className={ic} />} />
      </Group>
      <Group label="Arquivo">
        <Button size="icon" variant="ghost" onClick={p.onExport} disabled={!p.hasWires} title="Baixar a montagem (.json) para continuar em outro computador" aria-label="Exportar montagem" icon={<Download className={ic} />} />
        <Button size="icon" variant="ghost" onClick={() => fileRef.current?.click()} title="Abrir uma montagem salva (.json)" aria-label="Importar montagem" icon={<Upload className={ic} />} />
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
      </Group>
      <div className="flex items-center gap-1.5 ml-auto">
        <PowerSwitch on={p.batOn} onClick={p.onBat} icon={<Power className="w-3.5 h-3.5" />} label="Bateria" color="bg-go text-go" />
        <PowerSwitch on={p.usb} onClick={p.onUsb} icon={<Usb className="w-3.5 h-3.5" />} label="USB" color="bg-[#5ccfd6] text-[#5ccfd6]" />
      </div>
    </div>
  );
});
