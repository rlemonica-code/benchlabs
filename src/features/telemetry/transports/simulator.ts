// Transporte "Simulador": o carro virtual roda no próprio navegador e conversa
// pelo mesmo protocolo de texto do carro real.
import { TRACK_MOTORS, type MotorId } from '../../track/engine/physics';
import { getTrack, type TrackId } from '../../track/engine/tracks';
import { VirtualCar } from '../engine/virtualCar';
import type { HwState } from '../engine/wiring';
import type { Transport, TransportHandlers } from './types';

const FRAME_MS = 40; // 25 pacotes de telemetria por segundo, como no Wi-Fi e na USB

export interface SimOptions {
  trackId: TrackId;
  motor: MotorId;
  hw: HwState;
}

export class SimTransport implements Transport {
  readonly kind = 'sim' as const;
  car: VirtualCar | null = null;
  private timer = 0;
  private last = 0;
  private frameAcc = 0;
  private paused = false;

  constructor(private readonly opts: SimOptions, private readonly h: TransportHandlers) {}

  async connect(): Promise<void> {
    this.h.onStatus('connecting');
    this.car = new VirtualCar({ track: getTrack(this.opts.trackId), motor: TRACK_MOTORS[this.opts.motor], hw: this.opts.hw });
    this.last = performance.now();
    this.timer = window.setInterval(() => this.tick(), 16);
    this.h.onStatus('on', 'Carro virtual na pista');
    this.flush();
  }

  async disconnect(): Promise<void> {
    window.clearInterval(this.timer);
    this.timer = 0;
    this.car = null;
    this.h.onStatus('off');
  }

  send(command: string): void {
    this.car?.command(command);
    this.flush();
  }

  /** Troca a fiação do carro virtual (ex.: o aluno mexeu na Bancada). */
  setHw(hw: HwState): void {
    if (this.car) this.car.hw = hw;
  }

  /** A aba saiu da tela: o tempo do carro virtual para junto. */
  setPaused(p: boolean): void {
    this.paused = p;
    this.last = performance.now();
  }

  private tick(): void {
    const now = performance.now();
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    if (this.paused || !this.car) return;
    this.car.advance(dt);
    this.flush();
    this.frameAcc += dt * 1000;
    if (this.frameAcc >= FRAME_MS) {
      this.frameAcc %= FRAME_MS;
      this.h.onLine(this.car.frameLine());
    }
  }

  private flush(): void {
    if (!this.car) return;
    for (const line of this.car.drain()) this.h.onLine(line);
  }
}
