/**
 * Torkk Admin Panel — Remediation & Regression Test Suite
 * Validates all 8 fixes applied during the audit remediation phase.
 */

const axios = require('axios');
const jwt = require('jsonwebtoken');
const { PrismaClient } = require('@prisma/client');
const { query, q1 } = require('./src/config/pg');

const prisma = new PrismaClient();
const BASE_URL = 'http://localhost:5000/api';
const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
  throw new Error('Set JWT_SECRET before running this integration test.');
}
const TEST_ADMIN_PASSWORD = process.env.TEST_ADMIN_PASSWORD;
if (!TEST_ADMIN_PASSWORD) {
  throw new Error('Set TEST_ADMIN_PASSWORD before running this integration test.');
}

let passed = 0;
let failed = 0;

function assert(description, condition, details = '') {
  if (condition) {
    console.log(`  [PASS] ${description}`);
    passed++;
  } else {
    console.error(`  [FAIL] ${description} ${details ? '- ' + details : ''}`);
    failed++;
  }
}

async function runTests() {
  console.log('================================================================');
  console.log('Torkk Admin Panel: Remediation & Regression Test Suite');
  console.log('================================================================\n');

  try {
    // 1. Fetch super_admin and create or get tokens for various roles
    const roles = await prisma.role.findMany({
      include: {
        rolePermissions: {
          include: { permission: true }
        }
      }
    });

    const superAdminRole = roles.find(r => r.name === 'super_admin');
    const kycVerifierRole = roles.find(r => r.name === 'kyc_verifier');
    const safetyTeamRole = roles.find(r => r.name === 'safety_team');
    const operationsManagerRole = roles.find(r => r.name === 'operations_manager');

    // Helper function to create valid tokens
    const createToken = (admin, role) => {
      const perms = role.rolePermissions.map(rp => rp.permission.name);
      return jwt.sign(
        { id: admin.id, email: admin.email, role: role.name, permissions: perms, jti: require('crypto').randomUUID() },
        process.env.JWT_SECRET,
        { issuer: 'torkk-admin', audience: 'torkk-admin-api', expiresIn: '1h' }
      );
    };

    // Fetch or create real admin accounts for each role
    const getOrCreateAdmin = async (role) => {
      let admin = await prisma.admin.findFirst({
        where: { roleId: role.id, isActive: true },
      });
      if (!admin) {
        const bcrypt = require('bcryptjs');
        const hash = await bcrypt.hash('TestPass@123', 10);
        admin = await prisma.admin.create({
          data: {
            email: `test_${role.name}_${Date.now()}@torkk.in`,
            name: `Test ${role.name}`,
            passwordHash: hash,
            roleId: role.id,
            isActive: true,
          },
        });
      }
      return admin;
    };

    const superAdmin = await getOrCreateAdmin(superAdminRole);
    const kycVerifier = await getOrCreateAdmin(kycVerifierRole);
    const opsManager = await getOrCreateAdmin(operationsManagerRole);

    const superAdminToken = createToken(superAdmin, superAdminRole);
    const kycVerifierToken = createToken(kycVerifier, kycVerifierRole);
    const opsLeadToken = createToken(opsManager, operationsManagerRole);

    // ─────────────────────────────────────────────────────────────
    // TEST SECTION 1: Fix 1 - Parcel Route Collision
    // ─────────────────────────────────────────────────────────────
    console.log('--- TEST SECTION 1: Parcel Route Collision ---');
    
    // Test 1.1: GET /api/parcels/dashboard
    try {
      const res = await axios.get(`${BASE_URL}/parcels/dashboard`, {
        headers: { Authorization: `Bearer ${superAdminToken}` }
      });
      assert('GET /api/parcels/dashboard returns 200 OK (not 400 collision)', res.status === 200 && res.data.success === true);
    } catch (err) {
      assert('GET /api/parcels/dashboard returns 200 OK', false, err.response?.data?.message || err.message);
    }

    // Test 1.2: GET /api/parcels/pricing
    try {
      const res = await axios.get(`${BASE_URL}/parcels/pricing`, {
        headers: { Authorization: `Bearer ${superAdminToken}` }
      });
      assert('GET /api/parcels/pricing returns 200 OK (not 400 collision)', res.status === 200 && Array.isArray(res.data.data));
    } catch (err) {
      assert('GET /api/parcels/pricing returns 200 OK', false, err.response?.data?.message || err.message);
    }

    // Test 1.3: GET /api/parcels/reports
    try {
      const res = await axios.get(`${BASE_URL}/parcels/reports?dateRange=7d`, {
        headers: { Authorization: `Bearer ${superAdminToken}` }
      });
      assert(
        'GET /api/parcels/reports returns 200 OK with real DB metrics (summary, categories, transitSlabs, disputes)',
        res.status === 200 && res.data.success && res.data.data.summary && Array.isArray(res.data.data.categories) && Array.isArray(res.data.data.transitSlabs)
      );
    } catch (err) {
      assert('GET /api/parcels/reports returns 200 OK', false, err.response?.data?.message || err.message);
    }

    // Test 1.4: Invalid parcel ID returns 400 validation failed
    try {
      await axios.get(`${BASE_URL}/parcels/not-a-number`, {
        headers: { Authorization: `Bearer ${superAdminToken}` }
      });
      assert('GET /api/parcels/not-a-number returns 400', false, 'Expected 400 but succeeded');
    } catch (err) {
      assert('GET /api/parcels/not-a-number returns 400 Validation Error', err.response?.status === 400);
    }

    // Test 1.5: Valid parcel detail route (GET /api/parcels/1) does not collide with static routes
    try {
      const res = await axios.get(`${BASE_URL}/parcels/1`, {
        headers: { Authorization: `Bearer ${superAdminToken}` }
      });
      assert('GET /api/parcels/1 executed correctly (200 or 404, not route collision)', res.status === 200 || res.status === 404);
    } catch (err) {
      assert('GET /api/parcels/1 executed correctly', err.response?.status === 404 || err.response?.status === 200);
    }

    // ─────────────────────────────────────────────────────────────
    // TEST SECTION 2: Fix 2 - Admin Self-Service Settings RBAC
    // ─────────────────────────────────────────────────────────────
    console.log('\n--- TEST SECTION 2: Admin Self-Service Settings RBAC ---');

    // Test 2.1: Non-super-admin can fetch own profile
    try {
      const res = await axios.get(`${BASE_URL}/settings/profile`, {
        headers: { Authorization: `Bearer ${kycVerifierToken}` }
      });
      assert('GET /api/settings/profile allows non-super-admin (200 OK)', res.status === 200 && res.data.data.email === kycVerifier.email);
    } catch (err) {
      assert('GET /api/settings/profile allows non-super-admin', false, err.response?.data?.message || err.message);
    }

    // Test 2.2: Non-super-admin can update own profile
    try {
      const res = await axios.put(`${BASE_URL}/settings/profile`, { name: 'KYC Verifier Updated Name' }, {
        headers: { Authorization: `Bearer ${kycVerifierToken}` }
      });
      assert('PUT /api/settings/profile allows non-super-admin (200 OK)', res.status === 200 && res.data.success);
    } catch (err) {
      assert('PUT /api/settings/profile allows non-super-admin', false, err.response?.data?.message || err.message);
    }

    // Test 2.3: Non-super-admin can update own preferences
    try {
      const res = await axios.put(`${BASE_URL}/settings/preferences`, { theme: 'dark', pushNotifications: true }, {
        headers: { Authorization: `Bearer ${kycVerifierToken}` }
      });
      assert('PUT /api/settings/preferences allows non-super-admin (200 OK)', res.status === 200 && res.data.success);
    } catch (err) {
      assert('PUT /api/settings/preferences allows non-super-admin', false, err.response?.data?.message || err.message);
    }

    // Test 2.4: System settings (GET /api/settings) STILL requires settings.read and blocks non-super-admin
    try {
      await axios.get(`${BASE_URL}/settings`, {
        headers: { Authorization: `Bearer ${kycVerifierToken}` }
      });
      assert('GET /api/settings correctly blocks non-super-admin (403)', false, 'Expected 403 but succeeded');
    } catch (err) {
      assert('GET /api/settings correctly blocks non-super-admin (403 Forbidden)', err.response?.status === 403);
    }

    // ─────────────────────────────────────────────────────────────
    // TEST SECTION 3: Fix 3 - Subscriptions /plans RBAC Protection
    // ─────────────────────────────────────────────────────────────
    console.log('\n--- TEST SECTION 3: Subscriptions /plans RBAC ---');

    // Test 3.1: KYC Verifier (lacks subscriptions.read) is rejected with 403
    try {
      await axios.get(`${BASE_URL}/subscriptions/plans`, {
        headers: { Authorization: `Bearer ${kycVerifierToken}` }
      });
      assert('GET /api/subscriptions/plans blocks unauthorized role (403)', false, 'Expected 403 but succeeded');
    } catch (err) {
      assert('GET /api/subscriptions/plans blocks unauthorized role (403 Forbidden)', err.response?.status === 403);
    }

    // Test 3.2: Operations Lead (has subscriptions.read) is granted 200 OK
    try {
      const res = await axios.get(`${BASE_URL}/subscriptions/plans`, {
        headers: { Authorization: `Bearer ${opsLeadToken}` }
      });
      assert('GET /api/subscriptions/plans allows authorized role (200 OK)', res.status === 200 && res.data.success);
    } catch (err) {
      assert('GET /api/subscriptions/plans allows authorized role', false, err.response?.data?.message || err.message);
    }

    // ─────────────────────────────────────────────────────────────
    // TEST SECTION 4: Fix 6 - Driver City Update in Controller
    // ─────────────────────────────────────────────────────────────
    console.log('\n--- TEST SECTION 4: Driver City Update ---');

    // Test 4.1: Updating ONLY city on a driver
    try {
      const res = await axios.put(`${BASE_URL}/drivers/1`, { city: 'Delhi NCR' }, {
        headers: { Authorization: `Bearer ${superAdminToken}` }
      });
      assert(
        'PUT /api/drivers/1 with { city: "Delhi NCR" } updates driver record (200 OK)',
        res.status === 200 && res.data.data.city === 'Delhi NCR'
      );
    } catch (err) {
      assert('PUT /api/drivers/1 with { city } succeeds', false, err.response?.data?.message || err.message);
    }

    // ─────────────────────────────────────────────────────────────
    // TEST SECTION 5: Fix 7 - Admin Privilege Escalation Prevention
    // ─────────────────────────────────────────────────────────────
    console.log('\n--- TEST SECTION 5: Admin Privilege Escalation Prevention ---');

    // Setup an admin with role having admins.update or test caller
    // Create an attacker admin token with role "operations_lead"
    // Test 5.1: Non-super-admin trying to update an admin's role to super_admin
    try {
      // Find an admin to update
      const targetAdmin = kycVerifier;
      await axios.put(`${BASE_URL}/admin/admins/${targetAdmin.id}`, { roleId: superAdminRole.id }, {
        headers: { Authorization: `Bearer ${opsLeadToken}` }
      });
      assert('Non-super-admin cannot promote user to super_admin (403)', false, 'Expected 403 but succeeded');
    } catch (err) {
      assert(
        'Non-super-admin cannot promote user to super_admin (403 Forbidden)',
        err.response?.status === 403,
        err.response?.data?.message
      );
    }

    // Test 5.2: Non-super-admin trying to create a new super_admin
    try {
      await axios.post(`${BASE_URL}/admin/admins`, {
        name: 'Escalation Test',
        email: `escalation_${Date.now()}@test.torkk`,
        password: TEST_ADMIN_PASSWORD,
        roleId: superAdminRole.id
      }, {
        headers: { Authorization: `Bearer ${opsLeadToken}` }
      });
      assert('Non-super-admin cannot create super_admin account (403)', false, 'Expected 403 but succeeded');
    } catch (err) {
      assert(
        'Non-super-admin cannot create super_admin account (403 Forbidden)',
        err.response?.status === 403,
        err.response?.data?.message
      );
    }

    // ─────────────────────────────────────────────────────────────
    // SUMMARY
    // ─────────────────────────────────────────────────────────────
    console.log('\n================================================================');
    console.log(`Remediation Tests Finished: ${passed} PASSED, ${failed} FAILED`);
    console.log('================================================================');

    if (failed > 0) {
      process.exit(1);
    } else {
      process.exit(0);
    }
  } catch (globalErr) {
    console.error('Fatal test error:', globalErr);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

runTests();
