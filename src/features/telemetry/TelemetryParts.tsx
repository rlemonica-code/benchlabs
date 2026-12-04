// Peças pequenas da aba Telemetria (placares, falhas, sensor, sobreposições).
import { memo, useEffect, useRef } from 'react';
import { Radio } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { cx } from '../../components/ui/cx';
import { FAULTS, type TeleFrame } from './engine/protocol';
import type { RadioMessage } from './radio';
import type { FeedItem, FeedTone } from './useTelemetry';

export const TONE_TEXT: Record<FeedTone, string> = {
  go: 'text-go', zebra: 'text-zebra', sinal: 'text-sinal', roxo: 'text-roxo', chalk: 'text-chalk', fog: 'text-fog',
};
const TONE_BAR: Record<FeedTone, string> = {
  go: 'bg-go', zebra: 'bg-zebra', sinal: 'bg-sinal', roxo: 'bg-roxo', chalk: 'bg-chalk', fog: 'bg-dim',
};

/** Grade de falhas: zebra = acontecendo agora, âmbar = já aconteceu. */
export const FaultTiles = memo(function FaultTiles({ f, fh, compact }: { f: number; fh: number; compact?: boolean }) {
  return (
    <ul className={cx('grid gap-1.5', compact ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-2 sm:grid-cols-4 xl:grid-cols-6')} aria-label="Falhas do carro">
      {FAULTS.map((d) => {
        const now = (f >> d.bit) & 1, past = (fh >> d.bit) & 1;
        return (
          <li
            key={d.id}
            className={cx(
              'rounded-md px-2 py-1.5 text-[12px] font-semibold border-l-[3px] leading-tight',
              now ? 'bg-zebra/25 border-zebra text-white bench-pulse' : past ? 'bg-sinal/10 border-sinal text-sinal' : 'bg-poco border-line text-dim',
            )}
          >
            {d.label}
            <span className="sr-only">{now ? ' (agora)' : past ? ' (já ocorreu)' : ''}</span>
          </li>
        );
      })}
    </ul>
  );
});

/** Registro do "race control": eventos, falhas e voltas. */
export const Feed = memo(function Feed({ items }: { items: FeedItem[] }) {
  if (!items.length) return <p className="text-[13px] text-dim py-2">Os eventos do carro aparecem aqui.</p>;
  return (
    <ol role="log" aria-live="polite" aria-label="Eventos do carro" className="max-h-64 overflow-y-auto text-[13px] divide-y divide-line-soft">
      {items.map((it) => (
        <li key={it.id} className="grid grid-cols-[4.2rem_3px_1fr] gap-2 items-center py-1.5">
          <time className="num text-dim">{it.time}</time>
          <i className={cx('h-4 rounded-sm', TONE_BAR[it.tone])} aria-hidden="true" />
          <span className={cx(it.tone === 'zebra' ? 'text-chalk' : 'text-fog')}>{it.text}</span>
        </li>
      ))}
    </ol>
  );
});

/** Os 8 canais do QRE-8D, com o canal com defeito destacado. */
export const SensorStrip = memo(function SensorStrip({ frame, invS }: { frame: TeleFrame | null; invS: boolean }) {
  const n = frame?.n ?? [0, 0, 0, 0, 0, 0, 0, 0];
  const bits = frame?.s ?? 0;
  return (
    <div>
      <div className="grid grid-cols-8 gap-1" role="img" aria-label={`Sensores vendo a linha: ${n.map((_, i) => ((bits >> i) & 1 ? `S${i + 1}` : '')).filter(Boolean).join(', ') || 'nenhum'}`}>
        {n.map((v, i) => {
          const phys = invS ? 7 - i : i;
          const on = (bits >> i) & 1;
          const bad = frame && (((frame.sx | frame.sr) >> phys) & 1);
          const flaky = frame && ((frame.mc >> phys) & 1);
          return (
            <div
              key={i}
              className={cx(
                'h-14 rounded-md flex items-end justify-center pb-1 text-[11px] font-bold ring-2',
                bad ? 'ring-zebra' : flaky ? 'ring-sinal' : 'ring-transparent',
                on ? 'text-asfalto' : 'text-dim',
              )}
              style={{ background: on ? `rgb(53 208 127 / ${0.35 + 0.65 * (v / 1000)})` : `rgb(238 242 246 / ${0.03 + 0.1 * (v / 1000)})` }}
            >
              S{i + 1}
            </div>
          );
        })}
      </div>
      <div className="relative h-5 mt-2 rounded bg-poco ring-1 ring-line-soft" aria-hidden="true">
        <span className="absolute inset-y-0 left-1/2 w-px bg-line" />
        <span className="absolute -top-0.5 h-6 w-1.5 -translate-x-1/2 rounded-full bg-go shadow-[0_0_8px_var(--color-go)]" style={{ left: `${((frame?.pos ?? 3500) / 7000) * 100}%` }} />
      </div>
    </div>
  );
});

/** Barras verticais de PWM (verde = para a frente, zebra = ré). */
export const PwmBars = memo(function PwmBars({ pl, pr }: { pl: number; pr: number }) {
  const bar = (v: number, label: string) => (
    <div className="flex flex-col items-center gap-1">
      <div className="relative w-8 h-32 rounded bg-poco ring-1 ring-line-soft overflow-hidden" role="meter" aria-label={`PWM ${label}`} aria-valuemin={-255} aria-valuemax={255} aria-valuenow={v}>
        <span className={cx('absolute inset-x-0 bottom-0', v < 0 ? 'bg-zebra' : 'bg-go')} style={{ height: `${(Math.abs(v) / 255) * 100}%` }} />
      </div>
      <span className="text-[11px] font-bold text-dim">{label}</span>
    </div>
  );
  return <div className="flex gap-3">{bar(pl, 'ESQ')}{bar(pr, 'DIR')}</div>;
});

/** Cinco luzes vermelhas que apagam juntas: a largada da F1. */
export function StartLights({ step, onAbort }: { step: number; onAbort: () => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return (
    <div className="fixed inset-0 z-[70] grid place-items-center bg-asfalto/85 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Largada">
      <div className="flex flex-col items-center gap-6">
        <div className="flex gap-3 rounded-xl bg-black/80 p-4 ring-2 ring-line">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="flex flex-col gap-2 rounded-lg bg-black p-2">
              {[0, 1].map((j) => (
                <span key={j} className={cx('w-10 h-10 sm:w-14 sm:h-14 rounded-full', step > i && step <= 5 ? 'bg-zebra shadow-[0_0_24px_var(--color-zebra)]' : 'bg-[#2a0d0e]')} />
              ))}
            </div>
          ))}
        </div>
        <p className="font-display text-[40px] font-extrabold italic leading-none text-chalk" role="status">{step > 5 ? 'VAI!' : 'LARGADA'}</p>
        <Button ref={ref} variant="outline" size="md" onClick={onAbort}>Abortar</Button>
      </div>
    </div>
  );
}

