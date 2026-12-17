import type { JimakuEntry, JimakuFile } from '../jimaku/jimaku.ts';

export type BackgroundRequest =
  | { type: 'search-entries'; query: string }
  | { type: 'list-files'; entryId: number; episodeNumber: number | null }
  | { type: 'download-file'; url: string }
  | { type: 'open-options' };

type BackgroundAnswers = {
  'search-entries': JimakuEntry[];
  'list-files': JimakuFile[];
  'download-file': string;
  'open-options': null;
};

export type BackgroundReply<T> =
  { ok: true; value: T } | { ok: false; error: string };

export class MissingApiKeyError extends Error {
  constructor() {
    super('No Jimaku API key');
  }
}

const MISSING_API_KEY = 'missing-api-key';

export function describeErrorForContentScript(error: unknown) {
  if (error instanceof MissingApiKeyError) return MISSING_API_KEY;
  return error instanceof Error ? error.message : String(error);
}

export async function askBackground<Request extends BackgroundRequest>(
  request: Request,
): Promise<BackgroundAnswers[Request['type']]> {
  const reply: BackgroundReply<BackgroundAnswers[Request['type']]> =
    await chrome.runtime.sendMessage(request);
  if (reply.ok) return reply.value;
  if (reply.error === MISSING_API_KEY) throw new MissingApiKeyError();
  throw new Error(reply.error);
}
