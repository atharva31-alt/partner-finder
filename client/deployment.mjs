// Both Axios and the build-time CSP use the same validated API origin.
export function deployment(env) {
  const raw = env.VITE_API_URL?.trim().replace(/\/+$/, '') || '';
  const hosted = ['preview', 'production'].includes(env.VERCEL_ENV);
  if (env.VERCEL_ENV === 'production' && !raw) throw Error('Set VITE_API_URL for production');
  if (hosted && raw === '/api') throw Error('Vercel requires an absolute HTTPS API URL');
  const missing = hosted && !raw;
  let origin = '';
  if (raw && raw !== '/api') {
    const url = new URL(raw);
    const local = !hosted && ['localhost', '127.0.0.1'].includes(url.hostname) && url.protocol === 'http:';
    if (
      !/^[a-z0-9.-]+$/.test(url.hostname) ||
      (!local && url.protocol !== 'https:') ||
      ![url.origin, url.origin + '/api'].includes(raw)
    )
      throw Error('Expected a canonical API origin with optional /api');
    origin = url.origin;
  }
  const client = env.VITE_GOOGLE_CLIENT_ID;
  if (client && !/^\d+-[a-z0-9-]+\.apps\.googleusercontent\.com$/.test(client))
    throw Error('Invalid Google web client ID');
  const policy = [
    "default-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "script-src 'self' https://accounts.google.com",
    "style-src 'self' 'unsafe-inline' https://accounts.google.com https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    "connect-src 'self' https://accounts.google.com" + (origin ? ' ' + origin : ''),
    'frame-src https://accounts.google.com',
    "img-src 'self' data: https://*.googleusercontent.com",
  ].join('; ');
  return { baseURL: origin + '/api', policy, missing };
}
