#!/usr/bin/env node
// WCAG 2.x contrast ratios for every text token in all four theme/mode combos.
// Reads packages/ui/src/styles/tokens.css, so it always checks the shipped values.
// Translucent colours (the glass action buttons) are composited over the solid
// background first. Exit code 1 if any pair is below its threshold.
// Run from the repo root: pnpm contrast
import { readFileSync } from 'node:fs';

const css = readFileSync(
  new URL('../packages/ui/src/styles/tokens.css', import.meta.url),
  'utf8',
).replace(/\/\*[\s\S]*?\*\//g, '');

function block(selector) {
  const rule = css
    .split('}')
    .find((r) => (r.split('{')[0] ?? '').split(',').some((s) => s.trim() === selector));
  if (!rule) throw new Error(`No rule for ${selector}`);
  const vars = {};
  for (const m of rule.split('{')[1].matchAll(/(--[\w-]+):\s*([^;]+);/g)) vars[m[1]] = m[2].trim();
  return vars;
}

function parse(color) {
  let m = /^#([0-9a-f]{6})$/i.exec(color);
  if (m) {
    const n = parseInt(m[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 1];
  }
  m = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)$/i.exec(color);
  if (m) return [Number(m[1]), Number(m[2]), Number(m[3]), m[4] === undefined ? 1 : Number(m[4])];
  throw new Error(`Cannot parse colour ${color}`);
}

function over(top, bottom) {
  const [r, g, b, a] = top;
  return [0, 1, 2].map((i) => [r, g, b][i] * a + bottom[i] * (1 - a)).concat(1);
}

function luminance([r, g, b]) {
  const lin = (c) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function ratio(fg, bg) {
  const [l1, l2] = [luminance(fg), luminance(bg)].sort((a, b) => b - a);
  return (l1 + 0.05) / (l2 + 0.05);
}

const COMBOS = [
  ['green-bean light', "[data-theme='green-bean']"],
  ['green-bean dark', "[data-theme='green-bean'].dark"],
  ['guava-plum light', "[data-theme='guava-plum']"],
  ['guava-plum dark', "[data-theme='guava-plum'].dark"],
  ['mono light', "[data-theme='mono']"],
  ['mono dark', "[data-theme='mono'].dark"],
];

// [foreground, background, minimum, what it is]. 4.5 = WCAG AA normal text,
// 3 = AA large text (>= 18.66px bold / 24px) or non-text UI (focus ring).
const PAIRS = [
  ['--text', '--surface', 4.5, 'body text'],
  ['--text', '--bg', 4.5, 'body text on page'],
  ['--text-muted', '--surface', 4.5, 'secondary text'],
  ['--text-muted', '--bg', 4.5, 'secondary text on page'],
  ['--accent-text', '--accent', 4.5, 'text on accent fill'],
  ['--action-text', '--action', 4.5, 'primary glass button (normal text)'],
  ['--card-text', '--card', 4.5, 'brew card text'],
  ['--card-sub', '--card', 4.5, 'brew card secondary text'],
  ['--danger', '--surface', 4.5, 'error text'],
  ['--success', '--surface', 4.5, '"Brewed" text'],
  ['--focus', '--bg', 3, 'focus ring (non-text)'],
  ['--control', '--surface', 3, 'field edge (non-text)'],
  ['--control', '--bg', 3, 'field edge on page (non-text)'],
];

let failures = 0;
const rows = [];
for (const [label, selector] of COMBOS) {
  const t = block(selector);
  for (const [fgName, bgName, min, what] of PAIRS) {
    const page = parse(t['--bg']);
    let bg = parse(t[bgName]);
    if (bg[3] < 1) bg = over(bg, page);
    let fg = parse(t[fgName]);
    if (fg[3] < 1) fg = over(fg, bg);
    const r = ratio(fg, bg);
    const pass = r >= min;
    if (!pass) failures += 1;
    rows.push({
      theme: label,
      pair: `${fgName} on ${bgName}`,
      what,
      fg: t[fgName],
      bg: t[bgName],
      ratio: r.toFixed(2),
      need: min,
      result: pass ? 'pass' : r >= 3 ? 'FAIL (large text only)' : 'FAIL',
    });
  }
}

console.table(rows);
console.log(`${rows.length} pairs checked, ${failures} below threshold.`);
process.exitCode = failures > 0 ? 1 : 0;
