import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { cn } from '@/lib/utils';
import { Skeleton } from './ui/skeleton';

/** Renders the unique QR for a ticket's qrToken as a data URL image. */
export function TicketQr({
  token,
  size = 200,
  className,
}: {
  token: string;
  size?: number;
  className?: string;
}) {
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setSrc(null);
    QRCode.toDataURL(token, {
      width: size * 2,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#120a24', light: '#ffffff' },
    })
      .then((url) => {
        if (!cancelled) setSrc(url);
      })
      .catch(() => {
        if (!cancelled) setSrc(null);
      });
    return () => {
      cancelled = true;
    };
  }, [token, size]);

  if (!src) {
    return (
      <Skeleton
        className={cn('rounded-xl', className)}
        style={{ width: size, height: size }}
      />
    );
  }

  return (
    <img
      src={src}
      alt="Ticket QR code"
      width={size}
      height={size}
      className={cn('rounded-xl bg-white', className)}
      style={{ width: size, height: size }}
    />
  );
}
