const { query, queryOne } = require('../config/database');

const COLUMNS = `id, slug, kind, name, city, street, house_number, year_built, floors,
                 total_area, cadastral_number, photo_path, debtors_file`;

async function listActive() {
  return query(`SELECT ${COLUMNS} FROM houses WHERE is_active = 1 ORDER BY sort_order, id`);
}

async function findActiveBySlug(slug) {
  return queryOne(`SELECT ${COLUMNS} FROM houses WHERE slug = ? AND is_active = 1`, [slug]);
}

async function findActiveById(id) {
  return queryOne(`SELECT ${COLUMNS} FROM houses WHERE id = ? AND is_active = 1`, [id]);
}

// ---------------------------------------------------------------- админка

async function findAdmin({ limit, offset, q, activeOnly }) {
  const params = [];
  const where = [];
  if (q) {
    where.push('(street LIKE ? OR house_number LIKE ? OR name LIKE ?)');
    params.push(`%${q}%`, `%${q}%`, `%${q}%`);
  }
  if (activeOnly) where.push('is_active = 1');

  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  return query(
    `SELECT ${COLUMNS}, is_active, sort_order, created_at, updated_at
       FROM houses ${clause}
      ORDER BY sort_order, id
      LIMIT ? OFFSET ?`,
    [...params, limit, offset],
  );
}

async function countAdmin({ q, activeOnly }) {
  const params = [];
  const where = [];
  if (q) {
    where.push('(street LIKE ? OR house_number LIKE ? OR name LIKE ?)');
    params.push(`%${q}%`, `%${q}%`, `%${q}%`);
  }
  if (activeOnly) where.push('is_active = 1');

  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const row = await queryOne(`SELECT COUNT(*) AS total FROM houses ${clause}`, params);
  return Number(row.total);
}

async function findById(id) {
  return queryOne(
    `SELECT ${COLUMNS}, is_active, sort_order, created_at, updated_at FROM houses WHERE id = ?`,
    [id],
  );
}

async function slugExists(slug, exceptId = 0) {
  const row = await queryOne('SELECT id FROM houses WHERE slug = ? AND id <> ?', [slug, exceptId]);
  return Boolean(row);
}

async function create(data) {
  const result = await query(
    `INSERT INTO houses (slug, kind, name, city, street, house_number, year_built, floors,
                         total_area, cadastral_number, photo_path, is_active, sort_order)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [data.slug, data.kind, data.name, data.city, data.street, data.house_number, data.year_built,
      data.floors, data.total_area, data.cadastral_number, data.photo_path, data.is_active, data.sort_order],
  );
  return result.insertId;
}

async function update(id, data) {
  await query(
    `UPDATE houses
        SET slug = ?, kind = ?, name = ?, city = ?, street = ?, house_number = ?, year_built = ?,
            floors = ?, total_area = ?, cadastral_number = ?, photo_path = ?, is_active = ?,
            sort_order = ?
      WHERE id = ?`,
    [data.slug, data.kind, data.name, data.city, data.street, data.house_number, data.year_built,
      data.floors, data.total_area, data.cadastral_number, data.photo_path, data.is_active,
      data.sort_order, id],
  );
}

async function remove(id) {
  await query('DELETE FROM houses WHERE id = ?', [id]);
}

async function countDocuments(houseId) {
  const row = await queryOne('SELECT COUNT(*) AS total FROM documents WHERE house_id = ?', [houseId]);
  return Number(row.total);
}

module.exports = {
  listActive,
  findActiveBySlug,
  findActiveById,
  findAdmin,
  countAdmin,
  findById,
  slugExists,
  create,
  update,
  remove,
  countDocuments,
};
