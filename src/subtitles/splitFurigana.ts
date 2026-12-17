export type TextSegment = { text: string; reading?: string };

// Web releases' Japanese captions give readings in brackets straight after the word: 憑依(ひょうい).
const WORD_WITH_READING =
  /([\p{Script=Han}々〆ヵヶ]+(?:ノ[\p{Script=Han}]+)*)[(（]([\p{Script=Hiragana}\p{Script=Katakana}ー]+)[)）]/gu;

/** Splits a line into plain text and words with their bracketed readings, for showing as furigana. */
export function splitFurigana(line: string): TextSegment[] {
  const segments: TextSegment[] = [];
  let plainFrom = 0;
  for (const match of line.matchAll(WORD_WITH_READING)) {
    if (match.index > plainFrom)
      segments.push({ text: line.slice(plainFrom, match.index) });
    segments.push({ text: match[1], reading: match[2] });
    plainFrom = match.index + match[0].length;
  }
  if (plainFrom < line.length) segments.push({ text: line.slice(plainFrom) });
  return segments;
}
