require('dotenv').config({ quiet: true });

const crypto = require('crypto');
const session = require('express-session');
const MySQLStore = require('express-mysql-session')(session);

const SESSION_MAX_AGE = 8 * 60 * 60 * 1000; // 8 часов
const COOKIE_NAME = 'pobeda.sid';

// В production секрет обязателен: иначе после перезапуска все сессии станут
// недействительными, а подпись cookie можно подобрать.
function sessionSecret() {
  const secret = process.env.SESSION_SECRET;
  if (secret && secret.length >= 32) return secret;

  if (process.env.NODE_ENV === 'production') {
    throw new Error('SESSION_SECRET не задан: добавьте случайную строку не короче 32 символов в .env');
  }

  console.warn('[session] SESSION_SECRET не задан — использую временный ключ (только для разработки)');
  return crypto.randomBytes(32).toString('hex');
}

// Хранилище создаётся отдельно от middleware: приложению оно нужно,
// чтобы закрыть его при остановке, а тестам — чтобы процесс завершился.
function createSessionStore() {
  return new MySQLStore({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'pobeda',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'pobeda',
    charset: 'utf8mb4',
    // Таблица sessions создаётся в database/schema.sql.
    createDatabaseTable: false,
    schema: {
      tableName: 'sessions',
      columnNames: { session_id: 'session_id', expires: 'expires', data: 'data' },
    },
    expiration: SESSION_MAX_AGE,
    clearExpired: true,
    checkExpirationInterval: 15 * 60 * 1000,
  });
}

function createSessionMiddleware(store) {
  return session({
    name: COOKIE_NAME,
    secret: sessionSecret(),
    store,
    resave: false,
    saveUninitialized: false,
    rolling: true,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: SESSION_MAX_AGE,
    },
  });
}

module.exports = {
  createSessionStore,
  createSessionMiddleware,
  SESSION_MAX_AGE,
  COOKIE_NAME,
};
