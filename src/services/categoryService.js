const { Category } = require('../models');
const { badRequest, notFound } = require('../utils/errors');
const { parseId, parsePagination, parseFields, pick } = require('../utils/query');

const FIELDS = ['id', 'name', 'slug', 'use_in_menu'];
const isText = (v) => typeof v === 'string' && v.trim().length > 0;

const serialize = (c) => ({
  id: c.id,
  name: c.name,
  slug: c.slug,
  use_in_menu: Boolean(c.use_in_menu),
});

function validate(body, { partial }) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw badRequest();
  const data = {};

  for (const field of ['name', 'slug']) {
    if (!partial || body[field] !== undefined) {
      if (!isText(body[field])) throw badRequest(`${field} inválido`);
      data[field] = body[field].trim();
    }
  }
  if (body.use_in_menu !== undefined) {
    if (typeof body.use_in_menu !== 'boolean') throw badRequest('use_in_menu inválido');
    data.use_in_menu = body.use_in_menu;
  }
  if (partial && !Object.keys(data).length) throw badRequest();
  return data;
}

async function findOrFail(rawId) {
  const id = parseId(rawId);
  const category = id ? await Category.findByPk(id) : null;
  if (!category) throw notFound('Categoria não encontrada');
  return category;
}

async function search(query) {
  const { limit, page, offset, all } = parsePagination(query);
  const fields = parseFields(query, FIELDS);
  const where = {};

  if (query.use_in_menu !== undefined) {
    if (!['true', 'false'].includes(String(query.use_in_menu))) throw badRequest('use_in_menu inválido');
    where.use_in_menu = String(query.use_in_menu) === 'true';
  }

  const total = await Category.count({ where });
  const rows = await Category.findAll({
    where,
    order: [['id', 'ASC']],
    ...(all ? {} : { limit, offset }),
  });

  return { data: rows.map((c) => pick(serialize(c), fields)), total, limit, page };
}

async function getById(rawId) {
  return serialize(await findOrFail(rawId));
}

async function create(body) {
  const data = validate(body, { partial: false });
  return serialize(await Category.create(data));
}

async function update(rawId, body) {
  const category = await findOrFail(rawId);
  await category.update(validate(body, { partial: true }));
}

async function remove(rawId) {
  const category = await findOrFail(rawId);
  await category.destroy();
}

module.exports = { search, getById, create, update, remove };
