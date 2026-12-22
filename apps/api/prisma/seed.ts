import { EventStatus, PrismaClient, Role } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { randomBytes } from 'node:crypto';

try {
  process.loadEnvFile('.env');
} catch {
  // .env optional when variables come from the environment
}

const prisma = new PrismaClient();
const BCRYPT_ROUNDS = 12;

async function seedAdmin(): Promise<void> {
  const email = (process.env.SEED_ADMIN_EMAIL ?? 'admin@example.com')
    .trim()
    .toLowerCase();
  const name = process.env.SEED_ADMIN_NAME ?? 'Admin';
  let password = process.env.SEED_ADMIN_PASSWORD ?? '';
  let generated = false;
  if (!password) {
    password = `${randomBytes(12).toString('base64url')}Aa1!`;
    generated = true;
  }

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    if (existing.role !== Role.ADMIN) {
      throw new Error(
        `SEED_ADMIN_EMAIL (${email}) belongs to a non-admin account; refusing to modify it`,
      );
    }
    console.log(`[seed] Admin already exists: ${email}`);
    return;
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  await prisma.user.create({
    data: {
      email,
      name,
      passwordHash,
      role: Role.ADMIN,
      isActive: true,
      passwordChangedAt: new Date(),
    },
  });
  console.log(`[seed] Created admin: ${email}`);
  if (generated) {
    console.log(`[seed] Generated admin password (save it now): ${password}`);
  } else {
    console.log('[seed] Admin password set from SEED_ADMIN_PASSWORD');
  }
}

async function seedDemoEvent(): Promise<void> {
  if (process.env.SEED_DEMO_EVENT !== 'true') return;
  const slug = 'gatepass-live-2026';
  const existing = await prisma.event.findUnique({ where: { slug } });
  if (existing) {
    console.log(`[seed] Demo event already exists: ${slug}`);
    return;
  }

  const startsAt = new Date(Date.now() + 60 * 24 * 60 * 60 * 1000);
  startsAt.setHours(18, 30, 0, 0);
  const endsAt = new Date(startsAt.getTime() + 4 * 60 * 60 * 1000);
  const doorsOpenAt = new Date(startsAt.getTime() - 60 * 60 * 1000);

  const event = await prisma.event.create({
    data: {
      slug,
      title: 'Gatepass Live 2026',
      tagline: 'One night. One stage. One pass, effortless entry.',
      description:
        'An evening of live music, dance and comedy under one roof. Experience headline performances, an electric crowd and a production built for the stage — book your spots before they are gone.',
      category: 'Music & Live',
      venueName: 'Grand Convention Arena',
      venueAddress: '12 MG Road, Central District',
      city: 'Bengaluru',
      startsAt,
      endsAt,
      doorsOpenAt,
      status: EventStatus.PUBLISHED,
      isFeatured: true,
      publishedAt: new Date(),
      artists: [
        { name: 'Aarav & The Night Owls', role: 'Headline Band' },
        { name: 'Mira Kapoor', role: 'Playback Vocalist' },
        { name: 'The Laughing Club', role: 'Stand-up Comedy' },
      ],
      ticketCategories: {
        create: [
          {
            name: 'Solo',
            description: 'Entry for one attendee',
            pricePaise: 99_900,
            admitCount: 1,
            capacity: 500,
            maxPerBooking: 6,
            sortOrder: 1,
          },
          {
            name: 'Couple',
            description: 'Entry for two attendees',
            pricePaise: 179_900,
            admitCount: 2,
            capacity: 250,
            maxPerBooking: 4,
            sortOrder: 2,
          },
          {
            name: 'Group',
            description: 'Entry for five attendees',
            pricePaise: 399_900,
            admitCount: 5,
            capacity: 100,
            maxPerBooking: 2,
            sortOrder: 3,
          },
          {
            name: 'VIP Solo',
            description: 'Front-row VIP entry for one attendee',
            pricePaise: 249_900,
            admitCount: 1,
            capacity: 80,
            maxPerBooking: 4,
            sortOrder: 4,
          },
          {
            name: 'VIP Couple',
            description: 'Front-row VIP entry for two attendees',
            pricePaise: 449_900,
            admitCount: 2,
            capacity: 40,
            maxPerBooking: 2,
            sortOrder: 5,
          },
        ],
      },
      gates: {
        create: [{ name: 'Gate A' }, { name: 'Gate B' }, { name: 'VIP Gate' }],
      },
    },
  });
  console.log(`[seed] Created demo event: ${event.title} (${event.slug})`);
}

async function main(): Promise<void> {
  await seedAdmin();
  await seedDemoEvent();
}

main()
  .catch((err: unknown) => {
    console.error('[seed] Failed:', err);
    process.exitCode = 1;
  })
  .finally(() => {
    void prisma.$disconnect();
  });
