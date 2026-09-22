const app = require('./src/app');
const fs = require('fs');
const path = require('path');

function getRoutes(app) {
  const routes = [];

  function print(path, layer) {
    if (layer.route) {
      layer.route.stack.forEach(print.bind(null, path + layer.route.path));
    } else if (layer.name === 'router' && layer.handle.stack) {
      let routerPath = '';
      if (layer.regexp) {
        const match = layer.regexp.source
          .replace('^\\', '')
          .replace('\\/?(?=\\/|$)', '')
          .replace('(?=\\/|$)', '')
          .replace(/\\\//g, '/')
          .replace(/\\/g, '');
        routerPath = match.startsWith('/') ? match : '/' + match;
      }
      layer.handle.stack.forEach(print.bind(null, path + routerPath));
    } else if (layer.method) {
      routes.push({
        method: layer.method.toUpperCase(),
        path: path.replace(/\/+/g, '/').replace(/\/$/, '') || '/'
      });
    }
  }

  app._router.stack.forEach(print.bind(null, ''));
  return routes;
}

const backendRoutes = getRoutes(app);
console.log(`Extracted ${backendRoutes.length} backend routes.`);

const frontendApis = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'frontend_apis.json'), 'utf8'));

// Compare frontend calls to backend routes
const unmatched = [];
const matched = [];

function routeMatches(frontMethod, frontPath, backMethod, backPath) {
  if (frontMethod !== backMethod) return false;
  // Convert express param like :id to regex [^/]+
  const pattern = '^' + backPath.replace(/:[a-zA-Z0-9_]+/g, '[^/]+') + '$';
  return new RegExp(pattern).test(frontPath);
}

for (const fa of frontendApis) {
  // Normalize frontend path (e.g. /api/something -> /something)
  const normPath = fa.endpoint.startsWith('/api') ? fa.endpoint : '/api' + fa.endpoint;
  
  // Also some frontend endpoints might have template literals or placeholders
  const isMatch = backendRoutes.some(br => routeMatches(fa.method, normPath, br.method, br.path));
  if (isMatch) {
    matched.push({ ...fa, backendPath: normPath });
  } else {
    unmatched.push({ ...fa, requestedPath: normPath });
  }
}

console.log(`\nMatched: ${matched.length}`);
console.log(`Unmatched / Potential Mismatch: ${unmatched.length}`);

fs.writeFileSync(path.resolve(__dirname, 'api_audit_results.json'), JSON.stringify({
  totalFrontend: frontendApis.length,
  totalBackend: backendRoutes.length,
  matchedCount: matched.length,
  unmatchedCount: unmatched.length,
  unmatched,
  backendRoutes
}, null, 2));

console.log('Saved to backend/api_audit_results.json');
process.exit(0);
