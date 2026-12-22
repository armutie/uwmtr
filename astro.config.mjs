import { readFile, readdir, writeFile } from 'node:fs/promises';
import { defineConfig } from 'astro/config';

// Set PREVIEW_BASE=/name to build a copy that lives in a subfolder, such as a GitHub Pages preview. Unset, this is the real site.
const base = process.env.PREVIEW_BASE, site = base ? process.env.PREVIEW_SITE : 'https://uwmedtechrobotics.ca';

// Links in the source start at "/". For a preview, point them at the subfolder and ask search engines to skip it.
const preview = {
  name: 'preview-paths',
  hooks: {
    'astro:build:done': async ({ dir }) => {
      for (const file of await readdir(dir, { recursive: true })) {
        if (!/\.(html|css|js)$/.test(file)) continue;
        const url = new URL(file.replaceAll('\\', '/'), dir), text = await readFile(url, 'utf8');
        await writeFile(url, text
          .replace(/(["'`(])\/(?=(?:images|models|projects)\/|favicon\.svg)/g, `$1${base}/`)
          .replace(/href="\/(?=["#])/g, `href="${base}/`)
          .replaceAll(`${site}/images/`, `${site}${base}/images/`)
          .replace('<head>', '<head><meta name="robots" content="noindex">'));
      }
    },
  },
};

export default defineConfig({ site, base, output: 'static', devToolbar: { enabled: false }, integrations: base ? [preview] : [] });
