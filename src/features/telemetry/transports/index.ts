// Formas de falar com o carro, na ordem em que aparecem na tela.
import type { TransportKind } from './types';
import { bluetoothApi, serialApi } from './webApis';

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
  {
    kind: 'usb',
    label: 'USB',
    title: 'Carro real no cabo USB (Web Serial): ótimo na bancada, para o check de box e a calibração',
    available: () => serialApi() !== null,
    unsupported: 'USB precisa do Chrome ou do Edge no computador.',
  },
  {
    kind: 'ble',
    label: 'Bluetooth',
    title: 'Carro real sem fio (Bluetooth LE): telemetria na pista',
    available: () => bluetoothApi() !== null,
    unsupported: 'Bluetooth precisa do Chrome ou do Edge (Android, Windows ou Mac). No iPhone, use o painel Wi-Fi do próprio carro.',
  },
];
