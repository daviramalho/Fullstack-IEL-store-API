const mysql = require('mysql2/promise');
const config = require('./index');

// Cria o banco caso ele ainda não exista (o sync do Sequelize não faz isso).
module.exports = async function ensureDatabase() {
  const conn = await mysql.createConnection({
    host: config.db.host,
    port: config.db.port,
    user: config.db.user,
    password: config.db.password,
  });
  await conn.query(`CREATE DATABASE IF NOT EXISTS \`${config.db.name}\``);
  await conn.end();
};
