/**
 * Centralized CORS origin resolution for Express and Socket.IO
 */
function getCorsOrigins() {
  const rawCors = (process.env.CORS_ORIGINS || '').replace(/^["']|["']$/g, '');
  const list = rawCors
    ? rawCors
        .split(',')
        .map((s) => s.trim().replace(/^["']|["']$/g, '').replace(/\/+$/, ''))
        .filter(Boolean)
    : process.env.NODE_ENV === 'production'
      ? ['https://admin.torkk.in']
      : [
          'http://localhost:5173',
          'http://localhost:3000',
          'http://localhost:5174',
        ];

  if (!list.includes('https://admin.torkk.in')) {
    list.push('https://admin.torkk.in');
  }
  return list;
}

function isAllowedOrigin(origin, corsOrigins = getCorsOrigins()) {
  if (!origin) return true; // Non-browser clients (curl, mobile app, server-to-server)
  const clean = origin.trim().replace(/\/+$/, '');

  if (corsOrigins.includes('*') || corsOrigins.includes(clean)) return true;

  // Pattern matching for wildcards like *.vercel.app
  for (const allowed of corsOrigins) {
    if (allowed.startsWith('*.')) {
      const suffix = allowed.slice(2);
      try {
        const u = new URL(clean);
        if (u.hostname === suffix || u.hostname.endsWith('.' + suffix)) return true;
      } catch {}
    } else if (allowed.startsWith('.')) {
      try {
        const u = new URL(clean);
        if (u.hostname.endsWith(allowed)) return true;
      } catch {}
    }
  }

  // Support Vercel deployments (production + preview domains)
  try {
    const u = new URL(clean);
    if (u.hostname.endsWith('.vercel.app')) return true;
    if (process.env.NODE_ENV !== 'production') {
      if (u.hostname === 'localhost' || u.hostname === '127.0.0.1') return true;
    }
  } catch {}

  return false;
}

module.exports = {
  getCorsOrigins,
  isAllowedOrigin,
};
