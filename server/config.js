function validate(env) {
  const hosted = env.NODE_ENV === 'production' || !!env.RENDER;
  if (env.RENDER && !/^[1-3]$/.test(env.TRUST_PROXY_HOPS || ''))
    throw Error('Confirm TRUST_PROXY_HOPS on Render before startup');
  if (!/^[0-3]$/.test(env.TRUST_PROXY_HOPS ?? '0')) throw Error('Invalid TRUST_PROXY_HOPS');
  if (!/^mongodb(\+srv)?:\/\//.test(env.MONGO_URI || '') || (env.JWT_SECRET?.trim().length || 0) < 32)
    throw Error('Check MONGO_URI and JWT_SECRET');
  if (env.GOOGLE_CLIENT_ID && !/^\d+-[a-z0-9-]+\.apps\.googleusercontent\.com$/.test(env.GOOGLE_CLIENT_ID))
    throw Error('Invalid Google web client ID');
  if (
    hosted &&
    !env.CLIENT_URL?.split(',').every((value) => {
      const origin = value.trim();
      return (
        URL.canParse(origin) &&
        /^[a-z0-9.-]+$/.test(new URL(origin).hostname) &&
        origin.startsWith('https://') &&
        new URL(origin).origin === origin
      );
    })
  )
    throw Error('Set CLIENT_URL to exact HTTPS origins');
}
module.exports = { validate };
