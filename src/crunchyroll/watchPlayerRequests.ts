import { PAGE_MESSAGE_SOURCE, type PageMessageBody } from './pageMessages.ts';
import {
  chooseReferenceTrack,
  readEpisode,
  readEpisodeIdFromUrl,
  readSubtitleTracks,
} from './readCrunchyroll.ts';

// Runs in the page's own JavaScript world, so it sees the requests Crunchyroll's player makes and
// can fetch the subtitle files they point to with the page's own access.

function postToContentScript(message: PageMessageBody) {
  window.postMessage(
    { ...message, source: PAGE_MESSAGE_SOURCE },
    window.location.origin,
  );
}

function readRequestUrl(input: RequestInfo | URL) {
  if (input instanceof Request) return input.url;
  if (input instanceof URL) return input.href;
  return String(input);
}

async function sendReferenceSubtitles(response: Response) {
  const episodeId = readEpisodeIdFromUrl(window.location.href);
  const track = chooseReferenceTrack(readSubtitleTracks(await response.json()));
  if (!episodeId || !track) return;
  const subtitles = await originalFetch(track.url);
  if (!subtitles.ok) return;
  postToContentScript({
    type: 'reference-subtitles',
    episodeId,
    track,
    text: await subtitles.text(),
  });
}

async function sendEpisode(response: Response) {
  const episodeId = readEpisodeIdFromUrl(window.location.href);
  if (!episodeId) return;
  const episode = readEpisode(await response.json(), episodeId);
  if (episode) postToContentScript({ type: 'episode', episode });
}

const originalFetch = window.fetch;

window.fetch = async function fetchAndWatchPlayer(input, init) {
  const response = await originalFetch.call(this, input, init);
  const url = readRequestUrl(input);
  const method =
    (input instanceof Request ? input.method : init?.method) ?? 'GET';
  if (response.ok && method === 'GET') {
    if (url.includes('/playback/'))
      sendReferenceSubtitles(response.clone()).catch(console.warn);
    if (url.includes('/content/v2/cms/objects/'))
      sendEpisode(response.clone()).catch(console.warn);
  }
  return response;
};
