import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import sharp from 'sharp';
import subsetFont from 'subset-font';
import * as icons from 'simple-icons';

const dir = new URL('./', import.meta.url);
const cfg = JSON.parse(await readFile(new URL('config.json', dir)));
const fontFile = w => readFile(new URL(`../node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-${w}-normal.woff2`, dir));
const fonts = { 400: await fontFile(400), 700: await fontFile(700) };

// ---------- data ----------
const rand = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function sampleData() {
  const r = rand(7), days = [];
  for (let i = 0; i < 365; i++) {
    const level = (i > 200 && i < 214) ? 1 + Math.floor(r() * 4) : r() < 0.55 ? 0 : 1 + Math.floor(r() * 4);
    days.push({ date: new Date(Date.UTC(2025, 11, 24 + i)).toISOString().slice(0, 10), level, count: level * 2 });
  }
  return { commits: 420, prs: 18, issues: 7, stars: 12, repos: 24, followers: 30,
    languages: { Java: 52, JavaScript: 30, CSS: 9, HTML: 6, 'C++': 3 },
    total: days.reduce((s, d) => s + d.count, 0), days };
}
let data, sample = false;
try { data = JSON.parse(await readFile(new URL('data/github.json', dir))); }
catch (e) { if (e.code !== 'ENOENT') throw e; data = sampleData(); sample = true; }

// ---------- helpers ----------
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const sec = n => `${n.toFixed(2)}s`;
const fit = (s, max) => s.length > max ? s.slice(0, max - 1) + '…' : s;
function wrap(s, max, lines) {
  const out = [''];
  for (const word of s.split(/\s+/)) {
    const i = out.length - 1, next = out[i] ? `${out[i]} ${word}` : word;
    if (next.length <= max || !out[i]) out[i] = next; else out.push(word);
  }
  if (out.length > lines) { out.length = lines; out[lines - 1] = fit(out[lines - 1] + '…', max); }
  return out.map(l => fit(l, max));
}

async function card(t, w, h, period, draw, { label = false } = {}) {
  const used = { 400: '', 700: '' };
  const text = (x, y, s, { size = 18, weight = 400, fill = t.text, anchor = 'start', cls = '', delay = 0 } = {}) => {
    used[weight] += s;
    return `<text x="${x}" y="${y}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}"${cls ? ` class="${cls}" style="animation-delay:${sec(delay)}"` : ''}>${esc(s)}</text>`;
  };
  const sq = (x, y, s, fill, cls = '', delay = 0, extra = '') =>
    `<rect x="${+x.toFixed(2)}" y="${+y.toFixed(2)}" width="${s}" height="${s}" rx="${+(s * 0.2).toFixed(2)}" fill="${fill}"${cls ? ` class="${cls}" style="animation-delay:${sec(delay)}"` : ''}${extra}/>`;
  let body = draw({ text, sq });
  if (label && sample) body += text(w - 24, 28, 'Sample data', { size: 13, fill: t.muted, anchor: 'end' });
  let faces = '';
  for (const weight of [400, 700]) if (used[weight]) {
    const sub = await subsetFont(fonts[weight], used[weight], { targetFormat: 'woff2' });
    faces += `@font-face{font-family:JBM;font-weight:${weight};src:url(data:font/woff2;base64,${sub.toString('base64')}) format('woff2')}`;
  }
  // Base styles are the finished card. Animations only hide things temporarily.
  const anim = (name, from, to = 'opacity:1;transform:none') =>
    `.${name}{animation:${name} ${period}s ease-out infinite backwards;transform-box:fill-box;transform-origin:center}@keyframes ${name}{0%{${from}}5%{${to}}87%{${to}}93%,100%{${from}}}`;
  const css = faces + `text{font-family:JBM,monospace}` +
    anim('pop', 'opacity:0;transform:scale(.2)') + anim('fade', 'opacity:0') +
    anim('flip', 'opacity:0;transform:scaleX(0)') + anim('drop', 'opacity:0;transform:translateY(-220px)') +
    `.draw{stroke-dasharray:1;animation:draw ${period}s linear infinite backwards}@keyframes draw{0%{stroke-dashoffset:1}22%,87%{stroke-dashoffset:0}93%,100%{stroke-dashoffset:1}}` +
    `.sweep{opacity:0;animation:sweep ${period}s linear infinite}@keyframes sweep{0%{opacity:0}3%{opacity:.55}7%,100%{opacity:0}}` +
    `@media (prefers-reduced-motion:reduce){*{animation:none!important}}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><style>${css}</style><rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="14" fill="${t.card}" stroke="${t.border}" stroke-width="2"/>${body}</svg>\n`;
}

