# Gatepass

An open-source event ticketing, signed QR pass verification, and gate check-in platform with three role-based panels:

- **Customer portal** — browse published events, book Solo / Couple / Group / VIP passes (guest checkout, no account required), apply promo/referral codes, pay online, view & download PDF tickets with signed QR codes.
- **Staff gate scanner** — mobile-friendly camera QR scanner (`jsQR`) + manual lookup, atomic single-use check-in, gate & event scoping, real-time scan logs.
- **Admin console** — event & ticket category management, gates & staff assignments, manual/offline bookings (Cash, UPI, Bank, Card), mark-as-paid, promo codes, referrals, deterministic printable QR tag generator, live insights, finance exports, audit logs, and notification outbox.

---

## Screenshots

| Event Home | Event Detail & Pass Picker |
|---|---|
| ![Gatepass Home](docs/screenshots/home.png) | ![Gatepass Event Detail](docs/screenshots/event-detail.png) |

| Passwordless Email Sign-in | Signed QR Pass Verification |
|---|---|
| ![Gatepass Sign in](docs/screenshots/login.png) | ![Gatepass QR Verification](docs/screenshots/verify.png) |

---

## Tech Stack

| Layer | Stack |
|---|---|
| Runtime / tooling | [Bun](https://bun.sh/) (Node 20+ compatible) |
| API | NestJS 12 (ESM), Prisma ORM `6.19.3`, JWT + rotating refresh cookie, Helmet, Throttler |
| Database | **MongoDB** (default, replica set `rs0`) — pluggable via Prisma for **PostgreSQL** and **MySQL** |
| Web | React 19, Vite, Tailwind CSS v4, React Router, Radix UI / shadcn-style components, `jsQR` |
| Tickets & Mail | `pdfkit`, `qrcode` (HMAC-SHA256 signed QR URLs), `nodemailer` (optional SMTP) |
| Payments | Razorpay Checkout + webhook signature verification (plus offline/manual admin payments) |

> **Why Prisma `6.19.3`?** Prisma ORM v7 does not yet support MongoDB, so this project pins `prisma@6.19.3` and `@prisma/client@6.19.3`.

---

## Project Structure

```text
apps/
  api/                  NestJS backend API
    prisma/
      schemas/          Pluggable Prisma schema templates
        mongodb.prisma  Default
        postgresql.prisma
        mysql.prisma
      schema.prisma     Active Prisma schema (copied from schemas/)
      seed.ts           Seeds initial admin user (and optional demo event)
    scripts/
      use-db.mjs        Helper to switch active Prisma provider
    src/                API modules (auth, bookings, events, payments, scanner, tickets, ...)
  web/                  React + Vite frontend SPA
docker-compose.yml      Optional local MongoDB replica set (rs0)
```

---

## Quick Start

### 1. Start a Database

The default provider is **MongoDB** (replica set required for atomic booking transactions). With Docker:

```sh
docker compose up -d
```

Or point `DATABASE_URL` to your own MongoDB Atlas / local replica set / PostgreSQL / MySQL instance.

### 2. Install & Configure

```sh
bun install
cp apps/api/.env.example apps/api/.env
```

Edit `apps/api/.env` and set at least:
- `DATABASE_URL`
- `JWT_SECRET` (generate with `openssl rand -base64 48`)
- `SEED_ADMIN_EMAIL` & `SEED_ADMIN_PASSWORD`

### 3. Push Schema & Seed

```sh
bun run db:generate
bun run db:push
bun run db:seed
```

### 4. Run Dev Servers

```sh
bun run dev
```

- Web app: `http://localhost:5173`
- API: `http://localhost:4100/api`
- Health check: `http://localhost:4100/api/health`

---

## Pluggable Database (Prisma)

Switch between MongoDB, PostgreSQL, Supabase, and MySQL in one command:

```sh
bun run db:use:mongodb    # MongoDB (default)
bun run db:use:postgres   # PostgreSQL
bun run db:use:supabase   # Supabase (PostgreSQL with DATABASE_URL + DIRECT_URL)
bun run db:use:mysql      # MySQL
```

Then update `DATABASE_URL` (and `DIRECT_URL` for Supabase) in `apps/api/.env` and run:

```sh
bun run db:generate && bun run db:push
```

All three schemas under `apps/api/prisma/schemas/` are validated in CI. The API contains no raw SQL queries (`GET /api/health` uses a provider-agnostic Prisma call).

---

## Environment Variables

See [apps/api/.env.example](apps/api/.env.example) for the complete list.

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | MongoDB, PostgreSQL, or MySQL connection string |
| `PORT` | API port (default `4100`) |
| `WEB_ORIGIN` | Allowed CORS origin(s), comma-separated |
| `PUBLIC_WEB_URL` | Public base URL used in QR links, emails, and OG previews |
| `JWT_SECRET` | Secret for JWT signing (and fallback for QR signing) |
| `TICKET_QR_SECRET` | Optional dedicated secret for deterministic ticket QR signatures |
| `COOKIE_SECURE` | Set `true` behind HTTPS in production |
| `TRUST_PROXY` | Set `true` behind a reverse proxy for accurate IPs & rate limiting |
| `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` | Initial admin credentials used by `bun run db:seed` |
| `SEED_DEMO_EVENT` | Set `true` to seed a sample published event |
| `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` / `RAZORPAY_WEBHOOK_SECRET` | Razorpay payment gateway & webhook HMAC verification |
| `PAYMENTS_TEST_BYPASS` | Dev-only simulated payment toggle (**must be `false` in production**) |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_SECURE` / `SMTP_USER` / `SMTP_PASS` | Optional SMTP delivery (if unset, messages stay in the DB outbox) |
| `NOTIFY_FROM_EMAIL` | Sender address for outbound emails |

Frontend optional variable:
- `VITE_CONTACT_EMAIL` — contact email displayed on the Privacy Policy page.

---

## Scripts

```sh
bun run dev          # run API and web concurrently
bun run dev:api      # API only
bun run dev:web      # web only
bun run build        # build API and web
bun run typecheck    # TypeScript check across workspace
bun run lint         # oxlint across workspace
bun run test         # run API tests (vitest)
bun run db:generate  # generate Prisma client
bun run db:push      # push schema to database
bun run db:seed      # seed admin user (and optional demo event)
bun run db:studio    # open Prisma Studio
```

---

## Security Highlights

- Short-lived in-memory access JWT + rotating hashed `httpOnly` `SameSite=Strict` refresh cookie with reuse detection.
- Deterministic HMAC-SHA256–signed ticket QR URLs with constant-time (`timingSafeEqual`) verification.
- Atomic single-use ticket check-in (`ACTIVE` → `USED`) preventing double entry.
- Zero buyer PII exposed on the public ticket verification page (`/t/:code`).
- Strict `Cache-Control: no-store` on HTML and `immutable` caching on hashed assets to prevent stale chunk errors after deploys.

See [SECURITY.md](SECURITY.md) before deploying to production.

---

## Contributing & License

Contributions are welcome — please read [CONTRIBUTING.md](CONTRIBUTING.md) and [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).

Licensed under the [MIT License](LICENSE).
