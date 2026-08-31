const test = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const app = require('../src/app');

test('GET /api/health returns ok without touching the database', async () => {
  const res = await request(app).get('/api/health');
  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
  assert.equal(res.body.data.status, 'ok');
});

test('GET /api/unknown-route returns a JSON 404, not the default Express HTML page', async () => {
  const res = await request(app).get('/api/totally-not-a-real-route');
  assert.equal(res.status, 404);
  assert.equal(res.body.success, false);
  assert.equal(res.body.error.code, 'ROUTE_NOT_FOUND');
});

test('GET /some-random-page also returns a friendly JSON 404 fallback', async () => {
  const res = await request(app).get('/some-random-page-that-does-not-exist');
  assert.equal(res.status, 404);
  assert.equal(res.body.success, false);
});

test('POST /api/auth/login with a malformed body fails validation before hitting the DB', async () => {
  const res = await request(app).post('/api/auth/login').send({ email: 'not-an-email' });
  assert.equal(res.status, 400);
  assert.equal(res.body.error.code, 'VALIDATION_ERROR');
  assert.ok(Array.isArray(res.body.error.details));
});

test('POST /api/bookings with a malformed body fails validation (bad phone number rejected)', async () => {
  const res = await request(app)
    .post('/api/bookings')
    .send({
      branch: '64b000000000000000000000',
      services: ['64b000000000000000000001'],
      date: '2026-08-22',
      startTime: '19:30',
      customer: { name: 'Test User', phone: '12345' },
    });
  assert.equal(res.status, 400);
  assert.equal(res.body.error.code, 'VALIDATION_ERROR');
  const phoneIssue = res.body.error.details.find((d) => d.field === 'customer.phone');
  assert.ok(phoneIssue, 'expected a validation error on customer.phone');
});

test('GET /api/auth/me without a token is rejected as unauthorized', async () => {
  const res = await request(app).get('/api/auth/me');
  assert.equal(res.status, 401);
  assert.equal(res.body.error.code, 'NO_TOKEN');
});

test('security headers are present (helmet is wired up)', async () => {
  const res = await request(app).get('/api/health');
  assert.ok(res.headers['x-content-type-options']);
  assert.equal(res.headers['x-powered-by'], undefined);
});

test('GET /api/availability with a malformed ObjectId query param fails validation', async () => {
  const res = await request(app).get('/api/availability').query({ branch: 'not-an-id', date: '2026-08-22', services: 'also-not-an-id' });
  assert.equal(res.status, 400);
  assert.equal(res.body.error.code, 'VALIDATION_ERROR');
});
