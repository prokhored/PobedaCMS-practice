const bcrypt = require('bcrypt');

const usersRepo = require('../repositories/users.repository');
const { ApiError } = require('../utils/api-error');
const { ensureToken } = require('../middleware/csrf');
const { createLimiter, clientIp } = require('../utils/rate-limit');
const { COOKIE_NAME } = require('../config/session');

// 5 неудачных попыток за 15 минут на пару «IP + логин».
const loginLimiter = createLimiter({ windowMs: 15 * 60 * 1000, max: 5 });


function publicUser(user) {
  return { id: user.id, login: user.login, role: user.role };
}

function loginKey(req, login) {
  return `login:${clientIp(req)}:${login.toLowerCase()}`;
}

function readCredentials(body = {}) {
  const login = String(body.login ?? '').trim();
  const password = String(body.password ?? '');
  const fields = {};
  if (!login || login.length > 64) fields.login = 'Укажите логин (до 64 символов)';
  if (!password || password.length > 200) fields.password = 'Укажите пароль';
  if (Object.keys(fields).length) throw ApiError.validation(fields);
  return { login, password };
}

function regenerateSession(req) {
  return new Promise((resolve, reject) => {
    req.session.regenerate((err) => (err ? reject(err) : resolve()));
  });
}

function destroySession(req) {
  return new Promise((resolve, reject) => {
    req.session.destroy((err) => (err ? reject(err) : resolve()));
  });
}

// Токен для формы входа: сессия создаётся ещё до авторизации.
async function csrf(req, res) {
  res.json({ data: { csrf_token: ensureToken(req) } });
}

async function login(req, res) {
  const { login: loginName, password } = readCredentials(req.body);
  const key = loginKey(req, loginName);

  if (loginLimiter.remaining(key) <= 0) {
    const retryAfter = Math.max(1, loginLimiter.retryAfter(key));
    res.set('Retry-After', String(retryAfter));
    throw new ApiError(429, 'too_many_requests', `Слишком много попыток входа. Повторите через ${Math.ceil(retryAfter / 60)} мин.`);
  }

  const user = await usersRepo.findByLogin(loginName);
  // Сравнение выполняется и для несуществующего пользователя, чтобы по времени
  // ответа нельзя было определить, есть такой логин в базе или нет.
  const hash = user?.password_hash || '$2b$12$v8bL1.745p/o7duQ.xSHruNQzAb6HZbQ6FEf/Px1RyrEQVwOKtjAa';
  const passwordOk = await bcrypt.compare(password, hash);
  const active = Boolean(user?.is_active);

  if (!user || !passwordOk || !active) {
    loginLimiter.hit(key);
    throw ApiError.unauthorized('Неверный логин или пароль');
  }

  loginLimiter.reset(key);

  // Новая сессия после входа — защита от фиксации сессии.
  await regenerateSession(req);
  req.session.user = publicUser(user);
  ensureToken(req);
  await usersRepo.touchLastLogin(user.id);

  res.json({ data: { user: publicUser(user), csrf_token: req.session.csrfToken } });
}

async function logout(req, res) {
  if (req.session) await destroySession(req);
  res.clearCookie(COOKIE_NAME, { path: '/' });
  res.json({ data: { ok: true } });
}

async function me(req, res) {
  if (!req.user) throw ApiError.unauthorized('Требуется авторизация');
  res.json({ data: { user: req.user, csrf_token: ensureToken(req) } });
}

module.exports = { csrf, login, logout, me };
