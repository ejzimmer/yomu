export type SubtitleTrack = {
  language: string;
  url: string;
  format: string;
};

export type Episode = {
  id: string;
  seriesTitle: string;
  seasonId: string;
  seasonTitle: string;
  episodeNumber: number | null;
};

type PlaybackResponse = {
  subtitles?: Record<
    string,
    { language?: string; url?: string; format?: string }
  >;
};

type CmsObjectsResponse = {
  data?: {
    id?: string;
    episode_metadata?: {
      series_title?: string;
      season_id?: string;
      season_title?: string;
      episode_number?: number | null;
    };
  }[];
};

/** The subtitle files Crunchyroll's player was offered for an episode. */
export function readSubtitleTracks(
  playback: PlaybackResponse,
): SubtitleTrack[] {
  return Object.entries(playback.subtitles ?? {}).flatMap(([key, track]) =>
    track.url && key !== 'none'
      ? [
          {
            language: track.language ?? key,
            url: track.url,
            format: track.format ?? 'ass',
          },
        ]
      : [],
  );
}

/**
 * Crunchyroll's own subtitles are timed to its video, so any language will do to line the
 * Japanese file up against. English is the most likely to be complete.
 */
export function chooseReferenceTrack(
  tracks: SubtitleTrack[],
): SubtitleTrack | undefined {
  const languages = ['en-US', 'en-GB', 'es-419', 'pt-BR', 'fr-FR', 'de-DE'];
  for (const language of languages) {
    const track = tracks.find((candidate) => candidate.language === language);
    if (track) return track;
  }
  return tracks.find((track) => !track.language.startsWith('ja'));
}

export function readEpisode(
  objects: CmsObjectsResponse,
  episodeId: string,
): Episode | undefined {
  const item = objects.data?.find((candidate) => candidate.id === episodeId);
  const metadata = item?.episode_metadata;
  if (!item?.id || !metadata?.series_title) return undefined;
  return {
    id: item.id,
    seriesTitle: metadata.series_title,
    seasonId: metadata.season_id ?? '',
    seasonTitle: metadata.season_title ?? metadata.series_title,
    episodeNumber: metadata.episode_number ?? null,
  };
}

export function readEpisodeIdFromUrl(url: string): string | undefined {
  return /\/watch\/([^/?#]+)/.exec(url)?.[1];
}
