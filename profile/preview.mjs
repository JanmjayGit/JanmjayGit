// Builds preview.html (light and dark, GitHub README width) and serves it.
import { readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
const root = new URL('../', import.meta.url);
let md = await readFile(new URL('README.md', root), 'utf8');
const files = {};
for (const [path] of md.matchAll(/profile\/cards\/[\w-]+\.svg/g))
  files[path] = 'data:image/svg+xml;base64,' + (await readFile(new URL(path, root))).toString('base64');
const column = mode => {
  const html = md.replace(/<source[^>]*>/g, '').replace(/(profile\/cards\/[\w-]+)-light\.svg/g, (_, p) => files[`${p}-${mode}.svg`]);
  return `<section style="background:${mode === 'dark' ? '#0d1117' : '#fff'};padding:24px 0"><div>${html}</div></section>`;
};
const page = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Profile preview</title><style>body{margin:0}section div{max-width:846px;margin:auto;padding:0 12px}p{margin:0 0 12px}img{max-width:100%}</style>${column('light')}${column('dark')}`;
await writeFile(new URL('preview.html', root), page);
if (!process.argv.includes('--build'))
  createServer((q, r) => r.writeHead(200, { 'content-type': 'text/html' }).end(page))
    .listen(4173, () => console.log('Preview: http://localhost:4173'));
