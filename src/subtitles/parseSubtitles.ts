export type Cue = {
  start: number;
  end: number;
  text: string;
};

const TIMESTAMP = /(?:(\d+):)?(\d{1,2}):(\d{2})[.,](\d{1,3})/;

function parseTimestamp(value: string): number {
  const match = TIMESTAMP.exec(value.trim());
  if (!match) throw new Error(`Not a timestamp: ${value}`);
  const [, hours = '0', minutes, seconds, fraction] = match;
  const milliseconds = Number(fraction.padEnd(3, '0'));
  return (
    (Number(hours) * 3600 + Number(minutes) * 60 + Number(seconds)) * 1000 +
    milliseconds
  );
}

/** Reads SRT or WebVTT: blocks of "start --> end" followed by text lines. */
function parseSrtOrVtt(source: string): Cue[] {
  const cues: Cue[] = [];
  for (const block of source.replace(/\r/g, '').split(/\n{2,}/)) {
    const lines = block.split('\n');
    const timingIndex = lines.findIndex((line) => line.includes('-->'));
    if (timingIndex === -1) continue;
    const [start, end] = lines[timingIndex].split('-->');
    const text = lines
      .slice(timingIndex + 1)
      .join('\n')
      .replace(/<[^>]+>/g, '')
      .trim();
    if (!text) continue;
    cues.push({
      start: parseTimestamp(start),
      end: parseTimestamp(end.trim().split(/\s/)[0]),
      text,
    });
  }
  return cues;
}

/** Reads the [Events] section of an ASS/SSA file. Drawings and empty lines are left out. */
function parseAss(source: string): Cue[] {
  const cues: Cue[] = [];
  let format: string[] = [];
  for (const line of source.replace(/\r/g, '').split('\n')) {
    if (line.startsWith('Format:')) {
      format = line
        .slice('Format:'.length)
        .split(',')
        .map((field) => field.trim().toLowerCase());
      continue;
    }
    if (!line.startsWith('Dialogue:')) continue;
    const fields = line.slice('Dialogue:'.length).split(',');
    const textIndex = format.indexOf('text');
    const value = (name: string) => fields[format.indexOf(name)];
    const rawText = fields.slice(textIndex).join(',');
    if (/\\p[1-9]/.test(rawText)) continue;
    const text = rawText
      .replace(/\{[^}]*\}/g, '')
      .replace(/\\[Nn]/g, '\n')
      .replace(/\\h/g, ' ')
      .replace(/[\u200e\u200f\u202a-\u202e]/g, '')
      .trim();
    if (!text) continue;
    cues.push({
      start: parseTimestamp(value('start')),
      end: parseTimestamp(value('end')),
      text,
    });
  }
  return cues;
}

export function parseSubtitles(source: string): Cue[] {
  const withoutBom = source.replace(/^\uFEFF/, '');
  const cues =
    /^\s*\[Script Info\]/i.test(withoutBom) ||
    withoutBom.includes('\nDialogue:')
      ? parseAss(withoutBom)
      : parseSrtOrVtt(withoutBom);
  return cues
    .filter((cue) => cue.end > cue.start)
    .sort((a, b) => a.start - b.start);
}
