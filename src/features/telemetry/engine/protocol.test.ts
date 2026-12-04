import { describe, expect, it } from 'vitest';
import { ALL_PINS, SENSOR_MAP } from '../../bench/engine/parts';
import { FAULTS, LineFramer, WIRE_IDS, WIRE_PINS, faultsIn, paramCommand, parseMessage } from './protocol';

// Linhas exatamente como o firmware (firmware/telemetria/telemetria.ino) manda
const FRAME =
  '{"t":12034,"s":24,"n":[0,12,40,820,910,35,0,0],"pos":3512,"e":12,"u":3.4,"pl":143,"pr":137,"vb":7.84,' +
  '"lu":712,"lm":980,"f":0,"fh":1,"m":1,"sr":0,"sx":0,"mc":0,"rl":-1,"rr":-1,"lp":2,"lt":22561,"lc":4120,' +
  '"ox":812,"oy":-35,"dp":-1}';
const CFG =
  '{"cfg":1,"v":1,"kp":0.0500,"ki":0.00000,"kd":1.000,"base":140,"max":230,"fs":1,"rst":"ligado",' +
  '"ie":0,"id":1,"is":0,"ze":41,"zd":47,"mmpwm":2.00,"bitola":100}';
const DIAG =
  '{"diag":1,"itens":[[0,"Sensor: os 8 canais respondendo",""],' +
  '[2,"Motor esquerdo só gira em um sentido: fio IN1 (pino A2 do Nano) solto ou com mau contato","IN1"],' +
  '[2,"Motor direito não gira em nenhum sentido","ENB,OUTD,XYZ"]],' +
  '"correcao":"nenhuma","ze":43,"zd":0,"ie":0,"id":0,"is":0,"ruido":[21,23,20,25,22,24,19,23]}';

describe('protocolo de telemetria: mensagens do carro', () => {
  it('lê um pacote de telemetria completo', () => {
    const m = parseMessage(FRAME);
    expect(m?.kind).toBe('frame');
    if (m?.kind !== 'frame') return;
    expect(m.frame.n).toHaveLength(8);
    expect(m.frame.pl).toBe(143);
    expect(m.frame.m).toBe(1);
    expect(m.frame.lt).toBe(22561);
    expect(m.frame.rl).toBe(-1);
  });
  it('lê a configuração com versão do protocolo e correções de fiação', () => {
    const m = parseMessage(CFG);
    expect(m?.kind).toBe('config');
    if (m?.kind !== 'config') return;
    expect(m.config.v).toBe(1);
    expect(m.config.failsafe).toBe(true);
    expect(m.config.invD).toBe(true);
    expect(m.config.invE).toBe(false);
    expect(m.config.zmD).toBe(47);
  });
  it('lê o check de box e descarta nomes de fio desconhecidos', () => {
    const m = parseMessage(DIAG);
    expect(m?.kind).toBe('diag');
    if (m?.kind !== 'diag') return;
    expect(m.report.items).toHaveLength(3);
    expect(m.report.items[1].level).toBe(2);
    expect(m.report.items[1].wires).toEqual(['IN1']);
    expect(m.report.items[2].wires).toEqual(['ENB', 'OUTD']);
    expect(m.report.correction).toBeNull();
    expect(m.report.noise).toHaveLength(8);
  });
  it('lê eventos e a pergunta do check de box', () => {
    expect(parseMessage('{"msg":"Volta completa"}')).toEqual({ kind: 'event', text: 'Volta completa' });
    expect(parseMessage('{"pergunta":"frente"}')).toEqual({ kind: 'question', question: 'frente' });
  });
  it('ignora linhas de boot da USB e JSON quebrado', () => {
    expect(parseMessage('Painel: http://192.168.4.1  (rede CurumimRacing)')).toBeNull();
    expect(parseMessage('{"t":1,"n":[0,0')).toBeNull();
    expect(parseMessage('[1,2,3]')).toBeNull();
    expect(parseMessage('{"qualquer":1}')).toBeNull();
  });
  it('valores estranhos viram padrões seguros', () => {
    const m = parseMessage('{"t":5,"n":[1,2],"m":9,"pos":"x"}');
    if (m?.kind !== 'frame') throw new Error('esperava frame');
    expect(m.frame.n).toEqual([1, 2, 0, 0, 0, 0, 0, 0]);
    expect(m.frame.m).toBe(0);
    expect(m.frame.pos).toBe(3500);
  });
});

describe('protocolo de telemetria: fios e falhas', () => {
  it('todo fio aponta para pinos que existem na Bancada', () => {
    for (const id of WIRE_IDS) for (const pin of WIRE_PINS[id]) expect(ALL_PINS[pin]).toBeDefined();
  });
  it('os canais S1..S8 usam a mesma pinagem da Bancada', () => {
    SENSOR_MAP.forEach(([s, p]) => expect(WIRE_PINS[s as 'S1']).toEqual([`qre.${s}`, `nano.${p}`]));
  });
  it('IN1 do carro é o A2 da Bancada', () => {
    expect(WIRE_PINS.IN1).toEqual(['l298.IN1', 'nano.A2']);
    expect(WIRE_PINS.ENA).toEqual(['l298.ENA', 'nano.D5']);
  });
  it('máscara de falhas vira lista', () => {
    expect(faultsIn(0)).toHaveLength(0);
    expect(faultsIn((1 << 0) | (1 << 10)).map((f) => f.id)).toEqual(['linha', 'fio']);
    expect(new Set(FAULTS.map((f) => f.bit)).size).toBe(FAULTS.length);
  });
});

describe('protocolo de telemetria: transporte', () => {
  it('remonta linhas quebradas em pedaços de 20 bytes (Bluetooth sem MTU maior)', () => {
    const fr = new LineFramer();
    const stream = `${FRAME}\n${CFG}\n`;
    const lines: string[] = [];
    for (let i = 0; i < stream.length; i += 20) lines.push(...fr.push(stream.slice(i, i + 20)));
    expect(lines).toEqual([FRAME, CFG]);
  });
  it('aceita \\r\\n da USB e ignora linhas vazias', () => {
    const fr = new LineFramer();
    expect(fr.push('a\r\n\r\nb\n')).toEqual(['a', 'b']);
  });
  it('descarta lixo sem fim de linha', () => {
    const fr = new LineFramer(10);
    fr.push('x'.repeat(50));
    expect(fr.push('ok\n')).toEqual(['ok']);
  });
  it('monta comandos de parâmetro', () => {
    expect(paramCommand('kp', 0.085)).toBe('kp=0.085');
    expect(paramCommand('failsafe', false)).toBe('failsafe=0');
    expect(paramCommand('base', 150)).toBe('base=150');
  });
});
