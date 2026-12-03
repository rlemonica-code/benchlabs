import { memo, useDeferredValue, useMemo, useState } from 'react';
import { Check, Code, Copy, Download, Info, Search, Sparkles } from 'lucide-react';
import { GLOSSARY } from '../../data/glossary';
import type { Lab } from '../../data/labs';
import { copyText, downloadText } from '../../lib/browser';
import { useFlash } from '../../hooks/useFlash';
import { TOKEN_CLASS, highlightCpp } from './highlightCpp';

type Mode = 'explore' | 'tour' | 'phrasebook';
const MODES: [Mode, string][] = [['explore', 'Explorar'], ['tour', 'Tour Guiado'], ['phrasebook', 'Dicionário C++']];

const normalize = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Leitor de código com realce de sintaxe, explicações por linha, tour guiado e glossário. */
export const CodeReader = memo(function CodeReader({ lab }: { lab: Lab }) {
  const [mode, setMode] = useState<Mode>('explore');
  const [selected, setSelected] = useState<{ lab: number; line: number } | null>(null);
  const [tour, setTour] = useState({ lab: lab.id, i: 0 });
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const [copied, flashCopied] = useFlash<boolean>(2000);

  // Estado "pertence" ao Lab: ao trocar de Lab, a seleção e o tour recomeçam sozinhos
  const selectedLine = selected?.lab === lab.id ? selected.line : null;
  const tourIndex = tour.lab === lab.id ? tour.i : 0;
  const tourLine = mode === 'tour' ? lab.tourSteps[tourIndex]?.line : null;
  const lines = useMemo(() => highlightCpp(lab.code), [lab.code]);
  const fileName = `firmware_lab0${lab.id}.ino`;

  const glossary = useMemo(() => {
    const q = normalize(deferredQuery.trim());
    if (!q) return GLOSSARY;
    return GLOSSARY.filter((g) => normalize(`${g.term} ${g.category} ${g.desc}`).includes(q));
  }, [deferredQuery]);

  const onCopy = async () => {
    await copyText(lab.code);
    flashCopied(true);
  };

  return (
    <section className="bg-slate-900/90 border border-slate-800 rounded-xl overflow-hidden shadow-2xl" aria-label="Leitor de código">
      <div className="bg-slate-950 px-4 py-3 border-b border-slate-800 flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <Code className="w-4 h-4 text-emerald-400" />
          <span className="text-xs font-bold font-mono text-slate-200">{fileName}</span>
        </div>
        <div className="flex items-center bg-slate-900 p-1 rounded-lg border border-slate-800 text-xs" role="tablist" aria-label="Modo do leitor">
          {MODES.map(([k, l]) => (
            <button key={k} role="tab" aria-selected={mode === k} onClick={() => setMode(k)}
              className={`px-3 py-1 rounded-md transition-colors ${mode === k ? 'bg-emerald-500 text-slate-950 font-bold' : 'text-slate-400 hover:text-slate-200'}`}>{l}</button>
          ))}
        </div>
        <div className="flex items-center gap-1.5">
          <button onClick={onCopy} className="flex items-center gap-1.5 text-xs bg-slate-800 hover:bg-slate-700 text-slate-200 px-3 py-1.5 rounded-md border border-slate-700 transition-colors">
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Copiado!' : 'Copiar .INO'}</span>
          </button>
          <button onClick={() => downloadText(fileName, lab.code)} title={`Baixar ${fileName} para abrir na Arduino IDE`} aria-label={`Baixar ${fileName}`}
            className="flex items-center text-xs bg-slate-800 hover:bg-slate-700 text-slate-200 px-2 py-1.5 rounded-md border border-slate-700 transition-colors">
            <Download className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {mode === 'phrasebook' ? (
        <div className="p-4 space-y-3 bg-[#0a0f18] max-h-96 overflow-y-auto">
          <div className="flex items-center gap-2">
            <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-wider flex-1">Glossário Técnico C++ / Hardware</h4>
            <label className="relative">
              <span className="sr-only">Buscar no glossário</span>
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2 top-1/2 -translate-y-1/2" />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar termo…"
                className="bg-slate-950 border border-slate-800 rounded pl-7 pr-2 py-1 text-xs text-slate-200 focus:outline-none focus:border-emerald-500 w-40" />
            </label>
          </div>
          {glossary.length === 0 && <p className="text-xs text-slate-500">Nenhum termo encontrado para “{deferredQuery}”.</p>}
          {glossary.map((item) => (
            <div key={item.term} className="p-3 bg-slate-900/80 rounded-lg border border-slate-800 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-sm font-bold text-emerald-400">{item.term}</span>
                <span className="text-[10px] uppercase font-mono px-2 py-0.5 bg-slate-800 rounded text-cyan-400 border border-slate-700 shrink-0">{item.category}</span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">{item.desc}</p>
            </div>
          ))}
        </div>
      ) : (
        <div className="relative font-mono text-xs bg-[#080c14] overflow-x-auto p-4 leading-relaxed max-h-96 overflow-y-auto">
          <ol>
            {lines.map((tokens, idx) => {
              const lineNum = idx + 1;
              const hasExpl = !!lab.codeExplorations[lineNum];
              const isSelected = selectedLine === lineNum || tourLine === lineNum;
              const content = (
                <>
                  <span className="w-6 text-slate-600 text-right select-none text-[11px] shrink-0" aria-hidden="true">{lineNum}</span>
                  <code className="flex-1 whitespace-pre text-left">
                    {tokens.length ? tokens.map((t, i) => <span key={i} className={isSelected ? '' : TOKEN_CLASS[t.kind]}>{t.text}</span>) : ' '}
                  </code>
                  {hasExpl && <span className="text-[10px] bg-slate-800 text-emerald-400 px-1.5 py-0.5 rounded border border-slate-700 select-none shrink-0">dica</span>}
                </>
              );
              const cls = `w-full flex items-start gap-4 py-0.5 px-2 rounded transition-colors ${isSelected ? 'bg-emerald-950/60 border-l-2 border-emerald-400 text-emerald-200' : 'text-slate-300'}`;
              return (
                <li key={idx}>
                  {hasExpl && mode === 'explore' ? (
                    <button type="button" aria-pressed={isSelected} aria-label={`Linha ${lineNum}: ver explicação`}
                      onClick={() => setSelected(isSelected ? null : { lab: lab.id, line: lineNum })}
                      className={`${cls} cursor-pointer hover:bg-slate-800/60`}>
                      {content}
                    </button>
                  ) : (
                    <div className={cls}>{content}</div>
                  )}
                </li>
              );
            })}
          </ol>
        </div>
      )}

      {mode === 'explore' && selectedLine && lab.codeExplorations[selectedLine] && (
        <div className="p-3 bg-emerald-950/40 border-t border-emerald-500/30 text-xs text-emerald-200 flex items-start gap-2.5" aria-live="polite">
          <Info className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
          <div><span className="font-bold text-emerald-300">Linha {selectedLine}:</span> {lab.codeExplorations[selectedLine]}</div>
        </div>
      )}

      {mode === 'tour' && (
        <div className="p-3 bg-slate-900 border-t border-slate-800 text-xs flex items-center justify-between gap-2" aria-live="polite">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-cyan-400 shrink-0" />
            <span className="text-slate-300">Passo {tourIndex + 1} de {lab.tourSteps.length}: {lab.tourSteps[tourIndex]?.text}</span>
          </div>
          <div className="flex gap-1 shrink-0">
            <button disabled={tourIndex === 0} onClick={() => setTour({ lab: lab.id, i: tourIndex - 1 })} className="px-2 py-1 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 rounded text-slate-300">Anterior</button>
            <button disabled={tourIndex >= lab.tourSteps.length - 1} onClick={() => setTour({ lab: lab.id, i: tourIndex + 1 })} className="px-2 py-1 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 rounded text-slate-950 font-bold">Próximo</button>
          </div>
        </div>
      )}
    </section>
  );
});
