import { describe, expect, it } from 'vitest';
import { alignSubtitles } from './alignSubtitles.ts';
import type { Cue } from './parseSubtitles.ts';

/** Dialogue-like cues: 1–4 seconds long with 0.2–3 second gaps, the same every run. */
function createDialogue(count: number, seed = 1): Cue[] {
  let state = seed;
  const random = () => {
    state = (state * 1103515245 + 12345) % 2 ** 31;
    return state / 2 ** 31;
  };
  const cues: Cue[] = [];
  let time = 10_000;
  for (let index = 0; index < count; index++) {
    const start = time + Math.round(200 + random() * 2800);
    const end = start + Math.round(1000 + random() * 3000);
    cues.push({ start, end, text: `line ${index}` });
    time = end;
  }
  return cues;
}

function shiftCues(cues: Cue[], offset: number, from = -Infinity) {
  return cues.map((cue) =>
    cue.start >= from
      ? { ...cue, start: cue.start + offset, end: cue.end + offset }
      : cue,
  );
}

/** The reference's own way of dividing up lines: every pair of cues becomes one. */
function mergePairs(cues: Cue[]) {
  const merged: Cue[] = [];
  for (let index = 0; index < cues.length; index += 2) {
    const last = cues[Math.min(index + 1, cues.length - 1)];
    merged.push({ start: cues[index].start, end: last.end, text: 'merged' });
  }
  return merged;
}

function findStart(alignment: { cues: Cue[] }, text: string) {
  return alignment.cues.find((cue) => cue.text === text)?.start;
}

describe('alignSubtitles', () => {
  const japanese = createDialogue(300);

  describe('when the reference is the same lines a few seconds later', () => {
    const reference = shiftCues(createDialogue(300), 4910);

    it('shifts every cue by that much', () => {
      const alignment = alignSubtitles(japanese, reference);
      expect(alignment.runs).toEqual([{ fromCue: 0, offset: 4910 }]);
      expect(findStart(alignment, 'line 150')).toBe(japanese[150].start + 4910);
    });
  });

  describe('when the reference divides the lines up differently', () => {
    const reference = mergePairs(shiftCues(japanese, -7300));

    it('still finds the shift', () => {
      const alignment = alignSubtitles(japanese, reference);
      expect(alignment.runs).toEqual([{ fromCue: 0, offset: -7300 }]);
    });
  });

  describe('when the reference has an extra 30 seconds part way through', () => {
    const cutAt = japanese[120].start;
    const reference = shiftCues(
      shiftCues(japanese, 2000),
      30_000,
      cutAt + 2000,
    );

    it('gives the cues after the cut their own shift', () => {
      const alignment = alignSubtitles(japanese, reference);
      expect(alignment.runs).toEqual([
        { fromCue: 0, offset: 2000 },
        { fromCue: 120, offset: 32_000 },
      ]);
    });
  });

  describe('when part of the episode is missing from the reference', () => {
    const missingFrom = japanese[100].start;
    const missingTo = japanese[130].start;
    const reference = shiftCues(
      japanese.filter(
        (cue) => cue.start < missingFrom || cue.start >= missingTo,
      ),
      missingFrom - missingTo,
      missingTo,
    );

    it('lines up the cues after the missing part', () => {
      const alignment = alignSubtitles(japanese, reference);
      const expectedShift = missingFrom - missingTo;
      expect(findStart(alignment, 'line 99')).toBe(japanese[99].start);
      const shift = findStart(alignment, 'line 200')! - japanese[200].start;
      expect(Math.abs(shift - expectedShift)).toBeLessThanOrEqual(10);
    });

    it('leaves out the missing cues that would be on screen with ones that line up', () => {
      const alignment = alignSubtitles(japanese, reference);
      const onScreenTogether = alignment.cues.filter((cue, index) => {
        const next = alignment.cues[index + 1];
        return next && next.start < cue.end;
      });
      expect(alignment.cues.length).toBeGreaterThan(250);
      expect(onScreenTogether).toEqual([]);
    });
  });
});
