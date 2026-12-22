# Security Policy

## Reporting a Vulnerability

Please **do not** report security vulnerabilities through public GitHub issues.

If you discover a security issue (especially around authentication, QR ticket signatures, payment verification, webhooks, or PII exposure), please report it privately to the repository maintainers via **GitHub Security Advisories** ("Report a vulnerability" in the repository's **Security** tab).

Include:
- A clear description of the vulnerability and its potential impact.
- Steps to reproduce or a minimal proof of concept.
- Affected files, endpoints, or configuration options.

## Production Security Checklist

Before deploying this platform in production:

- [ ] Set a strong, unique `JWT_SECRET` (at least 32 random bytes, e.g. `openssl rand -base64 48`).
- [ ] Set a dedicated `TICKET_QR_SECRET` if you plan to print physical QR passes — do **not** rotate it after printing.
- [ ] Ensure `PAYMENTS_TEST_BYPASS="false"` in production.
- [ ] Set `COOKIE_SECURE="true"` behind HTTPS and `TRUST_PROXY="true"` behind a reverse proxy.
- [ ] Use live Razorpay keys and configure `RAZORPAY_WEBHOOK_SECRET`.
- [ ] Never commit `.env` files, database dumps, or real SMTP/payment credentials.
