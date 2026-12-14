// HTTP-клиент для тестов: поднимает приложение на свободном порту, хранит cookie
// и умеет входить в админку. Работает поверх встроенного fetch.
require('dotenv').config({ quiet: true });

const { createApp } = require('../../src/app');
const database = require('../../src/config/database');
const rateLimit = require('../../src/utils/rate-limit');

async function startApp() {
  const app = createApp();
  const server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));

  const { port } = server.address();
  return {
    app,
    baseUrl: `http://127.0.0.1:${port}`,
    async close() {
      await new Promise((resolve) => server.close(resolve));
      await app.locals.sessionStore.close();
      await database.closePool();
    },
  };
}

// Счётчики лимитов живут в памяти процесса — между тестами их надо обнулять,
// иначе десятая заявка получит 429 независимо от проверяемого случая.
function resetLimiters() {
  rateLimit.clearAll();
}

function createClient(baseUrl) {
  const jar = new Map();

  function cookieHeader() {
    if (!jar.size) return undefined;
    return [...jar].map(([name, value]) => `${name}=${value}`).join('; ');
  }

  function storeCookies(response) {
    for (const raw of response.headers.getSetCookie()) {
      const [pair] = raw.split(';');
      const index = pair.indexOf('=');
      const name = pair.slice(0, index);
      const value = pair.slice(index + 1);
      if (value) jar.set(name, value);
      else jar.delete(name);
    }
  }

  async function raw(method, path, { json, form, body, headers = {}, redirect = 'manual' } = {}) {
    const options = { method, headers: { ...headers }, redirect };

    const cookie = cookieHeader();
    if (cookie) options.headers.cookie = cookie;

    if (json !== undefined) {
      options.headers['content-type'] = 'application/json';
      options.body = JSON.stringify(json);
    } else if (form !== undefined) {
      // multipart/form-data: boundary выставляет сам fetch.
      options.body = form;
    } else if (body !== undefined) {
      options.body = body;
    }

    const response = await fetch(`${baseUrl}${path}`, options);
    storeCookies(response);
    return response;
  }

  async function request(method, path, options = {}) {
    const response = await raw(method, path, options);
    const type = response.headers.get('content-type') || '';
    const body = type.includes('application/json')
      ? await response.json()
      : await response.text();
    return { status: response.status, headers: response.headers, body };
  }

  const client = {
    raw,
    request,
    get: (path, options) => request('GET', path, options),
    post: (path, options) => request('POST', path, options),
    put: (path, options) => request('PUT', path, options),
    patch: (path, options) => request('PATCH', path, options),
    del: (path, options) => request('DELETE', path, options),
    cookies: jar,
    csrfToken: null,

    async fetchCsrf() {
      const { body } = await request('GET', '/api/auth/csrf');
      client.csrfToken = body.data.csrf_token;
      return client.csrfToken;
    },

    // Вход в админку. Возвращает ответ сервера: тесты проверяют и неудачные попытки.
    async login(login = 'admin', password = 'TestParol123') {
      const token = await client.fetchCsrf();
      const response = await request('POST', '/api/auth/login', {
        json: { login, password },
        headers: { 'x-csrf-token': token },
      });
      if (response.body?.data?.csrf_token) client.csrfToken = response.body.data.csrf_token;
      return response;
    },

    withCsrf(headers = {}) {
      return { ...headers, 'x-csrf-token': client.csrfToken };
    },
  };

  return client;
}

module.exports = { startApp, createClient, resetLimiters };
