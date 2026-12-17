import type { Episode, SubtitleTrack } from './readCrunchyroll.ts';

export const PAGE_MESSAGE_SOURCE = 'yomu-crunchyroll';

export type PageMessageBody =
  | { type: 'episode'; episode: Episode }
  | {
      type: 'reference-subtitles';
      episodeId: string;
      track: SubtitleTrack;
      text: string;
    };

export type PageMessage = PageMessageBody & {
  source: typeof PAGE_MESSAGE_SOURCE;
};

export function isPageMessage(value: unknown): value is PageMessage {
  return (
    typeof value === 'object' &&
    value !== null &&
    (value as { source?: unknown }).source === PAGE_MESSAGE_SOURCE
  );
}
