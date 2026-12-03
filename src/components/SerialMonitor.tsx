import { memo, useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { Send, Trash2 } from 'lucide-react';
import { useSerial, useSerialLogs } from '../state/serial';

const COLOR = { tx: 'text-[#5ccfd6]', sys: 'text-sinal/90', rx: 'text-chalk/90' } as const;

/** Monitor Serial com auto-rolagem inteligente e histórico de comandos (↑/↓). */
export const SerialMonitor = memo(function SerialMonitor({ heightClass = 'h-36' }: { heightClass?: string }) {
  const logs = useSerialLogs();
  const { send, clear } = useSerial();
  const [input, setInput] = useState('');
  const [history, setHistory] = useState<string[]>([]);
  const [hIdx, setHIdx] = useState(-1);
  const boxRef = useRef<HTMLDivElement>(null);
  const stick = useRef(true);

  // Só rola sozinho se o aluno já estava no fim (não "puxa" quem está lendo o histórico)
  useEffect(() => {
    const el = boxRef.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [logs]);

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cmd = input.trim();
    if (!cmd) return;
    send(cmd);
    setHistory((h) => [cmd, ...h.filter((x) => x !== cmd)].slice(0, 30));
    setHIdx(-1);
    setInput('');
    stick.current = true;
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowUp' && history.length) {
      e.preventDefault();
      const i = Math.min(history.length - 1, hIdx + 1);
      setHIdx(i);
      setInput(history[i]);
    } else if (e.key === 'ArrowDown' && hIdx >= 0) {
      e.preventDefault();
      const i = hIdx - 1;
      setHIdx(i);
      setInput(i >= 0 ? history[i] : '');
    }
  };

  return (
    <div className="space-y-2">
      <div
        ref={boxRef}
        role="log"
        aria-live="polite"
        aria-label="Saída do Monitor Serial"
        onScroll={(e) => {
          const el = e.currentTarget;
          stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 24;
        }}
        className={`bg-poco rounded-lg ring-1 ring-line-soft px-3 py-2.5 font-mono text-[12px] leading-relaxed ${heightClass} overflow-y-auto`}
      >
        {logs.length === 0 && <div className="text-dim">Vazio. Digite help para ver os comandos.</div>}
        {logs.map((log) => (
          <div key={log.id} className={`flex items-start gap-2 ${COLOR[log.type]}`}>
            <span className="text-dim/70 text-[11px] select-none shrink-0">{log.time}</span>
            <span className="flex-1 whitespace-pre-wrap break-words">{log.text}</span>
          </div>
        ))}
      </div>
      <form onSubmit={onSubmit} className="flex gap-2">
        <input
          type="text"
          aria-label="Comando para o Monitor Serial"
          placeholder="help, ler, pid 0.1 0 1.5 (↑ repete)"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={onKeyDown}
          className="flex-1 min-w-0 h-8 bg-poco ring-1 ring-line-soft rounded-md px-3 text-[13px] font-mono text-chalk placeholder:text-dim focus:outline-none focus:ring-sinal"
        />
        <button type="submit" aria-label="Enviar comando" className="h-8 w-8 grid place-items-center bg-go hover:brightness-110 text-asfalto rounded-md">
          <Send className="w-3.5 h-3.5" />
        </button>
        <button type="button" onClick={clear} aria-label="Limpar Monitor Serial" title="Limpar" className="h-8 w-8 grid place-items-center text-fog hover:text-chalk hover:bg-raised rounded-md">
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </form>
    </div>
  );
});
