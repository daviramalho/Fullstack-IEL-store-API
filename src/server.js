const app = require('./app');
const config = require('./config');
const ensureDatabase = require('./config/ensureDatabase');
const { sequelize } = require('./models');

async function start() {
  await ensureDatabase();
  await sequelize.authenticate();
  await sequelize.sync();

  app.listen(config.port, () => {
    console.log(`API rodando em ${config.baseUrl}`);
  });
}

start().catch((err) => {
  console.error('Falha ao iniciar a aplicação:', err);
  process.exit(1);
});
