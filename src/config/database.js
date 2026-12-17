const mysql = require('mysql2/promise');

// Один пул на процесс: соединения переиспользуются, а не открываются на каждый запрос.
const pool = mysql.createPool({
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER || 'pobeda',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'pobeda',
  charset: 'utf8mb4',
  waitForConnections: true,
  connectionLimit: Number(process.env.DB_POOL_SIZE) || 10,
  queueLimit: 0,
  // Даты возвращаем строками: иначе mysql2 превращает их в Date,
  // и при сериализации в JSON время уезжает в UTC.
  dateStrings: true,
  timezone: 'local',
});

// execute() использует подготовленные запросы — параметры не попадают в текст SQL.
async function query(sql, params = []) {
  const [rows] = await pool.execute(sql, params);
  return rows;
}

async function queryOne(sql, params = []) {
  const rows = await query(sql, params);
  return rows.length ? rows[0] : null;
}

async function transaction(fn) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const result = await fn(conn);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

async function healthCheck() {
  const row = await queryOne('SELECT DATABASE() AS db, VERSION() AS version, NOW() AS now');
  return row;
}

async function closePool() {
  await pool.end();
}

module.exports = { pool, query, queryOne, transaction, healthCheck, closePool };
