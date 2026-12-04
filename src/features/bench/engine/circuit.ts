// Motor elétrico da bancada: redes (union-find), inspeção da montagem,
// tarefas por Lab e solução das fontes de energia.
import { fmtV } from '../../../lib/format';
import {
  ALL_PINS, FIRMWARE_OUTPUTS, INTERNAL_LINKS, PART_DEFS, PIN_IDS,
  isGnd as isGndOf, isPwr as isPwrOf, labTaskGroups, maxVOf, pinNames as pinNamesOf, pinOf, roleOf as roleOfBoard,
} from './parts';
import type { BoardId, Issue, IssueLevel, Jumpers, Nets, PartId, Potential, PowerEvent, PowerState, TaskGroup, Wire } from './types';

// ---------------------------------------------------------------------------
// 1) Redes: pinos + fios + trilhas internas + jumpers
// ---------------------------------------------------------------------------
export function buildNets(wires: Wire[], jumpers: Jumpers): Nets {
  const parent: Record<string, string> = {};
  for (const id of PIN_IDS) parent[id] = id;
  const find = (a: string): string => {
    while (parent[a] !== a) {
      parent[a] = parent[parent[a]];
      a = parent[a];
    }
    return a;
  };
  const union = (a: string, b: string) => {
    if (!(a in parent) || !(b in parent)) return;
    const ra = find(a), rb = find(b);
    if (ra !== rb) parent[ra] = rb;
  };
  for (const [a, b] of INTERNAL_LINKS) union(a, b);
  if (jumpers.ENA) union('l298.ENA', 'l298.V5'); // jumper liga ENA ao 5V da placa
  if (jumpers.ENB) union('l298.ENB', 'l298.V5');
  for (const w of wires) union(w.a, w.b);
  const netOf: Record<string, string> = {};
  const members: Record<string, string[]> = {};
  for (const id of PIN_IDS) {
    const r = find(id);
    netOf[id] = r;
    (members[r] ??= []).push(id);
  }
  return { netOf, members };
}

