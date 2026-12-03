import { memo, useRef, type ChangeEvent } from 'react';
import { BookOpen, Cable, Flag, Upload, X } from 'lucide-react';
import { LABS } from '../data/labs';
import { VIEWS, type ViewId } from '../hooks/useHashRoute';
import { checklistDone, useProgress } from '../state/labState';

const ICON: Record<ViewId, typeof BookOpen> = { licoes: BookOpen, bancada: Cable, pista: Flag };
const ACTIVE: Record<ViewId, string> = { licoes: 'bg-emerald-500 text-slate-950', bancada: 'bg-amber-400 text-slate-950', pista: 'bg-violet-500 text-white' };
const TOTAL_ITEMS = LABS.reduce((n, l) => n + l.checklist.length, 0);

/** Reduz a imagem do logo para no máximo 160 px (cabe folgado no armazenamento do navegador). */
async function shrinkImage(file: File, max = 160): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });
  if (file.type === 'image/svg+xml' && dataUrl.length < 150_000) return dataUrl;
  const img = new Image();
  img.src = dataUrl;
  await img.decode();
  const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(img.naturalWidth * k));
  c.height = Math.max(1, Math.round(img.naturalHeight * k));
  c.getContext('2d')?.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/png');
}

export const Header = memo(function Header({ view }: { view: ViewId }) {
  const { logo, setLogo, checklist, bench } = useProgress();
  const inputRef = useRef<HTMLInputElement>(null);
  const done = LABS.reduce((n, l) => n + checklistDone(checklist, l.id), 0);
  const pct = Math.round((done / TOTAL_ITEMS) * 100);

  const onLogo = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      setLogo(await shrinkImage(file));
    } catch {
      /* imagem inválida: mantém o logo atual */
    }
  };

  return (
    <header className="border-b border-slate-800 bg-[#0c121e]/95 backdrop-blur sticky top-0 z-50 px-4 py-2.5 flex items-center justify-between gap-3 flex-wrap">
      <a href="#conteudo" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-[60] focus:bg-emerald-500 focus:text-slate-950 focus:px-3 focus:py-1.5 focus:rounded-lg focus:font-bold text-xs">
        Pular para o conteúdo
      </a>
      <div className="flex items-center gap-3">
        <div className="relative group shrink-0">
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="relative flex items-center justify-center w-11 h-11 rounded-xl bg-gradient-to-br from-emerald-500/20 via-amber-500/10 to-cyan-500/20 border border-emerald-500/40 overflow-hidden shadow-inner"
            title="Clique para carregar o logo oficial da Curumim Racing"
            aria-label={logo ? 'Trocar o logo da equipe' : 'Carregar o logo da equipe'}
          >
            {logo ? (
              <img src={logo} alt="Logo da Curumim Racing" className="w-full h-full object-contain p-0.5" />
            ) : (
              <span className="flex flex-col items-center justify-center text-emerald-400">
                <Flag className="w-5 h-5 text-amber-400" />
                <span className="text-[8px] font-black tracking-tighter text-emerald-300 leading-none mt-0.5">CR</span>
              </span>
            )}
            <span className="absolute inset-0 bg-slate-950/80 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 flex items-center justify-center transition-opacity">
              <Upload className="w-4 h-4 text-emerald-400" />
            </span>
          </button>
          {logo && (
            <button type="button" onClick={() => setLogo(null)} aria-label="Remover o logo" title="Remover o logo"
              className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-slate-800 border border-slate-600 text-slate-300 hidden group-hover:flex group-focus-within:flex items-center justify-center">
              <X className="w-2.5 h-2.5" />
            </button>
          )}
          <input ref={inputRef} type="file" accept="image/*" onChange={onLogo} className="hidden" />
        </div>
        <div>
          <h1 className="font-extrabold text-slate-100 text-base sm:text-lg tracking-wider flex items-center gap-x-2 flex-wrap leading-tight">
            <span>CURUMIM RACING <span className="text-amber-400">BENCH LABS</span></span>
            <span className="hidden sm:inline text-emerald-400 text-xs font-mono px-2 py-0.5 rounded bg-emerald-950 border border-emerald-800">NANO + L298N + QRE-8D</span>
          </h1>
          <p className="text-xs text-slate-400 hidden sm:flex items-center gap-2">
            <span>Bancada Virtual & Guia Prático de Robô Seguidor de Linha</span>
            {!logo && <span className="text-[10px] text-slate-500">• Clique no emblema à esquerda para inserir o logo</span>}
          </p>
        </div>
      </div>

      <nav className="flex items-center bg-slate-900 p-1 rounded-xl border border-slate-800 text-xs" aria-label="Telas">
        {VIEWS.map((v) => {
          const Icon = ICON[v.id];
          const on = view === v.id;
          return (
            <a key={v.id} href={`#${v.id}`} aria-current={on ? 'page' : undefined}
              className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 font-semibold transition-colors ${on ? ACTIVE[v.id] : 'text-slate-400 hover:text-slate-200'}`}>
              <Icon className="w-4 h-4" />
              <span className="hidden sm:inline">{v.label}</span>
              <span className="sm:hidden">{v.short}</span>
              {v.id === 'bancada' && bench.errors > 0 && <span className="ml-0.5 text-[10px] px-1.5 rounded-full bg-rose-600 text-white" aria-label={`${bench.errors} erros na montagem`}>{bench.errors}</span>}
            </a>
          );
        })}
      </nav>

      <div className="hidden 2xl:flex items-center gap-4" title="Itens de checklist marcados em todas as lições">
        <div className="text-right">
          <div className="text-xs text-slate-400">Progresso das lições</div>
          <div className="text-sm font-mono text-emerald-400 font-semibold">{done}/{TOTAL_ITEMS} itens ({pct}%)</div>
        </div>
        <div className="w-32 bg-slate-800 h-2 rounded-full overflow-hidden border border-slate-700" role="progressbar" aria-label="Progresso das lições" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
          <div className="bg-gradient-to-r from-emerald-500 to-cyan-500 h-full transition-all duration-300" style={{ width: `${pct}%` }} />
        </div>
      </div>
    </header>
  );
});
