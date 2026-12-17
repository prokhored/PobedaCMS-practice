const { ApiError } = require('../utils/api-error');

// Пользователь хранится в сессии минимальным набором полей: id, login, role.
// Пароль и хеш в сессию не попадают.
function userFromSession(req) {
  const user = req.session?.user;
  if (!user || !user.id) return null;
  return { id: user.id, login: user.login, role: user.role };
}

function attachUser(req, res, next) {
  req.user = userFromSession(req);
  next();
}

function requireAuth(req, res, next) {
  if (!req.user) return next(ApiError.unauthorized('Требуется авторизация'));
  return next();
}

// Страницы админки: браузеру нужен редирект, а не JSON с ошибкой.
function requireAdminPage(req, res, next) {
  if (userFromSession(req)) return next();
  return res.redirect('/admin/login.html');
}

module.exports = { attachUser, requireAuth, requireAdminPage, userFromSession };
