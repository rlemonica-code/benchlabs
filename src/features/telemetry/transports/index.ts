// Formas de falar com o carro, na ordem em que aparecem na tela.
import type { TransportKind } from './types';

export interface TransportInfo {
  kind: TransportKind;
  label: string;
  title: string;
  /** O navegador tem a API necessária? (o simulador sempre funciona) */
  available: () => boolean;
  /** O que dizer quando o navegador não suporta. */
  unsupported: string;
}

export const TRANSPORTS: TransportInfo[] = [
  {
    kind: 'sim',
    label: 'Simulador',
    title: 'Carro virtual com a física da Pista e a fiação da Bancada',
    available: () => true,
    unsupported: '',
  },
];
