import { memo, useRef, type ChangeEvent } from 'react';
import { Activity, BookOpen, Cable, Flag, ImagePlus, X } from 'lucide-react';
import { LABS } from '../data/labs';
import { VIEWS, type ViewId } from '../hooks/useHashRoute';
import { checklistDone, useProgress } from '../state/labState';
import { Kerb, Progress } from '../components/ui/Panel';
import { cx } from '../components/ui/cx';

const ICON: Record<ViewId, typeof BookOpen> = { licoes: BookOpen, bancada: Cable, pista: Flag, telemetria: Activity };
const ACTIVE: Record<ViewId, string> = {
  licoes: 'bg-chalk text-asfalto',
  bancada: 'bg-cobre text-asfalto',
  pista: 'bg-roxo text-asfalto',
  telemetria: 'bg-go text-asfalto',
};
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

/** Placa de número de corrida: mostra o logo da equipe (ou "CR" até o logo ser carregado). */
function TeamPlate({ logo, onPick, onRemove }: { logo: string | null; onPick: () => void; onRemove: () => void }) {
  return (
    <div className="relative group shrink-0">
      <button
        type="button"
        onClick={onPick}
        title={logo ? 'Trocar o logo da equipe' : 'Carregar o logo oficial da Curumim Racing'}
        aria-label={logo ? 'Trocar o logo da equipe' : 'Carregar o logo da equipe'}
        className="relative grid place-items-center w-12 h-12 rounded-lg bg-chalk text-asfalto ring-2 ring-asfalto shadow-[0_0_0_3px_var(--color-zebra)] overflow-hidden -skew-x-6"
      >
        {logo ? (
          <img src={logo} alt="Logo da Curumim Racing" className="w-full h-full object-contain p-1 skew-x-6" />
        ) : (
          <span className="num skew-x-6 text-[26px] font-extrabold leading-none tracking-tight">CR</span>
        )}
        <span className="absolute inset-0 grid place-items-center bg-asfalto/80 text-chalk opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity">
          <ImagePlus className="w-5 h-5 skew-x-6" />
        </span>
      </button>
      {logo && (
        <button type="button" onClick={onRemove} aria-label="Remover o logo" title="Remover o logo"
          className="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-raised ring-1 ring-line text-fog hover:text-white hidden group-hover:grid group-focus-within:grid place-items-center">
          <X className="w-3 h-3" />
        </button>
      )}
    </div>
  );
}

export const Header = memo(function Header({ view }: { view: ViewId }) {
  const { logo, setLogo, checklist, bench, tele } = useProgress();
  const inputRef = useRef<HTMLInputElement>(null);
  const done = LABS.reduce((n, l) => n + checklistDone(checklist, l.id), 0);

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
    <header className="sticky top-0 z-50 bg-poco/95 backdrop-blur">
      <a href="#conteudo" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-[60] focus:bg-sinal focus:text-asfalto focus:px-3 focus:py-1.5 focus:rounded-lg focus:font-bold text-sm">
        Pular para o conteúdo
      </a>
      <div className="px-4 py-2.5 flex items-center justify-between gap-x-6 gap-y-2 flex-wrap">
        <div className="flex items-center gap-3.5 min-w-0">
          <TeamPlate logo={logo} onPick={() => inputRef.current?.click()} onRemove={() => setLogo(null)} />
          <input ref={inputRef} type="file" accept="image/*" onChange={onLogo} className="hidden" />
          <div className="min-w-0">
            <h1 className="font-display font-extrabold text-[26px] sm:text-[30px] leading-[0.9] tracking-tight text-chalk -skew-x-6 origin-left">
              CURUMIM RACING
            </h1>
            <p className="mt-1 flex items-baseline gap-2 text-fog">
              <span className="font-display text-[15px] font-semibold text-chalk/90">Bench Labs</span>
              <span className="hidden md:inline text-[13px] text-dim">bancada virtual do seguidor de linha com Nano, L298N e QRE-8D</span>
            </p>
          </div>
        </div>

        <nav aria-label="Telas" className="flex items-center gap-1 rounded-xl bg-asfalto p-1 ring-1 ring-line-soft max-w-full overflow-x-auto">
          {VIEWS.map((v) => {
            const Icon = ICON[v.id];
            const on = view === v.id;
            return (
              <a
                key={v.id}
                href={`#${v.id}`}
                aria-current={on ? 'page' : undefined}
                className={cx(
                  'h-9 px-3 sm:px-3.5 rounded-lg inline-flex shrink-0 items-center gap-2 font-display text-[15px] font-bold transition-colors',
                  on ? ACTIVE[v.id] : 'text-fog hover:text-chalk hover:bg-raised',
                )}
              >
                <Icon className="w-4 h-4" />
                <span className="hidden sm:inline">{v.label}</span>
                <span className="sm:hidden">{v.short}</span>
                {v.id === 'bancada' && bench.errors > 0 && (
                  <span className="num min-w-5 h-5 px-1 rounded-full bg-zebra text-white text-[12px] grid place-items-center" aria-label={`${bench.errors} erros na montagem`}>
                    {bench.errors}
                  </span>
                )}
                {v.id === 'telemetria' && tele.connected && tele.faults > 0 && (
                  <span className="num min-w-5 h-5 px-1 rounded-full bg-zebra text-white text-[12px] grid place-items-center" aria-label={`${tele.faults} falhas ativas no carro`}>
                    {tele.faults}
                  </span>
                )}
              </a>
            );
          })}
        </nav>

        <div className="hidden xl:block w-48" title="Itens de checklist marcados em todas as lições">
          <div className="flex items-baseline justify-between text-[13px]">
            <span className="text-fog">Checklists</span>
            <span className="num text-chalk text-base font-bold">{done}<span className="text-dim">/{TOTAL_ITEMS}</span></span>
          </div>
          <Progress value={done} max={TOTAL_ITEMS} label="Itens de checklist marcados" className="mt-1" />
        </div>
      </div>
      <Kerb />
    </header>
  );
});
