// Rádio da equipe: o "engenheiro de corrida" fala os alertas em voz alta, com o
// chiado de rádio antes e depois, como na F1. Usa só APIs do navegador
// (speechSynthesis + Web Audio); sem elas, o texto continua aparecendo na tela.
import { prefersReducedMotion } from '../../lib/browser';

export type RadioTone = 'info' | 'crit' | 'best';
export interface RadioMessage {
  text: string;
  tone: RadioTone;
  /** Texto falado, quando diferente do mostrado (ex.: números por extenso). */
  speech?: string;
}

type Listener = (m: RadioMessage | null) => void;

export class TeamRadio {
  enabled = false;
  /** 2 = erros, voltas e eventos; 1 = só erros. */
  level: 1 | 2 = 2;
  private queue: RadioMessage[] = [];
  private speaking = false;
  private recent = new Map<string, number>();
  private audio: AudioContext | null = null;
  private voice: SpeechSynthesisVoice | null = null;
  private hideTimer = 0;

  constructor(private readonly show: Listener) {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const pick = () => {
        const vs = window.speechSynthesis.getVoices();
        this.voice = vs.find((v) => /pt-BR/i.test(v.lang)) ?? vs.find((v) => /^pt/i.test(v.lang)) ?? null;
      };
      pick();
      window.speechSynthesis.addEventListener?.('voiceschanged', pick);
    }
  }

  /** Mensagem nova. Alertas graves furam a fila; repetições em 8 s são ignoradas. */
  say(msg: RadioMessage, key = msg.text): void {
    if (!this.enabled) return;
    if (msg.tone !== 'crit' && this.level < 2) return;
    const now = Date.now();
    const prev = this.recent.get(key);
    if (prev && now - prev < 8000) return;
    this.recent.set(key, now);
    if (msg.tone === 'crit') {
      this.queue = [msg, ...this.queue.filter((m) => m.tone === 'crit')];
      if (this.speaking && 'speechSynthesis' in window) window.speechSynthesis.cancel();
    } else {
      if (this.queue.length > 3) this.queue.splice(1, this.queue.length - 3);
      this.queue.push(msg);
    }
    this.next();
  }

  stop(): void {
    this.queue = [];
    this.speaking = false;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel();
    this.show(null);
  }

  /** Clique + ruído filtrado, como o rádio da equipe. */
  click(seconds = 0.15): void {
    try {
      const Ctx = window.AudioContext;
      if (!Ctx) return;
      this.audio ??= new Ctx();
      const ac = this.audio;
      if (ac.state === 'suspended') void ac.resume();
      const n = Math.floor(ac.sampleRate * seconds);
      const buf = ac.createBuffer(1, n, ac.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
      const src = ac.createBufferSource();
      src.buffer = buf;
      const bp = ac.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1800;
      bp.Q.value = 1.2;
      const g = ac.createGain();
      g.gain.value = 0.16;
      src.connect(bp).connect(g).connect(ac.destination);
      src.start();
    } catch {
      /* sem áudio: só o texto */
    }
  }

  private next(): void {
    if (this.speaking || !this.queue.length) return;
    const m = this.queue.shift()!;
    this.speaking = true;
    window.clearTimeout(this.hideTimer);
    this.show(m);
    this.click(0.18);
    const done = () => {
      if (!this.speaking) return;
      this.click(0.1);
      this.speaking = false;
      this.hideTimer = window.setTimeout(() => this.show(null), prefersReducedMotion() ? 2500 : 1800);
      window.setTimeout(() => this.next(), 300);
    };
    if (!('speechSynthesis' in window)) {
      window.setTimeout(done, 2500);
      return;
    }
    window.setTimeout(() => {
      const u = new SpeechSynthesisUtterance(m.speech ?? m.text);
      u.lang = 'pt-BR';
      if (this.voice) u.voice = this.voice;
      u.rate = m.tone === 'crit' ? 1.15 : 1.05;
      u.onend = done;
      u.onerror = done;
      window.speechSynthesis.speak(u);
      window.setTimeout(() => {
        if (this.speaking) window.speechSynthesis.cancel();
        done();
      }, 9000);
    }, 200);
  }
}

/** "22,5" falado: "22 vírgula 5". */
export const speakSeconds = (ms: number): string => {
  const s = ms / 1000;
  const m = Math.floor(s / 60);
  const r = (s - m * 60).toFixed(1).replace('.', ' vírgula ');
  return m ? `${m} minuto${m > 1 ? 's' : ''} e ${r}` : r;
};
