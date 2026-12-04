import { describe, expect, it } from 'vitest';
import { BleTransport } from './ble';
import type { LinkStatus, TransportHandlers } from './types';
import { UsbTransport } from './usb';
import type { BleCharacteristicLike, BleDeviceLike, BluetoothLike, SerialLike } from './webApis';

const enc = new TextEncoder();
const dec = new TextDecoder();
const tick = () => new Promise((r) => setTimeout(r, 5));

function recorder() {
  const lines: string[] = [];
  const status: LinkStatus[] = [];
  const h: TransportHandlers = { onLine: (l) => lines.push(l), onStatus: (s) => status.push(s) };
  return { h, lines, status };
}

const FRAME = '{"t":1,"s":0,"n":[0,0,0,0,0,0,0,0],"pos":3500}';

describe('USB (Web Serial)', () => {
  it('entrega as linhas mesmo quebradas em pedaços e manda os comandos com \\n', async () => {
    const written: string[] = [];
    const parts = ['Painel: http://192.168.4.1\r\n', FRAME.slice(0, 17), `${FRAME.slice(17)}\n{"msg":"Lar`, 'gou"}\n'];
    const port = {
      open: async () => {},
      close: async () => {},
      readable: new ReadableStream<Uint8Array>({ start(c) { parts.forEach((p) => c.enqueue(enc.encode(p))); } }),
      writable: new WritableStream<Uint8Array>({ write(ch) { written.push(dec.decode(ch)); } }),
    };
    const api: SerialLike = { requestPort: async () => port };
    const r = recorder();
    const t = new UsbTransport(r.h, api);
    await t.connect();
    await tick();
    expect(r.status).toContain('on');
    expect(r.lines).toEqual(['Painel: http://192.168.4.1', FRAME, '{"msg":"Largou"}']);
    t.send('kp=0.1');
    await tick();
    expect(written).toEqual(['cfg?\n', 'kp=0.1\n']);
    await t.disconnect();
    expect(r.status[r.status.length - 1]).toBe('off');
  });
  it('sem Web Serial explica o que fazer', async () => {
    const msg = await new UsbTransport(recorder().h, null).connect().catch((e: Error) => e.message);
    expect(msg).toMatch(/Chrome ou o Edge/);
  });
  it('porta não escolhida vira mensagem amigável', async () => {
    const err = Object.assign(new Error('No port selected'), { name: 'NotFoundError' });
    const api: SerialLike = { requestPort: async () => { throw err; } };
    const msg = await new UsbTransport(recorder().h, api).connect().catch((e: Error) => e.message);
    expect(msg).toBe('Nenhum carro na USB escolhido.');
  });
});

class FakeChar extends EventTarget implements BleCharacteristicLike {
  value: DataView | null = null;
  written: string[] = [];
  async startNotifications() { return this; }
  async writeValue(d: BufferSource) { this.written.push(dec.decode(d)); }
  async writeValueWithoutResponse(d: BufferSource) { this.written.push(dec.decode(d)); }
  notify(text: string) {
    const bytes = enc.encode(text);
    this.value = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    this.dispatchEvent(new Event('characteristicvaluechanged'));
  }
}

function fakeCar() {
  const tx = new FakeChar(), rx = new FakeChar();
  const server = {
    connected: true,
    getPrimaryService: async () => ({ getCharacteristic: async (u: string) => (u.startsWith('6e400003') ? tx : rx) }),
    disconnect() { this.connected = false; },
  };
  const device = Object.assign(new EventTarget(), { name: 'CurumimRacing', gatt: { connect: async () => server } }) as BleDeviceLike & EventTarget;
  const api: BluetoothLike = { requestDevice: async () => device };
  return { tx, rx, device, api };
}

describe('Bluetooth LE (UART Nordic)', () => {
  it('junta pedaços de 20 bytes em linhas e escreve um comando por vez', async () => {
    const car = fakeCar();
    const r = recorder();
    const t = new BleTransport(r.h, car.api);
    await t.connect();
    const stream = `${FRAME}\n{"pergunta":"frente"}\n`;
    for (let i = 0; i < stream.length; i += 20) car.tx.notify(stream.slice(i, i + 20));
    expect(r.lines).toEqual([FRAME, '{"pergunta":"frente"}']);
    t.send('frente=1');
    await tick();
    expect(car.rx.written).toEqual(['cfg?', 'frente=1']);
  });
  it('avisa quando o carro some (fora de alcance)', async () => {
    const car = fakeCar();
    const r = recorder();
    await new BleTransport(r.h, car.api).connect();
    car.device.dispatchEvent(new Event('gattserverdisconnected'));
    expect(r.status[r.status.length - 1]).toBe('error');
  });
  it('sem Web Bluetooth sugere o painel Wi-Fi', async () => {
    const msg = await new BleTransport(recorder().h, null).connect().catch((e: Error) => e.message);
    expect(msg).toMatch(/painel Wi-Fi/);
  });
});
