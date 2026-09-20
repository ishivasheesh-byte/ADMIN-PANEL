const fs = require('fs');
const path = require('path');
const net = require('net');
const tls = require('tls');
const dns = require('dns');

// Load .env manually to avoid dotenv dependency issues
const envPath = path.join(__dirname, '.env');
if (fs.existsSync(envPath)) {
  const content = fs.readFileSync(envPath, 'utf8');
  for (const line of content.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx !== -1) {
      const key = trimmed.slice(0, eqIdx).trim();
      let val = trimmed.slice(eqIdx + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (!process.env[key]) {
        process.env[key] = val;
      }
    }
  }
}

async function runDiagnostic() {
  console.log('=== REDIS DIAGNOSTIC TEST ===');
  console.log('NODE_ENV:', process.env.NODE_ENV);
  console.log('UPSTASH_REDIS_REST_URL:', process.env.UPSTASH_REDIS_REST_URL || '(not set)');
  console.log('UPSTASH_REDIS_REST_TOKEN:', process.env.UPSTASH_REDIS_REST_TOKEN ? '(present)' : '(not set)');

  const redisUrl = process.env.REDIS_URL;
  if (!redisUrl) {
    console.log('REDIS_URL is not set!');
    return;
  }

  let parsed;
  try {
    parsed = new URL(redisUrl);
  } catch (err) {
    console.error('Invalid REDIS_URL format:', err.message);
    return;
  }

  const host = parsed.hostname;
  const port = parseInt(parsed.port, 10) || 6379;
  const isTls = redisUrl.startsWith('rediss://');
  const user = parsed.username || 'default';
  const hasPassword = !!parsed.password;

  console.log('Parsed Redis URL:');
  console.log('  Protocol:', parsed.protocol);
  console.log('  Host:', host);
  console.log('  Port:', port);
  console.log('  User:', user);
  console.log('  Has password:', hasPassword);
  console.log('  Is TLS (rediss):', isTls);

  // 1. DNS Resolution
  console.log('\nStep 1: DNS Resolution for', host);
  try {
    const addresses = await new Promise((resolve, reject) => {
      dns.lookup(host, { all: true }, (err, addrs) => {
        if (err) reject(err);
        else resolve(addrs);
      });
    });
    console.log('  DNS Lookup Success:', addresses);
  } catch (err) {
    console.error('  DNS Lookup FAILED:', err.message);
    return;
  }

  // 2. Socket TCP/TLS Connection
  console.log(`\nStep 2: Testing TCP/TLS connection to ${host}:${port} (timeout 4000ms)...`);
  const socketResult = await new Promise((resolve) => {
    let timer = setTimeout(() => {
      console.log('  Connection attempt TIMED OUT after 4000ms');
      try { socket.destroy(); } catch {}
      resolve({ success: false, error: 'TIMEOUT' });
    }, 4000);

    const socket = isTls
      ? tls.connect({ host, port, rejectUnauthorized: false, servername: host }, () => {
          clearTimeout(timer);
          console.log('  TLS Handshake Successful!');
          socket.destroy();
          resolve({ success: true });
        })
      : net.createConnection({ host, port }, () => {
          clearTimeout(timer);
          console.log('  TCP Connection Successful!');
          socket.destroy();
          resolve({ success: true });
        });

    socket.on('error', (err) => {
      clearTimeout(timer);
      console.log('  Socket Error:', err.message, err.code);
      resolve({ success: false, error: err.message, code: err.code });
    });
  });

  if (!socketResult.success) {
    console.log('\n[RESULT] Socket is UNREACHABLE from this machine:', socketResult.error);
    return;
  }

  // 3. ioredis PING Test
  console.log('\nStep 3: Testing ioredis connection and PING...');
  const Redis = require('ioredis');
  const client = new Redis(redisUrl, {
    maxRetriesPerRequest: 1,
    connectTimeout: 4000,
    commandTimeout: 4000,
    enableOfflineQueue: false,
    retryStrategy: () => null,
    ...(isTls ? { tls: { rejectUnauthorized: false } } : {}),
  });

  try {
    const pingStart = Date.now();
    const reply = await client.ping();
    const pingDuration = Date.now() - pingStart;
    console.log(`  ioredis PING SUCCESS: "${reply}" in ${pingDuration}ms`);
  } catch (err) {
    console.error('  ioredis PING FAILED:', err.message);
  } finally {
    try { await client.quit(); } catch { client.disconnect(); }
  }

  console.log('\n=== DIAGNOSTIC COMPLETE ===');
}

runDiagnostic().catch(console.error);
