/*
 * WCAG contrast for the colour pairs the components actually draw, in all four
 * theme/mode combinations. Complements `pnpm contrast` (tools/contrast.mjs), which checks
 * the raw tokens. Translucent fills (glass) are composited over what is behind them.
 *
 * Pairs wave 0 found failing (danger and success as text, white on the cherry glass at
 * normal size) are not used by any component that way; KNOWN_UNUSED records them so the
 * report stays honest. See the component comments in button.tsx and banner.tsx.
 */
import { describe, expect, it } from 'vitest';

import tokens from './tokens.css?raw';

type RGBA = [number, number, number, number];

const css = tokens.replace(/\/\*[\s\S]*?\*\//g, '');

function vars(selector: string): Record<string, string> {
  const rule = css
    .split('}')
    .find((r) => (r.split('{')[0] ?? '').split(',').some((s) => s.trim() === selector));
  if (!rule) throw new Error(`No rule for ${selector}`);
  const out: Record<string, string> = {};
  for (const m of (rule.split('{')[1] ?? '').matchAll(/(--[\w-]+):\s*([^;]+);/g)) {
    out[m[1] as string] = (m[2] as string).trim();
  }
  return out;
}

function parse(color: string): RGBA {
  const hex = /^#([0-9a-f]{6})$/i.exec(color);
  if (hex) {
    const n = parseInt(hex[1] as string, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 1];
  }
  const rgba = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)$/i.exec(
    color,
  );
  if (rgba) {
    return [Number(rgba[1]), Number(rgba[2]), Number(rgba[3]), rgba[4] ? Number(rgba[4]) : 1];
  }
  throw new Error(`Cannot parse ${color}`);
}

function over(top: RGBA, bottom: RGBA): RGBA {
  const a = top[3];
  return [0, 1, 2]
    .map((i) => (top[i] as number) * a + (bottom[i] as number) * (1 - a))
    .concat(1) as RGBA;
}

function luminance([r, g, b]: RGBA): number {
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function ratio(a: RGBA, b: RGBA): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

const COMBOS = [
  ['green-bean light', "[data-theme='green-bean']"],
  ['green-bean dark', "[data-theme='green-bean'].dark"],
  ['guava-plum light', "[data-theme='guava-plum']"],
  ['guava-plum dark', "[data-theme='guava-plum'].dark"],
  ['mono light', "[data-theme='mono']"],
  ['mono dark', "[data-theme='mono'].dark"],
] as const;

const BLACK_40: RGBA = [0, 0, 0, 0.4];

/** [what, foreground, background (top layer first, composited down), minimum]. */
type Pair = [string, string, string[], number];

const PAIRS: Pair[] = [
  // Text, 4.5:1 (normal size)
  ['body text on surface (cards, lists, fields)', '--text', ['--surface'], 4.5],
  ['secondary text on surface (subtitles, hints)', '--text-muted', ['--surface'], 4.5],
  ['secondary text on page (page header eyebrow)', '--text-muted', ['--bg'], 4.5],
  ['text on chip fill (selected segment, chip tile)', '--text', ['--chip'], 4.5],
  ['text on secondary glass (chip 82% over page)', '--text', ['chip82', '--bg'], 4.5],
  ['text on selected chip / accent tile', '--accent-text', ['--accent'], 4.5],
  ['brew card text', '--card-text', ['--card'], 4.5],
  ['brew card eyebrow and details', '--card-sub', ['--card'], 4.5],
  [
    'brew card button label (glass on card)',
    '--card-action-text',
    ['--card-action', '--card'],
    4.5,
  ],
  ['active tab label (tab bar glass over page)', '--tab', ['--surface-glass', '--bg'], 4.5],
  ['inactive tab label', '--text-muted', ['--surface-glass', '--bg'], 4.5],
  ['sheet text (glass over dimmed page)', '--text', ['--surface-glass', 'dim', '--bg'], 4.5],
  ['sheet description', '--text-muted', ['--surface-glass', 'dim', '--bg'], 4.5],
  // Large text, 3:1 (primary button label is 20px bold)
  ['primary glass button label (large text)', '--action-text', ['--action', '--bg'], 3],
  // Non-text UI, 3:1 (WCAG 1.4.11)
  ['switch track, on', '--tab', ['--surface'], 3],
  ['switch track border, off', '--text-muted', ['--surface'], 3],
  ['edge of a field or unpicked chip, on a card', '--control', ['--surface'], 3],
  ['edge of a field or unpicked chip, on the page', '--control', ['--bg'], 3],
  ['warning icon on surface', '--danger', ['--surface'], 3],
  ['focus ring on page', '--focus', ['--bg'], 3],
  ['focus ring on the brew card (uses card text colour)', '--card-text', ['--card'], 3],
];

/** Pairs below 4.5:1 that no component uses as normal-size text. */
const KNOWN_UNUSED = [
  'danger as text on surface (3.5:1 in three combos): banners and danger buttons use --text plus a red icon',
  'success as text on surface (2.22:1 in light): no component uses success as text',
  'white on cherry glass at normal size (3.65:1 in green bean light): primary labels are 20px bold',
];

function resolve(t: Record<string, string>, name: string): RGBA {
  if (name === 'dim') return BLACK_40;
  if (name === 'chip82') {
    const chip = parse(t['--chip'] as string);
    return [chip[0], chip[1], chip[2], 0.82];
  }
  const v = t[name];
  if (!v) throw new Error(`Missing ${name}`);
  return parse(v);
}

function composite(t: Record<string, string>, layers: string[]): RGBA {
  const stack = layers.map((l) => resolve(t, l));
  let result = stack[stack.length - 1] as RGBA;
  for (let i = stack.length - 2; i >= 0; i--) result = over(stack[i] as RGBA, result);
  return result;
}

const rows: { theme: string; what: string; ratio: number; need: number }[] = [];
for (const [theme, selector] of COMBOS) {
  const t = vars(selector);
  for (const [what, fg, bg, need] of PAIRS) {
    const back = composite(t, bg);
    rows.push({ theme, what, ratio: ratio(over(resolve(t, fg), back), back), need });
  }
}

describe('component colour pairs meet WCAG AA', () => {
  it.each(rows.map((r) => [r.theme, r.what, r.ratio.toFixed(2), r.need, r] as const))(
    '%s · %s · %s:1 (needs %s)',
    (_theme, _what, _ratio, need, row) => {
      expect(row.ratio).toBeGreaterThanOrEqual(need);
    },
  );

  it('documents the failing token pairs that components avoid', () => {
    expect(KNOWN_UNUSED).toHaveLength(3);
  });
});
