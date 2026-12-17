import type { JimakuFile } from './jimaku.ts';

const SUBTITLE_EXTENSIONS = ['.srt', '.ass', '.ssa', '.vtt'];

export function isSubtitleFile(file: JimakuFile) {
  const name = file.name.toLowerCase();
  return SUBTITLE_EXTENSIONS.some((extension) => name.endsWith(extension));
}

/**
 * Picks the file most likely to be full Japanese dialogue: web releases (Netflix, Amazon and the
 * like) are complete and cleanly timed, while files marked as signs, songs or another language
 * aren't what's wanted.
 */
export function chooseSubtitleFile(
  files: JimakuFile[],
): JimakuFile | undefined {
  const rank = (file: JimakuFile) => {
    const name = file.name.toLowerCase();
    let score = 0;
    if (/netflix|amazon|amzn|u-next|abema|webrip|web-dl/.test(name)) score += 2;
    if (name.endsWith('.srt')) score += 1;
    if (/\b(signs?|songs?|forced|op|ed|chs|cht|eng?|en-us)\b/.test(name))
      score -= 3;
    return score;
  };
  return files
    .filter(isSubtitleFile)
    .sort((first, second) => rank(second) - rank(first))[0];
}
