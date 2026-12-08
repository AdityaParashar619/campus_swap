import assert from 'node:assert/strict';
import { Writable } from 'node:stream';
import { test } from 'node:test';
import express from 'express';
import sharp from 'sharp';
import { v2 as cloudinary } from 'cloudinary';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET ||= 'fixture-image-middleware-secret';
const [{ productImageUploadMiddleware }, { campusLocationImageUpload, uploadLocationPhoto }, { env }] = await Promise.all([
  import('../middleware/productImageUploadMiddleware.js'), import('../services/campusLocationPhoto.js'), import('../config/env.js')
]);

test('marketplace and location multipart limits allow the entire configured image selection', async () => {
  const app = express();
  app.post('/products', productImageUploadMiddleware, (req, res) => res.json({ count: req.files.length }));
  app.post('/location', campusLocationImageUpload, (req, res) => res.json({ field: req.body.name, type: req.file.mimetype }));
  app.use((error, _req, res, _next) => res.status(error.status || 500).json({ message: error.message }));
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  try {
    const origin = 'http://127.0.0.1:' + server.address().port;
    const files = new FormData();
    const photo = new Blob(['fixture'], { type: 'image/png' });
    for (let i = 0; i < env.productImageMaxCount; i++) files.append('images', photo, 'fixture.png');
    const response = await fetch(origin + '/products', { method: 'POST', body: files });
    assert.equal(response.status, 200);
    assert.equal((await response.json()).count, env.productImageMaxCount);
    files.append('images', photo, 'extra.png');
    assert.equal((await fetch(origin + '/products', { method: 'POST', body: files })).status, 400);

    const location = new FormData();
    location.append('location', JSON.stringify({ name: 'fixture' }));
    location.append('image', photo, 'fixture.png');
    const saved = await fetch(origin + '/location', { method: 'POST', body: location });
    assert.equal(saved.status, 200);
    assert.deepEqual(await saved.json(), { field: 'fixture', type: 'image/png' });
    location.set('image', new Blob([Buffer.alloc(5 * 1024 * 1024 + 1)], { type: 'image/png' }), 'oversized.png');
    assert.equal((await fetch(origin + '/location', { method: 'POST', body: location })).status, 400);
  } finally { await new Promise(resolve => server.close(resolve)); }
});

test('map uploads decode bytes, use unique names and preserve a retry after provider failure', async (t) => {
  const original = { cloudinaryCloudName: env.cloudinaryCloudName, cloudinaryApiKey: env.cloudinaryApiKey, cloudinaryApiSecret: env.cloudinaryApiSecret };
  Object.assign(env, { cloudinaryCloudName: 'fixture', cloudinaryApiKey: 'fixture', cloudinaryApiSecret: 'fixture' });
  t.after(() => Object.assign(env, original));
  let fail = true;
  const ids = [];
  t.mock.method(cloudinary.uploader, 'upload_stream', (options, callback) => new Writable({
    write(chunk, _encoding, done) {
      assert.equal(chunk.toString('ascii', 8, 12), 'WEBP');
      assert.equal(options.overwrite, false);
      ids.push(options.public_id);
      done();
    },
    final(done) {
      callback(fail ? new Error('provider failed') : null, {
        public_id: options.public_id,
        secure_url: 'https://res.cloudinary.com/fixture/image/upload/v1/' + options.public_id + '.webp'
      });
      done();
    }
  }));
  const location = '507f1f77bcf86cd799439011';
  const buffer = await sharp({ create: { width: 1, height: 1, channels: 3, background: 'white' } }).png().toBuffer();
  await assert.rejects(uploadLocationPhoto({ buffer, mimetype: 'image/jpeg' }, location), /valid JPEG/);
  await assert.rejects(uploadLocationPhoto({ buffer, mimetype: 'image/png' }, location), /temporarily unavailable/);
  fail = false;
  const photo = await uploadLocationPhoto({ buffer, mimetype: 'image/png' }, location);
  assert.match(photo.publicId, /\/campus-locations\/507f1f77bcf86cd799439011-/);
  assert.notEqual(ids[0], ids[1]);
});
