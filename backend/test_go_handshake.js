const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '.env') });
const axios = require('axios');
const { goBackendClient, createGoBackendClient, GoBackendError } = require('./src/services/goBackend/client');

const GO_URL = (process.env.GO_BACKEND_URL || 'http://localhost:8080').replace(/\/+$/, '');
const VALID_TOKEN = process.env.GO_SERVICE_TOKEN || 'dev-torkk-go-service-token-secret';

console.log('====================================================');
console.log('   TORKK PHASE 1: NODE ➔ GO SERVICE HANDSHAKE TEST   ');
console.log('====================================================');
console.log(`Target Go URL:       ${GO_URL}`);
console.log(`Configured Token:    ${VALID_TOKEN ? '***' + VALID_TOKEN.slice(-4) : 'MISSING'}`);
console.log('----------------------------------------------------\n');

let passedTests = 0;
let totalTests = 0;

function reportTest(title, passed, details = '') {
  totalTests++;
  if (passed) {
    passedTests++;
    console.log(`[PASS] Test ${totalTests}: ${title}`);
    if (details) console.log(`       Evidence: ${details}`);
  } else {
    console.error(`[FAIL] Test ${totalTests}: ${title}`);
    if (details) console.error(`       Error: ${details}`);
  }
}

async function runTests() {
  const healthEndpoint = `${GO_URL}/internal/v1/admin/health`;

  // Test 1: Valid service token -> HTTP 200
  try {
    const res = await axios.get(healthEndpoint, {
      headers: {
        'X-Service-Name': 'admin-backend',
        'Authorization': `Bearer ${VALID_TOKEN}`,
        'X-Request-ID': 'test-handshake-req-001',
      },
    });

    const is200 = res.status === 200;
    const isSuccess = res.data && res.data.success === true;
    const isServiceMatch = res.data?.data?.service === 'torkk-go-core';

    reportTest(
      'Valid Service Token ➔ HTTP 200 OK',
      is200 && isSuccess && isServiceMatch,
      `Status=${res.status}, Service=${res.data?.data?.service}, Version=${res.data?.data?.version}, DB=${res.data?.data?.database}`
    );
  } catch (err) {
    reportTest('Valid Service Token ➔ HTTP 200 OK', false, err.response?.data?.message || err.message);
  }

  // Test 2: Missing token -> HTTP 401
  try {
    await axios.get(healthEndpoint, {
      headers: {
        'X-Service-Name': 'admin-backend',
        // No Authorization header
      },
    });
    reportTest('Missing Service Token ➔ HTTP 401 Unauthorized', false, 'Request unexpectedly succeeded without token');
  } catch (err) {
    const status = err.response?.status;
    const code = err.response?.data?.code;
    const ok = status === 401 && code === 'UNAUTHORIZED_SERVICE';
    reportTest(
      'Missing Service Token ➔ HTTP 401 Unauthorized',
      ok,
      `Status=${status}, Code=${code}, Message=${err.response?.data?.message}`
    );
  }

  // Test 3: Invalid token -> HTTP 401
  try {
    await axios.get(healthEndpoint, {
      headers: {
        'X-Service-Name': 'admin-backend',
        'Authorization': 'Bearer wrong-secret-token-value',
      },
    });
    reportTest('Invalid Service Token ➔ HTTP 401 Unauthorized', false, 'Request unexpectedly succeeded with bad token');
  } catch (err) {
    const status = err.response?.status;
    const code = err.response?.data?.code;
    const ok = status === 401 && code === 'UNAUTHORIZED_SERVICE';
    reportTest(
      'Invalid Service Token ➔ HTTP 401 Unauthorized',
      ok,
      `Status=${status}, Code=${code}, Message=${err.response?.data?.message}`
    );
  }

  // Test 4: Invalid X-Service-Name -> HTTP 403
  try {
    await axios.get(healthEndpoint, {
      headers: {
        'X-Service-Name': 'unauthorized-third-party-service',
        'Authorization': `Bearer ${VALID_TOKEN}`,
      },
    });
    reportTest('Invalid X-Service-Name ➔ HTTP 403 Forbidden', false, 'Request unexpectedly succeeded with invalid service name');
  } catch (err) {
    const status = err.response?.status;
    const code = err.response?.data?.code;
    const ok = status === 403 && code === 'FORBIDDEN_SERVICE';
    reportTest(
      'Invalid X-Service-Name ➔ HTTP 403 Forbidden',
      ok,
      `Status=${status}, Code=${code}, Message=${err.response?.data?.message}`
    );
  }

  // Test 5: Request ID correlation
  try {
    const customReqId = 'custom-correlation-uuid-9999';
    const res = await axios.get(healthEndpoint, {
      headers: {
        'X-Service-Name': 'admin-backend',
        'Authorization': `Bearer ${VALID_TOKEN}`,
        'X-Request-ID': customReqId,
      },
    });

    const headerReturned = res.headers['x-request-id'] === customReqId;
    const bodyReturned = res.data?.requestId === customReqId;
    reportTest(
      'Request ID Correlation ➔ Propagated in Context & Response',
      headerReturned && bodyReturned,
      `Header=${res.headers['x-request-id']}, BodyRequestId=${res.data?.requestId}`
    );
  } catch (err) {
    reportTest('Request ID Correlation ➔ Propagated in Context & Response', false, err.message);
  }

  // Test 6: Node.js Client Abstraction (src/services/goBackend/client.js)
  try {
    const clientResult = await goBackendClient.healthCheck();
    const ok = clientResult.success === true && clientResult.data?.service === 'torkk-go-core';
    reportTest(
      'Node.js goBackendClient Abstraction ➔ Reaches Go & Unwraps Response',
      ok,
      `Envelope.success=${clientResult.success}, Data=${JSON.stringify(clientResult.data)}`
    );
  } catch (err) {
    reportTest('Node.js goBackendClient Abstraction ➔ Reaches Go & Unwraps Response', false, err.message);
  }

  // Test 7: Failure case when Go is offline -> Clean error normalization
  try {
    const offlineClient = createGoBackendClient({
      baseURL: 'http://127.0.0.1:59999', // Port with no server running
      timeout: 1000,
    });
    await offlineClient.healthCheck();
    reportTest('Offline Upstream Failure ➔ Cleanly Normalized Error', false, 'Offline client unexpectedly succeeded');
  } catch (err) {
    const isNormalized = err instanceof GoBackendError && err.status === 503 && err.code === 'UPSTREAM_UNAVAILABLE';
    reportTest(
      'Offline Upstream Failure ➔ Cleanly Normalized Error',
      isNormalized,
      `Caught ${err.name}: Status=${err.status}, Code=${err.code}, Message="${err.message}"`
    );
  }

  console.log('\n----------------------------------------------------');
  console.log(`Results: ${passedTests}/${totalTests} Passed (${Math.round((passedTests / totalTests) * 100)}%)`);
  console.log('====================================================\n');

  if (passedTests !== totalTests) {
    process.exit(1);
  }
}

runTests().catch((err) => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
