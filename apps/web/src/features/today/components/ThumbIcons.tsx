/*
 * Thumbs up and down, drawn like the kit's icons (24 px grid, 1.75 stroke, decorative).
 * Built here because @brewday/ui has no thumbs icons yet; candidates to move to the kit.
 */
import type { SVGProps } from 'react';

interface ThumbProps extends Omit<SVGProps<SVGSVGElement>, 'children'> {
  size?: number;
}

function Thumb({ size = 22, down = false, ...rest }: ThumbProps & { down?: boolean }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      focusable="false"
      aria-hidden
      {...rest}
    >
      <g transform={down ? 'rotate(180 12 12)' : undefined}>
        <path d="M7 10v10H4a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1h3Z" />
        <path d="M7 10l4-7a2 2 0 0 1 2.9 2.2L13 9h5.5a2 2 0 0 1 2 2.3l-1.2 7A2 2 0 0 1 17.3 20H7" />
      </g>
    </svg>
  );
}

export function ThumbUpIcon(props: ThumbProps) {
  return <Thumb {...props} />;
}

export function ThumbDownIcon(props: ThumbProps) {
  return <Thumb {...props} down />;
}
