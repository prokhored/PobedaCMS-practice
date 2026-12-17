const { query, queryOne } = require('../config/database');

const COLUMNS = `a.id, a.public_id, a.full_name, a.phone, a.house_id, a.address_text,
                 a.category, a.message, a.scheduled_at, a.consent, a.status, a.processed_by,
                 a.processed_at, a.created_at, a.updated_at`;

// В админке нужен адрес дома и логин оператора — берём их сразу в запросе,
// чтобы не делать по запросу на каждую строку списка.
const SELECT_ADMIN = `SELECT ${COLUMNS},
                             h.city AS house_city, h.street AS house_street,
                             h.house_number AS house_house_number, h.kind AS house_kind,
                             h.name AS house_name,
                             u.login AS processed_login
                        FROM appeals a
                        LEFT JOIN houses h ON h.id = a.house_id
                        LEFT JOIN users u ON u.id = a.processed_by`;

function buildFilter({ status, category, q, houseId }) {
  const where = [];
  const params = [];

  if (status) {
    where.push('a.status = ?');
    params.push(status);
  }
  if (category) {
    where.push('a.category = ?');
    params.push(category);
  }
  if (houseId) {
    where.push('a.house_id = ?');
    params.push(houseId);
  }
  if (q) {
    // Ищем по номеру обращения, ФИО и телефону — оператор приходит с любым из них.
    where.push('(a.public_id LIKE ? OR a.full_name LIKE ? OR a.phone LIKE ?)');
    params.push(`%${q}%`, `%${q}%`, `%${q}%`);
  }

  return { clause: where.length ? `WHERE ${where.join(' AND ')}` : '', params };
}

async function findAdmin({ limit, offset, ...filters }) {
  const { clause, params } = buildFilter(filters);
  return query(
    `${SELECT_ADMIN} ${clause}
      ORDER BY a.created_at DESC, a.id DESC
      LIMIT ? OFFSET ?`,
    [...params, limit, offset],
  );
}

async function countAdmin(filters) {
  const { clause, params } = buildFilter(filters);
  const row = await queryOne(`SELECT COUNT(*) AS total FROM appeals a ${clause}`, params);
  return Number(row.total);
}

async function findById(id) {
  return queryOne(`${SELECT_ADMIN} WHERE a.id = ?`, [id]);
}

async function publicIdExists(publicId) {
  const row = await queryOne('SELECT id FROM appeals WHERE public_id = ?', [publicId]);
  return Boolean(row);
}

async function create(data) {
  const result = await query(
    `INSERT INTO appeals (public_id, full_name, phone, house_id, address_text,
                          category, message, scheduled_at, consent, status, source_ip, user_agent)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'new', INET6_ATON(?), ?)`,
    [
      data.public_id, data.full_name, data.phone, data.house_id, data.address_text,
      data.category, data.message, data.scheduled_at || null,
      data.consent ? 1 : 0,
      data.source_ip || null, data.user_agent || null,
    ],
  );
  return result.insertId;
}

async function updateStatus(id, { status, processedBy, processedAt }) {
  await query(
    `UPDATE appeals
        SET status = ?, processed_by = ?, processed_at = ?
      WHERE id = ?`,
    [status, processedBy, processedAt, id],
  );
}

async function addHistory({ appealId, status, comment, changedBy }) {
  await query(
    `INSERT INTO appeal_status_history (appeal_id, status, comment, changed_by)
     VALUES (?, ?, ?, ?)`,
    [appealId, status, comment || null, changedBy || null],
  );
}

async function findHistory(appealId) {
  return query(
    `SELECT ash.id, ash.status, ash.comment, ash.changed_at, u.login AS changed_login
       FROM appeal_status_history ash
       LEFT JOIN users u ON u.id = ash.changed_by
      WHERE ash.appeal_id = ?
      ORDER BY ash.changed_at, ash.id`,
    [appealId],
  );
}

// Счётчики по статусам для шапки раздела — одним запросом вместо четырёх.
async function countByStatus() {
  const rows = await query(
    `SELECT status, COUNT(*) AS total
       FROM appeals
      GROUP BY status`,
  );
  const totals = { all: 0, new: 0, in_progress: 0, done: 0, rejected: 0 };
  rows.forEach((row) => {
    const value = Number(row.total);
    totals[row.status] = value;
    totals.all += value;
  });
  return totals;
}

module.exports = {
  findAdmin,
  countAdmin,
  findById,
  publicIdExists,
  create,
  updateStatus,
  addHistory,
  findHistory,
  countByStatus,
};