// ---------- logos ----------
const bySlug = Object.fromEntries(Object.values(icons).filter(i => i?.slug).map(i => [i.slug, i]));
const alias = { java: 'openjdk', 'c++': 'cplusplus', jwt: 'jsonwebtokens', maven: 'apachemaven', 'tailwind css': 'tailwindcss', 'spring boot': 'springboot', 'react.js': 'react', email: 'gmail', 'next.js': 'nextdotjs', 'graphql apis': 'graphql' };
const lineIcons = {
  AWS: 'M7 18h11a4 4 0 0 0 0-8 6 6 0 0 0-11.5-1A4.5 4.5 0 0 0 7 18z',
  Microservices: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  'System Design': 'M9 3h6v5H9zM3 16h6v5H3zM15 16h6v5h-6zM12 8v4M6 16v-4h12v4',
  gRPC: 'M3 8h17l-4-4M21 16H4l4 4',
  Email: 'M2 5h20v14H2zM2 5l10 8 10-8',
  LinkedIn: 'M3 3h18v18H3zM7 10v7M7 7v.5M11 17v-7M11 13c0-4 6-4 6 0v4',
};
// Colours for logos that simple-icons lacks, or whose brand colour is a poor match.
const brand = { java: '#ED8B00', aws: '#FF9900', microservices: '#8B5CF6', 'system design': '#0EA5E9', grpc: '#2DA6B0', linkedin: '#0A66C2' };
const luma = hex => [1, 3, 5].reduce((s, i, k) => s + parseInt(hex.slice(i, i + 2), 16) * [0.2126, 0.7152, 0.0722][k], 0);
function logo(name, x, y, size, color, tile) {
  const key = name.toLowerCase();
  const icon = bySlug[alias[key] ?? key.replace(/[^a-z0-9]/g, '')];
  if (tile) {
    const own = brand[key] ?? (icon && `#${icon.hex}`);
    if (own && !(luma(tile) < 128 && luma(own) < 40)) { // black logos turn white in dark mode
      // Lighten on dark tiles, or darken on light ones, until the logo stands out but keeps its hue.
      const to = luma(tile) < 128 ? 255 : 0;
      let c = own;
      for (let k = 0.1; k <= 1 && Math.abs(luma(c) - luma(tile)) < 70; k += 0.1)
        c = '#' + [1, 3, 5].map(i => Math.round(parseInt(own.slice(i, i + 2), 16) * (1 - k) + to * k).toString(16).padStart(2, '0')).join('');
      color = c;
    }
  }
  const g = `<g transform="translate(${x} ${y}) scale(${size / 24})">`;
  if (icon) return `${g}<path d="${icon.path}" fill="${color}"/></g>`;
  return `${g}<path d="${lineIcons[name] ?? 'M8 6l-6 6 6 6M16 6l6 6-6 6'}" fill="none" stroke="${color}" stroke-width="2"/></g>`;
}

// ---------- photo ----------
const { left, top, size } = cfg.photo.crop;
const cropped = await sharp(new URL(cfg.photo.file, dir).pathname).extract({ left, top, width: size, height: size }).toBuffer();
const px = await sharp(cropped).resize(40, 40).ensureAlpha().raw().toBuffer();
const lum = i => 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2];
const face = [...Array(1600).keys()].map(n => ({ n, a: px[n * 4 + 3], l: lum(n * 4) }));
// Equal-sized tone buckets keep the face readable whatever the photo's exposure.
const tones = face.filter(p => p.a > 128).map(p => p.l).sort((a, b) => a - b);
const cuts = [1, 2, 3, 4, 5, 6].map(i => tones[Math.floor(tones.length * i / 7)]);
const shade = l => cuts.filter(c => l >= c).length;

