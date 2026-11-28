const { Sequelize } = require('sequelize');
const config = require('./index');

const define = { underscored: true, timestamps: true };

const sequelize = config.isTest
  ? new Sequelize({ dialect: 'sqlite', storage: ':memory:', logging: false, define })
  : new Sequelize(config.db.name, config.db.user, config.db.password, {
      host: config.db.host,
      port: config.db.port,
      dialect: 'mysql',
      logging: false,
      define,
    });

module.exports = sequelize;
