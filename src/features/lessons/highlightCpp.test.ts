import { describe, expect, it } from 'vitest';
import { highlightCpp } from './highlightCpp';

const kinds = (line: string) => highlightCpp(line)[0].filter((t) => t.text.trim()).map((t) => `${t.kind}:${t.text.trim()}`);

describe('highlightCpp', () => {
  it('reconhece pré-processador e comentário', () => {
    expect(kinds('#include <QTRSensors.h> // biblioteca')).toEqual(['preproc:#include <QTRSensors.h>', 'comment:// biblioteca']);
  });
  it('reconhece tipos, números, funções e constantes', () => {
    const k = kinds('  pinMode(A2, OUTPUT); int x = 150;');
    expect(k).toContain('func:pinMode');
    expect(k).toContain('const:A2');
    expect(k).toContain('const:OUTPUT');
    expect(k).toContain('type:int');
    expect(k).toContain('number:150');
  });
  it('mantém o texto original intacto', () => {
    const code = 'void loop() {\n  float Kp = 0.085; /* bloco\n continua */ x = "oi";\n}';
    const out = highlightCpp(code).map((l) => l.map((t) => t.text).join('')).join('\n');
    expect(out).toBe(code);
  });
  it('comentário de bloco atravessa linhas', () => {
    const lines = highlightCpp('a /* um\ndois */ b');
    expect(lines[1][0].kind).toBe('comment');
    expect(lines[1][lines[1].length - 1].text.trim()).toBe('b');
  });
});