// ---------- pixel font (5x7, each number is one row) ----------
const glyphs = Object.fromEntries(`A:e,11,11,1f,11,11,11 B:1e,11,11,1e,11,11,1e C:e,11,10,10,10,11,e D:1e,11,11,11,11,11,1e E:1f,10,10,1e,10,10,1f F:1f,10,10,1e,10,10,10 G:e,11,10,17,11,11,f H:11,11,11,1f,11,11,11 I:e,4,4,4,4,4,e J:7,2,2,2,2,12,c K:11,12,14,18,14,12,11 L:10,10,10,10,10,10,1f M:11,1b,15,15,11,11,11 N:11,19,15,13,11,11,11 O:e,11,11,11,11,11,e P:1e,11,11,1e,10,10,10 Q:e,11,11,11,15,12,d R:1e,11,11,1e,14,12,11 S:f,10,10,e,1,1,1e T:1f,4,4,4,4,4,4 U:11,11,11,11,11,11,e V:11,11,11,11,11,a,4 W:11,11,11,15,15,15,a X:11,11,a,4,a,11,11 Y:11,11,a,4,4,4,4 Z:1f,1,2,4,8,10,1f 0:e,11,13,15,19,11,e 1:4,c,4,4,4,4,e 2:e,11,1,2,4,8,1f 3:1e,1,1,e,1,1,1e 4:2,6,a,12,1f,2,2 5:1f,10,1e,1,1,11,e 6:6,8,10,1e,11,11,e 7:1f,1,2,4,8,8,8 8:e,11,11,e,11,11,e 9:e,11,11,f,1,2,c -:0,0,0,1f,0,0,0 .:0,0,0,0,0,c,c`
  .split(' ').map(s => [s[0], s.slice(2).split(',').map(h => parseInt(h, 16))]));

// ---------- streaks ----------
const day = d => new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
let run = [], longest = [];
for (const d of data.days) { run = d.count ? [...run, d] : []; if (run.length > longest.length) longest = run; }
let end = data.days.length - 1;
if (!data.days[end]?.count) end--; // today may not have a commit yet
let current = [];
while (end >= 0 && data.days[end].count) current.unshift(data.days[end--]);
const range = r => r.length ? `${day(r[0].date)} to ${day(r.at(-1).date)}` : 'no active days';

// ---------- leetcode ----------
const lcSample = !data.leetcode;
const lc = data.leetcode ?? { solved: { All: 150, Easy: 80, Medium: 60, Hard: 10 }, streak: 9, activeDays: 120,
  days: sampleData().days.map(d => ({ date: d.date, count: d.level })) };

