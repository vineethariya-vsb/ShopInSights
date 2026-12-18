// Creates the database/tables from schema.sql and seeds the first admin user.
// Usage: npm run db:init
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');

(async () => {
  const dbName = process.env.DB_NAME || 'shopinsights';
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    allowPublicKeyRetrieval: true,
    multipleStatements: true,
  });

  let sql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  // honour DB_NAME from .env
  sql = sql.replace(/shopinsights/g, dbName);
  await conn.query(sql);
  console.log(`✔ Schema ready in database "${dbName}"`);

  await conn.query(`USE \`${dbName}\``);
  const email = (process.env.ADMIN_EMAIL || 'admin@shopinsights.com').toLowerCase();
  const [rows] = await conn.query('SELECT id FROM users WHERE email = ?', [email]);
  if (rows.length) {
    console.log(`• Admin ${email} already exists, skipping`);
  } else {
    const hash = await bcrypt.hash(process.env.ADMIN_PASSWORD || 'ChangeMe@123', 10);
    await conn.query(
      "INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, 'admin')",
      [process.env.ADMIN_NAME || 'Admin', email, hash]
    );
    console.log(`✔ Admin created: ${email}`);
  }
  await conn.end();
})().catch((e) => {
  console.error('✖ DB init failed:', e.message);
  process.exit(1);
});
