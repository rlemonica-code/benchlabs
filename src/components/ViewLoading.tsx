import { LoaderCircle } from 'lucide-react';

export function ViewLoading({ label }: { label: string }) {
  return (
    <div className="flex-1 flex items-center justify-center p-10 text-slate-400 text-sm gap-2" role="status">
      <LoaderCircle className="w-5 h-5 animate-spin text-emerald-400" /> Carregando {label}…
    </div>
  );
}
