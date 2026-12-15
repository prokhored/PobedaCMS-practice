const bcrypt = require('bcrypt');

const usersRepo = require('../repositories/users.repository');
const { ApiError } = require('../utils/api-error');
const { ensureToken } = require('../middleware/csrf');
const { createLimiter, clientIp } = require('../utils/rate-limit');
const { COOKIE_NAME } = require('../config/session');

// 5 неудачных попыток за 15 минут на пару «IP + логин».
const loginLimiter = createLimiter({ windowMs: 15 * 60 * 1000, max: 5 });
// Регистрация: 3 на 10 минут с одного IP.
const registerLimiter = createLimiter({ windowMs: 10 * 60 * 1000, max: 3 });


function publicUser(user) {
  return {
    id: user.id,
    login: user.login,
    role: user.role,
    email: user.email || null,
    first_name: user.first_name || null,
    last_name: user.last_name || null,
    phone: user.phone || null,
  };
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

function readRegistration(body = {}) {
  const login = String(body.login ?? '').trim();
  const password = String(body.password ?? '');
  const email = String(body.email ?? '').trim();
  const firstName = String(body.first_name ?? '').trim();
  const lastName = String(body.last_name ?? '').trim();
  const phone = String(body.phone ?? '').trim();
  const fields = {};
  if (!login || login.length < 3 || login.length > 64) fields.login = 'Логин от 3 до 64 символов';
  if (!password || password.length < 6 || password.length > 200) fields.password = 'Пароль от 6 до 200 символов';
  if (!email || email.length > 120) fields.email = 'Укажите корректный email';
  if (!firstName || firstName.length > 120) fields.first_name = 'Укажите имя';
  if (!lastName || lastName.length > 120) fields.last_name = 'Укажите фамилию';
  if (!phone || phone.length > 32) fields.phone = 'Укажите телефон';
  if (Object.keys(fields).length) throw ApiError.validation(fields);
  return { login, password, email, firstName, lastName, phone };
}

function checkLimit(req, res, key, limiter) {
  const remaining = limiter.remaining(key);
  if (remaining <= 0) {
    const retryAfter = limiter.retryAfter(key) || 1;
    res.set('Retry-After', String(retryAfter));
    throw ApiError.tooManyRequests(
      `Слишком много попыток. Повторите через ${retryAfter} секунд.`,
    );
  }
}

async function login(req, res) {
  const key = loginKey(req, String(req.body.login ?? ''));
  checkLimit(req, res, key, loginLimiter);

  loginLimiter.hit(key);

  const { login, password } = readCredentials(req.body);
  const user = await usersRepo.findByLogin(login);
  if (!user || !user.is_active) {
    throw ApiError.unauthorized('Неверный логин или пароль');
  }
  const ok = await bcrypt.compare(password, user.password_hash);
  if (!ok) throw ApiError.unauthorized('Неверный логин или пароль');

  loginLimiter.reset(key);
  req.session.user = publicUser(user);
  await usersRepo.touchLastLogin(user.id);
  ensureToken(req);
  res.json({
    data: {
      user: publicUser(user),
      redirect: user.role === 'admin' ? '/admin/index.html' : '/profile.html',
      csrf_token: req.session.csrfToken,
    },
  });
}

async function register(req, res) {
  const key = clientIp(req);
  checkLimit(req, res, key, registerLimiter);

  registerLimiter.hit(key);

  const { login, password, email, firstName, lastName, phone } = readRegistration(req.body);
  if (await usersRepo.findByLogin(login)) {
    throw ApiError.validation({ login: 'Пользователь с таким логином уже есть' });
  }
  const passwordHash = await bcrypt.hash(password, 10);
  const id = await usersRepo.create({
    login,
    passwordHash,
    email,
    firstName,
    lastName,
    phone,
    role: 'editor',
  });
  const user = {
    id,
    login,
    email,
    first_name: firstName,
    last_name: lastName,
    phone,
    role: 'editor',
  };
  req.session.user = user;
  ensureToken(req);
  res.status(201).json({
    data: {
      user,
      redirect: '/profile.html',
      csrf_token: req.session.csrfToken,
    },
  });
}

async function logout(req, res) {
  req.session.destroy(() => {
    res.clearCookie(COOKIE_NAME);
    res.json({ data: { ok: true } });
  });
}

async function me(req, res) {
  const sessionUser = req.session?.user;
  if (!sessionUser) return res.status(401).json({ error: 'Не авторизован' });
  const fresh = await usersRepo.findById(sessionUser.id);
  if (!fresh || !fresh.is_active) {
    return res.status(401).json({ error: 'Не авторизован' });
  }
  req.session.user = publicUser(fresh);
  res.json({ data: { user: req.session.user, csrf_token: req.session.csrfToken } });
}

function csrf(req, res) {
  ensureToken(req);
  res.json({ data: { csrf_token: req.session.csrfToken } });
}

module.exports = { login, register, logout, me, csrf, loginLimiter, registerLimiter };
