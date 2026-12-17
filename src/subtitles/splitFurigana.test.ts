import { describe, expect, it } from 'vitest';
import { splitFurigana } from './splitFurigana.ts';

describe('splitFurigana', () => {
  describe('a line with bracketed readings', () => {
    it('pairs each word with its reading', () => {
      expect(
        splitFurigana('物ノ怪(もののけ)に憑依（ひょうい）されてる'),
      ).toEqual([
        { text: '物ノ怪', reading: 'もののけ' },
        { text: 'に' },
        { text: '憑依', reading: 'ひょうい' },
        { text: 'されてる' },
      ]);
    });
  });

  describe('a speaker name in brackets at the start of a line', () => {
    it('keeps it as plain text', () => {
      expect(splitFurigana('（局員）おい')).toEqual([{ text: '（局員）おい' }]);
    });
  });
});
