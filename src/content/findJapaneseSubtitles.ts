import { askBackground } from '../background/backgroundMessages.ts';
import type { Episode } from '../crunchyroll/readCrunchyroll.ts';
import {
  chooseSubtitleFile,
  isSubtitleFile,
} from '../jimaku/chooseSubtitleFile.ts';
import type { JimakuEntry, JimakuFile } from '../jimaku/jimaku.ts';
import { readSeasonEntry } from '../settings.ts';

export type JapaneseSubtitleChoices = {
  entries: JimakuEntry[];
  entry: JimakuEntry | undefined;
  files: JimakuFile[];
  file: JimakuFile | undefined;
};

async function searchEntriesForEpisode(episode: Episode) {
  const queries = [...new Set([episode.seasonTitle, episode.seriesTitle])];
  const found = new Map<number, JimakuEntry>();
  for (const query of queries) {
    for (const entry of await askBackground({
      type: 'search-entries',
      query,
    })) {
      if (!found.has(entry.id)) found.set(entry.id, entry);
    }
  }
  return [...found.values()];
}

/**
 * The episode's subtitle files, or every file of the entry when Jimaku can't tell which belong to
 * this episode, for example when Crunchyroll numbers episodes across seasons.
 */
export async function listEpisodeFiles(entry: JimakuEntry, episode: Episode) {
  const files = await askBackground({
    type: 'list-files',
    entryId: entry.id,
    episodeNumber: episode.episodeNumber,
  });
  if (files.some(isSubtitleFile) || episode.episodeNumber === null)
    return files;
  return askBackground({
    type: 'list-files',
    entryId: entry.id,
    episodeNumber: null,
  });
}

export async function findJapaneseSubtitles(
  episode: Episode,
): Promise<JapaneseSubtitleChoices> {
  const entries = await searchEntriesForEpisode(episode);
  const savedEntryId = await readSeasonEntry(episode.seasonId);
  const entry =
    entries.find((candidate) => candidate.id === savedEntryId) ?? entries[0];
  if (!entry) return { entries, entry, files: [], file: undefined };
  const files = await listEpisodeFiles(entry, episode);
  return { entries, entry, files, file: chooseSubtitleFile(files) };
}
