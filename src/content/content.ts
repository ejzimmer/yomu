import {
  askBackground,
  MissingApiKeyError,
} from '../background/backgroundMessages.ts';
import {
  isPageMessage,
  type PageMessage,
} from '../crunchyroll/pageMessages.ts';
import type { Episode } from '../crunchyroll/readCrunchyroll.ts';
import { chooseSubtitleFile } from '../jimaku/chooseSubtitleFile.ts';
import { saveSeasonEntry } from '../settings.ts';
import { alignSubtitles } from '../subtitles/alignSubtitles.ts';
import { parseSubtitles, type Cue } from '../subtitles/parseSubtitles.ts';
import { ControlPanel, type PanelState } from './ControlPanel.ts';
import {
  findJapaneseSubtitles,
  listEpisodeFiles,
} from './findJapaneseSubtitles.ts';
import { SubtitleOverlay } from './SubtitleOverlay.ts';

type EpisodeState = PanelState & {
  episode: Episode;
  japanese: Cue[] | undefined;
  aligned: Cue[] | undefined;
};

const REFERENCE_WAIT = 15_000;

const referenceByEpisode = new Map<string, Cue[]>();
let current: EpisodeState | undefined;
let overlay: SubtitleOverlay | undefined;

const panel = new ControlPanel({
  chooseEntry: (entryId) => chooseEntry(entryId).catch(showError),
  chooseFile: (url) => loadJimakuFile(url).catch(showError),
  nudge: (milliseconds) =>
    updateCurrent({ nudge: (current?.nudge ?? 0) + milliseconds }),
  setHidden: (hidden) => updateCurrent({ hidden }),
  loadLocalFile: (text) => useJapaneseText(text),
  openOptions: () => askBackground({ type: 'open-options' }).catch(showError),
});

function updateCurrent(changes: Partial<EpisodeState>) {
  if (!current) return;
  current = { ...current, ...changes };
  panel.render(current);
  overlay?.setHidden(current.hidden);
  const cues = current.aligned ?? current.japanese ?? [];
  const nudge = current.nudge;
  overlay?.showCues(
    nudge === 0
      ? cues
      : cues.map((cue) => ({
          ...cue,
          start: cue.start + nudge,
          end: cue.end + nudge,
        })),
  );
}

function showError(error: unknown) {
  updateCurrent({
    status:
      error instanceof MissingApiKeyError
        ? { kind: 'needs-api-key' }
        : {
            kind: 'failed',
            message: error instanceof Error ? error.message : String(error),
          },
  });
}

/** Runs `work` for the episode showing now, and drops its result if another episode has started since. */
async function forCurrentEpisode<T>(
  work: (state: EpisodeState) => Promise<T>,
): Promise<T | undefined> {
  const state = current;
  if (!state) return undefined;
  const result = await work(state);
  return current?.episode.id === state.episode.id ? result : undefined;
}

function syncJapaneseSubtitles() {
  if (!current?.japanese) return;
  const reference = referenceByEpisode.get(current.episode.id);
  if (!reference) {
    updateCurrent({ aligned: undefined, status: { kind: 'waiting' } });
    const episodeId = current.episode.id;
    setTimeout(() => {
      if (
        current?.episode.id === episodeId &&
        !referenceByEpisode.has(episodeId)
      ) {
        updateCurrent({ status: { kind: 'unsynced' } });
      }
    }, REFERENCE_WAIT);
    return;
  }
  updateCurrent({ status: { kind: 'syncing' } });
  const japanese = current.japanese;
  // Lets the panel show that it's syncing before the alignment holds up the page for a moment.
  setTimeout(() => {
    if (current?.japanese !== japanese) return;
    const alignment = alignSubtitles(japanese, reference);
    updateCurrent({
      aligned: alignment.cues,
      nudge: 0,
      status: { kind: 'synced' },
    });
  }, 50);
}

function useJapaneseText(text: string) {
  const japanese = parseSubtitles(text);
  if (japanese.length === 0) {
    updateCurrent({
      status: { kind: 'failed', message: 'That file has no subtitles in it' },
    });
    return;
  }
  updateCurrent({ japanese, aligned: undefined });
  syncJapaneseSubtitles();
}

async function loadJimakuFile(url: string) {
  updateCurrent({ fileUrl: url, status: { kind: 'waiting' } });
  const text = await forCurrentEpisode(() =>
    askBackground({ type: 'download-file', url }),
  );
  if (text !== undefined) useJapaneseText(text);
}

async function chooseEntry(entryId: number) {
  const state = current;
  const entry = state?.entries.find((candidate) => candidate.id === entryId);
  if (!state || !entry) return;
  await saveSeasonEntry(state.episode.seasonId, entryId);
  updateCurrent({
    entryId,
    files: [],
    fileUrl: undefined,
    status: { kind: 'waiting' },
  });
  const files = await forCurrentEpisode(() =>
    listEpisodeFiles(entry, state.episode),
  );
  if (!files) return;
  const file = chooseSubtitleFile(files);
  updateCurrent({ files, fileUrl: file?.url });
  if (file) await loadJimakuFile(file.url);
  else updateCurrent({ status: { kind: 'not-found' } });
}

async function findSubtitlesForCurrentEpisode() {
  updateCurrent({ status: { kind: 'waiting' } });
  const choices = await forCurrentEpisode((state) =>
    findJapaneseSubtitles(state.episode),
  );
  if (!choices) return;
  updateCurrent({
    entries: choices.entries,
    entryId: choices.entry?.id,
    files: choices.files,
    fileUrl: choices.file?.url,
  });
  if (choices.file) await loadJimakuFile(choices.file.url);
  else updateCurrent({ status: { kind: 'not-found' } });
}

function startEpisode(episode: Episode) {
  if (current?.episode.id === episode.id) return;
  current = {
    episode,
    japanese: undefined,
    aligned: undefined,
    status: { kind: 'waiting' },
    entries: [],
    entryId: undefined,
    files: [],
    fileUrl: undefined,
    nudge: 0,
    hidden: current?.hidden ?? false,
  };
  updateCurrent({});
  findSubtitlesForCurrentEpisode().catch(showError);
}

function receivePageMessage(message: PageMessage) {
  if (message.type === 'episode') {
    startEpisode(message.episode);
    return;
  }
  referenceByEpisode.set(message.episodeId, parseSubtitles(message.text));
  if (current?.episode.id === message.episodeId && current.japanese)
    syncJapaneseSubtitles();
}

window.addEventListener('message', (event) => {
  if (event.source === window && isPageMessage(event.data))
    receivePageMessage(event.data);
});

chrome.storage.onChanged.addListener((changes) => {
  if ('jimakuApiKey' in changes && current?.status.kind === 'needs-api-key') {
    findSubtitlesForCurrentEpisode().catch(showError);
  }
});

// Crunchyroll's player can replace its video element, for example between episodes.
setInterval(() => {
  const video = document.querySelector('video');
  const container = video?.parentElement;
  if (!video || !container) return;
  if (overlay?.video !== video || !overlay.element.isConnected) {
    overlay?.element.remove();
    overlay = new SubtitleOverlay(video);
    updateCurrent({});
  }
  overlay.attachTo(container);
  panel.attachTo(container);
}, 1000);
