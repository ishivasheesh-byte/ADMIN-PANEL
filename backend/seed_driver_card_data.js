const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '.env') });
const pg = require('./src/config/pg');

async function main() {
  try {
    // 1. Update driver 1 (Suresh Kumar)
    await pg.query(`
      UPDATE drivers
      SET
        pan_number = 'ABCDE1234F',
        aadhaar_number = '453289101234',
        driving_licence_number = 'DL-0420110012345',
        rc_number = 'DL01AB1234',
        dob = '1988-06-15',
        is_verified = TRUE
      WHERE id = 1
    `);

    await pg.query(`
      INSERT INTO driver_bank_accounts (
        driver_id, account_holder_name, bank_name, branch_name,
        account_number_ciphertext, account_number_iv, account_number_auth_tag,
        account_last4, ifsc_code, account_type, verification_status, verified_at
      ) VALUES (
        1, 'Suresh Kumar', 'HDFC Bank', 'Connaught Place Branch, New Delhi',
        'cipher_sample', 'iv_sample', 'tag_sample',
        '4829', 'HDFC0000028', 'savings', 'verified', NOW()
      ) ON CONFLICT (driver_id) DO UPDATE SET
        account_holder_name = EXCLUDED.account_holder_name,
        bank_name = EXCLUDED.bank_name,
        branch_name = EXCLUDED.branch_name,
        account_last4 = EXCLUDED.account_last4,
        ifsc_code = EXCLUDED.ifsc_code,
        verification_status = EXCLUDED.verification_status,
        verified_at = NOW();
    `);

    // 2. Also update driver 2 (Ramesh Singh) if exists
    await pg.query(`
      UPDATE drivers
      SET
        pan_number = 'BKRPD9821K',
        aadhaar_number = '672190345612',
        driving_licence_number = 'DL-1420180098765',
        rc_number = 'DL02CD5678',
        dob = '1992-11-20',
        is_verified = TRUE
      WHERE id = 2
    `);

    await pg.query(`
      INSERT INTO driver_bank_accounts (
        driver_id, account_holder_name, bank_name, branch_name,
        account_number_ciphertext, account_number_iv, account_number_auth_tag,
        account_last4, ifsc_code, account_type, verification_status, verified_at
      ) VALUES (
        2, 'Ramesh Singh', 'State Bank of India', 'Nehru Place, New Delhi',
        'cipher_sample2', 'iv_sample2', 'tag_sample2',
        '9104', 'SBIN0001234', 'savings', 'verified', NOW()
      ) ON CONFLICT (driver_id) DO UPDATE SET
        account_holder_name = EXCLUDED.account_holder_name,
        bank_name = EXCLUDED.bank_name,
        branch_name = EXCLUDED.branch_name,
        account_last4 = EXCLUDED.account_last4,
        ifsc_code = EXCLUDED.ifsc_code,
        verification_status = EXCLUDED.verification_status,
        verified_at = NOW();
    `);

    // 3. Update driver 3 (Lakshmi Devi) if exists
    await pg.query(`
      UPDATE drivers
      SET
        pan_number = 'CLMPS3456Q',
        aadhaar_number = '984512347654',
        driving_licence_number = 'DL-0720190045123',
        rc_number = 'DL03EF9012',
        dob = '1995-04-10',
        is_verified = TRUE
      WHERE id = 3
    `);

    await pg.query(`
      INSERT INTO driver_bank_accounts (
        driver_id, account_holder_name, bank_name, branch_name,
        account_number_ciphertext, account_number_iv, account_number_auth_tag,
        account_last4, ifsc_code, account_type, verification_status, verified_at
      ) VALUES (
        3, 'Lakshmi Devi', 'ICICI Bank', 'Saket Branch, New Delhi',
        'cipher_sample3', 'iv_sample3', 'tag_sample3',
        '3319', 'ICIC0000456', 'savings', 'verified', NOW()
      ) ON CONFLICT (driver_id) DO UPDATE SET
        account_holder_name = EXCLUDED.account_holder_name,
        bank_name = EXCLUDED.bank_name,
        branch_name = EXCLUDED.branch_name,
        account_last4 = EXCLUDED.account_last4,
        ifsc_code = EXCLUDED.ifsc_code,
        verification_status = EXCLUDED.verification_status,
        verified_at = NOW();
    `);

    console.log('Sample drivers updated successfully with realistic PAN, Aadhaar, DL, RC and Bank details');
  } catch (err) {
    console.error('Error updating drivers:', err);
  } finally {
    process.exit(0);
  }
}

main();
