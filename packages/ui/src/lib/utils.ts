import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

/*
 * tailwind-merge needs Brewday's own scale names, or it would read `text-display-xl`
 * (a font size) and `text-text` (a colour) as the same kind of class and drop one.
 */
const twMerge = extendTailwindMerge<'glass'>({
  extend: {
    theme: {
      text: [
        'display-xl',
        'display-l',
        'display-m',
        'title-s',
        'headline',
        'body',
        'callout',
        'subhead',
        'footnote',
        'caption',
        'caption-2',
      ],
      radius: ['sm', 'md', 'lg', 'pill'],
    },
    classGroups: {
      glass: ['glass', 'glass-card', 'glass-action', 'glass-tint', 'glass-surface', 'glass-solid'],
    },
  },
});

/** Joins class names and lets later Tailwind classes win over earlier ones (shadcn's `cn`). */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
