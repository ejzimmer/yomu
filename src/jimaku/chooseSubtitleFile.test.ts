import { describe, expect, it } from 'vitest';
import { chooseSubtitleFile } from './chooseSubtitleFile.ts';

const file = (name: string) => ({
  name,
  url: `https://jimaku.cc/entry/1/download/${name}`,
});

describe('chooseSubtitleFile', () => {
  describe('when there are several files for the episode', () => {
    it('prefers a web release over a TV recording', () => {
      const files = [
        file('Show - 03 [TV].ass'),
        file('Show.S01E03.WEBRip.Netflix.ja[cc].srt'),
      ];
      expect(chooseSubtitleFile(files)?.name).toBe(
        'Show.S01E03.WEBRip.Netflix.ja[cc].srt',
      );
    });

    it('passes over files of only signs or songs', () => {
      const files = [file('Show - 03 [Signs].ass'), file('Show - 03.ass')];
      expect(chooseSubtitleFile(files)?.name).toBe('Show - 03.ass');
    });
  });

  describe('when the only files are archives', () => {
    it('chooses none', () => {
      expect(chooseSubtitleFile([file('Show 01-12.zip')])).toBeUndefined();
    });
  });
});
