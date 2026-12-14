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

function readRegistration(body = {}) {
  const login = String(body.login ?? '').trim();
  const password = String(body.password ?? '');
  const fields = {};
  if (!login || login.length < 3 || login.length > 64) fields.login = 'Логин от 3 до 64 символов';
  if (!password || password.length < 6 || password.length > 200) fields.password = 'Пароль от 6 до 200 символов';
  if (Object.keys(fields).length) throw ApiError.validation(fields);
  return { login, password };
}

async function login(req, res) {
  loginLimiter(req, res, async () => {
    const { login, password } = readCredentials(req.body);
    const user = await usersRepo.findByLogin(login);
    if (!user || !user.is_active) {
      throw ApiError.unauthorized('Неверный логин или пароль');
    }
    const ok = await bcrypt.compare(password, user.password_hash);
    if (!ok) throw ApiError.unauthorized('Неверный логин или пароль');
    req.session.user = publicUser(user);
    await usersRepo.touchLastLogin(user.id);
    res.json({ user: publicUser(user), redirect: user.role === 'admin' ? '/admin/index.html' : '/personal.html' });
  });
}

async function register(req, res) {
  registerLimiter(req, res, async () => {
    const { login, password } = readRegistration(req.body);
    if (await usersRepo.findByLogin(login)) {
      throw ApiError.validation({ login: 'Пользователь с таким логином уже есть' });
    }
    const passwordHash = await bcrypt.hash(password, 10);
    const id = await usersRepo.create({ login, passwordHash, role: 'editor' });
    req.session.user = { id, login, role: 'editor' };
    res.status(201).json({ user: { id, login, role: 'editor' }, redirect: '/personal.html' });
  });
}

async function logout(req, res) {
  req.session.destroy(() => {
    res.clearCookie(COOKIE_NAME);
    res.json({ ok: true });
  });
}

async function me(req, res) {
  const user = req.session?.user;
  if (!user) return res.status(401).json({ error: 'Не авторизован' });
  res.json({ user });
}

function csrf(req, res) {
  ensureToken(req);
  res.json({ csrfToken: req.session.csrfToken });
}

module.exports = { login, register, logout, me, csrf, loginLimiter, registerLimiter };
