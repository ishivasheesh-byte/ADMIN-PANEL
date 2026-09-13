/**
 * Verification Test Suite: Cloudinary, Firebase, KYC Persistence & SOS Integration
 */
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '.env') });
const cloudinary = require('cloudinary').v2;
const { getApps } = require('firebase-admin/app');
const { initCloudinary } = require('./src/services/uploadService');
const { initFirebase, sendPushNotification } = require('./src/services/pushService');
const verificationController = require('./src/controllers/verificationController');
const driverController = require('./src/controllers/driverController');
const { query, tx } = require('./src/config/pg');

async function run() {
  console.log('==================================================');
  console.log('Cloudinary, Firebase & KYC Integration Test Runner');
  console.log('==================================================\n');

  let passed = 0;
  let total = 0;

  function assert(condition, desc) {
    total++;
    if (condition) {
      console.log(`[PASS] Test ${total}: ${desc}`);
      passed++;
    } else {
      console.error(`[FAIL] Test ${total}: ${desc}`);
      process.exitCode = 1;
    }
  }

  // 1. Cloudinary initialization
  initCloudinary();
  const cConfig = cloudinary.config();
  assert(
    !!cConfig.cloud_name && !!cConfig.api_key && !!cConfig.api_secret,
    'Cloudinary configuration initialized locally with cloud_name, api_key, api_secret'
  );

  // 2. Firebase initialization
  initFirebase();
  const fbApps = getApps();
  assert(
    fbApps.length > 0 && fbApps[0].name === '[DEFAULT]',
    'Firebase Admin SDK initialized successfully with service account credential'
  );

  // 3. Firebase fallback / simulation when no tokens
  const emptyRes = await sendPushNotification({ title: 'Test', body: 'Test Body', tokens: [] });
  assert(
    emptyRes.success === 0 && emptyRes.failed === 0,
    'Firebase push handles empty token array gracefully without errors'
  );

  // 4. KYC extractDocumentUrl helper
  const urlTest1 = verificationController.extractDocumentUrl({ documentUrl: 'https://cloudinary.com/test.jpg' });
  const urlTest2 = verificationController.extractDocumentUrl('{"url":"https://cloudinary.com/test2.jpg"}');
  const urlTest3 = verificationController.extractDocumentUrl({ name: 'Rajesh Kumar', aadhaar: '123456789012' });
  const urlTest4 = verificationController.extractDocumentUrl(null);
  assert(
    urlTest1 === 'https://cloudinary.com/test.jpg' &&
    urlTest2 === 'https://cloudinary.com/test2.jpg' &&
    urlTest3 === null &&
    urlTest4 === null,
    'extractDocumentUrl safely extracts URL and returns null for existing legacy records'
  );

  // 5. KYC Document Type normalization
  assert(
    verificationController.toFrontendDocType('DRIVING_LICENCE') === 'license' &&
    verificationController.toFrontendDocType('AADHAAR') === 'aadhaar' &&
    verificationController.toDbDocType('license') === 'DRIVING_LICENCE' &&
    verificationController.toDbDocType('aadhaar') === 'AADHAAR',
    'Document types bidirectionally map between database canonical types and frontend keys'
  );

  // 6. KYC Document Persistence into PostgreSQL driver_documents (in-transaction)
  await tx(async (c) => {
    const testCloudinaryUrl = 'https://res.cloudinary.com/torkk/image/upload/v1234567890/kyc/test_doc.jpg';
    const extractedData = {
      documentUrl: testCloudinaryUrl,
      url: testCloudinaryUrl,
      source: 'test_runner',
    };

    const inserted = await c.q1(`
      INSERT INTO driver_documents (driver_id, doc_type, extracted_data, verification_status, uploaded_at)
      VALUES (1, 'AADHAAR', $1::jsonb, 'PENDING', NOW())
      RETURNING doc_id AS "id", driver_id AS "driverId", doc_type AS "docType", extracted_data AS "extractedData", verification_status AS "verificationStatus", uploaded_at AS "createdAt"
    `, [JSON.stringify(extractedData)]);

    const readUrl = verificationController.extractDocumentUrl(inserted.extractedData);
    assert(
      readUrl === testCloudinaryUrl && inserted.verificationStatus === 'PENDING',
      'KYC upload persists Cloudinary URL in driver_documents.extracted_data and retrieves it accurately'
    );

    // Rollback so no test rows pollute the shared database
    throw new Error('ROLLBACK_INTENTIONAL');
  }).catch(err => {
    if (err.message !== 'ROLLBACK_INTENTIONAL') throw err;
  });

  // 7. KYC read APIs return documentUrl safely
  await new Promise((resolve, reject) => {
    verificationController.getDocument({ params: { documentId: 1 } }, {
      json: (res) => {
        assert(
          res.success === true && res.data.documentUrl !== undefined && res.data.documentType !== undefined,
          'verificationController.getDocument returns documentUrl and documentType safely'
        );
        resolve();
      }
    }, reject);
  });

  // 8. Driver detail API returns mapped documents with documentUrl
  await new Promise((resolve, reject) => {
    driverController.getById({ params: { id: 1 } }, {
      json: (res) => {
        assert(
          res.success === true && Array.isArray(res.data.documents) && res.data.documents.every(d => 'documentUrl' in d),
          'driverController.getById returns driver documents with documentUrl property attached'
        );
        resolve();
      }
    }, reject);
  });

  // 9. SOS Flow Integrity: SOS REST and PostgreSQL storage remain intact
  const sosColumns = await query(`
    SELECT column_name FROM information_schema.columns WHERE table_name = 'sos_events'
  `);
  const colNames = sosColumns.rows.map(r => r.columnName);
  assert(
    colNames.includes('ride_id') && colNames.includes('customer_phone') && colNames.includes('status'),
    'sos_events table contains required columns: ride_id, customer_phone, status (PostgreSQL source of truth)'
  );

  console.log(`\n==================================================`);
  console.log(`Test Results: ${passed}/${total} PASSED`);
  console.log(`==================================================`);

  if (passed === total) {
    process.exit(0);
  } else {
    process.exit(1);
  }
}

run().catch(err => {
  console.error('Test execution failed:', err);
  process.exit(1);
});