/** Pergunta do check de box: o carro andou para a frente? */
export function ForwardQuestion({ hint, onAnswer }: { hint: string | null; onAnswer: (forward: boolean) => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return (
    <div className="fixed inset-0 z-[70] grid place-items-center bg-asfalto/85 backdrop-blur-sm p-4" role="dialog" aria-modal="true" aria-labelledby="tele-q-title">
      <div className="max-w-md rounded-xl bg-box ring-1 ring-line p-6 text-center shadow-[0_14px_36px_rgb(0_0_0/0.5)]">
        <h2 id="tele-q-title" className="font-display text-[26px] font-extrabold leading-tight text-chalk">O carro andou para a FRENTE?</h2>
        <p className="mt-2 text-[14px] text-fog">O check de box deu um pulso curto nos dois motores. Olhe o carro e responda: a resposta decide qual correção de fiação aplicar.</p>
        {hint && <p className="mt-2 text-[13px] text-go">{hint}</p>}
        <div className="mt-5 flex justify-center gap-2 flex-wrap">
          <Button ref={ref} variant="go" size="md" onClick={() => onAnswer(true)}>Sim, para a frente</Button>
          <Button variant="stop" size="md" onClick={() => onAnswer(false)}>Não, para trás</Button>
        </div>
      </div>
    </div>
  );
}

/** Quadro do rádio da equipe (o texto do que está sendo falado). */
export function RadioBanner({ msg }: { msg: RadioMessage | null }) {
  return (
    <div aria-live="assertive" className="fixed left-4 bottom-4 z-[60] pointer-events-none">
      {msg && (
        <div className={cx('w-[min(26rem,calc(100vw-2rem))] rounded-lg bg-poco/95 backdrop-blur ring-1 ring-line border-l-4 px-4 py-3 shadow-[0_10px_28px_rgb(0_0_0/0.5)]',
          msg.tone === 'crit' ? 'border-zebra' : msg.tone === 'best' ? 'border-roxo' : 'border-go')}
        >
          <div className="flex items-center gap-2 text-[11px] font-bold text-dim">
            <Radio className={cx('w-4 h-4', msg.tone === 'crit' ? 'text-zebra' : msg.tone === 'best' ? 'text-roxo' : 'text-go')} />
            RÁDIO DA EQUIPE · {msg.tone === 'crit' ? 'ALERTA' : msg.tone === 'best' ? 'CRONOMETRAGEM' : 'ENGENHEIRO'}
          </div>
          <p className="mt-1 font-display text-[19px] font-bold leading-snug text-chalk">{msg.text}</p>
        </div>
      )}
    </div>
  );
}
