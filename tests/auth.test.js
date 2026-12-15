// Авторизация админки: CSRF, вход, выход и защита от перебора.
const test = require('node:test');
const assert = require('node:assert/strict');

const { resetToFixtures } = require('./support/db');
const { startApp, createClient, resetLimiters } = require('./support/client');
const database = require('../src/config/database');

let app;
let client;

test.before(async () => {
  await resetToFixtures();
  app = await startApp();
  client = createClient(app.baseUrl);
});

test.after(async () => {
  await app.close();
});

test.beforeEach(() => {
  resetLimiters();
});

test('csrf: выдаёт токен и сессионную cookie с защитными флагами', async () => {
  const { status, body } = await client.get('/api/auth/csrf');
  assert.equal(status, 200);
  assert.match(body.data.csrf_token, /^[a-f0-9]{64}$/);
  assert.equal(client.cookies.has('pobeda.sid'), true);

  const { headers } = await client.raw('GET', '/api/auth/csrf');
  const cookie = headers.getSetCookie().find((value) => value.startsWith('pobeda.sid='));
  assert.match(cookie, /HttpOnly/i);
  assert.match(cookie, /SameSite=Lax/i);
  // Локально HTTPS нет, поэтому Secure в cookie появляется только в production.
  assert.doesNotMatch(cookie, /;\s*Secure/i);
});

test('вход без CSRF-токена отклоняется', async () => {
  const fresh = createClient(app.baseUrl);
  await fresh.fetchCsrf();
  const { status, body } = await fresh.post('/api/auth/login', {
    json: { login: 'admin', password: 'TestParol123' },
  });
  assert.equal(status, 403);
  assert.equal(body.error.code, 'forbidden');
});

test('вход: пустые поля и неверные данные дают одинаковый текст', async () => {
  const token = await client.fetchCsrf();

  const empty = await client.post('/api/auth/login', {
    json: { login: '  ', password: '' },
    headers: { 'x-csrf-token': token },
  });
  assert.equal(empty.status, 400);
  assert.deepEqual(Object.keys(empty.body.error.fields).sort(), ['login', 'password']);

  const wrong = await client.post('/api/auth/login', {
    json: { login: 'admin', password: 'ne-tot-parol' },
    headers: { 'x-csrf-token': client.csrfToken },
  });
  assert.equal(wrong.status, 401);
  assert.equal(wrong.body.error.message, 'Неверный логин или пароль');
  // По ответу нельзя понять, существует ли логин.
  assert.equal(wrong.body.error.fields, undefined);

  const unknown = await client.post('/api/auth/login', {
    json: { login: 'net-takogo', password: 'TestParol123' },
    headers: { 'x-csrf-token': client.csrfToken },
  });
  assert.equal(unknown.status, 401);
  assert.equal(unknown.body.error.message, wrong.body.error.message);
});

test('вход: отключённый пользователь не проходит', async () => {
  const response = await client.login('disabled', 'TestParol123');
  assert.equal(response.status, 401);
  assert.equal(response.body.error.code, 'unauthorized');
});

test('вход и /me: сессия, токен, роль', async () => {
  const response = await client.login();
  assert.equal(response.status, 200);
  assert.equal(response.body.data.user.id, 1);
  assert.equal(response.body.data.user.login, 'admin');
  assert.equal(response.body.data.user.role, 'admin');
  assert.match(response.body.data.csrf_token, /^[a-f0-9]{64}$/);

  const me = await client.get('/api/auth/me');
  assert.equal(me.status, 200);
  assert.equal(me.body.data.user.login, 'admin');
  assert.equal(me.body.data.csrf_token, response.body.data.csrf_token);
});

test('вход обновляет last_login_at', async () => {
  await database.query('UPDATE users SET last_login_at = NULL WHERE id = 1');
  await client.login();

  const row = await database.queryOne('SELECT last_login_at FROM users WHERE id = 1');
  assert.ok(row.last_login_at, 'дата последнего входа должна заполниться');
});

test('/me без сессии и выход', async () => {
  const anonymous = createClient(app.baseUrl);
  const me = await anonymous.get('/api/auth/me');
  assert.equal(me.status, 401);

  await client.login();

  const noCsrf = await client.post('/api/auth/logout');
  assert.equal(noCsrf.status, 403);

  const logout = await client.post('/api/auth/logout', { headers: client.withCsrf() });
  assert.equal(logout.status, 200);
  assert.equal(logout.body.data.ok, true);

  const afterLogout = await client.get('/api/auth/me');
  assert.equal(afterLogout.status, 401);
});

test('перебор пароля: шесть попыток подряд получают 429', async () => {
  const token = await client.fetchCsrf();
  const attempt = (password) => client.post('/api/auth/login', {
    json: { login: 'admin', password },
    headers: { 'x-csrf-token': token },
  });

  for (let index = 0; index < 5; index += 1) {
    const response = await attempt(`wrong-${index}`);
    assert.equal(response.status, 401, `попытка ${index + 1} должна быть 401`);
  }

  const blocked = await attempt('TestParol123');
  assert.equal(blocked.status, 429);
  assert.equal(blocked.body.error.code, 'too_many_requests');
  const retryAfter = Number(blocked.headers.get('retry-after'));
  assert.ok(retryAfter > 0 && retryAfter <= 15 * 60);
});

test('удачный вход сбрасывает счётчик неудачных попыток', async () => {
  const token = await client.fetchCsrf();
  for (let index = 0; index < 4; index += 1) {
    await client.post('/api/auth/login', {
      json: { login: 'admin', password: 'wrong' },
      headers: { 'x-csrf-token': token },
    });
  }

  const ok = await client.login();
  assert.equal(ok.status, 200);

  // После сброса снова доступны пять неудачных попыток, а не одна.
  await client.post('/api/auth/logout', { headers: client.withCsrf() });
  const fresh = createClient(app.baseUrl);
  for (let index = 0; index < 5; index += 1) {
    const response = await fresh.post('/api/auth/login', {
      json: { login: 'admin', password: 'wrong' },
      headers: { 'x-csrf-token': await fresh.fetchCsrf() },
    });
    assert.equal(response.status, 401);
  }
});

test('страница админки закрыта без сессии', async () => {
  const anonymous = createClient(app.baseUrl);

  for (const path of ['/admin', '/admin/', '/admin/index.html']) {
    const response = await anonymous.raw('GET', path);
    assert.equal(response.status, 302, path);
    assert.equal(response.headers.get('location'), '/admin/login.html');
  }

  // Форма входа и её скрипты доступны всегда.
  assert.equal((await anonymous.raw('GET', '/admin/login.html')).status, 200);

  await client.login();
  assert.equal((await client.raw('GET', '/admin/index.html')).status, 200);
});
