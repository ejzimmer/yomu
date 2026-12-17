# 読む

A browser extension for Chrome and Firefox that shows Japanese subtitles on Crunchyroll.

It finds the episode's Japanese subtitles on [Jimaku](https://jimaku.cc), then lines them up with the video by matching them against Crunchyroll's own subtitles for the same episode (in any language), which are already timed to Crunchyroll's video. Readings written in brackets after a word, as web releases do (`憑依(ひょうい)`), show as furigana.

## Set up

1. `npm install` and `npm run build`, which writes `dist/chrome` and `dist/firefox`.
2. Load it:
   - Chrome: `chrome://extensions`, turn on Developer mode, Load unpacked, pick `dist/chrome`.
   - Firefox: `about:debugging#/runtime/this-firefox`, Load Temporary Add-on, pick `dist/firefox/manifest.json`. Temporary add-ons go away when Firefox restarts; to keep it (and to use it on Firefox for Android), sign it as an unlisted add-on on addons.mozilla.org.
3. Make an API key on your [Jimaku account page](https://jimaku.cc/account) and save it in the extension's settings.

On a Crunchyroll episode, the 字 button over the video shows whether the subtitles are synced, and lets you pick another Jimaku entry or file, nudge the timing, turn the subtitles off, or load a subtitle file of your own.

## Develop

Needs Node 26 or later; `.nvmrc` pins it.

```sh
npm test               # unit tests (Vitest)
npm run typecheck
npm run format:check   # Prettier
npm run build
```

## How syncing works

`src/subtitles/alignSubtitles.ts` gives each Japanese cue a shift so that as many cues as possible land on Crunchyroll's cues (mostly on top of one, with an edge lined up), with a cost each time the shift changes. That finds both a constant offset and cuts, such as a part one version has and the other doesn't. Cues that line up have to stay in order, which stops runs of cues jumping to unrelated lines.
