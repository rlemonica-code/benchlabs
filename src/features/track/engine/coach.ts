// Instrutor de PID — transforma a telemetria em instruções para o aluno.
// Limites calibrados no próprio simulador (loop de 4 ms, sensor QRE-8D):
//   zig-zag    = trocas de lado da linha por segundo nas retas
//   curva      = erro médio |posição − 3500| nas curvas
//   tremedeira = variação média da correção (PWM esq − dir) a cada loop
import { clamp, fmtNum } from '../../../lib/format';
import type { GainSet, Lap, StatSummary } from './physics';

export type GainKey = keyof GainSet;
type Range = readonly [number, number];
export type Level = 0 | 1 | 2;
export type Tone = 'idle' | 'good' | 'warn' | 'bad';

export const COACH_LIMITS = { osc: [0.4, 1.0], curve: [550, 900], jitter: [170, 260], sat: [0.3, 0.5], lost: [0.01, 0.05] } as const satisfies Record<string, Range>;
export const GAIN_LIMITS: Record<GainKey, Range> = { kp: [0, 0.3], ki: [0, 0.002], kd: [0, 6], base: [0, 255], brake: [0, 0.9] };
export const GAIN_NAMES: Record<GainKey, string> = { kp: 'Kp', ki: 'Ki', kd: 'Kd', base: 'velBase', brake: 'Freio em curva' };

export const coachLvl = (v: number, [a, b]: Range): Level => (v >= b ? 2 : v >= a ? 1 : 0);

export const fmtGain = (k: GainKey, v: number): string =>
  (k === 'kp' ? v.toFixed(3) : k === 'ki' ? v.toFixed(4) : k === 'kd' ? v.toFixed(2) : k === 'brake' ? `${Math.round(v * 100)}%` : String(Math.round(v))).replace('.', ',');

export const roundGain = (k: GainKey, v: number): number =>
  k === 'kp' ? Math.round(v / 0.005) * 0.005
    : k === 'ki' ? Math.round(v / 0.0001) * 0.0001
      : k === 'kd' || k === 'brake' ? Math.round(v / 0.05) * 0.05
        : Math.round(v / 5) * 5;

export interface CoachAction {
  key: GainKey;
  to: number;
  label: string;
}

export function coachAct(key: GainKey, from: number, to: number): CoachAction {
  const v = Number(roundGain(key, clamp(to, GAIN_LIMITS[key][0], GAIN_LIMITS[key][1])).toFixed(4));
  return { key, to: v, label: `${v > from ? '↑' : '↓'} ${GAIN_NAMES[key]} ${fmtGain(key, from)} → ${fmtGain(key, v)}` };
}

/** Zig-zag por segundo: nas retas quando há reta suficiente; senão, estimado na pista toda. */
export const oscValue = (m: Pick<StatSummary, 'straightT' | 'oscRate' | 'flipRate'>): number => (m.straightT >= 1.0 ? m.oscRate : m.flipRate * 0.5);

export interface Gauge {
  key: keyof typeof COACH_LIMITS;
  label: string;
  value: string;
  level: Level;
  pct: number;
  hint: string;
}

export function coachGauges(m: StatSummary | null): Gauge[] {
  if (!m) return [];
  const oscV = oscValue(m);
  return [
    { key: 'osc', label: 'Zig-zag nas retas', value: `${fmtNum(oscV, 1)} /s`, level: coachLvl(oscV, COACH_LIMITS.osc), pct: Math.min(1, oscV / 2), hint: 'Trocas de lado da linha por segundo. Alto = Kd baixo ou Kp alto.' },
    { key: 'curve', label: 'Erro nas curvas', value: `${Math.round(m.curveAbsE)}`, level: coachLvl(m.curveAbsE, COACH_LIMITS.curve), pct: Math.min(1, m.curveAbsE / 1500), hint: 'Erro médio |posição − 3500| nas curvas. Alto = Kp baixo (demora a virar).' },
    { key: 'jitter', label: 'Tremedeira do PWM', value: `${Math.round(m.jitter)}`, level: coachLvl(m.jitter, COACH_LIMITS.jitter), pct: Math.min(1, m.jitter / 400), hint: 'Quanto a correção pula a cada loop. Alto = Kd alto amplificando ruído.' },
    { key: 'sat', label: 'Motores no limite (255)', value: `${Math.round(m.satPct * 100)}%`, level: coachLvl(m.satPct, COACH_LIMITS.sat), pct: m.satPct, hint: 'Tempo com PWM no máximo: sem margem para corrigir. Alto = velBase alta.' },
    { key: 'lost', label: 'Linha perdida', value: `${fmtNum(m.lostPct * 100, 1)}%`, level: coachLvl(m.lostPct, COACH_LIMITS.lost), pct: Math.min(1, m.lostPct * 10), hint: 'Tempo em que nenhum sensor via a fita.' },
  ];
}

