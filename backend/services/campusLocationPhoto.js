import multer from 'multer';
import sharp from 'sharp';
import { v2 as cloudinary } from 'cloudinary';
import { env } from '../config/env.js';
import { BadRequest, ServiceUnavailable } from '../utils/AppError.js';
import { makeScopedAssetId, matchesScopedUpload, ownsScopedAsset } from '../utils/cloudinaryNamespace.js';

const maxBytes = 5 * 1024 * 1024;
const maxPixels = 20_000_000;
const formats = new Map([['image/jpeg', 'jpeg'], ['image/png', 'png'], ['image/webp', 'webp']]);
const kind = 'campus-locations';
const parseUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: maxBytes, files: 1, fields: 1, fieldSize: 16_384, parts: 3 }
}).single('image');

const unavailable = () => {
  const error = new ServiceUnavailable('Campus location image upload is temporarily unavailable. Please retry.');
  error.expose = true;
  return error;
};

export function campusLocationImageUpload(req, res, next) {
  if (!req.is('multipart/form-data')) return next();
  parseUpload(req, res, (error) => {
    if (error?.code === 'LIMIT_FILE_SIZE') return next(new BadRequest('Location photos must be 5 MB or smaller.'));
    if (error || !req.file || typeof req.body?.location !== 'string') {
      return next(new BadRequest('Select one location photo and include the location details.'));
    }
    try { req.body = JSON.parse(req.body.location); }
    catch { return next(new BadRequest('Invalid location details.')); }
    return next();
  });
}

const providerOptions = () => ({
  cloud_name: env.cloudinaryCloudName, api_key: env.cloudinaryApiKey, api_secret: env.cloudinaryApiSecret,
  resource_type: 'image', type: 'upload', timeout: 15_000
});

export async function uploadLocationPhoto(file, locationId) {
  const options = providerOptions();
  if (!options.cloud_name || !options.api_key || !options.api_secret) throw unavailable();
  let image;
  try {
    if (!file.buffer?.length || file.buffer.length > maxBytes || !formats.has(file.mimetype)) throw new Error();
    const source = sharp(file.buffer, { limitInputPixels: maxPixels, failOn: 'warning' });
    const meta = await source.metadata();
    if (meta.format !== formats.get(file.mimetype) || meta.pages > 1) throw new Error();
    image = await source.rotate().resize(1800, 1800, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 85 }).toBuffer();
  } catch {
    throw new BadRequest('Choose a valid JPEG, PNG, or WebP photo up to 5 MB and 20 megapixels.');
  }
  const publicId = makeScopedAssetId(kind, locationId);
  try {
    const result = await new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream({
        ...options, public_id: publicId, overwrite: false
      }, (error, data) => error ? reject(error) : resolve(data));
      stream.on('error', reject);
      stream.end(image);
    });
    const url = new URL(result.secure_url);
    const [cloud, resource, delivery, version] = url.pathname.slice(1).split('/');
    if (!matchesScopedUpload(result, publicId) || url.origin !== 'https://res.cloudinary.com' ||
        url.username || url.password || cloud !== options.cloud_name || resource !== 'image' ||
        delivery !== 'upload' || !/^v\d+$/.test(version) ||
        !url.pathname.endsWith('/' + publicId + '.webp')) throw new Error();
    return { publicId, url: url.href };
  } catch { throw unavailable(); }
}

export async function discardLocationPhoto(photo, locationId) {
  if (ownsScopedAsset(photo.publicId, kind, locationId)) {
    return cloudinary.uploader.destroy(photo.publicId, { ...providerOptions(), invalidate: true });
  }
}
