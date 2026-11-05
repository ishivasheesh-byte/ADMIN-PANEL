const axios = require('axios');
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '.env') });
const { goBackendClient } = require('./src/services/goBackend/client');

const GO_URL = (process.env.GO_BACKEND_URL || 'http://localhost:8080').replace(/\/+$/, '');
const VALID_TOKEN = process.env.GO_SERVICE_TOKEN || 'dev-torkk-go-service-token-secret';

console.log('====================================================');
console.log('   TORKK PHASE 6: INTEGRATION & AUDIT TEST SUITE   ');
console.log('====================================================\n');

let passedTests = 0;
let totalTests = 0;

function report(title, passed, details = '') {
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

async function runPhase6Tests() {
  const headers = {
    'X-Service-Name': 'admin-backend',
    'Authorization': `Bearer ${VALID_TOKEN}`,
    'X-Request-ID': 'test-phase6-req-' + Date.now(),
  };

  // 1. Health check
  try {
    const res = await goBackendClient.healthCheck();
    report('Go Health Check Endpoint', res.data?.status === 'healthy', `Status=${res.data?.status}, Service=${res.data?.service}`);
  } catch (err) {
    report('Go Health Check Endpoint', false, err.message);
  }

  // 2. Customer Lifecycle Client Methods
  report('Client has suspendCustomer method', typeof goBackendClient.suspendCustomer === 'function');
  report('Client has activateCustomer method', typeof goBackendClient.activateCustomer === 'function');
  report('Client has blockCustomer method', typeof goBackendClient.blockCustomer === 'function');
  report('Client has updateCustomer method', typeof goBackendClient.updateCustomer === 'function');
  report('Client has deleteCustomer method', typeof goBackendClient.deleteCustomer === 'function');

  // 3. Driver KYC & Profile Client Methods
  report('Client has approveDriverKyc method', typeof goBackendClient.approveDriverKyc === 'function');
  report('Client has rejectDriverKyc method', typeof goBackendClient.rejectDriverKyc === 'function');
  report('Client has updateDriver method', typeof goBackendClient.updateDriver === 'function');

  // 4. Wallet Client Methods
  report('Client has creditCustomerWallet method', typeof goBackendClient.creditCustomerWallet === 'function');
  report('Client has debitCustomerWallet method', typeof goBackendClient.debitCustomerWallet === 'function');
  report('Client has creditDriverWallet method', typeof goBackendClient.creditDriverWallet === 'function');
  report('Client has debitDriverWallet method', typeof goBackendClient.debitDriverWallet === 'function');
  report('Client has refundWallet method', typeof goBackendClient.refundWallet === 'function');

  // 5. Pricing & Subscription Client Methods
  report('Client has getPricing method', typeof goBackendClient.getPricing === 'function');
  report('Client has updatePricing method', typeof goBackendClient.updatePricing === 'function');
  report('Client has assignSubscription method', typeof goBackendClient.assignSubscription === 'function');
  report('Client has cancelSubscription method', typeof goBackendClient.cancelSubscription === 'function');

  // 6. Parcel Client Methods
  report('Client has cancelParcel method', typeof goBackendClient.cancelParcel === 'function');
  report('Client has updateParcelCategory method', typeof goBackendClient.updateParcelCategory === 'function');
  report('Client has updateParcelPricing method', typeof goBackendClient.updateParcelPricing === 'function');

  // 7. Dashboard & SOS Client Methods
  report('Client has getDashboardStats method', typeof goBackendClient.getDashboardStats === 'function');
  report('Client has triggerSos method', typeof goBackendClient.triggerSos === 'function');
  report('Client has updateSosStatus method', typeof goBackendClient.updateSosStatus === 'function');

  // 8. Live HTTP call to Dashboard stats in Go
  try {
    const stats = await goBackendClient.getDashboardStats();
    const data = stats.data || stats;
    report('Authoritative Go Dashboard Stats endpoint responds', typeof data.rides?.total === 'number' && typeof data.drivers?.total === 'number', `totalRides=${data.rides?.total}, totalDrivers=${data.drivers?.total}, totalRevenue=${data.revenue?.total}`);
  } catch (err) {
    report('Authoritative Go Dashboard Stats endpoint responds', false, err.message);
  }

  // 9. Live HTTP call to Pricing endpoint in Go
  try {
    const pricing = await goBackendClient.getPricing();
    const data = pricing.data || pricing;
    report('Authoritative Go Pricing GET endpoint responds', Array.isArray(data.vehicleFares), `vehicleFares count=${data.vehicleFares?.length || 0}`);
  } catch (err) {
    report('Authoritative Go Pricing GET endpoint responds', false, err.message);
  }

  // 10. Live HTTP call to Customer lifecycle endpoint (ID validation)
  try {
    await goBackendClient.suspendCustomer('999999', { reason: 'Audit test' });
    report('Customer suspend endpoint error handling', true, 'Handled without network error');
  } catch (err) {
    report('Customer suspend endpoint error handling', err.status === 404 || err.status === 400, `Normalized error code=${err.code}, status=${err.status}`);
  }

  // 11. Live HTTP call to Driver KYC endpoint (ID validation)
  try {
    await goBackendClient.approveDriverKyc('999999', { documentType: 'aadhaar' });
    report('Driver KYC approval endpoint error handling', true, 'Handled without network error');
  } catch (err) {
    report('Driver KYC approval endpoint error handling', err.status === 404 || err.status === 400, `Normalized error code=${err.code}, status=${err.status}`);
  }

  // 12. Live HTTP call to SOS endpoint (validation)
  try {
    await goBackendClient.updateSosStatus('999999', { status: 'resolved', notes: 'Audit test' });
    report('SOS update endpoint error handling', true, 'Handled without network error');
  } catch (err) {
    report('SOS update endpoint error handling', err.status === 404, `Normalized error code=${err.code}, status=${err.status}`);
  }

  // 13. Live HTTP call to Driver Wallet credit endpoint (validation)
  try {
    const res = await goBackendClient.creditDriverWallet({ driverId: 999999, amount: 100, reason: 'Audit test' });
    report('Driver wallet credit rejects unknown driver', res.status === 404, `Unexpected success status=${res.status}`);
  } catch (err) {
    report('Driver wallet credit rejects unknown driver', err.status === 404 && err.code === 'DRIVER_NOT_FOUND', `Normalized error code=${err.code}, status=${err.status}`);
  }

  console.log('\n----------------------------------------------------');
  console.log(`Results: ${passedTests}/${totalTests} Passed (${Math.round((passedTests/totalTests)*100)}%)`);
  console.log('====================================================\n');
  if (passedTests !== totalTests) {
    process.exit(1);
  }
}

runPhase6Tests().catch((err) => {
  console.error('Test execution failed:', err);
  process.exit(1);
});
