const jwt = require('jsonwebtoken');
const config = require('../config');
const { unauthorized } = require('../utils/errors');

module.exports = function auth(req, res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');

  if (scheme !== 'Bearer' || !token) return next(unauthorized('Token não informado'));

  try {
    req.auth = jwt.verify(token, config.jwtSecret);
    return next();
  } catch (err) {
    return next(unauthorized('Token inválido ou expirado'));
  }
};
