const { query, queryOne } = require('../config/database');

const COLUMNS = `d.id, d.title, d.category_id, d.house_id, d.doc_date, d.sort_order,
                 d.file_path, d.file_name, d.mime_type, d.file_size`;

const CATEGORY_JOIN = `LEFT JOIN document_categories c ON c.id = d.category_id`;
const SELECT_WITH_CATEGORY = `SELECT ${COLUMNS}, c.name AS category_name, c.slug AS category_slug
                                FROM documents d ${CATEGORY_JOIN}`;

// Админке нужен ещё адрес дома, чтобы не подтягивать его отдельным запросом на каждую строку.
const HOUSE_JOIN = `LEFT JOIN houses h ON h.id = d.house_id`;
const SELECT_ADMIN = `SELECT ${COLUMNS}, c.name AS category_name, c.slug AS category_slug,
                             h.city AS house_city, h.street AS house_street,
                             h.house_number AS house_house_number, h.kind AS house_kind,
                             h.name AS house_name
                        FROM documents d ${CATEGORY_JOIN} ${HOUSE_JOIN}`;

// Документы разделов («Отчётность»): у них заполнен category_id, house_id пустой.
// Документы дома — наоборот. Оба набора живут в одной таблице, поэтому фильтры
// собираются в одном месте, а не дублируются в каждом запросе.
function buildFilter({ categorySlug, houseId }) {
  if (houseId) return { where: 'WHERE d.house_id = ?', params: [houseId] };
  if (categorySlug) {
    return { where: 'WHERE d.category_id IS NOT NULL AND c.slug = ?', params: [categorySlug] };
  }
  return { where: 'WHERE d.category_id IS NOT NULL', params: [] };
}

async function findPage({ limit, offset, categorySlug, houseId }) {
  const { where, params } = buildFilter({ categorySlug, houseId });
  return query(
    `${SELECT_WITH_CATEGORY} ${where}
      ORDER BY d.doc_date DESC, d.sort_order, d.id DESC
      LIMIT ? OFFSET ?`,
    [...params, limit, offset],
  );
}

async function countPage({ categorySlug, houseId }) {
  const { where, params } = buildFilter({ categorySlug, houseId });
  const row = await queryOne(
    `SELECT COUNT(*) AS total FROM documents d ${CATEGORY_JOIN} ${where}`,
    params,
  );
  return Number(row.total);
}

async function findByHouse(houseId) {
  return query(
    `${SELECT_WITH_CATEGORY} WHERE d.house_id = ? ORDER BY d.sort_order, d.id`,
    [houseId],
  );
}

async function findById(id) {
  return queryOne(`${SELECT_WITH_CATEGORY} WHERE d.id = ?`, [id]);
}

async function listCategories() {
  return query(
    `SELECT c.id, c.name, c.slug, c.sort_order, COUNT(d.id) AS documents_count
       FROM document_categories c
       LEFT JOIN documents d ON d.category_id = c.id
      GROUP BY c.id, c.name, c.slug, c.sort_order
      ORDER BY c.sort_order, c.id`,
  );
}

async function findCategoryBySlug(slug) {
  return queryOne('SELECT id, name, slug FROM document_categories WHERE slug = ?', [slug]);
}

// ---------------------------------------------------------------- админка

// В админке видно всё: и документы разделов, и документы домов.
async function findAdmin({ limit, offset, q, categoryId, houseId }) {
  const params = [];
  const where = [];
  if (q) {
    where.push('d.title LIKE ?');
    params.push(`%${q}%`);
  }
  if (categoryId) {
    where.push('d.category_id = ?');
    params.push(categoryId);
  }
  if (houseId) {
    where.push('d.house_id = ?');
    params.push(houseId);
  }

  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  return query(
    `${SELECT_ADMIN} ${clause}
      ORDER BY COALESCE(d.doc_date, '1000-01-01') DESC, d.sort_order, d.id DESC
      LIMIT ? OFFSET ?`,
    [...params, limit, offset],
  );
}

async function countAdmin({ q, categoryId, houseId }) {
  const params = [];
  const where = [];
  if (q) {
    where.push('d.title LIKE ?');
    params.push(`%${q}%`);
  }
  if (categoryId) {
    where.push('d.category_id = ?');
    params.push(categoryId);
  }
  if (houseId) {
    where.push('d.house_id = ?');
    params.push(houseId);
  }

  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const row = await queryOne(
    `SELECT COUNT(*) AS total FROM documents d ${CATEGORY_JOIN} ${clause}`,
    params,
  );
  return Number(row.total);
}

async function findCategoryById(id) {
  return queryOne('SELECT id, name, slug FROM document_categories WHERE id = ?', [id]);
}

async function create(data) {
  const result = await query(
    `INSERT INTO documents (title, category_id, house_id, doc_date, sort_order,
                            file_path, file_name, mime_type, file_size)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [data.title, data.category_id, data.house_id, data.doc_date, data.sort_order,
      data.file_path, data.file_name, data.mime_type, data.file_size],
  );
  return result.insertId;
}

async function update(id, data) {
  await query(
    `UPDATE documents
        SET title = ?, category_id = ?, house_id = ?, doc_date = ?, sort_order = ?,
            file_path = ?, file_name = ?, mime_type = ?, file_size = ?
      WHERE id = ?`,
    [data.title, data.category_id, data.house_id, data.doc_date, data.sort_order,
      data.file_path, data.file_name, data.mime_type, data.file_size, id],
  );
}

async function remove(id) {
  await query('DELETE FROM documents WHERE id = ?', [id]);
}

module.exports = {
  findPage,
  countPage,
  findByHouse,
  findById,
  listCategories,
  findCategoryBySlug,
  findAdmin,
  countAdmin,
  findCategoryById,
  create,
  update,
  remove,
};