// ---------- cards ----------
const cards = (t, mode) => ({
  header: () => card(t, 1280, 420, 13, ({ text, sq }) => {
    let s = '';
    for (const p of face) {
      const x = p.n % 40, y = Math.floor(p.n / 40), i = shade(p.l);
      const fill = p.a > 128 ? t.face[i] : t.levels[0];
      s += sq(40 + x * 9, 30 + y * 9, 7.6, fill, 'pop', (x + y) * 0.028);
    }
    const name = [...cfg.name.toUpperCase()].slice(0, 8), cols = name.length * 6 + 3, rows = 11;
    const pitch = Math.min(800 / cols, 19), ox = 440 + (800 - cols * pitch) / 2, oy = 52, r = rand(11);
    for (let c = 0; c < cols; c++) for (let row = 0; row < rows; row++) {
      const x = ox + c * pitch, y = oy + row * pitch, gc = c - 2, gr = row - 2, ch = name[Math.floor(gc / 6)];
      const on = gc >= 0 && gc % 6 < 5 && gr >= 0 && gr < 7 && ((glyphs[ch]?.[gr] ?? 0) >> (4 - gc % 6)) & 1;
      const v = r();
      s += sq(x, y, +(pitch - 3).toFixed(2), t.levels[v < 0.7 ? 0 : v < 0.94 ? 1 : 2]);
      if (on) s += sq(x, y, +(pitch - 3).toFixed(2), t.levels[mode === 'dark' ? 4 : 3], 'pop', 0.6 + c * 0.05);
      s += sq(x, y, +(pitch - 3).toFixed(2), '#FFFFFF', 'sweep', 3.6 + c * 0.04 + row * 0.015, ' opacity="0"');
    }
    s += text(840, 320, fit(cfg.role, 60), { size: 21, weight: 700, anchor: 'middle', cls: 'fade', delay: 2.6 });
    s += text(840, 358, cfg.location, { size: 18, fill: t.muted, anchor: 'middle', cls: 'fade', delay: 2.9 });
    return s;
  }),

  about: () => card(t, 1280, 100 + cfg.about.length * 56, 12, ({ text, sq }) => {
    const n = cfg.about.length, y = i => 98 + i * 56;
    let s = text(32, 44, 'git log --graph', { size: 20, weight: 700 });
    s += `<path d="M48 ${y(0)}V${y(n - 1)}" stroke="${t.levels[2]}" stroke-width="4" pathLength="1" class="draw"/>`;
    cfg.about.forEach((c, i) => {
      const d = i * 0.7, hash = createHash('sha1').update(c.message).digest('hex').slice(0, 7);
      const head = i === 0 ? '(HEAD -> main) ' : '';
      s += sq(39, y(i) - 9, 18, t.levels[3], 'pop', d);
      s += text(80, y(i) + 6, hash, { fill: t.muted, cls: 'fade', delay: d });
      if (head) s += text(170, y(i) + 6, head, { weight: 700, fill: mode === 'dark' ? t.levels[4] : t.levels[3], cls: 'fade', delay: d });
      const x = 170 + head.length * 10.8;
      s += text(x, y(i) + 6, fit(c.message, Math.floor((1100 - x) / 10.8)), { cls: 'fade', delay: d + 0.15 });
      if (c.date) s += text(1248, y(i) + 6, c.date, { fill: t.muted, anchor: 'end', cls: 'fade', delay: d + 0.3 });
    });
    return s;
  }),

  stack: () => {
    const list = cfg.stack;
    return card(t, 1280, 24 + Math.ceil(list.length / 8) * 138, 11, ({ text, sq }) => list.map((name, i) => {
      const x = 30 + (i % 8) * 154, y = 24 + Math.floor(i / 8) * 138;
      return `<g class="flip" style="animation-delay:${sec(i * 0.14)}"><rect x="${x}" y="${y}" width="142" height="114" rx="12" fill="${t.levels[0]}"/>${logo(name, x + 47, y + 16, 48, t.text, t.levels[0])}${text(x + 71, y + 96, fit(name, 14), { size: 15, anchor: 'middle' })}</g>`;
    }).join(''));
  },

  stats: () => card(t, 630, 400, 12, ({ text, sq }) => {
    const items = [['commits', data.commits], ['PRs', data.prs], ['issues', data.issues], ['stars', data.stars], ['repos', data.repos]];
    const max = Math.max(1, ...items.map(i => i[1]));
    let s = text(28, 42, 'Stats', { size: 22, weight: 700 });
    items.forEach(([label, v], i) => {
      const x = 62 + i * 116, blocks = v ? 1 + Math.round(9 * Math.log(1 + v) / Math.log(1 + max)) : 0;
      for (let b = 0; b < blocks; b++) s += sq(x, 316 - b * 24, 42, t.levels[Math.min(4, 1 + Math.floor(b / 3))], 'drop', i * 0.25 + b * 0.09).replace('height="42"', 'height="20"');
      s += text(x + 21, 326 - blocks * 24, String(v), { size: 20, weight: 700, anchor: 'middle', cls: 'fade', delay: i * 0.25 + blocks * 0.09 });
      s += text(x + 21, 360, label, { size: 15, fill: t.muted, anchor: 'middle' });
    });
    return s + text(315, 386, `commits in the last year, ${data.followers} followers`, { size: 13, fill: t.muted, anchor: 'middle' });
  }, { label: true }),

  languages: () => card(t, 630, 400, 12, ({ text, sq }) => {
    const sorted = Object.entries(data.languages).sort((a, b) => b[1] - a[1]);
    const list = sorted.slice(0, 5), rest = sorted.slice(5).reduce((s, l) => s + l[1], 0);
    if (rest) list.push(['Other', rest]);
    let s = text(28, 42, 'Languages', { size: 22, weight: 700 });
    const total = list.reduce((a, l) => a + l[1], 0);
    if (!total) return s + text(315, 210, 'No public code yet', { anchor: 'middle' });
    // Largest remainder, so the squares always add up to exactly 100.
    const parts = list.map(([name, v]) => ({ name, exact: v / total * 100, n: Math.floor(v / total * 100) }));
    let left = 100 - parts.reduce((a, p) => a + p.n, 0);
    [...parts].sort((a, b) => (b.exact % 1) - (a.exact % 1)).forEach(p => { if (left-- > 0) p.n++; });
    const colors = mode === 'dark' ? [t.levels[4], t.levels[3], t.levels[2], t.levels[1], t.muted, t.text] : [t.levels[4], t.levels[3], t.levels[2], t.levels[1], t.muted, t.text];
    let k = 0;
    parts.forEach((p, i) => { for (let j = 0; j < p.n; j++, k++) s += sq(28 + (k % 10) * 31, 66 + Math.floor(k / 10) * 31, 27, colors[i], 'pop', k * 0.035); });
    parts.forEach((p, i) => {
      s += sq(364, 90 + i * 44, 18, colors[i], 'pop', 0.5 + i * 0.3);
      s += text(394, 105 + i * 44, fit(p.name, 12), { size: 17 });
      s += text(602, 105 + i * 44, p.exact < 1 ? '<1%' : `${Math.round(p.exact)}%`, { size: 17, fill: t.muted, anchor: 'end' });
    });
    return s;
  }, { label: true }),

  streak: () => card(t, 1280, 300, 14, ({ text, sq }) => {
    let s = text(32, 44, 'Contributions, last year', { size: 20, weight: 700 });
    const first = new Date(data.days[0].date + 'T00:00:00Z').getUTCDay(), lit = new Set(longest.map(d => d.date));
    const pos = i => [32 + Math.floor((i + first) / 7) * 17, 82 + ((i + first) % 7) * 17];
    data.days.forEach((d, i) => { const [x, y] = pos(i); s += sq(x, y, 14, t.levels[d.level], 'pop', Math.floor(i / 7) * 0.035); });
    let n = 0;
    data.days.forEach((d, i) => { if (lit.has(d.date)) { const [x, y] = pos(i); s += sq(x, y, 14, t.levels[4], 'pop', 2.6 + n++ * Math.min(0.18, 4 / longest.length), ` stroke="${t.text}" stroke-width="1.5"`); } });
    s += text(32, 246, 'Outlined squares: longest streak', { size: 14, fill: t.muted });
    [['total contributions', data.total, `${day(data.days[0].date)} to ${day(data.days.at(-1).date)}`],
     ['current streak', `${current.length} days`, range(current)],
     ['longest streak', `${longest.length} days`, range(longest)]].forEach(([label, v, dates], i) => {
      const y = 76 + i * 72;
      s += text(968, y, label, { size: 14, fill: t.muted }) + text(968, y + 28, String(v), { size: 26, weight: 700, cls: 'fade', delay: 1 + i * 0.5 }) + text(968, y + 48, dates, { size: 12, fill: t.muted });
    });
    return s;
  }, { label: true }),

  leetcode: () => card(t, 1280, 300, 14, ({ text, sq }) => {
    let s = logo('LeetCode', 32, 24, 26, t.text, t.card) + text(70, 44, 'LeetCode submissions, last year', { size: 20, weight: 700 });
    const first = new Date(lc.days[0].date + 'T00:00:00Z').getUTCDay(), max = Math.max(1, ...lc.days.map(d => d.count));
    lc.days.forEach((d, i) => {
      const level = d.count ? Math.min(4, Math.ceil(d.count / max * 4)) : 0;
      s += sq(32 + Math.floor((i + first) / 7) * 17, 82 + ((i + first) % 7) * 17, 14, t.levels[level], 'pop', Math.floor(i / 7) * 0.035);
    });
    [['problems solved', lc.solved.All ?? 0], ['active days', lc.activeDays], ['streak', `${lc.streak} days`]].forEach(([label, v], i) => {
      const y = 82 + i * 64;
      s += text(968, y, label, { size: 14, fill: t.muted }) + text(968, y + 28, String(v), { size: 26, weight: 700, cls: 'fade', delay: 1 + i * 0.4 });
    });
    s += text(32, 250, `Easy ${lc.solved.Easy ?? 0}    Medium ${lc.solved.Medium ?? 0}    Hard ${lc.solved.Hard ?? 0}`, { size: 18, cls: 'fade', delay: 2 });
    if (lcSample) s += text(1256, 28, 'Sample data', { size: 13, fill: t.muted, anchor: 'end' });
    return s;
  }),

  'projects-title': () => card(t, 1280, 90, 10, ({ text, sq }) =>
    [1, 2, 3, 4].map((l, i) => sq(32 + i * 24, 36, 18, t.levels[l], 'pop', i * 0.2)).join('') + text(140, 53, 'Projects', { size: 26, weight: 700 })),

  ...Object.fromEntries(cfg.projects.slice(0, 4).map((p, i) => [`project-${i + 1}`, () => card(t, 630, 320, 11, ({ text, sq }) => {
    let s = sq(28, 30, 20, t.levels[3], 'pop', 0) + text(60, 48, fit(p.name, 39), { size: 22, weight: 700, cls: 'fade', delay: 0.2 });
    wrap(p.description, 52, 3).forEach((line, j) => s += text(28, 96 + j * 28, line, { size: 18, fill: t.muted, cls: 'fade', delay: 0.5 + j * 0.25 }));
    s += sq(28, 180, 16, t.levels[4], 'pop', 1.3) + text(52, 194, p.language, { size: 16 });
    let x = 28, y = 216;
    p.tags.forEach((tag, j) => {
      const w = tag.length * 8.4 + 20;
      if (x + w > 604) { x = 28; y += 40; }
      s += `<g class="pop" style="animation-delay:${sec(1.5 + j * 0.15)}"><rect x="${x}" y="${y}" width="${w}" height="30" rx="6" fill="${t.levels[0]}"/>${text(x + 10, y + 20, tag, { size: 14 })}</g>`;
      x += w + 8;
    });
    return s;
  })])),

  ...Object.fromEntries(Object.keys(cfg.links).map((name, i) => [`link-${name.toLowerCase()}`, () => card(t, 300, 90, 10, ({ text, sq }) =>
    `<g class="pop" style="animation-delay:${sec(i * 0.2)}">${logo(name, 58, 29, 32, t.text, t.card)}</g>` + text(108, 53, name, { size: 22, weight: 700, cls: 'fade', delay: 0.3 + i * 0.2 }))])),

  footer: () => card(t, 1280, 180, 12, ({ text, sq }) => {
    let s = text(32, 50, '$ git push origin main', { size: 20, weight: 700 });
    for (let i = 0; i < 48; i++) {
      s += sq(32 + i * 25.4, 78, 21, t.levels[0]) + sq(32 + i * 25.4, 78, 21, t.levels[1 + Math.floor(i / 12)], 'pop', 0.6 + i * 0.07);
    }
    return s + text(32, 144, 'Everything up-to-date', { size: 18, fill: t.muted, cls: 'fade', delay: 4.2 });
  }),
});

