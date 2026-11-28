const { badRequest } = require('./errors');

const INT = /^-?\d+$/;

function parseId(value) {
  const str = String(value);
  return /^\d+$/.test(str) && Number(str) > 0 ? Number(str) : null;
}

function parsePagination(query) {
  let limit = 12;
  let page = 1;

  if (query.limit !== undefined) {
    if (!INT.test(String(query.limit))) throw badRequest('limit inválido');
    limit = Number(query.limit);
    if (limit === 0 || limit < -1) throw badRequest('limit inválido');
  }
  if (query.page !== undefined) {
    if (!INT.test(String(query.page))) throw badRequest('page inválido');
    page = Number(query.page);
    if (page < 1) throw badRequest('page inválido');
  }

  const all = limit === -1;
  return { limit, page: all ? 1 : page, offset: all ? undefined : (page - 1) * limit, all };
}

function parseFields(query, allowed) {
  if (query.fields === undefined) return null;
  const list = String(query.fields).split(',').map((f) => f.trim()).filter(Boolean);
  if (!list.length || list.some((f) => !allowed.includes(f))) {
    throw badRequest('fields inválido');
  }
  return list;
}

function pick(obj, fields) {
  if (!fields) return obj;
  return fields.reduce((acc, f) => ({ ...acc, [f]: obj[f] }), {});
}

function parseIdList(value) {
  const ids = String(value).split(',').map((v) => parseId(v.trim()));
  if (!ids.length || ids.some((id) => id === null)) throw badRequest('lista de ids inválida');
  return ids;
}

module.exports = { parseId, parsePagination, parseFields, parseIdList, pick };
