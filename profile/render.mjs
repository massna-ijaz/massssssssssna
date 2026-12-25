// Draws every card (light + dark) into profile/cards/ and writes README.md.
// Edit config.json, not this file.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import * as icons from 'simple-icons';
import subsetFont from 'subset-font';

const here = (p) => new URL(p, import.meta.url);
const json = async (p) => JSON.parse(await readFile(here(p)));
const cfg = await json('config.json');
const face = await json('face.json');
const real = await json('data/github.json').catch(() => null);
const data = real ?? sampleData();

const THEMES = {
  dark: {
    card: '#140A0B', border: '#2E1A1C', text: '#FBF3EC', dim: '#A98F8B',
    sq: ['#24100F', '#5A0D12', '#9A1218', '#E1141A', '#FF5A5E'], hot: '#FFC4BE',
    face: ['#43090E', '#6E0D13', '#9A1218', '#C5141A', '#EE3035', '#FF7A78', '#FFB9B2'],
    langs: ['#FF5A5E', '#C5141A', '#FFB9B2', '#7E1016', '#E88F6A', '#A98F8B', '#5B4644'],
  },
  light: {
    card: '#FBF3EC', border: '#EAD3CC', text: '#1E0B0C', dim: '#7A5E5A',
    sq: ['#F1E2DD', '#F7C6BF', '#F08A80', '#E1141A', '#9A0B10'], hot: '#FF5A5E',
    face: ['#4F0509', '#7C080D', '#A90E13', '#D4181E', '#EC5751', '#F3938A', '#F8C3BB'],
    langs: ['#E1141A', '#7C080D', '#F08A80', '#B3423A', '#D9854F', '#7A5E5A', '#C9AFA8'],
  },
};

