// Transporte USB (Web Serial): o carro no cabo. Ótimo na bancada, para o check
// de box e a calibração. Linhas JSON chegam terminadas em '\n'.
import { LineFramer } from '../engine/protocol';
import type { Transport, TransportHandlers } from './types';
import { friendlyError, serialApi, type SerialLike, type SerialPortLike } from './webApis';

export class UsbTransport implements Transport {
  readonly kind = 'usb' as const;
  private port: SerialPortLike | null = null;
  private reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  private writer: WritableStreamDefaultWriter<Uint8Array> | null = null;
  private closing = false;
  private readonly framer = new LineFramer();
  private readonly enc = new TextEncoder();

  constructor(private readonly h: TransportHandlers, private readonly api: SerialLike | null = serialApi()) {}

  async connect(): Promise<void> {
    if (!this.api) throw new Error('Este navegador não tem Web Serial. Use o Chrome ou o Edge no computador.');
    this.h.onStatus('connecting', 'Escolha a porta do carro');
    try {
      this.port = await this.api.requestPort();
      await this.port.open({ baudRate: 115200 }); // na USB nativa do ESP32 a velocidade é ignorada
    } catch (e) {
      this.port = null;
      throw new Error(friendlyError(e, 'carro na USB'));
    }
    this.writer = this.port.writable?.getWriter() ?? null;
    this.closing = false;
    this.h.onStatus('on', 'Carro conectado pela USB');
    this.send('cfg?'); // avisa o carro que há alguém ouvindo: ele começa a mandar a telemetria
    void this.readLoop();
  }

  async disconnect(): Promise<void> {
    this.closing = true;
    try { await this.reader?.cancel(); } catch { /* já fechado */ }
    try { this.reader?.releaseLock(); } catch { /* idem */ }
    try { this.writer?.releaseLock(); } catch { /* idem */ }
    try { await this.port?.close(); } catch { /* idem */ }
    this.reader = null;
    this.writer = null;
    this.port = null;
    this.framer.reset();
    this.h.onStatus('off');
  }

  send(command: string): void {
    if (!this.writer) return;
    this.writer.write(this.enc.encode(`${command}\n`)).catch(() => {
      /* o erro de leitura avisa a desconexão */
    });
  }

  private async readLoop(): Promise<void> {
    const readable = this.port?.readable;
    if (!readable) return;
    this.reader = readable.getReader();
    const dec = new TextDecoder();
    try {
      for (;;) {
        const { value, done } = await this.reader.read();
        if (done) break;
        if (value) for (const line of this.framer.push(dec.decode(value, { stream: true }))) this.h.onLine(line);
      }
    } catch {
      if (!this.closing) this.h.onStatus('error', 'O cabo USB foi desconectado.');
    } finally {
      try { this.reader?.releaseLock(); } catch { /* ok */ }
    }
  }
}
