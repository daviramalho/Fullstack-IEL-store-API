class AppError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const badRequest = (message = 'Dados da requisição incorretos') => new AppError(400, message);
const notFound = (message = 'Recurso não encontrado') => new AppError(404, message);
const unauthorized = (message = 'Não autorizado') => new AppError(401, message);

const asyncHandler = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

module.exports = { AppError, badRequest, notFound, unauthorized, asyncHandler };
