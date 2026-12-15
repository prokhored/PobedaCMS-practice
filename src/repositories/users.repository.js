const { query, queryOne } = require('../config/database');

const PUBLIC_COLUMNS = 'u.id, u.login, u.role, u.is_active, u.email, u.first_name, u.last_name, u.phone, u.created_at, u.last_login_at';

function findByLogin(login) {
  return queryOne(
    `SELECT ${PUBLIC_COLUMNS}, u.password_hash FROM users u WHERE u.login = ?`,
    [login],
  );
}

function findById(id) {
  return queryOne(`SELECT ${PUBLIC_COLUMNS} FROM users u WHERE u.id = ?`, [id]);
}

async function touchLastLogin(id) {
  await query('UPDATE users SET last_login_at = NOW() WHERE id = ?', [id]);
}

async function create({ login, passwordHash, email = null, firstName = null, lastName = null, phone = null, role = 'admin' }) {
  const result = await query(
    'INSERT INTO users (login, password_hash, email, first_name, last_name, phone, role) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [login, passwordHash, email, firstName, lastName, phone, role],
  );
  return result.insertId;
}

async function countAll() {
  const row = await queryOne('SELECT COUNT(*) AS total FROM users');
  return Number(row.total);
}

module.exports = { findByLogin, findById, touchLastLogin, create, countAll };