/** Saída de pista guardada pelo instrutor (com os ganhos usados naquele momento). */
export interface OffInfo {
  t: number;
  corner: string | null;
  v: number;
  skid: boolean;
  /** Vinha em zig-zag forte antes de sair. */
  osc: boolean;
  reason: string;
  cfg: GainSet;
}

export interface CoachContext {
  started: boolean;
  /** Última saída de pista ainda "em aberto" (sem volta limpa depois dela). */
  off: OffInfo | null;
  /** velBase em que o robô derrapou (teto de aderência). */
  skidCeil: number | null;
}

export interface Advice {
  tone: Tone;
  title: string;
  detail: string;
  actions: CoachAction[];
}

/** Diagnóstico principal + ações sugeridas (em ordem de prioridade). */
export function coachAdvice(m: StatSummary | null, cfg: GainSet, ctx: CoachContext): Advice {
  const { kp, kd, ki, base } = cfg;
  const brake = cfg.brake || 0;
  if (!ctx.started) return { tone: 'idle', title: 'Pronto para analisar', detail: 'Clique em Largar. A cada 2,5 s eu leio a telemetria (erro, zig-zag, PWM) e a cada volta dou uma nota e digo o que ajustar no Kp, no Kd e na velBase.', actions: [] };
  const kdIdeal = 15 * kp;
  const off = ctx.off;
  const at = off?.corner ? ` em ${off.corner}` : '';
  const changed = !!off && (['kp', 'kd', 'ki', 'base', 'brake'] as const).some((k) => Math.abs((cfg[k] || 0) - (off.cfg[k] || 0)) > 1e-9);

  // 1) Saiu da pista e nada foi mudado ainda
  if (off && !changed) {
    if (kd < kdIdeal * 0.8) return { tone: 'bad', title: `Saiu${at}: Kd baixo para este Kp`, detail: `Antes de mexer na velocidade, equilibre o PID. Com Kd baixo o robô passa do ponto ao sair da curva, corrige de forma brusca e perde a linha (ou derrapa). Regra prática para o loop de 4 ms: Kd ≈ 15 × Kp = ${fmtNum(kdIdeal, 2)}.`, actions: [coachAct('kd', kd, Math.max(kd + 0.5, kdIdeal))] };
    if (off.skid) {
      const acts = [coachAct('base', base, base - 15)];
      if (brake < 0.6 && base >= 150) acts.push(coachAct('brake', brake, brake + 0.2));
      return { tone: 'bad', title: `Derrapou${at}`, detail: `Saiu a ${fmtNum(off.v)} m/s: a velocidade passou do limite de aderência dos pneus nessa curva. Não é o PID, é velocidade. Reduza a velBase ou ative o freio em curva (a velBase cai quando o erro cresce).`, actions: acts };
    }
    if (off.osc) return { tone: 'bad', title: `Saiu${at} balançando: falta Kd`, detail: `O robô vinha em zig-zag e perdeu a linha. O Kd amortece a oscilação. Regra prática para o loop de 4 ms: Kd ≈ 15 × Kp = ${fmtNum(kdIdeal, 2)}.`, actions: [coachAct('kd', kd, Math.max(kd + 0.5, kdIdeal)), coachAct('kp', kp, kp * 0.8)] };
    if (kp < 0.2) return { tone: 'bad', title: `Escapou${at} sem derrapar: falta Kp`, detail: 'A fita saiu da barra de sensores porque o robô não virou rápido o bastante. Aumente o Kp (correção mais forte) e o Kd junto, para não oscilar.', actions: [coachAct('kp', kp, kp + 0.02), coachAct('kd', kd, Math.max(kd, 15 * (kp + 0.02)))] };
    return { tone: 'bad', title: 'Escapou com ganhos altos', detail: 'Os ganhos já são altos; o limite agora é a velocidade.', actions: [coachAct('base', base, base - 15)] };
  }
  if (!m) return { tone: 'idle', title: off ? 'Ajuste feito — vamos testar' : 'Coletando dados…', detail: 'Deixe o robô andar alguns segundos para eu medir o comportamento.', actions: [] };

  // 2) Sintomas da janela atual
  const oscV = oscValue(m);
  const osc = coachLvl(oscV, COACH_LIMITS.osc), curve = coachLvl(m.curveAbsE, COACH_LIMITS.curve);
  const jit = coachLvl(m.jitter, COACH_LIMITS.jitter), sat = coachLvl(m.satPct, COACH_LIMITS.sat);
  if (osc === 2) {
    if (kd < kdIdeal * 0.8) return { tone: 'bad', title: 'Zig-zag: falta Kd', detail: `O robô balança de um lado para o outro nas retas (${fmtNum(oscV, 1)} trocas/s). O Kd "freia" a correção quando o erro muda rápido. Regra prática para o loop de 4 ms: Kd ≈ 15 × Kp = ${fmtNum(kdIdeal, 2)}.`, actions: [coachAct('kd', kd, Math.max(kd + 0.5, kdIdeal)), coachAct('kp', kp, kp * 0.8)] };
    return { tone: 'bad', title: 'Zig-zag: Kp alto demais', detail: `O Kd já está proporcional ao Kp, mas o robô ainda oscila (${fmtNum(oscV, 1)} trocas/s). Reduza o Kp ~20% e mantenha Kd ≈ 15 × Kp.`, actions: [coachAct('kp', kp, kp * 0.8), coachAct('base', base, base - 10)] };
  }
  if (jit === 2 || (jit === 1 && sat >= 1 && kd > kdIdeal * 1.5)) {
    return { tone: 'warn', title: 'PWM tremendo: Kd alto demais', detail: `A correção pula a cada loop (${Math.round(m.jitter)}): o Kd está amplificando o ruído dos sensores. O motor "chia", esquenta e gasta bateria. Reduza o Kd ~30%.`, actions: [coachAct('kd', kd, kd * 0.7)] };
  }
  if (curve >= 1 && osc === 0) {
    return { tone: curve === 2 ? 'bad' : 'warn', title: 'Lento para corrigir nas curvas: falta Kp', detail: `Nas curvas o erro médio está em ${Math.round(m.curveAbsE)} (bom é abaixo de 500). O robô "abre" a curva e quase perde a linha. Aumente o Kp, e o Kd junto para não oscilar.`, actions: [coachAct('kp', kp, kp + 0.02), coachAct('kd', kd, Math.max(kd, 15 * (kp + 0.02)))] };
  }
  if (osc === 1) return { tone: 'warn', title: 'Começando a oscilar', detail: `Um leve zig-zag apareceu (${fmtNum(oscV, 1)} trocas/s). Um pouco mais de Kd resolve antes de virar problema.`, actions: [coachAct('kd', kd, kd + 0.5)] };
  if (sat === 2) return { tone: 'warn', title: 'Motores no limite', detail: `O PWM fica em 255 durante ${Math.round(m.satPct * 100)}% do tempo: não sobra margem para o PID corrigir. Reduza a velBase.`, actions: [coachAct('base', base, base - 10)] };
  if (ki > 0.001) return { tone: 'warn', title: 'Ki alto', detail: 'Em seguidor de linha o Ki quase sempre fica em 0 (ou até 0,0003). Ki alto acumula erro e causa oscilações lentas.', actions: [coachAct('ki', ki, 0.0002)] };

  // 3) Sem sintomas agora, mas a saída ainda não foi "confirmada" com volta limpa
  if (off) return { tone: 'warn', title: 'Ajuste feito — confirme com uma volta limpa', detail: `Depois da saída${at} você mudou os ganhos e agora o robô está estável. Complete uma volta inteira sem sair; se escapar de novo, eu indico o próximo ajuste.`, actions: [] };

  // 4) Tudo limpo: ganhar velocidade respeitando o teto de aderência
  const ceil = ctx.skidCeil;
  if (ceil && base + 10 >= ceil - 5) {
    if (brake < 0.6) return { tone: 'good', title: 'No limite de aderência', detail: `Com velBase ${ceil} o robô derrapou. Para ganhar tempo sem derrapar, use o freio em curva: ele acelera nas retas e reduz quando o erro cresce.`, actions: [coachAct('brake', brake, brake + 0.2)] };
    return { tone: 'good', title: 'Ajuste no limite — excelente!', detail: `Estável, sem zig-zag e logo abaixo do limite de aderência (velBase ${ceil}). Para baixar mais o tempo: outro motor, pneu com mais aderência ou braço do sensor maior.`, actions: [] };
  }
  if (base >= 250) return { tone: 'good', title: 'No máximo!', detail: 'Ajuste estável na velocidade máxima. Para ir além, só com outro motor ou pista.', actions: [] };
  return { tone: 'good', title: 'Ajuste bom — hora de acelerar', detail: 'Sem zig-zag, erro baixo nas curvas e PWM com folga. Aumente a velBase de 10 em 10. Se surgir zig-zag ou o robô escapar, eu aviso o que mexer.', actions: [coachAct('base', base, base + 10)] };
}

