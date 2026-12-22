# Contributing

Thank you for your interest in contributing! This guide covers local setup, database switching, and how to submit pull requests.

## Prerequisites

- [Bun](https://bun.sh/) (recommended) or Node.js 20+
- One supported database:
  - **MongoDB** (default — requires a replica set for transactions; use `docker compose up -d`)
  - **PostgreSQL**
  - **MySQL**

## Getting Started

1. Fork and clone the repository.
2. Install dependencies:
   ```sh
   bun install
   ```
3. Copy the environment template:
   ```sh
   cp apps/api/.env.example apps/api/.env
   ```
4. Set `DATABASE_URL` and a strong `JWT_SECRET` in `apps/api/.env`.
5. Sync the schema and seed an admin account:
   ```sh
   bun run db:generate
   bun run db:push
   bun run db:seed
   ```
6. Start both API and web dev servers:
   ```sh
   bun run dev
   ```

## Switching Databases (Pluggable Prisma)

This project ships with three validated Prisma v6 schema templates under `apps/api/prisma/schemas/`:

```sh
bun run db:use:mongodb    # default
bun run db:use:postgres
bun run db:use:mysql
```

After switching, update `DATABASE_URL` in `apps/api/.env`, then run `bun run db:generate && bun run db:push`.

> **Note:** Prisma is pinned to `6.19.3` because Prisma v7 does not yet support MongoDB. When modifying data models, please update all three templates in `apps/api/prisma/schemas/` so every provider stays in sync.

## Before Opening a Pull Request

Run all checks locally:

```sh
bun run typecheck
bun run lint
bun run build
bun run test
```

- Keep PRs focused and small.
- Never commit `.env` files, real API keys, passwords, or generated `apps/api/public/` assets.
- Update documentation when adding environment variables or changing behavior.

## Reporting Bugs & Suggesting Features

Please use the GitHub issue templates for bug reports and feature requests. For security issues, see [SECURITY.md](SECURITY.md).
