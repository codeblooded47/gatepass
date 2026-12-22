import type { Request } from 'express';

/**
 * Client IP as resolved by Express. Only honours X-Forwarded-For when
 * TRUST_PROXY=true (which configures `trust proxy` in main.ts).
 */
export function getClientIp(req?: Request): string | undefined {
  if (!req) return undefined;
  const ip = req.ip ?? req.socket?.remoteAddress;
  return ip ? ip.replace(/^::ffff:/, '') : undefined;
}

export function getUserAgent(req?: Request): string | undefined {
  if (!req) return undefined;
  const ua = req.headers['user-agent'];
  return typeof ua === 'string' ? ua.slice(0, 300) : undefined;
}
