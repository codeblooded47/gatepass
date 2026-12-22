#!/usr/bin/env node
import { copyFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const apiRoot = resolve(__dirname, '..');
const schemasDir = resolve(apiRoot, 'prisma', 'schemas');
const targetPath = resolve(apiRoot, 'prisma', 'schema.prisma');

const raw = (process.argv[2] ?? '').trim().toLowerCase();
const aliases = {
  mongo: 'mongodb',
  mongodb: 'mongodb',
  pg: 'postgresql',
  postgres: 'postgresql',
  postgresql: 'postgresql',
  supabase: 'supabase',
  sb: 'supabase',
  mysql: 'mysql',
};

const provider = aliases[raw];
if (!provider) {
  console.error(
    'Usage: bun scripts/use-db.mjs <mongodb|postgresql|supabase|mysql>\n' +
      'Example: bun run db:use:supabase',
  );
  process.exit(1);
}

const sourcePath = resolve(schemasDir, `${provider}.prisma`);
if (!existsSync(sourcePath)) {
  console.error(`Schema template not found: ${sourcePath}`);
  process.exit(1);
}

copyFileSync(sourcePath, targetPath);
console.log(`Switched Prisma schema to "${provider}" -> prisma/schema.prisma`);
console.log('Next steps:');
console.log('  1. Update DATABASE_URL in apps/api/.env for this provider');
console.log('  2. Run: bun run db:generate && bun run db:push');
