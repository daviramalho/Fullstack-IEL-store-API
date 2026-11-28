const crypto = require('crypto');
const fs = require('fs/promises');
const path = require('path');
const { Op } = require('sequelize');
const config = require('../config');
const {
  sequelize, Category, Product, ProductImage, ProductOption, ProductCategory,
} = require('../models');
const { badRequest, notFound } = require('../utils/errors');
const {
  parseId, parsePagination, parseFields, parseIdList, pick,
} = require('../utils/query');

const MIME_EXT = {
  'image/png': 'png', 'image/jpg': 'jpg', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp',
};
const SHAPES = ['square', 'circle'];
const OPTION_TYPES = ['text', 'color'];
const FIELDS = [
  'id', 'enabled', 'name', 'slug', 'use_in_menu', 'stock', 'description',
  'price', 'price_with_discount', 'category_ids', 'images', 'options',
];
const INCLUDE = [
  { model: ProductImage, as: 'images', separate: true, order: [['id', 'ASC']] },
  { model: ProductOption, as: 'options', separate: true, order: [['id', 'ASC']] },
  { model: ProductCategory, as: 'categories', separate: true },
];

const isText = (v) => typeof v === 'string' && v.trim().length > 0;
const isObject = (v) => v && typeof v === 'object' && !Array.isArray(v);

/* ----------------------------- serialização ----------------------------- */

const imageUrl = (img) => `${config.baseUrl}/media/${img.path}`;

function serializeOption(o) {
  return {
    id: o.id,
    title: o.title,
    shape: o.shape,
    radius: o.radius,
    type: o.type,
    values: o.values.split(','),
  };
}

function serialize(p) {
  return {
    id: p.id,
    enabled: Boolean(p.enabled),
    name: p.name,
    slug: p.slug,
    use_in_menu: Boolean(p.use_in_menu),
    stock: p.stock,
    description: p.description,
    price: p.price,
    price_with_discount: p.price_with_discount,
    category_ids: p.categories.map((c) => c.category_id).sort((a, b) => a - b),
    images: p.images.map((i) => ({ id: i.id, content: imageUrl(i) })),
    options: p.options.map(serializeOption),
  };
}

/* ------------------------------- validação ------------------------------ */

function decodeImage(item, { requireType }) {
  let { type, content } = item;
  if (typeof content !== 'string' || !content) throw badRequest('imagem inválida');

  const dataUri = content.match(/^data:(image\/[\w+.-]+);base64,([\s\S]*)$/);
  if (dataUri) {
    type = type || dataUri[1];
    content = dataUri[2];
  }
  const ext = type ? MIME_EXT[type] : null;
  if ((type || requireType) && !ext) throw badRequest('tipo de imagem inválido');
  if (!/^[A-Za-z0-9+/=\s]+$/.test(content)) throw badRequest('base64 inválido');

  const buffer = Buffer.from(content, 'base64');
  if (!buffer.length) throw badRequest('imagem vazia');
  return { ext, buffer };
}

