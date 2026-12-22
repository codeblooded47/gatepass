import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { configureApp } from './../src/app.setup.js';

describe('API health & security baseline (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication({ bodyParser: false });
    configureApp(app, { trustProxy: false });
    await app.init();
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  it('GET /api/health → 200 with security headers', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/health')
      .expect(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.database).toBe('connected');
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['content-security-policy']).toBeDefined();
  });

  it('GET /api/events is public and returns a paginated list', async () => {
    const res = await request(app.getHttpServer()).get('/api/events').expect(200);
    expect(Array.isArray(res.body.items)).toBe(true);
  });

  it('GET /api/events/:slug → 404 for unknown slug', async () => {
    await request(app.getHttpServer())
      .get('/api/events/definitely-not-a-real-event')
      .expect(404);
  });

  it('admin routes require authentication (401)', async () => {
    await request(app.getHttpServer()).get('/api/admin/events').expect(401);
    await request(app.getHttpServer()).get('/api/admin/staff').expect(401);
    await request(app.getHttpServer()).get('/api/admin/activity-logs').expect(401);
    await request(app.getHttpServer()).get('/api/admin/bookings').expect(401);
    await request(app.getHttpServer()).get('/api/admin/finance').expect(401);
    await request(app.getHttpServer()).get('/api/admin/live').expect(401);
    await request(app.getHttpServer()).post('/api/staff/scan').expect(401);
    await request(app.getHttpServer()).get('/api/bookings/mine').expect(401);
    await request(app.getHttpServer()).get('/api/bookings/config').expect(401);
  });

  it('rejects Razorpay webhooks with a bad signature (400)', async () => {
    await request(app.getHttpServer())
      .post('/api/webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', 'not-a-valid-signature')
      .send(JSON.stringify({ event: 'payment.captured', payload: {} }))
      .expect(400);
  });

  it('rejects NoSQL-injection-shaped login bodies (400)', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: { $ne: null }, password: 'whatever' })
      .expect(400);
  });

  it('rejects unknown fields on register (400)', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        name: 'Someone',
        email: 'someone@example.test',
        password: 'Strong#Pass2026',
        role: 'ADMIN',
      })
      .expect(400);
  });

  it('cookie-authenticated endpoints reject untrusted origins (403)', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/logout')
      .set('Origin', 'https://evil.example')
      .expect(403);
  });

  it('refresh without a cookie is rejected (401)', async () => {
    await request(app.getHttpServer()).post('/api/auth/refresh').expect(401);
  });
});
