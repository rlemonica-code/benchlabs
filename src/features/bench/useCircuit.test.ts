import { describe, expect, it } from 'vitest';
import { emptyCircuit, historyReducer, sanitizeCircuit } from './useCircuit';
import type { Circuit } from './engine/types';

const addWire = (id: string) => (c: Circuit): Circuit => ({ ...c, wires: [...c.wires, { id, a: 'nano.D2', b: 'qre.S1', color: '#06b6d4', pts: [] }] });

describe('histórico da montagem', () => {
  it('desfaz e refaz', () => {
    let s = { past: [] as Circuit[], present: emptyCircuit(), future: [] as Circuit[] };
    s = historyReducer(s, { type: 'commit', update: addWire('a') });
    s = historyReducer(s, { type: 'commit', update: addWire('b') });
    expect(s.present.wires).toHaveLength(2);
    s = historyReducer(s, { type: 'undo' });
    expect(s.present.wires.map((w) => w.id)).toEqual(['a']);
    s = historyReducer(s, { type: 'redo' });
    expect(s.present.wires).toHaveLength(2);
    expect(s.future).toHaveLength(0);
  });
  it('arraste ao vivo não cria histórico até soltar', () => {
    let s = { past: [] as Circuit[], present: emptyCircuit(), future: [] as Circuit[] };
    const before = s.present;
    for (let x = 0; x < 5; x++) s = historyReducer(s, { type: 'preview', update: (c) => ({ ...c, pos: { ...c.pos, nano: { x, y: 0 } } }) });
    expect(s.past).toHaveLength(0);
    s = historyReducer(s, { type: 'checkpoint', before });
    expect(s.past).toHaveLength(1);
    s = historyReducer(s, { type: 'undo' });
    expect(s.present).toBe(before);
  });
  it('commit sem mudança não polui o histórico', () => {
    const s0 = { past: [] as Circuit[], present: emptyCircuit(), future: [] as Circuit[] };
    expect(historyReducer(s0, { type: 'commit', update: (c) => c })).toBe(s0);
  });
});

describe('montagem salva', () => {
  it('descarta fios para pinos inexistentes e dados corrompidos', () => {
    const c = sanitizeCircuit({
      wires: [
        { id: 'ok', a: 'bat.POS', b: 'l298.V12', color: '#dc2626', pts: [{ x: 1, y: 2 }, { x: 'a' }] },
        { id: 'x', a: 'nano.D99', b: 'qre.S1', color: '#fff' },
        null,
      ],
      jumpers: { ENA: false, EN5V: 'sim' },
      pos: { nano: { x: 10, y: 20 }, qre: { x: 'a' } },
    });
    expect(c.wires).toHaveLength(1);
    expect(c.wires[0].pts).toEqual([{ x: 1, y: 2 }]);
    expect(c.jumpers).toEqual({ EN5V: true, ENA: false, ENB: true });
    expect(c.pos.nano).toEqual({ x: 10, y: 20 });
    expect(c.pos.qre).toEqual(emptyCircuit().pos.qre);
  });
  it('aceita lixo sem quebrar', () => {
    expect(sanitizeCircuit('lixo').wires).toEqual([]);
    expect(sanitizeCircuit(null).wires).toEqual([]);
  });
});
