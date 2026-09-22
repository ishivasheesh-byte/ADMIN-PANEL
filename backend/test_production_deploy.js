const { spawn } = require('child_process');
const http = require('http');

console.log('=== PRE-DEPLOYMENT PRODUCTION TEST ===');
const env = { ...process.env, PORT: '5099', NODE_ENV: 'production' };
const proc = spawn('node', ['src/app.js'], { env, cwd: __dirname });

let stdout = '';
proc.stdout.on('data', (d) => {
  stdout += d.toString();
  process.stdout.write(d);
});
proc.stderr.on('data', (d) => {
  process.stderr.write(d);
});

async function runTest() {
  let serverReady = false;
  for (let i = 0; i < 30; i++) {
    await new Promise(r => setTimeout(r, 1000));
    if (stdout.includes('Torkk Admin API running on port 5099')) {
      serverReady = true;
      break;
    }
  }

  if (!serverReady) {
    console.error('\n[FAIL] Server failed to start within 30 seconds.');
    proc.kill();
    process.exit(1);
  }

  console.log('\n=== TESTING HEALTH CHECK ENDPOINT (/api/health) ===');
  http.get('http://127.0.0.1:5099/api/health', (res) => {
    let raw = '';
    res.on('data', c => raw += c);
    res.on('end', () => {
      console.log('HTTP Status:', res.statusCode);
      console.log('Response Body:', raw);
      try {
        const parsed = JSON.parse(raw);
        if (res.statusCode === 200 && parsed.success === true && parsed.database === 'connected') {
          console.log('\n[PASS] Health check verified: Service is ready for Render deployment!');
          proc.kill();
          process.exit(0);
        } else {
          console.error('\n[FAIL] Health check returned unexpected payload.');
          proc.kill();
          process.exit(1);
        }
      } catch (err) {
        console.error('\n[FAIL] JSON parsing error:', err.message);
        proc.kill();
        process.exit(1);
      }
    });
  }).on('error', (err) => {
    console.error('\n[FAIL] Could not reach health check:', err.message);
    proc.kill();
    process.exit(1);
  });
}

runTest();
