// Client IP as seen by the server (Vercel sets x-forwarded-for; the first entry is the real client).
export const ipOf = (req) => {
  const raw = String(req.headers?.['x-forwarded-for'] || '').split(',')[0].trim() || req.socket?.remoteAddress || 'unknown';
  return raw.replace(/^::ffff:/, '');
};
