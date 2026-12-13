const { query, queryOne } = require('../config/database');

const LIST_COLUMNS = 'n.id, n.slug, n.title, n.excerpt, n.status, n.published_at';
const DETAIL_COLUMNS = `${LIST_COLUMNS}, n.content, n.created_at, n.updated_at`;

// Список только опубликованных новостей. Фильтр по тегу — по slug тега.
async function findPublished({ limit, offset, tagSlug }) {
  const params = [];
  let sql = `SELECT ${LIST_COLUMNS} FROM news n`;
  let where = "WHERE n.status = 'published'";

  if (tagSlug) {
    sql += ' JOIN news_tag_links l ON l.news_id = n.id JOIN news_tags t ON t.id = l.tag_id';
    where += ' AND t.slug = ?';
    params.push(tagSlug);
  }

  sql += ` ${where} ORDER BY n.published_at DESC, n.id DESC LIMIT ? OFFSET ?`;
  params.push(limit, offset);
  return query(sql, params);
}

async function countPublished({ tagSlug }) {
  let sql = 'SELECT COUNT(*) AS total FROM news n';
  const params = [];
  let where = "WHERE n.status = 'published'";

  if (tagSlug) {
    sql += ' JOIN news_tag_links l ON l.news_id = n.id JOIN news_tags t ON t.id = l.tag_id';
    where += ' AND t.slug = ?';
    params.push(tagSlug);
  }

  const row = await queryOne(`${sql} ${where}`, params);
  return Number(row.total);
}

async function findPublishedBySlug(slug) {
  return queryOne(
    `SELECT ${DETAIL_COLUMNS} FROM news n WHERE n.slug = ? AND n.status = 'published'`,
    [slug],
  );
}

async function findPublishedById(id) {
  return queryOne(
    `SELECT ${DETAIL_COLUMNS} FROM news n WHERE n.id = ? AND n.status = 'published'`,
    [id],
  );
}

// Теги возвращаются отдельным запросом и раскладываются по новостям в сервисе:
// так не нужен разбор GROUP_CONCAT и лишние кавычки в SQL.
async function tagsByNewsIds(ids) {
  if (!ids.length) return new Map();
  const placeholders = ids.map(() => '?').join(', ');
  const rows = await query(
    `SELECT l.news_id, t.id, t.name, t.slug
       FROM news_tag_links l
       JOIN news_tags t ON t.id = l.tag_id
      WHERE l.news_id IN (${placeholders})
      ORDER BY t.name`,
    ids,
  );

  const map = new Map();
  for (const row of rows) {
    if (!map.has(row.news_id)) map.set(row.news_id, []);
    map.get(row.news_id).push({ id: row.id, name: row.name, slug: row.slug });
  }
  return map;
}

async function listTags() {
  return query(
    `SELECT t.id, t.name, t.slug, COUNT(l.news_id) AS news_count
       FROM news_tags t
       LEFT JOIN news_tag_links l ON l.tag_id = t.id
       LEFT JOIN news n ON n.id = l.news_id AND n.status = 'published'
      GROUP BY t.id, t.name, t.slug
      ORDER BY t.name`,
  );
}

async function findTagBySlug(slug) {
  return queryOne('SELECT id, name, slug FROM news_tags WHERE slug = ?', [slug]);
}

module.exports = {
  findPublished,
  countPublished,
  findPublishedBySlug,
  findPublishedById,
  tagsByNewsIds,
  listTags,
  findTagBySlug,
};
