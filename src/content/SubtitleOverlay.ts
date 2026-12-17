import type { Cue } from '../subtitles/parseSubtitles.ts';
import { splitFurigana } from '../subtitles/splitFurigana.ts';

function createSegmentNode({
  text,
  reading,
}: {
  text: string;
  reading?: string;
}) {
  if (!reading) return document.createTextNode(text);
  const ruby = document.createElement('ruby');
  const readingElement = document.createElement('rt');
  readingElement.textContent = reading;
  ruby.append(text, readingElement);
  return ruby;
}

/** Shows the cues that are on at the video's current time, over the video. */
export class SubtitleOverlay {
  readonly element = document.createElement('div');
  private readonly text = document.createElement('div');
  private cues: Cue[] = [];
  private shownText = '';
  private hidden = false;

  constructor(readonly video: HTMLVideoElement) {
    this.element.className = 'yomu-overlay';
    this.text.className = 'yomu-overlay-text';
    this.text.lang = 'ja';
    this.element.append(this.text);
    this.followVideo();
  }

  attachTo(container: Element) {
    if (this.element.parentElement !== container)
      container.append(this.element);
  }

  showCues(cues: Cue[]) {
    this.cues = cues;
    this.renderCurrentCues();
  }

  setHidden(hidden: boolean) {
    this.hidden = hidden;
    this.element.hidden = hidden;
  }

  isHidden() {
    return this.hidden;
  }

  private followVideo() {
    const renderEachFrame = () => {
      this.renderCurrentCues();
      this.video.requestVideoFrameCallback(renderEachFrame);
    };
    this.video.requestVideoFrameCallback(renderEachFrame);
    this.video.addEventListener('seeked', () => this.renderCurrentCues());
  }

  private renderCurrentCues() {
    const now = this.video.currentTime * 1000;
    const text = this.cues
      .filter((cue) => cue.start <= now && now < cue.end)
      .map((cue) => cue.text)
      .join('\n');
    if (text === this.shownText) return;
    this.shownText = text;
    this.text.replaceChildren(...splitFurigana(text).map(createSegmentNode));
  }
}
