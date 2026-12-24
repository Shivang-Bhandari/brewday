import { describe, expect, it } from 'vitest';

import tokens from './tokens.css?raw';

// The token names every theme and mode must define (wave 0 brief, section 9, plus
// the design system's action, card, chip, tab and success tokens).
const REQUIRED = [
  '--bg',
  '--surface',
  '--surface-glass',
  '--text',
  '--text-muted',
  '--accent',
  '--accent-text',
  '--danger',
  '--success',
  '--border',
  '--control',
  '--focus',
  '--action',
  '--action-text',
  '--card',
  '--card-text',
  '--card-sub',
  '--chip',
  '--tab',
];

/** Returns the declarations of the first rule whose selector list contains `selector`. */
function block(selector: string): string {
  const rules = tokens.replace(/\/\*[\s\S]*?\*\//g, '').split('}');
  const rule = rules.find((r) => {
    const [selectors = ''] = r.split('{');
    return selectors.split(',').some((s) => s.trim() === selector);
  });
  if (!rule) throw new Error(`No rule for ${selector}`);
  return rule.split('{')[1] ?? '';
}

describe('design tokens', () => {
  it.each([
    "[data-theme='green-bean']",
    "[data-theme='green-bean'].dark",
    "[data-theme='guava-plum']",
    "[data-theme='guava-plum'].dark",
    "[data-theme='mono']",
    "[data-theme='mono'].dark",
  ])('%s defines every colour token', (selector) => {
    const css = block(selector);
    for (const name of REQUIRED) {
      expect(css, `${selector} is missing ${name}`).toMatch(new RegExp(`${name}:\\s*[^;]+;`));
    }
  });

  it('defines the radius and spacing scales', () => {
    for (const [name, value] of [
      ['--radius-s', '8px'],
      ['--radius-m', '12px'],
      ['--radius-l', '20px'],
      ['--space-1', '4px'],
      ['--space-2', '8px'],
      ['--space-3', '12px'],
      ['--space-4', '16px'],
      ['--space-6', '24px'],
      ['--space-8', '32px'],
    ] as const) {
      expect(tokens).toContain(`${name}: ${value};`);
    }
  });

  it('never names an SF Pro font file', () => {
    expect(tokens).not.toMatch(/SF[- ]?Pro[^;]*\.(woff2?|otf|ttf)/i);
  });
});
