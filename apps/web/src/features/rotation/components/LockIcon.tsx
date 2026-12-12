/*
 * A padlock, open or closed (filled), for the lock button under each planned cup.
 * Built here because the kit has no lock icon; it can move to @brewday/ui/components/icons.
 * Decorative: the button around it carries the name and the pressed state.
 */
export interface LockIconProps {
  locked: boolean;
  size?: number;
}

export function LockIcon({ locked, size = 20 }: LockIconProps) {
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
      data-locked={locked ? 'true' : 'false'}
    >
      <rect x="5" y="11" width="14" height="10" rx="2" fill={locked ? 'currentColor' : 'none'} />
      {locked ? <path d="M8 11V8a4 4 0 0 1 8 0v3" /> : <path d="M8 11V8a4 4 0 0 1 7.5-1.9" />}
    </svg>
  );
}
