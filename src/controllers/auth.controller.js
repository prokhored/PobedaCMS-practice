const bcrypt = require('bcrypt');

const usersRepo = require('../repositories/users.repository');
const { ApiError } = require('../utils/api-error');
const { ensureToken } = require('../middleware/csrf');
const { COOKIE_NAME } = require('../config/session');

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
  
  // Логин: 3-64 символа, только буквы, цифры, подчеркивание, дефис
  if (!login || login.length < 3 || login.length > 64) {
    fields.login = 'Логин от 3 до 64 символов';
  } else if (!/^[a-zA-Z0-9_-]+$/.test(login)) {
    fields.login = 'Логин может содержать только буквы, цифры, подчеркивание и дефис';
  }
  
  // Пароль: 6-200 символов
  if (!password || password.length < 6 || password.length > 200) {
    fields.password = 'Пароль от 6 до 200 символов';
  }
  
  // Email: проверка формата (опционально)
  if (email && email.length > 120) {
    fields.email = 'Email не должен быть больше 120 символов';
  } else if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    fields.email = 'Укажите корректный email';
  }
  
  // Имя: 1-120 символов (опционально)
  if (firstName && firstName.length > 120) {
    fields.first_name = 'Имя не должно быть больше 120 символов';
  }
  
  // Фамилия: 1-120 символов (опционально)
  if (lastName && lastName.length > 120) {
    fields.last_name = 'Фамилия не должна быть больше 120 символов';
  }
  
  // Телефон: 5-32 символов (опционально)
  if (phone && (phone.length < 5 || phone.length > 32)) {
    fields.phone = 'Телефон должен быть от 5 до 32 символов';
  }
  
  if (Object.keys(fields).length) throw ApiError.validation(fields);
  return { login, password, email, firstName, lastName, phone };
}


async function login(req, res) {
  const { login, password } = readCredentials(req.body);
  const user = await usersRepo.findByLogin(login);
  if (!user || !user.is_active) {
    throw ApiError.unauthorized('Неверный логин или пароль');
  }
  const ok = await bcrypt.compare(password, user.password_hash);
  if (!ok) throw ApiError.unauthorized('Неверный логин или пароль');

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

module.exports = { login, register, logout, me, csrf };
