import { build } from 'esbuild';
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';

const packageJson = JSON.parse(await readFile('package.json', 'utf8'));

const crunchyroll = ['*://*.crunchyroll.com/*'];

function createManifest(browser: 'chrome' | 'firefox') {
  return {
    manifest_version: 3,
    name: 'yomu: Japanese subtitles for Crunchyroll',
    short_name: 'yomu',
    version: packageJson.version,
    description:
      'Finds Japanese subtitles on Jimaku and lines them up with Crunchyroll episodes.',
    permissions: ['storage'],
    host_permissions: [...crunchyroll, 'https://jimaku.cc/*'],
    background:
      browser === 'chrome'
        ? { service_worker: 'background.js' }
        : { scripts: ['background.js'] },
    options_ui: { page: 'options.html', open_in_tab: true },
    content_scripts: [
      {
        matches: crunchyroll,
        js: ['watchPlayerRequests.js'],
        run_at: 'document_start',
        world: 'MAIN',
        all_frames: true,
      },
      {
        matches: crunchyroll,
        js: ['content.js'],
        css: ['content.css'],
        run_at: 'document_start',
        all_frames: true,
      },
    ],
    ...(browser === 'firefox' && {
      browser_specific_settings: {
        gecko: {
          id: 'yomu@ejzimmer',
          strict_min_version: '142.0',
          data_collection_permissions: { required: ['none'] },
        },
      },
    }),
  };
}

for (const browser of ['chrome', 'firefox'] as const) {
  const outdir = `dist/${browser}`;
  await rm(outdir, { recursive: true, force: true });
  await mkdir(outdir, { recursive: true });
  const target = browser === 'chrome' ? 'chrome120' : 'firefox142';
  await build({
    entryPoints: {
      background: 'src/background/background.ts',
      content: 'src/content/content.ts',
      watchPlayerRequests: 'src/crunchyroll/watchPlayerRequests.ts',
    },
    bundle: true,
    format: 'iife',
    target,
    outdir,
  });
  await build({
    entryPoints: { options: 'src/options/options.ts' },
    bundle: true,
    format: 'esm',
    target,
    outdir,
  });
  await cp('static', outdir, { recursive: true });
  await writeFile(
    `${outdir}/manifest.json`,
    JSON.stringify(createManifest(browser), null, 2),
  );
}
