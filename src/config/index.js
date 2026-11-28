require('dotenv').config();
const os = require('os');
const path = require('path');

const isTest = process.env.NODE_ENV === 'test';

if (!isTest && !process.env.JWT_SECRET) {
  throw new Error('Defina JWT_SECRET no arquivo .env');
}

const port = Number(process.env.PORT) || 3000;

module.exports = {
  isTest,
  port,
  baseUrl: process.env.BASE_URL || `http://localhost:${port}`,
  jwtSecret: process.env.JWT_SECRET || 'test-secret',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '1h',
  uploadDir: isTest
    ? path.join(os.tmpdir(), 'store-api-test-uploads')
    : path.resolve(process.env.UPLOAD_DIR || 'uploads'),
  db: {
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 3306,
    name: process.env.DB_NAME || 'store_api',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
  },
};
