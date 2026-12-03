import { memo, useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { Send, Trash2 } from 'lucide-react';
import { useSerial, useSerialLogs } from '../state/serial';

const COLOR = { tx: 'text-cyan-400', sys: 'text-amber-400/90', rx: 'text-slate-300' } as const;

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
        className={`bg-[#05080f] rounded-lg border border-slate-800 p-3 font-mono text-[11px] ${heightClass} overflow-y-auto space-y-1`}
      >
        {logs.length === 0 && <div className="text-slate-600">(vazio — digite help)</div>}
        {logs.map((log) => (
          <div key={log.id} className={`flex items-start gap-2 ${COLOR[log.type]}`}>
            <span className="text-slate-600 text-[10px] select-none shrink-0">{log.time}</span>
            <span className="flex-1 whitespace-pre-wrap break-words">{log.text}</span>
          </div>
        ))}
      </div>
      <form onSubmit={onSubmit} className="flex gap-2">
        <input
          type="text"
          aria-label="Comando para o Monitor Serial"
          placeholder="Comando (help, ler, pid 0.1 0 1.5)… ↑ histórico"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={onKeyDown}
          className="flex-1 min-w-0 bg-slate-950 border border-slate-800 rounded px-3 py-1.5 text-xs font-mono text-slate-200 focus:outline-none focus:border-emerald-500"
        />
        <button type="submit" aria-label="Enviar comando" className="bg-emerald-600 hover:bg-emerald-500 text-slate-950 font-bold px-3 py-1.5 rounded text-xs flex items-center gap-1">
          <Send className="w-3 h-3" />
        </button>
        <button type="button" onClick={clear} aria-label="Limpar Monitor Serial" title="Limpar" className="bg-slate-800 hover:bg-slate-700 text-slate-300 px-2 py-1.5 rounded text-xs">
          <Trash2 className="w-3 h-3" />
        </button>
      </form>
    </div>
  );
});
