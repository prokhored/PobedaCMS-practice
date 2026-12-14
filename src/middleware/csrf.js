const crypto = require('crypto');
const { ApiError } = require('../utils/api-error');

// Токен живёт в сессии: клиент присылает его в заголовке X-CSRF-Token,
// сервер сравнивает с сохранённым. Для обычных форм допускается поле _csrf.
function ensureToken(req) {
  if (!req.session) return null;
  if (!req.session.csrfToken) {
    req.session.csrfToken = crypto.randomBytes(32).toString('hex');
  }
  return req.session.csrfToken;
}

function tokensMatch(expected, received) {
  const a = Buffer.from(String(expected), 'utf8');
  const b = Buffer.from(String(received), 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

// Проверка на изменение состояния (POST/PUT/PATCH/DELETE).
function csrfProtection(req, res, next) {
  if (!req.session) return next(ApiError.unauthorized('Сессия не найдена'));

  const expected = req.session.csrfToken;
  const received = req.get('x-csrf-token') || req.body?._csrf;

  if (!expected || !received || !tokensMatch(expected, received)) {
    return next(ApiError.forbidden('Недействительный CSRF-токен'));
  }
  return next();
}

// Для роутеров: GET-запросы не проверяем, остальные методы — обязательно.
function csrfForUnsafe(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  return csrfProtection(req, res, next);
}

module.exports = { ensureToken, csrfProtection, csrfForUnsafe };
