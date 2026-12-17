import { describe, expect, it } from 'vitest';
import { parseSubtitles } from './parseSubtitles.ts';

describe('parseSubtitles', () => {
  describe('an SRT file', () => {
    const srt = [
      '\uFEFF1',
      '00:00:06,172 --> 00:00:08,216',
      '（局員）おい さっさと運べよ',
      '',
      '2',
      '00:01:08,341 --> 00:01:11,136',
      '<i>こいつ</i>',
      '物ノ怪に憑依されてるんでしょ？',
      '',
    ].join('\r\n');

    it('reads each cue with its times in milliseconds', () => {
      expect(parseSubtitles(srt)).toEqual([
        { start: 6172, end: 8216, text: '（局員）おい さっさと運べよ' },
        {
          start: 68341,
          end: 71136,
          text: 'こいつ\n物ノ怪に憑依されてるんでしょ？',
        },
      ]);
    });
  });

  describe('a WebVTT file', () => {
    const vtt = [
      'WEBVTT',
      '',
      '00:05.000 --> 00:07.500 line:90%',
      'はい',
      '',
    ].join('\n');

    it('reads cues whose times have no hours', () => {
      expect(parseSubtitles(vtt)).toEqual([
        { start: 5000, end: 7500, text: 'はい' },
      ]);
    });
  });

  describe('an ASS file', () => {
    const ass = [
      '[Script Info]',
      'ScriptType: v4.00+',
      '',
      '[Events]',
      'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
      'Dialogue: 0,0:00:13.34,0:00:16.05,Default,,0,0,0,,{\\i1}どこ、ここ？{\\i0}\\Nわからない',
      'Dialogue: 0,0:00:11.08,0:00:12.96,Default,,0,0,0,,\u202bأخرجوهم من هنا!',
      'Dialogue: 0,0:00:20.00,0:00:21.00,Default,,0,0,0,,',
      'Dialogue: 0,0:00:22.00,0:00:23.00,Sign,,0,0,0,,{\\p1}m 0 0 l 10 0 10 10',
    ].join('\n');

    it('reads the dialogue lines in time order, without formatting, blank lines or drawings', () => {
      expect(parseSubtitles(ass)).toEqual([
        { start: 11080, end: 12960, text: 'أخرجوهم من هنا!' },
        { start: 13340, end: 16050, text: 'どこ、ここ？\nわからない' },
      ]);
    });
  });
});