await mkdir(new URL('cards/', dir), { recursive: true });
for (const mode of ['light', 'dark']) {
  for (const [name, make] of Object.entries(cards(cfg.colors[mode], mode))) {
    const file = new URL(`cards/${name}-${mode}.svg`, dir);
    // If LeetCode is unreachable, keep the last real card rather than replacing it with sample numbers.
    if (name === 'leetcode' && lcSample) {
      const old = await readFile(file, 'utf8').catch(() => '');
      if (old && !old.includes('>Sample data<')) continue;
    }
    await writeFile(file, await make());
  }
}

// ---------- README ----------
const pic = (name, alt, width) =>
  `<picture><source media="(prefers-color-scheme: dark)" srcset="profile/cards/${name}-dark.svg"><img src="profile/cards/${name}-light.svg" width="${width}" alt="${esc(alt)}"></picture>`;
const link = (url, inner) => `<a href="${esc(url)}">${inner}</a>`;
const note = sample ? ' (sample data)' : '';
const projects = cfg.projects.slice(0, 4).map((p, i) => link(p.link, pic(`project-${i + 1}`, `${p.name}: ${p.description} Built with ${p.language}, ${p.tags.join(', ')}.`, '49%')));
const rows = projects.reduce((out, p, i) => (i % 2 ? out[out.length - 1] += `\n${p}` : out.push(p), out), []);
const readme = [
  pic('header', `${cfg.name}, ${cfg.role}, ${cfg.location}`, '100%'),
  pic('about', `About: ${cfg.about.map(a => a.message).join('; ')}`, '100%'),
  pic('stack', `Stack: ${cfg.stack.join(', ')}`, '100%'),
  `${pic('stats', `${data.commits} commits, ${data.prs} pull requests, ${data.issues} issues, ${data.stars} stars, ${data.repos} repos${note}`, '49%')}\n${pic('languages', `Languages by size: ${Object.keys(data.languages).join(', ')}${note}`, '49%')}`,
  pic('streak', `${data.total} contributions, current streak ${current.length} days, longest ${longest.length} days${note}`, '100%'),
  link(`https://leetcode.com/u/${cfg.leetcode}/`, pic('leetcode', `LeetCode profile of ${cfg.leetcode}: submission graph and problems solved`, '100%')),
  pic('projects-title', 'Projects', '100%'),
  ...rows,
  Object.entries(cfg.links).map(([name, url]) => link(url, pic(`link-${name.toLowerCase()}`, name, '23%'))).join('\n'),
  pic('footer', 'git push origin main: Everything up-to-date', '100%'),
].map(b => `<p align="center">\n${b}\n</p>`).join('\n');
await writeFile(new URL('../README.md', dir), readme + '\n');
console.log(`Rendered cards and README.md${note}.`);