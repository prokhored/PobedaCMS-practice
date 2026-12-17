// Подготовка базы для тестов. Отдельной БД нет — у пользователя pobeda права
// только на свою схему, поэтому перед каждым файлом тестов таблицы пересоздаются
// и заполняются tests/fixtures.sql, а после прогона возвращаются демо-данные.
require('dotenv').config({ quiet: true });

const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');

const ROOT = path.join(__dirname, '..', '..');

function connectionOptions() {
  return {
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'pobeda',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'pobeda',
    charset: 'utf8mb4',
    // Файлы со схемой и фикстурами содержат несколько запросов.
    multipleStatements: true,
  };
}

async function withConnection(callback) {
  const connection = await mysql.createConnection(connectionOptions());
  try {
    return await callback(connection);
  } finally {
    await connection.end();
  }
}

async function applySqlFile(relativePath) {
  const sql = fs.readFileSync(path.join(ROOT, relativePath), 'utf8');
  await withConnection((connection) => connection.query(sql));
}

async function resetToFixtures() {
  await applySqlFile('database/schema.sql');
  await applySqlFile('tests/fixtures.sql');
}

async function restoreDemoData() {
  await applySqlFile('database/schema.sql');
  await applySqlFile('database/seed.sql');
}

// seed.sql намеренно не создаёт сотрудников: пароль задаётся вручную через
// npm run create-admin. Без этой пары после каждого прогона тестов вход в админку
// пропадал бы, поэтому список пользователей снимается до тестов и возвращается после.
async function snapshotUsers() {
  try {
    return await withConnection(async (connection) => {
      const [rows] = await connection.query(
        `SELECT id, login, password_hash, role, is_active, created_at, last_login_at
           FROM users ORDER BY id`,
      );
      return rows;
    });
  } catch {
    // Таблицы может не быть (первый запуск на чистой базе) — тогда и сохранять нечего.
    return [];
  }
}

async function restoreUsers(rows) {
  if (!rows.length) return;
  await withConnection(async (connection) => {
    // Таблица пустая, поэтому id вставляются прежние: на них ссылаются
    // обработанные заявки и история статусов.
    const values = rows.map((row) => [
      row.id, row.login, row.password_hash, row.role,
      row.is_active, row.created_at, row.last_login_at,
    ]);
    await connection.query(
      `INSERT INTO users (id, login, password_hash, role, is_active, created_at, last_login_at)
       VALUES ?`,
      [values],
    );
  });
}

module.exports = { resetToFixtures, restoreDemoData, snapshotUsers, restoreUsers };