/** Nota da volta (0–100): estabilidade, precisão e limpeza. */
export function lapScore(st: StatSummary | null | undefined): number | null {
  if (!st) return null;
  let sc = 100;
  sc -= Math.min(35, st.oscRate * 18);
  sc -= Math.min(25, Math.max(0, st.curveAbsE - 250) / 40);
  sc -= st.offs * 20;
  sc -= Math.min(10, Math.max(0, st.jitter - 150) / 12);
  sc -= Math.min(10, st.satPct * 20);
  sc -= Math.min(10, st.lostPct * 200);
  return Math.round(clamp(sc, 0, 100));
}

export const scoreClass = (sc: number | null): string => (sc == null ? 'text-slate-500' : sc >= 85 ? 'text-emerald-400' : sc >= 60 ? 'text-amber-300' : 'text-rose-400');

// ---------------------------------------------------------------------------
// Assistente passo a passo (método prático: Kp → Kd → velocidade)
// ---------------------------------------------------------------------------
export type GuideStepId = 'prep' | 'kp' | 'kd' | 'lap' | 'speed' | 'copy';
export const GUIDE_STEPS: { id: GuideStepId; title: string; short: string }[] = [
  { id: 'prep', title: 'Preparar', short: 'Kp baixo, Kd 0, devagar' },
  { id: 'kp', title: 'Achar o Kp de oscilação', short: 'Subir Kp até o zig-zag' },
  { id: 'kd', title: 'Amortecer com Kd', short: 'Subir Kd até parar o zig-zag' },
  { id: 'lap', title: 'Volta limpa', short: 'Uma volta sem sair' },
  { id: 'speed', title: 'Acelerar', short: 'Volta limpa com velBase ≥ 180' },
  { id: 'copy', title: 'Levar para o robô', short: 'Copiar ganhos p/ o firmware' },
];

