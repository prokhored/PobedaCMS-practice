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

module.exports = { listActive, findActiveBySlug, findActiveById };
