const { Client } = require('pg');

const client = new Client({
  host: 'torkk-db.cno80cam2fzy.ap-south-1.rds.amazonaws.com',
  port: 5432,
  user: 'postgres',
  password: '12345678',
  database: 'torkk_admin',
  ssl: { rejectUnauthorized: false }
});

client.connect()
  .then(() => {
    console.log('Connected to torkk_admin on RDS!');
    return client.query(`SELECT * FROM admins;`);
  })
  .then(res => {
    console.log('Admins in torkk_admin:');
    console.log(res.rows);
    return client.end();
  })
  .catch(err => {
    console.error('Error:', err);
    process.exit(1);
  });
