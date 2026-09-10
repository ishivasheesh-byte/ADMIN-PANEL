const { Client } = require('pg');
const bcrypt = require('bcryptjs');

const client = new Client({
  host: 'torkk-db.cno80cam2fzy.ap-south-1.rds.amazonaws.com',
  port: 5432,
  user: 'postgres',
  password: '12345678',
  database: 'postgres',
  ssl: { rejectUnauthorized: false }
});

const email = 'torkk@admin.in';
const newPassword = 'Torkkwomen@2026#';

async function run() {
  try {
    await client.connect();
    console.log('Connected to RDS successfully!');

    // Hash the password
    const saltRounds = 12;
    const hash = await bcrypt.hash(newPassword, saltRounds);
    console.log(`Generated hash: ${hash}`);

    // Verify it matches
    const isMatch = await bcrypt.compare(newPassword, hash);
    console.log(`Verification match: ${isMatch}`);

    // Update password in the database
    const res = await client.query(
      'UPDATE admins SET password_hash = $1 WHERE email = $2 RETURNING id, email, name, is_active',
      [hash, email]
    );

    if (res.rowCount > 0) {
      console.log('Successfully updated password in database:');
      console.log(res.rows[0]);
    } else {
      console.log(`Admin with email ${email} not found in database.`);
    }

  } catch (err) {
    console.error('Error:', err);
  } finally {
    await client.end();
  }
}

run();
