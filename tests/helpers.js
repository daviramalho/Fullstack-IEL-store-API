const request = require('supertest');
const app = require('../src/app');
const { sequelize } = require('../src/models');

const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

async function resetDb() {
  await sequelize.sync({ force: true });
}

async function createUserAndToken(email = 'user@mail.com') {
  const payload = {
    firstname: 'User', surname: 'Test', email, password: '123@123', confirmPassword: '123@123',
  };
  const created = await request(app).post('/v1/user').send(payload);
  const { body } = await request(app).post('/v1/user/token').send({ email, password: '123@123' });
  return { user: created.body, token: body.token, auth: { Authorization: `Bearer ${body.token}` } };
}

module.exports = { app, request, sequelize, resetDb, createUserAndToken, PNG };