function parseImages(list, { create }) {
  if (!Array.isArray(list)) throw badRequest('images inválido');

  return list.map((item) => {
    if (!isObject(item)) throw badRequest('images inválido');
    const hasId = item.id !== undefined;

    if (create && (hasId || item.deleted !== undefined)) throw badRequest('images inválido');
    if (!hasId) return { op: 'create', decoded: decodeImage(item, { requireType: true }) };

    const id = parseId(item.id);
    if (!id) throw badRequest('id de imagem inválido');
    if (item.deleted === true) return { op: 'delete', id };
    if (typeof item.content === 'string' && /^https?:\/\//.test(item.content)) return { op: 'keep', id };
    return { op: 'replace', id, decoded: decodeImage(item, { requireType: false }) };
  });
}

function parseOptionFields(o, { partial }) {
  const out = {};

  if (!partial || o.title !== undefined) {
    if (!isText(o.title)) throw badRequest('title da opção inválido');
    out.title = o.title.trim();
  }
  if (o.shape !== undefined) {
    if (!SHAPES.includes(o.shape)) throw badRequest('shape inválido');
    out.shape = o.shape;
  }
  if (o.type !== undefined) {
    if (!OPTION_TYPES.includes(o.type)) throw badRequest('type inválido');
    out.type = o.type;
  }
  if (o.radius !== undefined) {
    const raw = String(o.radius);
    if (!/^\d+(px)?$/.test(raw)) throw badRequest('radius inválido');
    out.radius = parseInt(raw, 10);
  }
  const values = o.values !== undefined ? o.values : o.value;
  if (!partial || values !== undefined) {
    const valid = Array.isArray(values) && values.length
      && values.every((v) => (typeof v === 'string' || typeof v === 'number') && String(v).trim() && !String(v).includes(','));
    if (!valid) throw badRequest('values da opção inválido');
    out.values = values.map((v) => String(v).trim()).join(',');
  }
  return out;
}

function parseOptions(list, { create }) {
  if (!Array.isArray(list)) throw badRequest('options inválido');

  return list.map((item) => {
    if (!isObject(item)) throw badRequest('options inválido');
    if (item.id === undefined) return { op: 'create', data: parseOptionFields(item, { partial: false }) };
    if (create) throw badRequest('options inválido');

    const id = parseId(item.id);
    if (!id) throw badRequest('id de opção inválido');
    if (item.deleted === true) return { op: 'delete', id };
    return { op: 'update', id, data: parseOptionFields(item, { partial: true }) };
  });
}

function parsePayload(body, { create }) {
  if (!isObject(body)) throw badRequest();
  const attrs = {};

  for (const field of ['name', 'slug']) {
    if (create || body[field] !== undefined) {
      if (!isText(body[field])) throw badRequest(`${field} inválido`);
      attrs[field] = body[field].trim();
    }
  }
  for (const field of ['price', 'price_with_discount']) {
    if (create || body[field] !== undefined) {
      if (typeof body[field] !== 'number' || !Number.isFinite(body[field]) || body[field] < 0) {
        throw badRequest(`${field} inválido`);
      }
      attrs[field] = body[field];
    }
  }
  for (const field of ['enabled', 'use_in_menu']) {
    if (body[field] !== undefined) {
      if (typeof body[field] !== 'boolean') throw badRequest(`${field} inválido`);
      attrs[field] = body[field];
    }
  }
  if (body.stock !== undefined) {
    if (!Number.isInteger(body.stock) || body.stock < 0) throw badRequest('stock inválido');
    attrs.stock = body.stock;
  }
  if (body.description !== undefined) {
    if (typeof body.description !== 'string') throw badRequest('description inválido');
    attrs.description = body.description;
  }

  let categoryIds;
  if (body.category_ids !== undefined) {
    if (!Array.isArray(body.category_ids) || !body.category_ids.every((id) => Number.isInteger(id) && id > 0)) {
      throw badRequest('category_ids inválido');
    }
    categoryIds = [...new Set(body.category_ids)];
  }

  return {
    attrs,
    categoryIds,
    images: body.images !== undefined ? parseImages(body.images, { create }) : [],
    options: body.options !== undefined ? parseOptions(body.options, { create }) : [],
  };
}

/* ---------------------------- arquivos de imagem ------------------------- */

async function saveImage(productId, { ext, buffer }) {
  const dir = `product-${productId}`;
  await fs.mkdir(path.join(config.uploadDir, dir), { recursive: true });
  const relative = `${dir}/${crypto.randomUUID()}.${ext}`;
  await fs.writeFile(path.join(config.uploadDir, relative), buffer);
  return relative;
}

const removeFile = (relative) => fs.rm(path.join(config.uploadDir, relative), { force: true });

/* ----------------------------- escrita no banco ------------------------- */

async function applyCategories(productId, ids, t) {
  if (ids === undefined) return;
  if (ids.length) {
    const found = await Category.count({ where: { id: ids }, transaction: t });
    if (found !== ids.length) throw badRequest('category_ids contém categoria inexistente');
  }
  await ProductCategory.destroy({ where: { product_id: productId }, transaction: t });
  await ProductCategory.bulkCreate(ids.map((category_id) => ({ product_id: productId, category_id })), { transaction: t });
}

async function applyImages(productId, ops, t, trash) {
  for (const op of ops) {
    if (op.op === 'create') {
      const relative = await saveImage(productId, op.decoded);
      await ProductImage.create({ product_id: productId, enabled: true, path: relative }, { transaction: t });
      continue;
    }
    const image = await ProductImage.findOne({ where: { id: op.id, product_id: productId }, transaction: t });
    if (!image) throw badRequest(`imagem ${op.id} não pertence ao produto`);

    if (op.op === 'delete') {
      await image.destroy({ transaction: t });
      trash.push(image.path);
    } else if (op.op === 'replace') {
      const ext = op.decoded.ext || path.extname(image.path).slice(1);
      const relative = await saveImage(productId, { ext, buffer: op.decoded.buffer });
      trash.push(image.path);
      await image.update({ path: relative }, { transaction: t });
    }
  }
}

async function applyOptions(productId, ops, t) {
  for (const op of ops) {
    if (op.op === 'create') {
      await ProductOption.create({ ...op.data, product_id: productId }, { transaction: t });
      continue;
    }
    const option = await ProductOption.findOne({ where: { id: op.id, product_id: productId }, transaction: t });
    if (!option) throw badRequest(`opção ${op.id} não pertence ao produto`);
    if (op.op === 'delete') await option.destroy({ transaction: t });
    else await option.update(op.data, { transaction: t });
  }
}

const load = (id) => Product.findByPk(id, { include: INCLUDE });

async function findOrFail(rawId) {
  const id = parseId(rawId);
  const product = id ? await load(id) : null;
  if (!product) throw notFound('Produto não encontrado');
  return product;
}

/* -------------------------------- casos de uso -------------------------- */

async function getById(rawId) {
  return serialize(await findOrFail(rawId));
}

async function create(body) {
  const plan = parsePayload(body, { create: true });
  const trash = [];

  const id = await sequelize.transaction(async (t) => {
    const product = await Product.create(plan.attrs, { transaction: t });
    await applyCategories(product.id, plan.categoryIds, t);
    await applyImages(product.id, plan.images, t, trash);
    await applyOptions(product.id, plan.options, t);
    return product.id;
  });

  return serialize(await load(id));
}

async function update(rawId, body) {
  const product = await findOrFail(rawId);
  const plan = parsePayload(body, { create: false });
  const trash = [];

  await sequelize.transaction(async (t) => {
    if (Object.keys(plan.attrs).length) await Product.update(plan.attrs, { where: { id: product.id }, transaction: t });
    await applyCategories(product.id, plan.categoryIds, t);
    await applyImages(product.id, plan.images, t, trash);
    await applyOptions(product.id, plan.options, t);
  });

  await Promise.all(trash.map(removeFile));
}

async function remove(rawId) {
  const product = await findOrFail(rawId);
  await product.destroy();
  await fs.rm(path.join(config.uploadDir, `product-${product.id}`), { recursive: true, force: true });
}

async function search(query) {
  const { limit, page, offset, all } = parsePagination(query);
  const fields = parseFields(query, FIELDS);
  const where = {};
  const idSets = [];

  if (query.match !== undefined) {
    const term = String(query.match).trim();
    if (!term) throw badRequest('match inválido');
    where[Op.or] = [
      { name: { [Op.like]: `%${term}%` } },
      { description: { [Op.like]: `%${term}%` } },
    ];
  }

  if (query['price-range'] !== undefined) {
    const m = /^(\d+(?:\.\d+)?)-(\d+(?:\.\d+)?)$/.exec(String(query['price-range']));
    if (!m || Number(m[1]) > Number(m[2])) throw badRequest('price-range inválido');
    where.price = { [Op.between]: [Number(m[1]), Number(m[2])] };
  }

  if (query.category_ids !== undefined) {
    const rows = await ProductCategory.findAll({
      where: { category_id: parseIdList(query.category_ids) },
      attributes: ['product_id'],
    });
    idSets.push(rows.map((r) => r.product_id));
  }

  if (query.option !== undefined) {
    if (!isObject(query.option)) throw badRequest('option inválido');
    for (const [key, raw] of Object.entries(query.option)) {
      const optionId = parseId(key);
      const wanted = String(raw).split(',').map((v) => v.trim()).filter(Boolean);
      if (!optionId || !wanted.length) throw badRequest('option inválido');

      const option = await ProductOption.findByPk(optionId);
      const match = option && option.values.split(',').some((v) => wanted.includes(v));
      idSets.push(match ? [option.product_id] : []);
    }
  }

  if (idSets.length) {
    where.id = { [Op.in]: idSets.reduce((acc, set) => acc.filter((id) => set.includes(id))) };
  }

  const total = await Product.count({ where });
  const rows = await Product.findAll({
    where,
    include: INCLUDE,
    order: [['id', 'ASC']],
    ...(all ? {} : { limit, offset }),
  });

  return { data: rows.map((p) => pick(serialize(p), fields)), total, limit, page };
}

module.exports = { search, getById, create, update, remove };
