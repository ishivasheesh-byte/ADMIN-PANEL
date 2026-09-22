const fs = require('fs');
const path = require('path');

function scanDir(dir, fileList = []) {
  const files = fs.readdirSync(dir);
  for (const file of files) {
    const filePath = path.join(dir, file);
    if (fs.statSync(filePath).isDirectory()) {
      scanDir(filePath, fileList);
    } else if (file.endsWith('.jsx') || file.endsWith('.js')) {
      fileList.push(filePath);
    }
  }
  return fileList;
}

const frontendSrc = path.resolve(__dirname, '../frontend/src');
const files = scanDir(frontendSrc);
const apiCalls = new Set();
const apiPattern = /(?:api|axios)\.(get|post|put|patch|delete)\s*\(\s*['"`]([^'"`?]+)/g;

for (const f of files) {
  const content = fs.readFileSync(f, 'utf8');
  let match;
  while ((match = apiPattern.exec(content)) !== null) {
    let endpoint = match[2];
    if (endpoint.startsWith('/api/')) endpoint = endpoint.replace('/api', '');
    if (!endpoint.startsWith('/')) endpoint = '/' + endpoint;
    apiCalls.add(JSON.stringify({
      method: match[1].toUpperCase(),
      endpoint: endpoint,
      file: path.relative(frontendSrc, f)
    }));
  }
}

const list = Array.from(apiCalls).map(s => JSON.parse(s)).sort((a, b) => a.endpoint.localeCompare(b.endpoint));
console.log(`Found ${list.length} distinct API calls in frontend:`);
fs.writeFileSync(path.resolve(__dirname, 'frontend_apis.json'), JSON.stringify(list, null, 2));
console.log('Saved to backend/frontend_apis.json');
