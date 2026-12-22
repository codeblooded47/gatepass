import { ValidationPipe, type INestApplication } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import express, { json, urlencoded, type NextFunction, type Request, type Response } from 'express';
import { timingSafeEqual } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import helmet from 'helmet';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter.js';
import { PrismaService } from './prisma/prisma.service.js';

function escapeAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function injectMeta(
  html: string,
  meta: { title: string; description: string; image: string; url: string },
): string {
  const title = escapeAttr(meta.title);
  const desc = escapeAttr(meta.description);
  const img = escapeAttr(meta.image);
  const url = escapeAttr(meta.url);
  return html
    .replace(/<title>.*?<\/title>/, `<title>${title}</title>`)
    .replace(
      /(<meta\s+name="description"\s+content=")[^"]*(")/,
      `$1${desc}$2`,
    )
    .replace(
      /(<meta\s+property="og:title"\s+content=")[^"]*(")/,
      `$1${title}$2`,
    )
    .replace(
      /(<meta\s+property="og:description"\s+content=")[^"]*(")/,
      `$1${desc}$2`,
    )
    .replace(
      /(<meta\s+property="og:image"\s+content=")[^"]*(")/,
      `$1${img}$2`,
    )
    .replace(
      /(<meta\s+property="og:url"\s+content=")[^"]*(")/,
      `$1${url}$2`,
    )
    .replace(
      /(<meta\s+name="twitter:title"\s+content=")[^"]*(")/,
      `$1${title}$2`,
    )
    .replace(
      /(<meta\s+name="twitter:description"\s+content=")[^"]*(")/,
      `$1${desc}$2`,
    )
    .replace(
      /(<meta\s+name="twitter:image"\s+content=")[^"]*(")/,
      `$1${img}$2`,
    );
}

/**
 * Applies the security and validation stack shared by the real server
 * (main.ts) and the e2e tests, so tests exercise the same configuration.
 */
export function configureApp(
  app: INestApplication,
  options: { trustProxy?: boolean } = {},
): void {
  app.use(
    helmet({
      // Required so Razorpay's 3DS/Netbanking popup windows can communicate back via window.opener.
      crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
      contentSecurityPolicy: {
        directives: {
          ...helmet.contentSecurityPolicy.getDefaultDirectives(),
          'script-src': ["'self'", 'https://checkout.razorpay.com'],
          'frame-src': ["'self'", 'https://api.razorpay.com', 'https://checkout.razorpay.com'],
          'connect-src': [
            "'self'",
            'https://api.razorpay.com',
            'https://lumberjack.razorpay.com',
            'https://checkout.razorpay.com',
          ],
          'img-src': ["'self'", 'data:', 'blob:', 'https:'],
          'form-action': ["'self'", 'https://api.razorpay.com', 'https://checkout.razorpay.com'],
        },
      },
    }),
  );
  app.use(cookieParser());
  // Strict body size limits — JSON API never needs large payloads.
  // Keep the raw body for gateway webhook signature verification.
  app.use(
    json({
      limit: '100kb',
      verify: (req, _res, buf) => {
        (req as unknown as { rawBody?: Buffer }).rawBody = Buffer.from(buf);
      },
    }),
  );
  app.use(urlencoded({ extended: false, limit: '100kb' }));

  const trustProxy =
    options.trustProxy ?? process.env.TRUST_PROXY === 'true';
  if (trustProxy) {
    const instance = app.getHttpAdapter().getInstance() as {
      set?: (key: string, value: unknown) => void;
    };
    instance.set?.('trust proxy', 1);
  }

  app.setGlobalPrefix('api');

  const origins = (process.env.WEB_ORIGIN ?? 'http://localhost:5173')
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean);
  app.enableCors({
    origin: origins,
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    maxAge: 600,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.useGlobalFilters(new AllExceptionsFilter());
  app.enableShutdownHooks();

  // Serve built frontend (SPA) from ./public (or ../web/dist in monorepo)
  const candidates = [
    resolve(process.cwd(), 'public'),
    resolve(process.cwd(), '../web/dist'),
  ];
  const staticDir = candidates.find((dir) => existsSync(resolve(dir, 'index.html')));
  if (staticDir) {
    const indexPath = resolve(staticDir, 'index.html');
    const rawIndexHtml = readFileSync(indexPath, 'utf8');
    const webBase = (
      process.env.PUBLIC_WEB_URL?.trim() ||
      process.env.WEB_ORIGIN?.split(',')[0]?.trim() ||
      'http://localhost:5173'
    ).replace(/\/$/, '');
    const prisma = app.get(PrismaService, { strict: false });

    const sendHtml = (res: Response, html: string) => {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
      res.type('html').send(html);
    };

    app.use(
      express.static(staticDir, {
        index: false,
        setHeaders(res, filePath) {
          if (filePath.includes('/assets/') || filePath.includes('\\assets\\')) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else if (filePath.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
          }
        },
      }),
    );
    app.use((req: Request, res: Response, next: NextFunction) => {
      if (req.path.startsWith('/assets/')) {
        res.status(404).type('text/plain').send('Asset not found');
        return;
      }
      if (
        req.method !== 'GET' ||
        req.path.startsWith('/api/') ||
        req.path === '/api' ||
        !req.accepts('html')
      ) {
        next();
        return;
      }

      const eventMatch = /^\/events\/([^/]+)\/?$/.exec(req.path);
      const bookingMatch = /^\/bookings\/([^/]+)\/?$/.exec(req.path);
      const isHome = req.path === '/' || req.path === '';
      if (!eventMatch && !bookingMatch && !isHome) {
        sendHtml(res, rawIndexHtml);
        return;
      }

      void (async () => {
        try {
          if (bookingMatch) {
            const bookingId = decodeURIComponent(bookingMatch[1]);
            const token = typeof req.query.token === 'string' ? req.query.token : '';
            if (!token) {
              sendHtml(res, rawIndexHtml);
              return;
            }
            const booking = await prisma.booking.findUnique({
              where: { id: bookingId },
              select: {
                id: true,
                bookingCode: true,
                accessToken: true,
                customerName: true,
                status: true,
                event: {
                  select: {
                    title: true,
                    startsAt: true,
                    venueName: true,
                    city: true,
                    bannerUrl: true,
                  },
                },
                tickets: {
                  select: { qrToken: true },
                  orderBy: [{ createdAt: 'asc' }, { attendeeIndex: 'asc' }],
                },
              },
            });
            if (!booking || !booking.accessToken) {
              sendHtml(res, rawIndexHtml);
              return;
            }
            const a = Buffer.from(token);
            const b = Buffer.from(booking.accessToken);
            if (a.length !== b.length || !timingSafeEqual(a, b)) {
              sendHtml(res, rawIndexHtml);
              return;
            }
            const when = new Intl.DateTimeFormat('en-IN', {
              dateStyle: 'medium',
              timeStyle: 'short',
              timeZone: 'Asia/Kolkata',
            }).format(booking.event.startsAt);
            const codes = booking.tickets.map((t) => t.qrToken);
            const passLabel =
              codes.length === 1
                ? `Pass ${codes[0]}`
                : codes.length > 1
                  ? `${codes.length} QR Passes (${codes[0]}–${codes[codes.length - 1]})`
                  : `Booking ${booking.bookingCode}`;
            const statusLabel =
              booking.status === 'CONFIRMED'
                ? 'Confirmed'
                : booking.status.replace(/_/g, ' ').toLowerCase();
            const title = `${booking.event.title} — ${passLabel}`;
            const description = `${when} · ${booking.event.venueName}, ${booking.event.city} · ${statusLabel} for ${booking.customerName}. Tap to view your QR pass.`.slice(0, 200);
            const image = booking.event.bannerUrl || `${webBase}/logo.png`;
            const url = `${webBase}/bookings/${booking.id}?token=${encodeURIComponent(token)}`;
            sendHtml(
              res,
              injectMeta(rawIndexHtml, { title, description, image, url }),
            );
            return;
          }

          const event = eventMatch
            ? await prisma.event.findFirst({
                where: { slug: decodeURIComponent(eventMatch[1]), status: 'PUBLISHED' },
                select: { slug: true, title: true, tagline: true, description: true, bannerUrl: true, venueName: true, city: true },
              })
            : await prisma.event.findFirst({
                where: { status: 'PUBLISHED' },
                orderBy: [{ isFeatured: 'desc' }, { startsAt: 'asc' }],
                select: { slug: true, title: true, tagline: true, description: true, bannerUrl: true, venueName: true, city: true },
              });
          if (!event) {
            sendHtml(res, rawIndexHtml);
            return;
          }
          const title = isHome
            ? `${event.title} — Spotlight Tickets`
            : `${event.title} | Spotlight`;
          const description = (
            event.tagline ||
            event.description ||
            `Book passes for ${event.title} at ${event.venueName}, ${event.city}.`
          ).slice(0, 180);
          const image = event.bannerUrl || `${webBase}/logo.png`;
          const url = isHome ? `${webBase}/` : `${webBase}/events/${event.slug}`;
          sendHtml(
            res,
            injectMeta(rawIndexHtml, { title, description, image, url }),
          );
        } catch {
          sendHtml(res, rawIndexHtml);
        }
      })();
    });
  }
}
