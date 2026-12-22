import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  type LucideIcon,
} from 'lucide-react';
import type {
  ButtonHTMLAttributes,
  ReactNode,
} from 'react';
import { cn } from '@/lib/utils';
import { Alert, AlertDescription } from './ui/alert';
import { Badge as ShadcnBadge } from './ui/badge';
import { Button as ShadcnButton } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { Skeleton } from './ui/skeleton';
import { Textarea } from './ui/textarea';

/**
 * App-level facade over the shadcn/ui primitives in `./ui/*`.
 * Everything here composes real shadcn components so screens stay consistent
 * (brand button variants, form fields, soft status badges, feedback states).
 */

export const cx = cn;

/* -------------------------------- Button ------------------------------- */

type ButtonVariant =
  | 'primary'
  | 'accent'
  | 'secondary'
  | 'outline'
  | 'ghost'
  | 'danger'
  | 'danger-soft'
  | 'ink';
type ButtonSize = 'sm' | 'md' | 'lg' | 'icon' | 'icon-sm';

const BUTTON_VARIANT: Record<
  ButtonVariant,
  'default' | 'secondary' | 'outline' | 'ghost' | 'destructive'
> = {
  primary: 'default',
  accent: 'default',
  secondary: 'secondary',
  outline: 'outline',
  ghost: 'ghost',
  danger: 'destructive',
  'danger-soft': 'ghost',
  ink: 'default',
};

const BUTTON_SIZE: Record<ButtonSize, 'sm' | 'default' | 'lg' | 'icon' | 'icon-sm'> = {
  sm: 'sm',
  md: 'default',
  lg: 'lg',
  icon: 'icon',
  'icon-sm': 'icon-sm',
};

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  className,
  children,
  disabled,
  type = 'button',
  asChild = false,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  asChild?: boolean;
}) {
  return (
    <ShadcnButton
      type={asChild ? undefined : type}
      variant={BUTTON_VARIANT[variant]}
      size={BUTTON_SIZE[size]}
      disabled={disabled || loading}
      asChild={asChild}
      className={cn(
        variant === 'ink' && 'bg-ink-900 shadow-ink-950/20 hover:bg-ink-800',
        variant === 'danger-soft' &&
          'text-destructive hover:bg-destructive/10 hover:text-destructive',
        className,
      )}
      {...rest}
    >
      {asChild ? (
        children
      ) : (
        <>
          {loading && <Loader2 className="size-4 animate-spin" aria-hidden />}
          {children}
        </>
      )}
    </ShadcnButton>
  );
}

/* -------------------------------- Inputs ------------------------------- */

export { Input, Label, Textarea };

export function Field({
  label,
  htmlFor,
  hint,
  error,
  required,
  className,
  children,
}: {
  label: string;
  htmlFor?: string;
  hint?: ReactNode;
  error?: string | null;
  required?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div data-slot="field" className={cn('grid content-start gap-2', className)}>
      <Label htmlFor={htmlFor} className="text-xs font-semibold text-foreground">
        {label}
        {required && (
          <span className="ml-0.5 text-rose-500" aria-hidden>
            *
          </span>
        )}
      </Label>
      {children}
      {error ? (
        <p className="text-xs leading-relaxed text-destructive" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs leading-relaxed text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}

/* -------------------------------- Badge -------------------------------- */

type BadgeTone =
  | 'neutral'
  | 'success'
  | 'warning'
  | 'danger'
  | 'info'
  | 'spot'
  | 'violet';

const BADGE_TONES: Record<BadgeTone, string> = {
  neutral: 'bg-ink-900/[0.06] text-ink-700',
  success: 'bg-emerald-500/10 text-emerald-700',
  warning: 'bg-amber-500/10 text-amber-700',
  danger: 'bg-rose-500/10 text-rose-600',
  info: 'bg-sky-500/10 text-sky-700',
  spot: 'bg-primary/10 text-spot-700',
  violet: 'bg-violet-500/10 text-violet-700',
};

export function Badge({
  tone = 'neutral',
  className,
  children,
}: {
  tone?: BadgeTone;
  className?: string;
  children: ReactNode;
}) {
  return (
    <ShadcnBadge
      variant="secondary"
      className={cn(
        'h-auto gap-1 border-transparent px-2 py-0.5 text-[11px] leading-5 font-semibold whitespace-nowrap',
        BADGE_TONES[tone],
        className,
      )}
    >
      {children}
    </ShadcnBadge>
  );
}

/* ------------------------------ Feedback ------------------------------ */

export function Spinner({ className }: { className?: string }) {
  return (
    <Loader2
      className={cn('size-5 animate-spin text-muted-foreground', className)}
      aria-label="Loading"
    />
  );
}

export function PageLoader({ label = 'Loading…' }: { label?: string }) {
  return (
    <div
      role="status"
      className="flex min-h-[36vh] flex-col items-center justify-center gap-3 py-10 text-sm font-medium text-muted-foreground"
    >
      <span className="grid size-11 place-items-center rounded-2xl bg-primary/10">
        <Loader2 className="size-5 animate-spin text-primary" aria-hidden />
      </span>
      {label}
    </div>
  );
}

export function ErrorBanner({ message }: { message: string }) {
  return (
    <Alert
      variant="destructive"
      className="rounded-lg border-0 bg-rose-500/10 px-3.5 py-2.5 text-rose-700 [&>svg]:text-rose-600"
    >
      <AlertCircle aria-hidden />
      <AlertDescription className="text-[13px] leading-relaxed break-words text-rose-700/90">
        {message}
      </AlertDescription>
    </Alert>
  );
}

export function SuccessBanner({ message }: { message: string }) {
  return (
    <div
      role="status"
      className="flex items-start gap-2.5 rounded-lg bg-emerald-500/10 px-3.5 py-2.5 text-[13px] leading-relaxed font-medium text-emerald-700"
    >
      <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" aria-hidden />
      <span className="min-w-0 break-words">{message}</span>
    </div>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  text,
  action,
  className,
}: {
  icon?: LucideIcon;
  title: string;
  text?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'relative flex flex-col items-center justify-center overflow-hidden rounded-xl bg-card px-5 py-12 text-center shadow-hairline sm:px-8 sm:py-14',
        className,
      )}
    >
      {Icon && (
        <span className="grid size-11 place-items-center rounded-lg bg-primary/10 text-primary">
          <Icon className="size-5" aria-hidden />
        </span>
      )}
      <h3 className="mt-4 text-[15px] font-bold tracking-tight text-foreground sm:text-base">
        {title}
      </h3>
      {text && (
        <p className="mt-1.5 max-w-md text-[13px] leading-relaxed text-muted-foreground">
          {text}
        </p>
      )}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ListSkeleton({
  rows = 4,
  className,
}: {
  rows?: number;
  className?: string;
}) {
  return (
    <div className={cn('space-y-3', className)} aria-hidden>
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="rounded-xl bg-card p-4 shadow-hairline sm:p-5"
        >
          <div className="flex items-start justify-between gap-4">
            <div className="flex-1 space-y-2.5">
              <Skeleton className="h-5 w-2/5" />
              <Skeleton className="h-3.5 w-3/5" />
              <Skeleton className="h-3 w-1/3" />
            </div>
            <Skeleton className="h-9 w-24 rounded-lg" />
          </div>
        </div>
      ))}
    </div>
  );
}
