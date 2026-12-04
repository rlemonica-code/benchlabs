// Transporte Bluetooth LE (Web Bluetooth, UART Nordic): telemetria sem fio na
// pista, direto do site no GitHub Pages. O carro manda 10 pacotes por segundo,
// picados no tamanho do MTU; o LineFramer junta até o '\n'.
import { LineFramer } from '../engine/protocol';
import type { Transport, TransportHandlers } from './types';
import {
  NUS_RX, NUS_SERVICE, NUS_TX, bluetoothApi, friendlyError,
  type BleCharacteristicLike, type BleDeviceLike, type BleServerLike, type BluetoothLike,
} from './webApis';

export class BleTransport implements Transport {
  readonly kind = 'ble' as const;
  private device: BleDeviceLike | null = null;
  private server: BleServerLike | null = null;
  private rx: BleCharacteristicLike | null = null;
  private chain: Promise<void> = Promise.resolve();
  private pending = 0;
  private closing = false;
  private readonly framer = new LineFramer();
  private readonly dec = new TextDecoder();
  private readonly enc = new TextEncoder();

  constructor(private readonly h: TransportHandlers, private readonly api: BluetoothLike | null = bluetoothApi()) {}

  async connect(): Promise<void> {
    if (!this.api) throw new Error('Este navegador não tem Web Bluetooth. Use o Chrome ou o Edge (no iPhone, use o painel Wi-Fi do carro).');
    this.h.onStatus('connecting', 'Escolha "CurumimRacing" na lista');
    try {
      this.device = await this.api.requestDevice({ filters: [{ namePrefix: 'Curumim' }, { services: [NUS_SERVICE] }], optionalServices: [NUS_SERVICE] });
      this.device.addEventListener('gattserverdisconnected', this.onGone);
      if (!this.device.gatt) throw new Error('O carro não oferece GATT.');
      this.server = await this.device.gatt.connect();
      const svc = await this.server.getPrimaryService(NUS_SERVICE);
      const tx = await svc.getCharacteristic(NUS_TX);
      this.rx = await svc.getCharacteristic(NUS_RX);
      tx.addEventListener('characteristicvaluechanged', this.onData);
      await tx.startNotifications();
    } catch (e) {
      this.cleanup();
      throw new Error(friendlyError(e, 'carro no Bluetooth'));
    }
    this.closing = false;
    this.h.onStatus('on', `Carro conectado pelo Bluetooth${this.device?.name ? ` (${this.device.name})` : ''}`);
    this.send('cfg?');
  }

  async disconnect(): Promise<void> {
    this.closing = true;
    this.cleanup();
    this.h.onStatus('off');
  }

  /** Um comando por escrita, em fila (o Bluetooth faz uma operação por vez). */
  send(command: string): void {
    const rx = this.rx;
    if (!rx) return;
    if (command === 'hb' && this.pending > 2) return; // fila cheia: o próximo "estou aqui" basta
    const data = this.enc.encode(command);
    this.pending++;
    this.chain = this.chain
      .then(() => (rx.writeValueWithoutResponse ? rx.writeValueWithoutResponse(data) : rx.writeValue(data)))
      .catch(() => { /* a desconexão é avisada pelo evento */ })
      .finally(() => { this.pending--; });
  }

  private readonly onData = (e: Event) => {
    const v = (e.target as BleCharacteristicLike | null)?.value;
    if (!v) return;
    const text = this.dec.decode(new Uint8Array(v.buffer, v.byteOffset, v.byteLength), { stream: true });
    for (const line of this.framer.push(text)) this.h.onLine(line);
  };

  private readonly onGone = () => {
    if (this.closing) return;
    this.cleanup();
    this.h.onStatus('error', 'O Bluetooth do carro desconectou (longe demais ou desligado).');
  };

  private cleanup(): void {
    this.device?.removeEventListener('gattserverdisconnected', this.onGone);
    try { if (this.server?.connected) this.server.disconnect(); } catch { /* ok */ }
    this.server = null;
    this.rx = null;
    this.device = null;
    this.framer.reset();
  }
}
