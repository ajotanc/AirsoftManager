import { describe, it, expect } from 'vitest';
import { textOf } from './broadcast.js';

describe('textOf', () => {
  it('junta os pedaços da resposta e ignora o raciocínio', () => {
    const data = { candidates: [{ content: { parts: [{ text: 'pensando', thought: true }, { text: 'Escola Êxodo Air' }, { text: 'soft. 🎯 ' }] } }] };
    expect(textOf(data)).toBe('Escola Êxodo Airsoft. 🎯');
  });

  it('resposta sem texto vira vazio', () => expect(textOf({})).toBe(''));
});
