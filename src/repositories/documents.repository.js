const { query, queryOne } = require('../config/database');

const COLUMNS = `d.id, d.title, d.category_id, d.house_id, d.doc_date, d.sort_order,
                 d.file_path, d.file_name, d.mime_type, d.file_size`;

const CATEGORY_JOIN = `LEFT JOIN document_categories c ON c.id = d.category_id`;
const SELECT_WITH_CATEGORY = `SELECT ${COLUMNS}, c.name AS category_name, c.slug AS category_slug
                                FROM documents d ${CATEGORY_JOIN}`;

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

module.exports = {
  findPage,
  countPage,
  findByHouse,
  findById,
  listCategories,
  findCategoryBySlug,
};
