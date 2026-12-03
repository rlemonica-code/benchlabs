import { memo, useDeferredValue, useMemo, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Copy, Download, FileCode2, Lightbulb, Search } from 'lucide-react';
import { GLOSSARY } from '../../data/glossary';
import type { Lab } from '../../data/labs';
import { copyText, downloadText } from '../../lib/browser';
import { useFlash } from '../../hooks/useFlash';
import { Button } from '../../components/ui/Button';
import { Segmented } from '../../components/ui/Segmented';
import { cx } from '../../components/ui/cx';
import { TOKEN_CLASS, highlightCpp } from './highlightCpp';

type Mode = 'explore' | 'tour' | 'phrasebook';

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
  const tips = Object.keys(lab.codeExplorations).length;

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
    <section className="rounded-xl bg-poco ring-1 ring-line-soft overflow-hidden" aria-label="Leitor de código">
      <div className="flex items-center justify-between gap-2 flex-wrap px-3 pt-2 bg-box border-b border-line-soft">
        <div className="flex items-center gap-3 min-w-0">
          <span className="inline-flex items-center gap-1.5 font-mono text-[13px] text-chalk pb-2">
            <FileCode2 className="w-4 h-4 text-[#5ccfd6]" /> {fileName}
          </span>
          <Segmented
            label="Modo do leitor"
            variant="tabs"
            tone="sinal"
            value={mode}
            onChange={setMode}
            className="border-b-0"
            options={[
              { value: 'explore', label: 'Explorar', badge: <span className="num text-[12px] text-dim">{tips}</span> },
              { value: 'tour', label: 'Tour guiado' },
              { value: 'phrasebook', label: 'Dicionário C++' },
            ]}
          />
        </div>
        <div className="flex items-center gap-1 pb-2">
          <Button size="xs" variant="ghost" onClick={onCopy} icon={copied ? <Check className="w-3.5 h-3.5 text-go" /> : <Copy className="w-3.5 h-3.5" />}>
            {copied ? 'Copiado' : 'Copiar'}
          </Button>
          <Button size="xs" variant="ghost" onClick={() => downloadText(fileName, lab.code)} title={`Baixar ${fileName} para abrir na Arduino IDE`} aria-label={`Baixar ${fileName}`} icon={<Download className="w-3.5 h-3.5" />}>
            .ino
          </Button>
        </div>
      </div>

      {mode === 'phrasebook' ? (
        <div className="p-4 max-h-[440px] overflow-y-auto">
          <label className="relative block mb-3">
            <span className="sr-only">Buscar no glossário</span>
            <Search className="w-4 h-4 text-dim absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar termo, por exemplo PWM"
              className="w-full h-9 bg-box ring-1 ring-line-soft rounded-md pl-8 pr-3 text-[14px] text-chalk placeholder:text-dim focus:outline-none focus:ring-sinal" />
          </label>
          {glossary.length === 0 && <p className="text-[14px] text-dim">Nenhum termo com “{deferredQuery}”.</p>}
          <dl className="divide-y divide-line-soft">
            {glossary.map((item) => (
              <div key={item.term} className="py-3 grid sm:grid-cols-[180px_1fr] gap-x-4 gap-y-1">
                <dt>
                  <span className="block font-mono text-[14px] font-bold text-sinal">{item.term}</span>
                  <span className="text-[12px] text-dim">{item.category}</span>
                </dt>
                <dd className="text-[14px] text-fog leading-relaxed">{item.desc}</dd>
              </div>
            ))}
          </dl>
        </div>
      ) : (
        <div className="font-mono text-[13px] leading-[1.7] overflow-x-auto py-3 max-h-[440px] overflow-y-auto">
          <ol>
            {lines.map((tokens, idx) => {
              const lineNum = idx + 1;
              const hasExpl = !!lab.codeExplorations[lineNum];
              const isSelected = selectedLine === lineNum || tourLine === lineNum;
              const content = (
                <>
                  <span className="w-10 pr-3 text-right select-none text-dim/70 shrink-0" aria-hidden="true">{lineNum}</span>
                  <code className="flex-1 whitespace-pre text-left text-chalk/90">
                    {tokens.length ? tokens.map((t, i) => <span key={i} className={TOKEN_CLASS[t.kind]}>{t.text}</span>) : ' '}
                  </code>
                  {hasExpl && mode === 'explore' && <Lightbulb className={cx('w-3.5 h-3.5 mr-3 mt-[5px] shrink-0', isSelected ? 'text-sinal' : 'text-dim group-hover:text-sinal')} aria-hidden="true" />}
                </>
              );
              const cls = cx('w-full flex items-start border-l-[3px]', isSelected ? 'bg-sinal/10 border-sinal' : 'border-transparent');
              return (
                <li key={idx}>
                  {hasExpl && mode === 'explore' ? (
                    <button type="button" aria-pressed={isSelected} aria-label={`Linha ${lineNum}: ver explicação`}
                      onClick={() => setSelected(isSelected ? null : { lab: lab.id, line: lineNum })}
                      className={cx(cls, 'group cursor-pointer hover:bg-raised/60')}>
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

      {mode === 'explore' && (
        <div className="px-4 py-3 bg-box border-t border-line-soft text-[14px] leading-relaxed min-h-[52px]" aria-live="polite">
          {selectedLine && lab.codeExplorations[selectedLine] ? (
            <p className="text-chalk"><span className="num font-bold text-sinal mr-2">Linha {selectedLine}</span>{lab.codeExplorations[selectedLine]}</p>
          ) : (
            <p className="text-dim">Clique numa linha com <Lightbulb className="inline w-3.5 h-3.5 -mt-0.5" aria-label="lâmpada" /> para ver o que ela faz.</p>
          )}
        </div>
      )}

      {mode === 'tour' && (
        <div className="px-4 py-3 bg-box border-t border-line-soft flex items-center justify-between gap-3" aria-live="polite">
          <p className="text-[14px] leading-relaxed text-chalk">
            <span className="num font-bold text-sinal mr-2">{tourIndex + 1}/{lab.tourSteps.length}</span>
            {lab.tourSteps[tourIndex]?.text}
          </p>
          <div className="flex gap-1 shrink-0">
            <Button size="icon" variant="outline" aria-label="Passo anterior" disabled={tourIndex === 0} onClick={() => setTour({ lab: lab.id, i: tourIndex - 1 })} icon={<ChevronLeft className="w-4 h-4" />} />
            <Button size="sm" variant="warn" disabled={tourIndex >= lab.tourSteps.length - 1} onClick={() => setTour({ lab: lab.id, i: tourIndex + 1 })}>
              Próximo <ChevronRight className="w-4 h-4" />
            </Button>
          </div>
        </div>
      )}
    </section>
  );
});
