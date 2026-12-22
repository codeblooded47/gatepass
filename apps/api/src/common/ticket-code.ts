import { createHmac, timingSafeEqual } from 'node:crypto';
import type { Prisma } from '@prisma/client';

export const TICKET_CODE_PREFIX = (process.env.TICKET_CODE_PREFIX?.trim().toUpperCase().replace(/[^A-Z0-9]/g, '') || 'GP');

/** Formats a positive integer ticket sequence into GP01..GP99..GP2000+ */
export function formatTicketCode(sequenceNumber: number): string {
  const n = Math.max(1, Math.floor(sequenceNumber));
  return `${TICKET_CODE_PREFIX}${String(n).padStart(2, '0')}`;
}

/**
 * Normalizes admin/user input like "1", "01", "gp01", or "GP2000"
 * into the canonical uppercase ticket code (e.g. "GP01").
 * Returns null if the input is not a valid GP code or positive integer.
 */
export function normalizeTicketCode(input: string): string | null {
  const cleaned = input.trim().toUpperCase().replace(/\s+/g, '');
  if (!cleaned) return null;

  const numOnly = cleaned.match(/^(\d+)$/);
  if (numOnly) {
    const n = Number.parseInt(numOnly[1], 10);
    if (!Number.isFinite(n) || n < 1 || n > 999_999) return null;
    return formatTicketCode(n);
  }

  const withPrefix = cleaned.match(new RegExp(`^${TICKET_CODE_PREFIX}(\\d+)$`));
  if (withPrefix) {
    const n = Number.parseInt(withPrefix[1], 10);
    if (!Number.isFinite(n) || n < 1 || n > 999_999) return null;
    return formatTicketCode(n);
  }

  return null;
}

/** Extracts the numeric sequence from a canonical GP code, or null. */
export function parseTicketSequence(code: string): number | null {
  const m = code.trim().toUpperCase().match(new RegExp(`^${TICKET_CODE_PREFIX}(\\d+)$`));
  if (!m) return null;
  const n = Number.parseInt(m[1], 10);
  return Number.isFinite(n) && n >= 1 ? n : null;
}

function getTicketQrSecret(): string {
  const secret = process.env.TICKET_QR_SECRET || process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('JWT_SECRET or TICKET_QR_SECRET must be set to sign ticket QR codes');
  }
  return secret;
}

/**
 * Returns a deterministic, unforgeable HMAC-SHA256 signature (12 base64url chars)
 * for a given ticket code. The same code always produces the exact same signature
 * whether the ticket is pre-printed or purchased.
 */
export function signTicketCode(code: string): string {
  const canonical = code.trim().toUpperCase();
  return createHmac('sha256', `${getTicketQrSecret()}:ticket-qr`)
    .update(canonical)
    .digest('base64url')
    .slice(0, 12);
}

/** Constant-time verification of a ticket code's QR signature. */
export function verifyTicketSignature(code: string, signature: string): boolean {
  if (!code || !signature) return false;
  const expected = signTicketCode(code);
  const a = Buffer.from(signature.trim());
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Returns the public web origin used in QR URLs (e.g. https://tickets.example.com). */
export function getPublicWebOrigin(): string {
  const explicit = process.env.PUBLIC_WEB_URL?.trim();
  if (explicit) return explicit.replace(/\/+$/, '');
  const webOrigins = process.env.WEB_ORIGIN?.split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (webOrigins && webOrigins.length > 0) {
    return webOrigins[0].replace(/\/+$/, '');
  }
  return 'http://localhost:5173';
}

/**
 * Builds the deterministic signed QR URL for a ticket code.
 * Legacy random base64url tokens are returned as-is for backwards compatibility.
 */
export function buildTicketQrUrl(qrToken: string): string {
  const normalized = normalizeTicketCode(qrToken);
  if (!normalized) return qrToken;
  const sig = signTicketCode(normalized);
  return `${getPublicWebOrigin()}/t/${encodeURIComponent(normalized)}?sig=${encodeURIComponent(sig)}`;
}

/**
 * Parses a scanned QR string or manually entered token.
 * - Full URL (`/t/GP01?sig=...`): extracts code & sig and marks `hasSignature: true`.
 * - Compact `GP01.<sig>`: extracts code & sig and marks `hasSignature: true`.
 * - Bare `GP01` (manual entry): extracts canonical code, `hasSignature: false`.
 * - Legacy random token: returns raw token unchanged.
 */
export function parseScannedToken(rawInput: string): {
  token: string;
  sig: string | null;
  isPrefixedCode: boolean;
} {
  const raw = rawInput.trim();
  if (!raw) return { token: '', sig: null, isPrefixedCode: false };

  // Full URL: https://tickets.example.com/t/GP01?sig=...
  if (/^https?:\/\//i.test(raw)) {
    try {
      const url = new URL(raw);
      const match = url.pathname.match(/\/t\/([^/?#]+)/i);
      if (match) {
        const code = decodeURIComponent(match[1]).toUpperCase();
        const sig = url.searchParams.get('sig');
        const normalized = normalizeTicketCode(code);
        return {
          token: normalized ?? code,
          sig,
          isPrefixedCode: normalized !== null,
        };
      }
    } catch {
      // fall through
    }
  }

  // Relative path: /t/GP01?sig=...
  if (raw.startsWith('/t/')) {
    try {
      const url = new URL(raw, 'https://placeholder.local');
      const match = url.pathname.match(/\/t\/([^/?#]+)/i);
      if (match) {
        const code = decodeURIComponent(match[1]).toUpperCase();
        const sig = url.searchParams.get('sig');
        const normalized = normalizeTicketCode(code);
        return {
          token: normalized ?? code,
          sig,
          isPrefixedCode: normalized !== null,
        };
      }
    } catch {
      // fall through
    }
  }

  // Compact signed format: GP01.<sig>
  const dotIdx = raw.indexOf('.');
  if (dotIdx > 0) {
    const maybeCode = normalizeTicketCode(raw.slice(0, dotIdx));
    if (maybeCode) {
      return {
        token: maybeCode,
        sig: raw.slice(dotIdx + 1).trim() || null,
        isPrefixedCode: true,
      };
    }
  }

  // Bare GP code (or plain number like "01")
  const bare = normalizeTicketCode(raw);
  if (bare && new RegExp(`^${TICKET_CODE_PREFIX}`, 'i').test(raw)) {
    return { token: bare, sig: null, isPrefixedCode: true };
  }

  // Legacy random token
  return { token: raw, sig: null, isPrefixedCode: false };
}

/**
 * Finds the next available GP sequence number inside a Prisma transaction.
 * Scans existing GP* tokens and returns max + 1 (starting at 1 => GP01).
 */
export async function nextTicketSequence(tx: Prisma.TransactionClient): Promise<number> {
  const existing = await tx.ticket.findMany({
    where: { qrToken: { startsWith: TICKET_CODE_PREFIX } },
    select: { qrToken: true },
  });
  let maxSeq = 0;
  for (const row of existing) {
    const seq = parseTicketSequence(row.qrToken);
    if (seq !== null && seq > maxSeq) maxSeq = seq;
  }
  return maxSeq + 1;
}
