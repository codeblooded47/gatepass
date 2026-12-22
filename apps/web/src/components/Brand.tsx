import { cx } from './ui';

/**
 * The Spotlight brand mark — purple tile with cream bubble lettering
 * (source: /image.png in the repo root, resized into /public/logo.png).
 * Decorative: always sits next to visible brand text or a labelled link.
 */
export function BrandMark({ className }: { className?: string }) {
  return (
    <img
      src="/logo.png"
      alt=""
      width={512}
      height={512}
      draggable={false}
      className={cx(
        'shrink-0 select-none rounded-[22%] object-cover shadow-sm ring-1 ring-black/10',
        className,
      )}
    />
  );
}
