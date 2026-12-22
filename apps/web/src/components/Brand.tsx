import { cx } from './ui';

/**
 * Minimalist geometric Gatepass brand mark (forest green tile with ticket notch motif).
 * Decorative: always sits next to visible brand text or a labelled link.
 */
export function BrandMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cx(
        'grid shrink-0 place-items-center rounded-[22%] bg-spot-500 text-white select-none ring-1 ring-black/10',
        className,
      )}
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        className="size-[58%]"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M4 8.5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v1.6a1.9 1.9 0 0 0 0 3.8v1.6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-1.6a1.9 1.9 0 0 0 0-3.8Z" />
        <path d="M9.5 12h5" />
      </svg>
    </span>
  );
}
