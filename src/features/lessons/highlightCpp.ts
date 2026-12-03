// Realce de sintaxe C++/Arduino leve (sem dependências), linha a linha.
// Suporta comentários de bloco que atravessam linhas.

export type TokKind = 'comment' | 'string' | 'number' | 'keyword' | 'type' | 'preproc' | 'func' | 'const' | 'plain';
export interface Token {
  text: string;
  kind: TokKind;
}

const KEYWORDS = new Set(['if', 'else', 'for', 'while', 'do', 'return', 'break', 'continue', 'switch', 'case', 'default', 'const', 'static', 'volatile', 'true', 'false', 'new', 'delete', 'sizeof', 'struct', 'class', 'public', 'private']);
const TYPES = new Set(['void', 'int', 'float', 'double', 'long', 'unsigned', 'short', 'char', 'bool', 'boolean', 'byte', 'word', 'String', 'uint8_t', 'uint16_t', 'uint32_t', 'int8_t', 'int16_t', 'int32_t', 'size_t', 'QTRSensors']);
const ARDUINO_CONSTS = new Set(['HIGH', 'LOW', 'INPUT', 'OUTPUT', 'INPUT_PULLUP', 'LED_BUILTIN']);

const RE = /(\/\/.*$)|(\/\*)|("(?:[^"\\]|\\.)*"?|'(?:[^'\\]|\\.)*'?)|(\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?[fFuUlL]*\b|\b0x[0-9a-fA-F]+\b)|([A-Za-z_]\w*)/g;

function tokenizeLine(line: string, startInBlock: boolean): { tokens: Token[]; inBlock: boolean } {
  const tokens: Token[] = [];
  const push = (text: string, kind: TokKind) => {
    if (!text) return;
    const last = tokens[tokens.length - 1];
    if (last && last.kind === kind) last.text += text;
    else tokens.push({ text, kind });
  };
  let i = 0;
  let inBlock = startInBlock;

  // Linha de pré-processador inteira (#include, #define)
  if (!inBlock && /^\s*#/.test(line)) {
    const cut = line.indexOf('//');
    if (cut >= 0) {
      push(line.slice(0, cut), 'preproc');
      push(line.slice(cut), 'comment');
    } else push(line, 'preproc');
    return { tokens, inBlock: false };
  }

  while (i < line.length) {
    if (inBlock) {
      const end = line.indexOf('*/', i);
      if (end < 0) {
        push(line.slice(i), 'comment');
        return { tokens, inBlock: true };
      }
      push(line.slice(i, end + 2), 'comment');
      i = end + 2;
      inBlock = false;
      continue;
    }
    RE.lastIndex = i;
    const m = RE.exec(line);
    if (!m) {
      push(line.slice(i), 'plain');
      break;
    }
    if (m.index > i) push(line.slice(i, m.index), 'plain');
    const [text, lineComment, blockStart, str, num, ident] = m;
    if (lineComment) {
      push(text, 'comment');
      i = line.length;
      continue;
    }
    if (blockStart) {
      inBlock = true;
      i = m.index;
      continue;
    }
    if (str) push(text, 'string');
    else if (num) push(text, 'number');
    else if (ident) {
      const after = line.slice(m.index + text.length);
      if (TYPES.has(ident)) push(text, 'type');
      else if (KEYWORDS.has(ident)) push(text, 'keyword');
      else if (ARDUINO_CONSTS.has(ident) || /^[A-Z][A-Z0-9_]+$/.test(ident)) push(text, 'const');
      else if (/^\s*\(/.test(after)) push(text, 'func');
      else push(text, 'plain');
    }
    i = m.index + text.length;
  }
  return { tokens, inBlock };
}

/** Tokeniza o código inteiro, uma lista de tokens por linha. */
export function highlightCpp(code: string): Token[][] {
  let inBlock = false;
  return code.split('\n').map((line) => {
    const r = tokenizeLine(line, inBlock);
    inBlock = r.inBlock;
    return r.tokens;
  });
}

export const TOKEN_CLASS: Record<TokKind, string> = {
  comment: 'tok-comment',
  string: 'tok-string',
  number: 'tok-number',
  keyword: 'tok-keyword',
  type: 'tok-type',
  preproc: 'tok-preproc',
  func: 'tok-func',
  const: 'tok-const',
  plain: '',
};
