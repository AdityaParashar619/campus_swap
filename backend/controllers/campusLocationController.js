import mongoose from 'mongoose';
import CampusLocation, { hasCoordinatePair, LOCATION_TEXT_LIMITS } from '../models/CampusLocation.js';
import { asyncHandler } from '../middleware/errorMiddleware.js';
import { BadRequest, Conflict, NotFound } from '../utils/AppError.js';
import { normalizeLocation, parseLocationList, readCoordinateReview, requireFields } from '../utils/campusLocationValidation.js';
import { isCampusLocationImageUrl } from '../utils/campusLocationImage.js';
import { publishedCampusLocationFilter } from '../utils/campusLocationVisibility.js';

import { discardLocationPhoto, uploadLocationPhoto } from '../services/campusLocationPhoto.js';

const publicFields = [...Object.keys(LOCATION_TEXT_LIMITS), 'category', 'latitude', 'longitude', 'buildingCode', 'aliases'];
const publicView = ({ _id, imageUrl, ...data }) => ({
  id: String(_id),
  ...data,
  ...(imageUrl && (isCampusLocationImageUrl(imageUrl) ? { imageUrl } : { imageUnavailable: true }))
});
const assertId = (id) => {
  if (!mongoose.isObjectIdOrHexString(id)) throw new BadRequest('Invalid campus location ID');
};

const list = (admin) => asyncHandler(async (req, res) => {
  const { filter, page, limit, skip } = parseLocationList(req.query, admin);
  const criteria = admin ? filter : { ...filter, ...publishedCampusLocationFilter() };
  const query = CampusLocation.find(criteria).sort({ name: 1, _id: 1 }).skip(skip).limit(limit);
  if (!admin) query.select(publicFields.join(' '));
  const [locations, total] = await Promise.all([query.lean(), CampusLocation.countDocuments(criteria)]);
  res.json({ success: true, data: admin ? locations : locations.map(publicView), pagination: {
    page, limit, total, totalPages: Math.ceil(total / limit)
  } });
});

const detail = (admin) => asyncHandler(async (req, res) => {
  assertId(req.params.id);
  const criteria = { _id: req.params.id, ...(!admin && publishedCampusLocationFilter()) };
  const query = CampusLocation.findOne(criteria);
  if (!admin) query.select(publicFields.join(' '));
  const location = await query.lean();
  if (!location) throw new NotFound('Campus location not found');
  res.json({ success: true, data: admin ? location : publicView(location) });
});

export const listAdminLocations = list(true);
export const listStudentLocations = list(false);
export const getAdminLocation = detail(true);
export const getStudentLocation = detail(false);

async function saveWithPhoto(location, file) {
  if (!file) return location.save();
  await location.validate();
  const photo = await uploadLocationPhoto(file, location._id);
  location.imageUrl = photo.url;
  try { return await location.save(); }
  catch (error) {
    try {
      // After an ambiguous write, keep the image unless the database confirms it is unreferenced.
      if (!await CampusLocation.exists({ _id: location._id, imageUrl: photo.url })) await discardLocationPhoto(photo, location._id);
    } catch { console.error('Campus location image cleanup could not be confirmed.'); }
    throw error;
  }
}

export const createLocation = asyncHandler(async (req, res) => {
  const data = normalizeLocation(req.body);
  if (req.file && data.imageUrl) throw new BadRequest('Choose a photo or an image URL.');
  const admin = req.user.userId;
  const location = new CampusLocation({ ...data, createdBy: admin, updatedBy: admin });
  await saveWithPhoto(location, req.file);
  res.status(201).json({ success: true, data: location });
});

const mutate = (change) => asyncHandler(async (req, res) => {
  assertId(req.params.id);
  const location = await CampusLocation.findById(req.params.id);
  if (!location) throw new NotFound('Campus location not found');
  const expectedVersion = req.get('If-Match');
  if (expectedVersion !== undefined) {
    if (!/^"\d+"$/.test(expectedVersion)) throw new BadRequest('If-Match must contain a quoted location version');
    if (expectedVersion !== `"${location.__v}"`) {
      throw new Conflict('Location changed. Reload it before retrying.');
    }
  }
  if (req.file && req.body?.imageUrl) throw new BadRequest('Choose a photo or an image URL.');
  change(location, req.body, req.user.userId, req.file);
  location.updatedBy = req.user.userId;
  try {
    await saveWithPhoto(location, req.file);
  } catch (error) {
    if (error instanceof mongoose.Error.VersionError) throw new Conflict('Location changed. Reload it before retrying.');
    throw error;
  }
  res.json({ success: true, data: location });
});

export const updateLocation = mutate((location, body, _admin, file) => {
  const data = normalizeLocation(body, true, Boolean(file));
  const coordinatesChanged = ['latitude', 'longitude']
    .some((field) => Object.hasOwn(data, field) && data[field] !== location[field]);
  Object.assign(location, data);
  if (coordinatesChanged) {
    location.coordinateVerificationStatus = 'unverified';
    location.coordinateSource = '';
    location.coordinateVerifiedAt = null;
    location.coordinateVerifiedBy = null;
    if (location.status === 'published') {
      location.status = 'draft';
      location.publishedAt = null;
    }
  }
});

export const verifyLocation = mutate((location, body, admin) => {
  const { source, latitude, longitude } = readCoordinateReview(body);
  if (!hasCoordinatePair(location)) throw new BadRequest('Both valid coordinates are required before verification');
  if (latitude !== location.latitude || longitude !== location.longitude) {
    throw new Conflict('Coordinates changed. Reload and review the current pair.');
  }
  location.coordinateSource = source;
  location.coordinateVerificationStatus = 'verified';
  location.coordinateVerifiedAt = new Date();
  location.coordinateVerifiedBy = admin;
});

export const publishLocation = mutate((location, body) => {
  requireFields(body ?? {}, new Set());
  if (!hasCoordinatePair(location) || location.coordinateVerificationStatus !== 'verified') {
    throw new BadRequest('Explicit coordinate verification is required before publication');
  }
  if (location.status !== 'published') location.publishedAt = new Date();
  location.status = 'published';
  location.archivedAt = null;
});

export const archiveLocation = mutate((location, body) => {
  requireFields(body ?? {}, new Set());
  if (location.status !== 'published') throw new BadRequest('Only a published location can be archived');
  location.status = 'archived';
  location.archivedAt = new Date();
});
