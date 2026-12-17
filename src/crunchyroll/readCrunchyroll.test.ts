import { describe, expect, it } from 'vitest';
import {
  chooseReferenceTrack,
  readEpisode,
  readEpisodeIdFromUrl,
  readSubtitleTracks,
} from './readCrunchyroll.ts';

describe('readSubtitleTracks', () => {
  it('lists every subtitle file the player was offered', () => {
    const playback = {
      subtitles: {
        'en-US': {
          language: 'en-US',
          url: 'https://example.com/en.ass',
          format: 'ass',
        },
        'ar-SA': {
          language: 'ar-SA',
          url: 'https://example.com/ar.ass',
          format: 'ass',
        },
      },
    };
    expect(readSubtitleTracks(playback)).toEqual([
      { language: 'en-US', url: 'https://example.com/en.ass', format: 'ass' },
      { language: 'ar-SA', url: 'https://example.com/ar.ass', format: 'ass' },
    ]);
  });
});

describe('chooseReferenceTrack', () => {
  describe('when English is offered', () => {
    it('chooses English', () => {
      const tracks = [
        { language: 'ar-SA', url: 'ar', format: 'ass' },
        { language: 'en-US', url: 'en', format: 'ass' },
      ];
      expect(chooseReferenceTrack(tracks)?.url).toBe('en');
    });
  });

  describe('when only Japanese and another language are offered', () => {
    it('chooses the other language', () => {
      const tracks = [
        { language: 'ja-JP', url: 'ja', format: 'ass' },
        { language: 'it-IT', url: 'it', format: 'ass' },
      ];
      expect(chooseReferenceTrack(tracks)?.url).toBe('it');
    });
  });
});

describe('readEpisode', () => {
  it('reads the episode the page is showing', () => {
    const objects = {
      data: [
        {
          id: 'GXXX1',
          episode_metadata: {
            series_title: 'BLACK TORCH',
            season_id: 'GSEASON',
            season_title: 'BLACK TORCH',
            episode_number: 2,
          },
        },
      ],
    };
    expect(readEpisode(objects, 'GXXX1')).toEqual({
      id: 'GXXX1',
      seriesTitle: 'BLACK TORCH',
      seasonId: 'GSEASON',
      seasonTitle: 'BLACK TORCH',
      episodeNumber: 2,
    });
  });
});

describe('readEpisodeIdFromUrl', () => {
  it('reads the id from a watch page address', () => {
    expect(
      readEpisodeIdFromUrl(
        'https://www.crunchyroll.com/watch/GXXX1/the-choice-is-yours',
      ),
    ).toBe('GXXX1');
  });
});
