import { Badge, Button } from '../../components/ui';
import type { EventStatus } from '../../lib/types';

const STATUS: Record<
  EventStatus,
  { label: string; tone: 'neutral' | 'success' | 'warning' }
> = {
  DRAFT: { label: 'Draft', tone: 'neutral' },
  PUBLISHED: { label: 'Published', tone: 'success' },
  DEACTIVATED: { label: 'Deactivated', tone: 'warning' },
};

export function EventStatusBadge({ status }: { status: EventStatus }) {
  const meta = STATUS[status];
  return <Badge tone={meta.tone}>{meta.label}</Badge>;
}

/** Rupee display -> paise (integer). Returns null when invalid. */
export function parseRupeesToPaise(input: string): number | null {
  const trimmed = input.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) return null;
  const value = Number(trimmed);
  if (!Number.isFinite(value)) return null;
  const paise = Math.round(value * 100);
  if (paise < 0 || paise > 100_000_000) return null;
  return paise;
}

/** Paise -> editable rupee string ("999", "499.5"). */
export function paiseToRupeeInput(paise: number): string {
  const fixed = (paise / 100).toFixed(2);
  return fixed.replace(/\.00$/, '').replace(/(\.\d)0$/, '$1');
}

export function PaginationFooter({
  page,
  totalPages,
  total,
  loading,
  onPrev,
  onNext,
  className,
  noun = 'item',
}: {
  page: number;
  totalPages: number;
  total: number;
  loading: boolean;
  onPrev: () => void;
  onNext: () => void;
  className?: string;
  noun?: string;
}) {
  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground ${className ?? ''}`}
    >
      <span>
        Page {page} of {totalPages} · {total} {noun}
        {total === 1 ? '' : 's'}
      </span>
      <div className="flex gap-2">
        <Button
          size="sm"
          variant="secondary"
          disabled={page <= 1 || loading}
          onClick={onPrev}
        >
          Previous
        </Button>
        <Button
          size="sm"
          variant="secondary"
          disabled={page >= totalPages || loading}
          onClick={onNext}
        >
          Next
        </Button>
      </div>
    </div>
  );
}
