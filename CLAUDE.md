# CLAUDE.md

yomu is a Chrome and Firefox (Manifest V3) extension that shows Japanese subtitles from Jimaku on Crunchyroll, synced by aligning them with Crunchyroll's own subtitle track. It used to be erin's WaniKani client; that now lives in the benkyou repo.

Follow erin's coding standards (the `coding-standards` skill).

## Commands

```bash
npm install
npm test               # vitest run
npm run typecheck      # tsc --noEmit
npm run format:check   # Prettier
npm run build          # node scripts/build.ts → dist/chrome, dist/firefox
```

Node 26+ (`.nvmrc`). Run all of the checks above before pushing.

## Layout

- `src/crunchyroll/watchPlayerRequests.ts` runs in the page's own world (`world: "MAIN"`): it wraps `fetch` to see the player's `/playback/` response (subtitle file URLs) and `/content/v2/cms/objects/` response (series, season, episode number), fetches the reference subtitle file, and posts both to the content script with `window.postMessage`.
- `src/content/` is the content script: finds Jimaku subtitles, aligns them, and draws the overlay and the 字 control panel over the `<video>`'s parent.
- `src/background/` makes every Jimaku request, since content scripts are held to Crunchyroll's cross-origin rules.
- `src/subtitles/` is pure: parsing SRT/VTT/ASS, alignment, furigana.
- `scripts/build.ts` bundles with esbuild and writes a manifest per browser (Chrome uses `background.service_worker`, Firefox `background.scripts`).

## Testing

Crunchyroll needs a signed-in account, so nothing here can reach the real site. Check behaviour in a browser with Playwright against a mock Crunchyroll page: load `dist/chrome` with `launchPersistentContext` (`channel: 'chromium'`), fulfil `www.crunchyroll.com` and `jimaku.cc` requests with `context.route` (set `PW_EXPERIMENTAL_SERVICE_WORKER_NETWORK_EVENTS=1` so the background worker's requests are routed too), and serve the video with range requests so it can seek. Real subtitle pairs for alignment checks: the BLACK TORCH folder of Ajatt-Tools/kitsunekko-mirror has Crunchyroll-timed Arabic `.ass` files (in `extra/`) and Netflix and U-NEXT Japanese captions for the same episodes.