const LOOP = 12; // seconds per build / hold / clear cycle
const MOTION = {
  pop: '0%{opacity:0;transform:scale(0)}4%,90%{opacity:1;transform:scale(1)}94%,100%{opacity:0;transform:scale(0)}',
  fade: '0%{opacity:0}4%,90%{opacity:1}94%,100%{opacity:0}',
  flip: '0%{opacity:0;transform:scaleX(0)}5%,90%{opacity:1;transform:scaleX(1)}94%,100%{opacity:0;transform:scaleX(0)}',
  drop: '0%{opacity:0;transform:translateY(-46px)}4%,90%{opacity:1;transform:none}94%,100%{opacity:0;transform:none}',
  type: '0%{opacity:0;transform:translateX(-14px)}4%,90%{opacity:1;transform:none}94%,100%{opacity:0;transform:none}',
  draw: '0%{transform:scaleY(0)}22%,90%{transform:scaleY(1)}94%,100%{transform:scaleY(0)}',
};
const FONT = {};
for (const w of [400, 700]) {
  FONT[w] = await readFile(new URL(`../node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-${w}-normal.woff2`, import.meta.url));
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const r1 = (n) => Math.round(n * 100) / 100;
const text = (x, y, s, { size = 20, fill, bold, anchor, cls, style } = {}) =>
  `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}"${bold ? ' font-weight="700"' : ''}${anchor ? ` text-anchor="${anchor}"` : ''}${cls ? ` class="${cls}"` : ''}${style ? ` style="${style}"` : ''}>${esc(s)}</text>`;
const sq = (x, y, s, fill, extra = '') => `<rect x="${r1(x)}" y="${r1(y)}" width="${s}" height="${s}" rx="${r1(s * 0.2)}" fill="${fill}"${extra}/>`;
const anim = (name, delay) => ` class="${name}" style="animation-delay:${r1(delay)}s"`;
const group = (name, delay, body) => `<g${anim(name, delay)}>${body}</g>`;

function random(seed) { // small deterministic generator, so unchanged data gives unchanged files
  return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
}

async function svg(w, h, t, label, body, { sample = false, css = '' } = {}) {
  if (sample && !real) body += text(w - 28, 38, 'Sample data', { size: 16, fill: t.dim, anchor: 'end' });
  const chars = { 400: '', 700: '' };
  for (const [, attrs, s] of body.matchAll(/<text([^>]*)>([^<]*)<\/text>/g)) {
    chars[attrs.includes('font-weight="700"') ? 700 : 400] += s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"');
  }
  let fonts = '';
  for (const weight of [400, 700]) {
    if (!chars[weight]) continue;
    const buf = await subsetFont(FONT[weight], [...new Set(chars[weight])].sort().join(''), { targetFormat: 'woff2' });
    fonts += `@font-face{font-family:J;font-weight:${weight};src:url(data:font/woff2;base64,${buf.toString('base64')}) format('woff2')}`;
  }
  let motion = '';
  for (const [name, frames] of Object.entries(MOTION)) {
    if (body.includes(`class="${name}"`)) motion += `@keyframes ${name}{${frames}}.${name}{animation:${name} ${LOOP}s cubic-bezier(.2,.8,.3,1) infinite backwards;transform-box:fill-box;transform-origin:${name === 'draw' ? 'top' : 'center'}}`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${esc(label)}"><title>${esc(label)}</title><style>${fonts}text{font-family:J,ui-monospace,monospace}${motion}${css}@media(prefers-reduced-motion:reduce){*{animation:none!important}}</style><rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="18" fill="${t.card}" stroke="${t.border}" stroke-width="2"/>${body}</svg>\n`;
}

function icon(name, x, y, size, fill) {
  // simple-icons has no LinkedIn logo, so that one is a plain drawn "in"
  const path = name === 'linkedin'
    ? 'M3 9h4v12H3zM5 3a2.2 2.2 0 1 1 0 4.4A2.2 2.2 0 0 1 5 3zM9.5 9h3.8v1.7c.6-1.1 1.9-2 3.8-2 3.6 0 4.4 2.3 4.4 5.4V21h-4v-6.100c0-1.500-.1-3.300-2-3.300s-2.100 1.500-2.100 3.200V21h-3.900z'
    : icons[name]?.path;
  if (!path) throw new Error(`Unknown icon "${name}" in config.json`);
  return `<path transform="translate(${x} ${y}) scale(${r1(size / 24)})" d="${path}" fill="${fill}"/>`;
}

const GLYPHS = {
  A: '01110 10001 10001 11111 10001 10001 10001', B: '11110 10001 10001 11110 10001 10001 11110',
  C: '01111 10000 10000 10000 10000 10000 01111', D: '11110 10001 10001 10001 10001 10001 11110',
  E: '11111 10000 10000 11110 10000 10000 11111', F: '11111 10000 10000 11110 10000 10000 10000',
  G: '01111 10000 10000 10011 10001 10001 01111', H: '10001 10001 10001 11111 10001 10001 10001',
  I: '11111 00100 00100 00100 00100 00100 11111', J: '00111 00010 00010 00010 00010 10010 01100',
  K: '10001 10010 10100 11000 10100 10010 10001', L: '10000 10000 10000 10000 10000 10000 11111',
  M: '10001 11011 10101 10101 10001 10001 10001', N: '10001 11001 10101 10011 10001 10001 10001',
  O: '01110 10001 10001 10001 10001 10001 01110', P: '11110 10001 10001 11110 10000 10000 10000',
  Q: '01110 10001 10001 10001 10101 10010 01101', R: '11110 10001 10001 11110 10100 10010 10001',
  S: '01111 10000 10000 01110 00001 00001 11110', T: '11111 00100 00100 00100 00100 00100 00100',
  U: '10001 10001 10001 10001 10001 10001 01110', V: '10001 10001 10001 10001 10001 01010 00100',
  W: '10001 10001 10001 10101 10101 11011 10001', X: '10001 10001 01010 00100 01010 10001 10001',
  Y: '10001 10001 01010 00100 00100 00100 00100', Z: '11111 00001 00010 00100 01000 10000 11111',
  ' ': '00000 00000 00000 00000 00000 00000 00000',
};

function header(t) {
  const cell = 8.5, diagonals = Array.from({ length: 79 }, () => '');
  face.forEach((row, y) => [...row].forEach((v, x) => {
    diagonals[x + y] += sq(40 + x * cell, 40 + y * cell, 7.2, v === '.' ? t.sq[0] : t.face[+v]);
  }));
  let b = diagonals.map((d, i) => group('fade', i * 0.025, d)).join('');

  const cols = cfg.name.length * 6 - 1 + 4, rows = 11, step = Math.min(21, 800 / cols), s = r1(step * 0.82);
  const x0 = 430, y0 = 48, rnd = random(7);
  const letters = [...cfg.name.toUpperCase()].map((c) => {
    if (!GLYPHS[c]) throw new Error(`No pixel letter for "${c}" in config.name`);
    return GLYPHS[c].split(' ');
  });
  let noise = '';
  for (let x = 0; x < cols; x++) {
    let column = '';
    for (let y = 0; y < rows; y++) {
      const on = letters[Math.floor((x - 2) / 6)]?.[y - 2]?.[(x - 2) % 6] === '1';
      const n = rnd(), level = n < 0.5 ? 0 : n < 0.74 ? 1 : n < 0.89 ? 2 : 3;
      noise += sq(x0 + x * step, y0 + y * step, s, t.sq[level]);
      if (on) column += sq(x0 + x * step, y0 + y * step, s, t.sq[3]);
    }
    if (column) b += `<g class="lit" style="animation-delay:${r1(0.9 + x * 0.045)}s">${column}</g>`;
  }
  b = `<g class="noise">${noise}</g>` + b;
  const ty = y0 + rows * step + 50;
  b += text(x0, ty, cfg.role, { size: Math.min(27, r1(800 / (cfg.role.length * 0.6))), fill: t.text, bold: true, cls: 'fade', style: 'animation-delay:2.4s' });
  b += text(x0, ty + 38, `${cfg.fullName} · ${cfg.location}`, { size: 22, fill: t.dim, cls: 'fade', style: 'animation-delay:2.6s' });
  const css = `.noise{opacity:.28;animation:noise ${LOOP}s infinite}@keyframes noise{0%,8%{opacity:1}24%,92%{opacity:.28}100%{opacity:1}}`
    + `.lit{animation:lit ${LOOP}s infinite backwards}@keyframes lit{0%{opacity:0}3%,24%{opacity:1;fill:${t.sq[3]}}28%{fill:${t.hot}}33%,88%{opacity:1}92%,100%{opacity:0}}`
    + `.lit rect{animation:sweep ${LOOP}s infinite;animation-delay:inherit}@keyframes sweep{0%,25%{fill:${t.sq[3]}}28%{fill:${t.hot}}33%,100%{fill:${t.sq[3]}}}`;
  return svg(1280, 420, t, `${cfg.fullName}, ${cfg.role}, ${cfg.location}`, b, { css });
}

function hash(s) {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0;
  return h.toString(16).padStart(8, '0').slice(0, 7);
}

function about(t) {
  const n = cfg.about.length, y0 = 122, gap = 52;
  let b = text(40, 56, '$ git log --graph', { size: 24, fill: t.dim });
  b += `<rect x="50" y="${y0 - 7}" width="4" height="${(n - 1) * gap}" fill="${t.sq[2]}" class="draw"/>`;
  cfg.about.forEach((c, i) => {
    const y = y0 + i * gap, d = 0.3 + i * 0.45;
    b += `<g${anim('pop', d)}>${sq(42, y - 17, 20, i ? t.sq[3] : t.sq[4])}</g>`;
    let line = text(86, y, hash(c.message), { size: 22, fill: t.sq[3] });
    let x = 192;
    if (!i) { line += text(x, y, '(HEAD -> main)', { size: 22, fill: t.text, bold: true }); x += 198; }
    line += text(x, y, c.message, { size: 22, fill: t.text }) + text(1240, y, c.date, { size: 20, fill: t.dim, anchor: 'end' });
    b += group('type', d + 0.1, line);
  });
  return svg(1280, y0 + (n - 1) * gap + 46, t, `About: ${cfg.about.map((c) => `${c.message} (${c.date})`).join('; ')}`, b);
}

function stack(t) {
  const w = 138, gap = 13, rows = Math.ceil(cfg.stack.length / 8);
  let b = text(40, 56, '$ ls stack/', { size: 24, fill: t.dim });
  cfg.stack.forEach((s, i) => {
    const x = 42 + (i % 8) * (w + gap), y = 84 + Math.floor(i / 8) * (w + gap);
    b += group('flip', 0.2 + (i % 8) * 0.1 + Math.floor(i / 8) * 0.25,
      `<rect x="${x}" y="${y}" width="${w}" height="${w}" rx="16" fill="${t.sq[0]}" stroke="${t.border}" stroke-width="2"/>`
      + icon(s.icon, x + w / 2 - 26, y + 26, 52, t.sq[i % 2 ? 4 : 3])
      + text(x + w / 2, y + 113, s.name, { size: 19, fill: t.text, anchor: 'middle' }));
  });
  return svg(1280, 84 + rows * (w + gap) + 24, t, `Stack: ${cfg.stack.map((s) => s.name).join(', ')}`, b);
}

function stats(t) {
  const entries = Object.entries(data.stats), max = Math.max(1, ...entries.map(([, v]) => v));
  let b = text(32, 54, '$ git shortlog', { size: 24, fill: t.dim });
  entries.forEach(([name, v], i) => {
    const cx = 75 + i * 120, rows = v ? Math.max(1, Math.round((10 * Math.log(v + 1)) / Math.log(max + 1))) : 0;
    for (let r = 0; r < rows; r++) {
      let blocks = '';
      for (let k = 0; k < 3; k++) blocks += sq(cx - 35 + k * 24, 322 - r * 21, 19, t.sq[Math.min(4, 1 + Math.floor((r + 1) / 2.6))]);
      b += group('drop', 0.2 + i * 0.15 + r * 0.09, blocks);
    }
    b += text(cx, 308 - (rows - 1) * 21 - (rows ? 0 : 0), v.toLocaleString('en-US'), { size: 25, fill: t.text, bold: true, anchor: 'middle', cls: 'fade', style: `animation-delay:${r1(0.4 + i * 0.15 + rows * 0.09)}s` });
    b += text(cx, 374, name, { size: 19, fill: t.dim, anchor: 'middle' });
  });
  return svg(630, 400, t, `Stats: ${entries.map(([k, v]) => `${v} ${k}`).join(', ')}`, b, { sample: true });
}

function languages(t) {
  const all = Object.entries(data.languages).sort((a, b) => b[1] - a[1]);
  const top = all.slice(0, 6), rest = all.slice(6).reduce((n, [, v]) => n + v, 0);
  if (rest) top.push(['Other', rest]);
  const total = top.reduce((n, [, v]) => n + v, 0) || 1;
  const parts = top.map(([name, v]) => ({ name, exact: (v / total) * 100, n: Math.floor((v / total) * 100) }));
  // hand the leftover squares to the largest remainders so they always add up to 100
  let left = (total === 1 && !all.length ? 0 : 100) - parts.reduce((n, p) => n + p.n, 0);
  for (const p of [...parts].sort((a, b) => (b.exact - b.n) - (a.exact - a.n))) if (left-- > 0) p.n++;
  const shown = parts.filter((p) => p.n);
  const cells = shown.flatMap((p, i) => Array(p.n).fill(t.langs[i]));
  let b = text(32, 54, '$ wc -c languages', { size: 24, fill: t.dim });
  cells.forEach((fill, i) => { b += sq(34 + (i % 10) * 29, 82 + Math.floor(i / 10) * 29, 24, fill, anim('pop', 0.2 + i * 0.025)); });
  shown.forEach((p, i) => {
    const y = 104 + i * 41;
    b += group('fade', 0.4 + i * 0.3, sq(352, y - 15, 18, t.langs[i]) + text(380, y, p.name.length > 14 ? `${p.name.slice(0, 13)}…` : p.name, { size: 19, fill: t.text }) + text(602, y, `${p.n}%`, { size: 19, fill: t.dim, anchor: 'end' }));
  });
  return svg(630, 400, t, `Languages: ${shown.map((p) => `${p.name} ${p.n}%`).join(', ')}`, b, { sample: true });
}

const fmtDate = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

function streaks() {
  const days = data.weeks.flat();
  let run = [], longest = [];
  for (const d of days) { run = d.count ? [...run, d] : []; if (run.length > longest.length) longest = run; }
  // today may simply not have a contribution yet, so it does not break the current streak
  let end = days.length - 1;
  if (end >= 0 && !days[end].count) end--;
  let start = end;
  while (start >= 0 && days[start].count) start--;
  return { longest, current: days.slice(start + 1, end + 1) };
}

function streak(t) {
  const { longest, current } = streaks(), index = new Map(longest.map((d, i) => [d.date, i]));
  const step = 16.4, s = 13.6, x0 = 40, y0 = 112;
  let b = text(40, 56, '$ git log --since="1 year ago"', { size: 24, fill: t.dim }), lit = '', lastMonth = '';
  data.weeks.forEach((week, x) => {
    let column = '';
    for (const d of week) {
      const y = new Date(`${d.date}T00:00:00Z`).getUTCDay(), px = x0 + x * step, py = y0 + y * step;
      column += sq(px, py, s, t.sq[d.level]);
      if (index.has(d.date)) lit += sq(px, py, s, t.hot, `${anim('pop', 1.8 + index.get(d.date) * Math.min(0.15, 3 / longest.length))}`);
    }
    b += group('fade', 0.1 + x * 0.025, column);
    const month = new Date(`${week[0].date}T00:00:00Z`).toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' });
    if (month !== lastMonth && x && x < data.weeks.length - 2) b += text(r1(x0 + x * step), y0 - 12, month, { size: 15, fill: t.dim });
    lastMonth = month;
  });
  b += lit;
  const range = (r) => (r.length ? `${fmtDate(r[0].date)} - ${fmtDate(r.at(-1).date)}` : 'none yet');
  const plural = (n) => `${n} day${n === 1 ? '' : 's'}`;
  [[data.total.toLocaleString('en-US'), 'contributions', 'last 12 months'], [plural(current.length), 'current', range(current)], [plural(longest.length), 'longest', range(longest)]]
    .forEach(([big, name, sub], i) => {
      const y = 82 + i * 66;
      b += group('type', 0.5 + i * 0.3, text(940, y, big, { size: 27, fill: i === 2 ? t.sq[3] : t.text, bold: true }) + text(940, y + 24, `${name}, ${sub}`, { size: 17, fill: t.dim }));
    });
  return svg(1280, 262, t, `${data.total} contributions in the last year. Current streak ${plural(current.length)}, longest streak ${plural(longest.length)}`, b, { sample: true });
}

function projectsHeading(t) {
  let b = text(40, 53, '$ ls projects/', { size: 24, fill: t.dim });
  for (let i = 0; i < 24; i++) b += sq(760 + i * 20, 35, 16, t.sq[[1, 2, 3, 4, 2, 0][(i * 5 + (i >> 2)) % 6]], anim('pop', i * 0.05));
  return svg(1280, 86, t, 'Projects', b);
}

function wrap(s, max) {
  const lines = [''];
  for (const w of s.split(' ')) {
    if (`${lines.at(-1)} ${w}`.trim().length > max) lines.push(w); else lines[lines.length - 1] = `${lines.at(-1)} ${w}`.trim();
  }
  return lines;
}

function project(p, i, t) {
  let b = group('pop', 0.1, sq(32, 34, 24, t.sq[3])) + text(70, 55, p.name, { size: 26, fill: t.text, bold: true });
  wrap(p.description, 50).forEach((l, k) => { b += text(32, 98 + k * 28, l, { size: 19, fill: t.dim, cls: 'fade', style: `animation-delay:${r1(0.3 + k * 0.2)}s` }); });
  b += `<circle cx="41" cy="207" r="8" fill="${t.sq[4]}"/>` + text(58, 214, p.language, { size: 19, fill: t.text });
  let x = 598;
  [...p.tags].reverse().forEach((tag, k) => {
    const w = tag.length * 10.2 + 22; x -= w;
    b += group('flip', 0.8 + (p.tags.length - k) * 0.15, `<rect x="${r1(x)}" y="190" width="${r1(w)}" height="34" rx="8" fill="${t.sq[0]}" stroke="${t.border}"/>` + text(r1(x + w / 2), 213, tag, { size: 17, fill: t.text, anchor: 'middle' }));
    x -= 8;
  });
  return svg(630, 246, t, `${p.name}: ${p.description} ${p.language}`, b);
}

function link(l, t) {
  const w = l.name.length * 15.6 + 50, x = (410 - w) / 2;
  return svg(410, 84, t, l.name, group('pop', 0.2, icon(l.icon, r1(x), 25, 34, t.sq[3])) + text(r1(x + 50), 51, l.name, { size: 26, fill: t.text, bold: true }));
}

function footer(t) {
  let b = text(40, 56, '$ git push origin main', { size: 24, fill: t.text });
  for (let i = 0; i < 60; i++) b += sq(40 + i * 20.05, 82, 16.5, t.sq[0]) + sq(40 + i * 20.05, 82, 16.5, t.sq[Math.min(4, 1 + Math.floor(i / 15))], anim('pop', 0.3 + i * 0.04));
  b += text(40, 140, 'Everything up-to-date', { size: 24, fill: t.dim, cls: 'fade', style: 'animation-delay:3s' });
  return svg(1280, 170, t, 'git push origin main: everything up-to-date', b);
}

function sampleData() {
  const rnd = random(42), today = Date.now(), first = today - (364 + new Date(today).getUTCDay()) * 864e5, weeks = [];
  for (let d = first, i = 0; d <= today; d += 864e5, i++) {
    if (i % 7 === 0) weeks.push([]);
    const level = Math.max(0, Math.floor(rnd() * 7) - 2);
    weeks.at(-1).push({ date: new Date(d).toISOString().slice(0, 10), count: level * 2, level });
  }
  return { stats: { commits: 320, PRs: 12, issues: 4, stars: 9, repos: 16 }, languages: { Python: 50, TypeScript: 30, HTML: 12, CSS: 8 }, total: weeks.flat().reduce((n, d) => n + d.count, 0), weeks };
}

await mkdir(here('cards/'), { recursive: true });
const cards = {
  header, about, stack, stats, languages, streak, projects: projectsHeading,
  ...Object.fromEntries(cfg.projects.map((p, i) => [`project-${i + 1}`, (t) => project(p, i, t)])),
  ...Object.fromEntries(cfg.links.map((l, i) => [`link-${i + 1}`, (t) => link(l, t)])),
  footer,
};
const alts = {};
for (const [name, draw] of Object.entries(cards)) {
  for (const [theme, t] of Object.entries(THEMES)) {
    const out = await draw(t);
    alts[name] = out.match(/aria-label="([^"]*)"/)[1];
    await writeFile(here(`cards/${name}-${theme}.svg`), out);
  }
}

const pic = (name, width) => `<picture><source media="(prefers-color-scheme: dark)" srcset="profile/cards/${name}-dark.svg"><img src="profile/cards/${name}-light.svg" width="${width}" alt="${alts[name]}"></picture>`;
const a = (url, inner) => `<a href="${esc(url)}">${inner}</a>`;
const projects = cfg.projects.map((p, i) => a(p.url, pic(`project-${i + 1}`, '49%')));
const pairs = [];
for (let i = 0; i < projects.length; i += 2) pairs.push(projects.slice(i, i + 2).join('\n'));
const linkWidth = `${Math.floor(97 / Math.max(3, cfg.links.length))}%`;
await writeFile(here('../README.md'), `<!-- Generated by profile/render.mjs. Edit profile/config.json instead. -->
<div align="center">

${[
  pic('header', '100%'), pic('about', '100%'), pic('stack', '100%'),
  `${pic('stats', '49%')}\n${pic('languages', '49%')}`,
  pic('streak', '100%'), pic('projects', '100%'), ...pairs,
  cfg.links.map((l, i) => a(l.url, pic(`link-${i + 1}`, linkWidth))).join('\n'),
  pic('footer', '100%'),
].join('\n\n')}

</div>
`);
console.log(`Drew ${Object.keys(cards).length * 2} cards with ${real ? 'real' : 'sample'} data.`);
