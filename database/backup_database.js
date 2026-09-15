const path = require('path');
require('../backend/node_modules/dotenv').config({ path: path.resolve(__dirname, '../backend/.env') });
const fs = require('fs');
const { execSync } = require('child_process');

async function backupDatabase() {
  const backupDir = path.join(__dirname, 'backups');
  if (!fs.existsSync(backupDir)) {
    fs.mkdirSync(backupDir, { recursive: true });
  }

  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupFile = path.join(backupDir, `torkk_db_backup_pre_parcel_${timestamp}.sql`);

  console.log(`Creating database backup at: ${backupFile}`);

  const pgDumpPath = 'C:\\Program Files\\PostgreSQL\\18\\bin\\pg_dump.exe';
  const dbUrl = process.env.DATABASE_URL;

  if (!dbUrl) {
    throw new Error('DATABASE_URL not set in environment.');
  }

  try {
    // Run pg_dump schema and data
    execSync(`"${pgDumpPath}" "${dbUrl}" --clean --if-exists -f "${backupFile}"`, {
      stdio: 'pipe',
      encoding: 'utf8',
    });
    const size = fs.statSync(backupFile).size;
    console.log(`Backup completed successfully! File size: ${(size / 1024).toFixed(2)} KB`);
    return backupFile;
  } catch (err) {
    console.error('pg_dump backup error:', err.message);
    throw err;
  }
}

backupDatabase().catch((err) => {
  console.error('Fatal backup failure:', err);
  process.exit(1);
});