// ---------------------------------------------------------------------------
// 2) Inspeção da montagem (vale com ou sem energia)
// ---------------------------------------------------------------------------
export function lintCircuit(nets: Nets, jumpers: Jumpers, lab: number, board: BoardId = 'nano'): Issue[] {
  const out: Issue[] = [];
  const esp = board === 'esp32';
  const roleOf = (id: string) => roleOfBoard(id, board);
  const isPwr = (id: string) => isPwrOf(id, board);
  const isGnd = (id: string) => isGndOf(id, board);
  const pinNames = (ids: string[]) => pinNamesOf(ids, board);
  const nano = esp ? 'Nano ESP32' : 'Nano';
  const add = (level: IssueLevel, title: string, detail: string, pins: string[], blink = false) =>
    out.push({ level, title, detail, pins, blink });
  const fwOut = FIRMWARE_OUTPUTS[lab] ?? [];

  for (const m of Object.values(nets.members)) {
    if (m.length < 2) continue;
    const pw = m.filter(isPwr);
    const gn = m.filter(isGnd);
    const nanoIO = m.filter((id) => ALL_PINS[id].part === 'nano' && (roleOf(id) === 'io' || roleOf(id) === 'ain'));
    const nanoOut = nanoIO.filter((id) => fwOut.includes(ALL_PINS[id].key));
    const mot = m.filter((id) => roleOf(id) === 'motor');
    const mout = m.filter((id) => roleOf(id) === 'mout');
    const souts = m.filter((id) => roleOf(id) === 'sout');
    const lins = m.filter((id) => roleOf(id) === 'lin');
    const hasBat = m.some((id) => roleOf(id) === 'bat+');
    const enaJ = jumpers.ENA && m.includes('l298.ENA');
    const enbJ = jumpers.ENB && m.includes('l298.ENB');

    if (pw.length && gn.length) {
      add('error', 'Curto-circuito: alimentação ligada direto no GND',
        `${pinNames(pw)} está no mesmo ponto que ${pinNames(gn)}. Ao energizar, a corrente dispara e pode queimar a bateria, o regulador ou as trilhas.`,
        [...pw, ...gn], true);
    }
    if (hasBat) {
      const weak = m.filter((id) => (maxVOf(id, board) ?? Infinity) < 7);
      if (weak.length) add('error', `Sobretensão: 7,4V da bateria em pino de ${esp ? '3,3V' : '5V'}`,
        `${pinNames(weak)} aguenta no máximo ${esp ? '3,3V' : '5V'}. A bateria vai no borne 12V da L298N (ou no VIN do ${nano}).`,
        ['bat.POS', ...weak], true);
    }
    const p33 = m.filter((id) => roleOf(id) === 'pwr33');
    const p5 = m.filter((id) => roleOf(id) === 'pwr5');
    if (p33.length && (p5.length || hasBat)) add('error', '3V3 ligado a uma fonte maior',
      'A saída 3,3V do Nano não pode ser ligada ao 5V nem à bateria.', [...p33, ...p5], true);
    if (m.some((id) => roleOf(id) === 'vin') && p5.length && !hasBat) add('warn', 'VIN alimentado com só 5V',
      esp ? 'O Nano ESP32 precisa de 6–21V no VIN. Ligue a bateria (+) no VIN.' : 'O regulador do Nano precisa de 7–12V no VIN. Para usar o 5V da L298N, ligue no pino 5V do Nano.',
      m.filter((id) => roleOf(id) === 'vin' || roleOf(id) === 'pwr5'));
    if (m.some((id) => roleOf(id) === 'vin12') && (p5.length || p33.length) && !hasBat) add('warn', 'Borne 12V da L298N recebendo só 5V',
      'Os motores ficam fracos e o regulador 5V da placa não funciona. A bateria (+) é que vai no 12V.',
      m.filter((id) => roleOf(id) === 'vin12' || roleOf(id) === 'pwr5'));

    if (esp) {
      const vbus = m.filter((id) => roleOf(id) === 'vbus');
      if (vbus.length && (p5.length || hasBat)) add('error', 'VBUS do Nano ESP32 não é entrada de alimentação',
        'O VBUS só entrega os 5V da USB. Ligar o 5V da L298N (ou a bateria) nele pode queimar a placa ou o computador pelo USB. Alimente o Nano ESP32 pelo VIN (BAT+ → VIN).',
        [...vbus, ...p5, ...(hasBat ? ['bat.POS'] : [])], true);
      if (m.includes('qre.VCC') && (p5.length || vbus.length)) add('error', 'QRE-8D no 5V com o Nano ESP32',
        'Com 5V no sensor, os canais S1..S8 mandam 5V para pinos que aguentam só 3,3V. Alimente o QRE-8D pelo 3V3 do Nano ESP32.',
        ['qre.VCC', ...p5, ...vbus], true);
      const boot = m.filter((id) => roleOf(id) === 'boot');
      if (boot.length && gn.length) add('warn', 'B0/B1 ligados ao GND',
        'Com B0/B1 no GND na hora do reset, o ESP32 entra em modo de gravação e o programa não roda. Deixe B0 e B1 livres.',
        [...boot, ...gn]);
    }

    if (nanoIO.length >= 2) add(nanoOut.length >= 2 ? 'error' : 'warn', `Pinos do ${nano} ligados entre si`,
      `${pinNames(nanoIO)} estão em curto. ${nanoOut.length >= 2 ? 'Duas SAÍDAS brigando podem queimar os pinos.' : 'Cada sinal precisa do seu próprio pino.'}`,
      nanoIO, nanoOut.length >= 2);

    for (const id of nanoIO) {
      const isOut = nanoOut.includes(id);
      const lbl = pinOf(id, board).label;
      if (enaJ || enbJ) {
        const j = enaJ ? 'ENA' : 'ENB';
        add(isOut ? 'error' : 'warn', `Jumper ${j} ainda colocado na L298N`,
          `O pino ${lbl} está ligado ao 5V da placa através do jumper ${j}. ${isOut ? 'Como ele é saída PWM, o pino briga com o 5V e pode queimar. ' : ''}Clique no jumper ${j} da L298N para retirá-lo.`,
          [id, `l298.${j}`], isOut);
        continue;
      }
      if (pw.length || gn.length) add(isOut ? 'error' : 'warn', `${lbl} ligado direto em ${pw.length ? 'alimentação' : 'GND'}`,
        isOut ? 'Este pino é SAÍDA no firmware deste Lab: no nível oposto vira curto e queima o pino.' : 'O pino vai ler um valor fixo e o sinal correto nunca chega.',
        [id, ...pw, ...gn], isOut);
      if (roleOf(id) === 'ain' && (souts.length || lins.length)) add('warn', `${lbl} só funciona como entrada analógica`,
        'A6 e A7 do Nano NÃO funcionam como pino digital. Use A0–A5 ou D2–D12.', [id]);
      if ((ALL_PINS[id].key === 'D0' || ALL_PINS[id].key === 'D1') && (souts.length || lins.length)) add('info', 'D0/D1 são os pinos da Serial',
        'RX0/TX1 conflitam com o USB e o Monitor Serial. Prefira outros pinos.', [id]);
    }

    if (mot.length && nanoIO.length) add('error', 'Motor ligado direto no Arduino',
      'Um pino do Nano fornece ~20 mA e o motor puxa 200 mA ou mais: o pino queima. Os motores vão nas saídas OUT da Ponte H.',
      [...mot, ...nanoIO], true);
    if (mot.length && (pw.length || gn.length) && !mout.length) add('warn', 'Motor ligado direto na alimentação',
      'Assim o motor não tem controle de velocidade nem de sentido. Ligue-o nas saídas OUT1..OUT4.', [...mot, ...pw, ...gn]);
    for (const mm of ['motorL', 'motorR'] as const) {
      if (m.includes(`${mm}.P`) && m.includes(`${mm}.N`)) add('warn', `Terminais do ${PART_DEFS[mm].name} em curto`,
        'M+ e M− do mesmo motor estão no mesmo ponto: ele nunca vai girar.', [`${mm}.P`, `${mm}.N`]);
    }
    if (mout.length >= 2) add('error', 'Saídas OUT da L298N ligadas entre si',
      `${pinNames(mout)} no mesmo ponto: quando uma for HIGH e a outra LOW, a ponte entra em curto.`, mout, true);
    if (mout.length && (pw.length || gn.length)) add('error', 'Saída OUT em curto com alimentação/GND',
      'As saídas de motor não podem ir para 12V, 5V ou GND.', [...mout, ...pw, ...gn], true);
    if (mout.length && (nanoIO.length || souts.length || lins.length)) add('error', 'Saída de potência ligada em pino lógico',
      'OUT1..OUT4 entregam a tensão da bateria: isso queima entradas de 5V.', [...mout, ...nanoIO, ...souts, ...lins], true);
    if (souts.length >= 2) add('warn', 'Canais do QRE-8D misturados',
      `${pinNames(souts)} estão no mesmo fio: o Nano não consegue separar os sensores.`, souts);
    if (souts.length && (pw.length || gn.length)) add('warn', 'Saída do sensor presa em alimentação/GND',
      'O canal ficará com leitura fixa.', [...souts, ...pw, ...gn]);
    const l298in = lins.filter((id) => id.startsWith('l298.'));
    if (souts.length && l298in.length) add('warn', 'Sensor ligado na Ponte H',
      'Os canais S1..S8 devem ir para pinos do Nano, não para a L298N.', [...souts, ...l298in]);
  }

  // Regra de ouro da bancada: GND COMUM
  const N = nets.netOf;
  const all = Object.values(nets.members);
  const nanoToL298 = all.some((m) => m.some((id) => ALL_PINS[id].part === 'nano' && roleOf(id) === 'io') && m.some((id) => ALL_PINS[id].part === 'l298' && roleOf(id) === 'lin'));
  if (nanoToL298 && N['l298.GND'] !== N['nano.GND1']) add('error', 'Falta GND COMUM entre Nano e L298N',
    'Os sinais ENA/IN do Nano não têm referência na Ponte H, então os motores não obedecem. Ligue o GND da L298N ao GND do Nano.',
    ['nano.GND1', 'l298.GND']);
  const nanoToQre = all.some((m) => m.some((id) => ALL_PINS[id].part === 'nano' && roleOf(id) === 'io') && m.some((id) => ALL_PINS[id].part === 'qre' && roleOf(id) !== 'gnd' && roleOf(id) !== 'vcc'));
  if (nanoToQre && N['qre.GND'] !== N['nano.GND1']) add('error', 'Falta GND COMUM entre Nano e QRE-8D',
    'Sem o GND ligado, as leituras dos sensores ficam aleatórias. Ligue o GND do QRE-8D ao GND do Nano.',
    ['nano.GND1', 'qre.GND']);

  const seen = new Set<string>();
  return out.filter((i) => {
    const k = `${i.level}|${i.title}|${[...i.pins].sort().join(',')}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

// ---------------------------------------------------------------------------
// 3) Tarefas do Lab (por ponto elétrico)
// ---------------------------------------------------------------------------
export function evalTasks(nets: Nets, jumpers: Jumpers, lab: number, board: BoardId = 'nano'): TaskGroup[] {
  const same = (a: string, b: string) => nets.netOf[a] === nets.netOf[b];
  return labTaskGroups(lab, board).map(([title, list]) => ({
    title,
    items: list.map((t) => {
      let done: boolean;
      if (t.jumper) done = jumpers[t.jumper] === t.want;
      else if (t.any) done = t.any.some(([a, b]) => same(a, b));
      else done = same(t.a!, t.b!);
      const pins = t.jumper ? [`l298.${t.jumper}`] : t.any ? t.any[0] : [t.a!, t.b!];
      return { ...t, done, pins };
    }),
  }));
}

// ---------------------------------------------------------------------------
// 4) Fontes e tensões: cada rede recebe { v, ref } = tensão em relação a uma
//    rede de referência. Sem caminho de volta (GND) não há circuito fechado.
// ---------------------------------------------------------------------------
export function solvePower(nets: Nets, opts: { batOn: boolean; usb: boolean; jumpers: Jumpers; board?: BoardId }): PowerState {
  const { batOn, usb, jumpers } = opts;
  const esp = opts.board === 'esp32';
  const N = (id: string) => nets.netOf[id];
  const pot: Record<string, Potential> = {};
  const events: PowerEvent[] = [];
  const set = (net: string, v: number, ref: string, src: string) => {
    if (net === ref && Math.abs(v) > 0.01) {
      events.push({ kind: 'short', net, src });
      return;
    }
    const cur = pot[net];
    if (!cur) {
      pot[net] = { v, ref, src: [src] };
      return;
    }
    if (cur.ref !== ref) return; // referências isoladas: não há laço, não há corrente
    if (Math.abs(cur.v - v) < 0.3) {
      if (!cur.src.includes(src)) cur.src.push(src);
      return;
    }
    events.push({ kind: 'clash', net, a: cur.src.join(' + '), b: src, va: cur.v, vb: v });
  };
  const batShort = N('bat.POS') === N('bat.NEG');
  if (batOn && !batShort) {
    set(N('bat.NEG'), 0, N('bat.NEG'), 'Bateria (−)');
    set(N('bat.POS'), 7.4, N('bat.NEG'), 'Bateria 7,4V');
  }
  if (usb) {
    set(N('nano.GND1'), 0, N('nano.GND1'), 'USB (GND)');
    set(N('nano.V5'), 5, N('nano.GND1'), esp ? 'USB 5V (VBUS)' : 'USB 5V');
  }
  const rG = N('l298.GND'), nG = N('nano.GND1');
  for (let i = 0; i < 4; i++) {
    const p12 = pot[N('l298.V12')];
    if (jumpers.EN5V && p12 && p12.ref === rG && p12.v >= 6.5 && p12.v <= 15) set(N('l298.V5'), 5, rG, 'Regulador 5V da L298N');
    const pv = pot[N('nano.VIN')];
    if (esp) {
      // Nano ESP32: conversor 3,3V alimentado pelo VIN (6–21V) ou pela USB; o VBUS não alimenta a placa
      if ((pv && pv.ref === nG && pv.v >= 6 && pv.v <= 21) || usb) set(N('nano.V33'), 3.3, nG, '3V3 do Nano ESP32');
    } else {
      if (pv && pv.ref === nG && pv.v >= 6.5 && pv.v <= 20) set(N('nano.V5'), 5, nG, 'Regulador do Nano (VIN)');
      const p5 = pot[N('nano.V5')];
      if (p5 && p5.ref === nG && p5.v >= 4.3 && p5.v <= 5.6) set(N('nano.V33'), 3.3, nG, '3V3 do Nano');
    }
  }
  /** number = tensão; null = nada chega; undefined = chega, mas o GND não fecha o circuito */
  const rel = (pin: string, refPin: string): number | null | undefined => {
    const p = pot[N(pin)];
    if (!p) return null;
    return p.ref === N(refPin) ? p.v : undefined;
  };
  const nanoV = rel('nano.V5', 'nano.GND1');
  const nano33 = rel('nano.V33', 'nano.GND1');
  const qreV = rel('qre.VCC', 'qre.GND');
  const l298Vs = rel('l298.V12', 'l298.GND');
  const l298V5 = rel('l298.V5', 'l298.GND');

  const damaged: Partial<Record<PartId, string>> = {};
  const REF_OF: Partial<Record<PartId, string>> = { nano: 'nano.GND1', l298: 'l298.GND', qre: 'qre.GND' };
  for (const id of PIN_IDS) {
    const pin = pinOf(id, opts.board);
    const refPin = REF_OF[pin.part];
    const maxV = maxVOf(id, opts.board);
    if (!refPin || !maxV) continue;
    const p = pot[N(id)];
    if (p && p.ref === N(refPin) && p.v > maxV + 0.05 && !damaged[pin.part]) {
      damaged[pin.part] = `${pin.label} recebeu ${fmtV(p.v)} (máx. ${String(maxV).replace('.', ',')} V)`;
    }
  }

  let nanoOn: boolean;
  let nanoWhy = '';
  if (esp) {
    nanoOn = typeof nano33 === 'number' && nano33 >= 3.0 && nano33 <= 3.6 && !damaged.nano;
    const pv = rel('nano.VIN', 'nano.GND1');
    if (damaged.nano) nanoWhy = `Nano ESP32 danificado: ${damaged.nano}.`;
    else if (!nanoOn && pv === undefined) nanoWhy = 'A bateria chega ao VIN, mas o GND do Nano ESP32 não fecha o circuito. Ligue o GND do Nano ao GND da L298N/bateria.';
    else if (!nanoOn) nanoWhy = 'O Nano ESP32 está sem energia. Conecte o USB ou ligue a bateria (+) no VIN (6–21V). O VBUS e o 5V da L298N não alimentam esta placa.';
  } else {
    nanoOn = typeof nanoV === 'number' && nanoV >= 4.3 && nanoV <= 5.6 && !damaged.nano;
    if (damaged.nano) nanoWhy = `Nano danificado: ${damaged.nano}.`;
    else if (nanoV === null) nanoWhy = 'Nenhuma fonte chega ao 5V do Nano. Conecte o USB ou leve o 5V da L298N até o pino 5V (ou BAT+ no VIN).';
    else if (nanoV === undefined) nanoWhy = 'Os 5V chegam, mas o GND do Nano não fecha o circuito com a mesma fonte. Ligue o GND do Nano ao GND da L298N/bateria.';
  }

  return {
    pot, events, damaged, nanoOn, nanoWhy,
    qreOn: typeof qreV === 'number' && qreV >= 3.0 && qreV <= 5.6 && !damaged.qre,
    l298Logic: typeof l298V5 === 'number' && l298V5 >= 4.3 && l298V5 <= 5.6 && !damaged.l298,
    dualSupply: !esp && (pot[N('nano.V5')]?.src ?? []).length > 1,
    l298Vs: typeof l298Vs === 'number' ? l298Vs : 0,
    batShort: batOn && batShort,
  };
}

/** Leitura física dos 8 sensores conforme a posição da fita (0..7000). */
export const sensorPhysics = (pos: number): number[] =>
  Array.from({ length: 8 }, (_, i) => {
    const distance = Math.abs(pos - i * 1000);
    return Math.round(Math.max(0, 1000 - Math.pow(distance / 700, 2) * 1000));
  });
