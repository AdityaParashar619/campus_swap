import assert from 'node:assert/strict';
import { once } from 'node:events';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import express from 'express';
import { isRecruiterStudent, recruiterDemoPolicy } from '../middleware/recruiterDemo.js';

test('recruiter policy permits sessions and safe reads and denies writes before body parsing', async (t) => {
  const app = express();
  app.use('/api', recruiterDemoPolicy);
  app.use(express.json());
  app.use((_req, res) => res.sendStatus(204));
  const server = app.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const origin = `http://127.0.0.1:${server.address().port}/api`;
  const id = '1234567890abcdef12345678';
  const cases = [
    ['GET', '/auth/me', 204], ['GET', '/academic/my-resources', 204], ['GET', '/notices', 204],
    ['HEAD', `/listings/${id}`, 204], ['GET', `/campus-locations/${id}`, 204],
    ['POST', '/auth/login', 204], ['POST', '/auth/refresh', 204], ['POST', '/auth/logout', 204],
    ['POST', '/auth/register', 403], ['POST', '/auth/forgot-password', 403], ['POST', '/auth/reset-password', 403],
    ['PATCH', '/auth/me/password', 403], ['DELETE', '/auth/me', 403], ['PATCH', '/auth/me', 403],
    ['GET', '/Admin/overview', 403], ['GET', '/campus-issues/mine', 403],
    ['DELETE', `/listings/${id}`, 403], ['POST', '/listings/images', 403],
    ['POST', '/auth/me/avatar', 403], ['POST', '/messages', 403], ['POST', '/future-write', 403]
  ];
  for (const [method, path, status] of cases) {
    const response = await fetch(origin + path, { method });
    assert.equal(response.status, status, `${method} ${path}`);
    await response.arrayBuffer();
  }
  const multipart = await fetch(origin + '/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'multipart/form-data' }, body: 'invalid body'
  });
  assert.equal(multipart.status, 403);
  const invalidJson = await fetch(origin + '/listings', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{'
  });
  assert.equal(invalidJson.status, 403);
});

test('only designated synthetic student accounts without privileges qualify', () => {
  const student = { email: 'recruiter-one@demo.invalid', role: 'student', accountType: 'student' };
  assert(isRecruiterStudent(student));
  assert(!isRecruiterStudent({ ...student, email: 'example@demo.invalid' }));
  assert(!isRecruiterStudent({ ...student, role: 'admin' }));
  assert(!isRecruiterStudent({ ...student, permissions: ['users:read'] }));
});

test('recruiter configuration rejects other databases and mode combinations', () => {
  const base = {
    TRUST_PROXY_HOPS: '1',
    NODE_ENV: 'production', SERVE_FRONTEND: 'true', CAMPUSSWAP_DEMO_MODE: 'true',
    CAMPUSSWAP_RECRUITER_DEMO_MODE: 'true', EMAIL_PROVIDER: 'disabled',
    JWT_SECRET: 'a'.repeat(40), OTP_PEPPER: 'b'.repeat(40), FRONTEND_URL: 'https://example.invalid',
    MONGO_URI: 'mongodb://127.0.0.1/campusswap_demo_recruiter'
  };
  const check = (overrides) => spawnSync(process.execPath, ['--input-type=module', '-e',
    "await import('./config/env.js')"], { cwd: new URL('../', import.meta.url), env: { ...base, ...overrides } });
  assert.equal(check({}).status, 0, check({}).stderr.toString());
  assert.notEqual(check({ MONGO_URI: 'mongodb://127.0.0.1/campusswap_demo' }).status, 0);
  assert.notEqual(check({ CAMPUSSWAP_RECRUITER_DEMO_MODE: 'false' }).status, 0);
  assert.notEqual(check({ CAMPUSSWAP_FACULTY_DEMO_MODE: 'true' }).status, 0);
});
