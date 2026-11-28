const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const config = require('../config');
const { User } = require('../models');
const { badRequest, notFound } = require('../utils/errors');
const { parseId } = require('../utils/query');

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const isText = (v) => typeof v === 'string' && v.trim().length > 0;

const serialize = (u) => ({ id: u.id, firstname: u.firstname, surname: u.surname, email: u.email });

function validateProfile(body, { partial }) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw badRequest();
  const data = {};

  for (const field of ['firstname', 'surname']) {
    if (!partial || body[field] !== undefined) {
      if (!isText(body[field])) throw badRequest(`${field} inválido`);
      data[field] = body[field].trim();
    }
  }
  if (!partial || body.email !== undefined) {
    if (!isText(body.email) || !EMAIL.test(body.email.trim())) throw badRequest('email inválido');
    data.email = body.email.trim().toLowerCase();
  }
  if (partial && !Object.keys(data).length) throw badRequest();
  return data;
}

async function assertEmailFree(email, ignoreId) {
  const existing = await User.findOne({ where: { email } });
  if (existing && existing.id !== ignoreId) throw badRequest('email já cadastrado');
}

async function findOrFail(rawId) {
  const id = parseId(rawId);
  const user = id ? await User.findByPk(id) : null;
  if (!user) throw notFound('Usuário não encontrado');
  return user;
}

async function getById(rawId) {
  return serialize(await findOrFail(rawId));
}

async function create(body) {
  const data = validateProfile(body, { partial: false });
  const { password, confirmPassword } = body;
  if (!isText(password) || password !== confirmPassword) throw badRequest('senha inválida');

  await assertEmailFree(data.email);
  const hash = await bcrypt.hash(password, 10);
  const user = await User.create({ ...data, password: hash });
  return serialize(user);
}

async function update(rawId, body) {
  const user = await findOrFail(rawId);
  const data = validateProfile(body, { partial: true });
  if (data.email) await assertEmailFree(data.email, user.id);
  await user.update(data);
}

async function remove(rawId) {
  const user = await findOrFail(rawId);
  await user.destroy();
}

async function generateToken(body) {
  if (!body || !isText(body.email) || !isText(body.password)) throw badRequest();
  const user = await User.findOne({ where: { email: body.email.trim().toLowerCase() } });
  const valid = user && (await bcrypt.compare(body.password, user.password));
  if (!valid) throw badRequest('email ou senha incorretos');

  const token = jwt.sign({ id: user.id, email: user.email }, config.jwtSecret, {
    expiresIn: config.jwtExpiresIn,
  });
  return { token };
}

module.exports = { getById, create, update, remove, generateToken };
