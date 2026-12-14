export const recruiterDatabase = 'campusswap_demo_recruiter';
export const recruiterStudentEmails = ['recruiter-one@demo.invalid', 'recruiter-two@demo.invalid'];

const sessions = new Set(['/auth/login', '/auth/refresh', '/auth/logout']);
const reads = new Set([
  '/live', '/health', '/auth/capabilities', '/auth/me', '/academic/my-resources',
  '/listings', '/listings/mine', '/listings/saved', '/notices', '/campus-locations',
  '/notifications', '/notifications/unread-count', '/messages/summaries'
]);
const detailPath = /^\/(?:listings|notices|campus-locations|messages)\/[0-9a-f]{24}$/i;

export const isRecruiterStudent = (user) =>
  user?.role === 'student' && user.accountType === 'student' &&
  recruiterStudentEmails.includes(user.email) && !user.permissions?.length;

export function recruiterDemoPolicy(req, res, next) {
  const multipart = /^multipart\//i.test(req.get('Content-Type') ?? '');
  const read = req.method === 'GET' || req.method === 'HEAD';
  if (!multipart && ((read && (reads.has(req.path) || detailPath.test(req.path))) ||
    (req.method === 'POST' && sessions.has(req.path)))) return next();
  res.set('Cache-Control', 'no-store').status(403).json({
    success: false,
    message: 'This action is unavailable in the read-only recruiter demo.'
  });
}
