const API_KEY = 'jimakuApiKey';
const seasonEntryKey = (seasonId: string) => `jimakuEntryForSeason:${seasonId}`;

export async function readJimakuApiKey(): Promise<string> {
  const stored = await chrome.storage.local.get(API_KEY);
  return typeof stored[API_KEY] === 'string' ? stored[API_KEY].trim() : '';
}

export function saveJimakuApiKey(apiKey: string) {
  return chrome.storage.local.set({ [API_KEY]: apiKey.trim() });
}

/** The Jimaku entry chosen for a Crunchyroll season, so each episode of it finds the same one. */
export async function readSeasonEntry(
  seasonId: string,
): Promise<number | undefined> {
  const key = seasonEntryKey(seasonId);
  const stored = await chrome.storage.local.get(key);
  return typeof stored[key] === 'number' ? stored[key] : undefined;
}

export function saveSeasonEntry(seasonId: string, entryId: number) {
  return chrome.storage.local.set({ [seasonEntryKey(seasonId)]: entryId });
}
