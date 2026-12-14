import mongoose from 'mongoose';
import AcademicResource from '../models/AcademicResource.js';
import CampusLocation from '../models/CampusLocation.js';
import Listing from '../models/Listing.js';
import Notice from '../models/Notice.js';
import User from '../models/User.js';
import { verifyDeploymentIndexes } from '../config/deploymentIndexes.js';
import { isRecruiterStudent, recruiterDatabase, recruiterStudentEmails } from '../middleware/recruiterDemo.js';

try {
  const uri = new URL(process.env.MONGO_URI);
  const origin = new URL(process.env.FRONTEND_URL);
  if (process.argv[2] !== '--apply' || process.argv.length !== 3 ||
    uri.pathname !== `/${recruiterDatabase}` || !['mongodb:', 'mongodb+srv:'].includes(uri.protocol) ||
    origin.protocol !== 'https:' || process.env.FRONTEND_URL !== origin.origin) {
    throw new Error('Invalid fixture target');
  }
  await mongoose.connect(process.env.MONGO_URI, { autoCreate: false, autoIndex: false, serverSelectionTimeoutMS: 5000 });
  if (mongoose.connection.name !== recruiterDatabase) throw new Error('Invalid effective fixture target');
  await verifyDeploymentIndexes(mongoose.connection.db);
  const users = await User.find().limit(3);
  if (users.length !== recruiterStudentEmails.length || !users.every(isRecruiterStudent) ||
    new Set(users.map(({ email }) => email)).size !== recruiterStudentEmails.length) throw new Error('Invalid demo accounts');
  const user = users.find(({ email }) => email === recruiterStudentEmails[0])._id;
  const now = new Date();
  const audit = { createdBy: user, updatedBy: user, publishedAt: now };
  const fixtures = [
    [Listing, { user, title: 'Demo desk lamp', description: 'Fictional listing for browsing the marketplace.', price: 350, category: 'Electronics' }],
    [Listing, { user, title: 'Demo graph notebook', description: 'Fictional stationery listing.', price: 80, category: 'Books' }],
    [AcademicResource, { ...audit, title: 'Demo study planning guide', description: 'Fictional academic resource for this showcase.', resourceType: 'other',
      scope: 'college', url: new URL('/recruiter-study-guide.html', origin).href, sourceType: 'admin_verified',
      publicationStatus: 'published', verificationStatus: 'verified', lastVerifiedAt: now, verifiedBy: user }],
    [Notice, { ...audit, title: 'Demo study group', content: 'Fictional notice: meet at the example learning commons for a revision session.', status: 'published' }],
    [CampusLocation, { ...audit, name: 'Example learning commons', description: 'Fictional study space with a sample map pin.',
      category: 'library', status: 'published', latitude: 0, longitude: 0, coordinateVerificationStatus: 'verified',
      coordinateSource: 'Synthetic fixture', coordinateVerifiedAt: now, coordinateVerifiedBy: user }]
  ];
  const records = await Promise.all(fixtures.map(async ([Model, data], index) => {
    const id = 'd3'.padEnd(22, '0') + String(index).padStart(2, '0');
    const document = new Model({ ...data, _id: new mongoose.Types.ObjectId(id), createdAt: now, updatedAt: now });
    await document.validate();
    return [Model, document.toObject()];
  }));
  for (const [Model, record] of records) {
    await Model.collection.updateOne({ _id: record._id }, { $setOnInsert: record }, { upsert: true });
  }
  console.log('Recruiter fixtures are present.');
} catch {
  console.error('Recruiter fixture setup failed. Check the dedicated target, indexes, two restricted accounts, and fixture permissions.');
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
