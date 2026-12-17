export type JimakuEntry = {
  id: number;
  name: string;
  english_name?: string | null;
  japanese_name?: string | null;
};

export type JimakuFile = {
  name: string;
  url: string;
};

const JIMAKU_API = 'https://jimaku.cc/api/';

async function fetchFromJimaku<T>(path: string, apiKey: string): Promise<T> {
  const response = await fetch(new URL(path, JIMAKU_API), {
    headers: { Authorization: apiKey, 'X-Client-ID': 'yomu' },
  });
  if (response.status === 401) throw new Error('Jimaku refused the API key');
  if (!response.ok) throw new Error(`Jimaku answered ${response.status}`);
  return response.json();
}

/** Jimaku only matches an apostrophe or dash of the same kind, but ignores them when left out. */
function simplifySearchQuery(query: string) {
  return query
    .replace(/['’‘`´]/g, '')
    .replace(/[-–—:]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function searchJimakuEntries(query: string, apiKey: string) {
  const search = new URLSearchParams({
    query: simplifySearchQuery(query),
    anime: 'true',
  });
  return fetchFromJimaku<JimakuEntry[]>(`entries/search?${search}`, apiKey);
}

export function listJimakuFiles(
  entryId: number,
  episodeNumber: number | null,
  apiKey: string,
) {
  const search = episodeNumber === null ? '' : `?episode=${episodeNumber}`;
  return fetchFromJimaku<JimakuFile[]>(
    `entries/${entryId}/files${search}`,
    apiKey,
  );
}

export async function downloadJimakuFile(url: string) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Jimaku answered ${response.status}`);
  return response.text();
}