/** Passo "Preparar" concluído pelos próprios ganhos. */
export const guidePrepDone = (g: GainSet): boolean => g.kd === 0 && g.ki === 0 && g.base <= 130 && g.kp <= 0.035;

/** Avanço do assistente a partir de uma janela de telemetria (a cada 2,5 s). */
export function guideCheckWindow(step: GuideStepId, m: StatSummary, g: GainSet): boolean {
  if (step === 'kp') return g.kp > 0.025 && m.straightT >= 1.0 && m.oscRate >= 1.0 && m.oscRate * m.straightT >= 3;
  if (step === 'kd') return g.kd > 0 && oscValue(m) < 0.3 && m.offs === 0 && m.straightT >= 1.0;
  return false;
}

/** Avanço do assistente ao completar uma volta. */
export function guideCheckLap(step: GuideStepId, lap: Lap): boolean {
  if (step === 'lap') return lap.valid && lap.stats.oscRate < 0.6;
  if (step === 'speed') return lap.valid && lap.cfg.base >= 180;
  return false;
}

export const CHEAT_SHEET: [symptom: string, cause: string, fix: string][] = [
  ['Balança de um lado para o outro nas retas (zig-zag)', 'Kd baixo (ou Kp alto)', '↑ Kd até Kd ≈ 15 × Kp; se continuar, ↓ Kp 20%'],
  ['"Abre" nas curvas, demora a voltar para a linha', 'Kp baixo', '↑ Kp em +0,02 (e ajuste o Kd junto)'],
  ['Derrapa e sai de frente na curva', 'Velocidade acima da aderência', '↓ velBase ou ative o freio em curva'],
  ['PWM pulando / motor chiando', 'Kd alto amplificando ruído', '↓ Kd 30%'],
  ['PWM quase sempre em 255', 'Sem margem para corrigir', '↓ velBase'],
  ['Desvio constante para um lado na reta', 'Motores desiguais', 'Ki pequeno (0,0001–0,0003)'],
  ['Robô para quando perde a linha', 'Parada de emergência ligada', 'Normal no Lab 04: recoloque e reduza a velBase'],
];

/** Trecho de código com os ganhos ajustados, pronto para colar no firmware. */
export function gainsSnippet(g: GainSet, trackName: string, motorName: string): string {
  return [
    `// Ganhos ajustados no simulador CURUMIM RACING (${trackName}, ${motorName})`,
    `float Kp = ${g.kp};`,
    `float Ki = ${g.ki};`,
    `float Kd = ${g.kd};`,
    `int velBase = ${g.base};`,
    ...(g.brake
      ? ['', '// Freio em curva — no loop(), depois de calcular o erro:', `int baseCurva = velBase * (1.0 - ${g.brake} * min(1.0, abs(erro) / 3500.0));`, 'int motorEsquerdo = baseCurva + PID;', 'int motorDireito  = baseCurva - PID;']
      : []),
  ].join('\n');
}
