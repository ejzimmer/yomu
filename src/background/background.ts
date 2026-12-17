import {
  downloadJimakuFile,
  listJimakuFiles,
  searchJimakuEntries,
} from '../jimaku/jimaku.ts';
import { readJimakuApiKey } from '../settings.ts';
import {
  describeErrorForContentScript,
  MissingApiKeyError,
  type BackgroundRequest,
} from './backgroundMessages.ts';

async function requireApiKey() {
  const apiKey = await readJimakuApiKey();
  if (!apiKey) throw new MissingApiKeyError();
  return apiKey;
}

async function answerContentScript(request: BackgroundRequest) {
  switch (request.type) {
    case 'search-entries':
      return searchJimakuEntries(request.query, await requireApiKey());
    case 'list-files':
      return listJimakuFiles(
        request.entryId,
        request.episodeNumber,
        await requireApiKey(),
      );
    case 'download-file':
      return downloadJimakuFile(request.url);
    case 'open-options':
      await chrome.runtime.openOptionsPage();
      return null;
  }
}

// Jimaku and its file downloads are fetched here, because a content script's requests are held to
// the page's cross-origin rules and Crunchyroll's page isn't allowed to read from Jimaku.
chrome.runtime.onMessage.addListener(
  (request: BackgroundRequest, _sender, sendReply) => {
    answerContentScript(request).then(
      (value) => sendReply({ ok: true, value }),
      (error: unknown) =>
        sendReply({ ok: false, error: describeErrorForContentScript(error) }),
    );
    return true;
  },
);
