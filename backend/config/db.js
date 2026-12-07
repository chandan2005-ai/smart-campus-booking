require('dotenv').config();
const mysql = require('mysql2/promise');

const useTls = String(process.env.DB_SSL || '').toLowerCase() === 'true';

const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'smart_campus',
  waitForConnections: true,
  connectionLimit: Number(process.env.DB_CONNECTION_LIMIT) || 5,
  maxIdle: Number(process.env.DB_MAX_IDLE) || 5,
  idleTimeout: 60000,
  queueLimit: 0,
  connectTimeout: 15000,
  dateStrings: true,
  ...(useTls ? { ssl: { minVersion: 'TLSv1.2' } } : {}),
});

module.exports = pool;
