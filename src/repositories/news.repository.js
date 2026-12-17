const { query, queryOne } = require('../config/database');

const LIST_COLUMNS = 'n.id, n.slug, n.title, n.excerpt, n.status, n.published_at';
const DETAIL_COLUMNS = `${LIST_COLUMNS}, n.content, n.source_url, n.created_at, n.updated_at`;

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


// ---------------------------------------------------------------- админка

// В админке видно и черновики: фильтр по статусу и нечёткий поиск по заголовку.
async function findAdmin({ limit, offset, status, q }) {
  const params = [];
  const where = [];

  if (status) {
    where.push('n.status = ?');
    params.push(status);
  }
  if (q) {
    where.push('(n.title LIKE ? OR n.excerpt LIKE ?)');
    params.push(`%${q}%`, `%${q}%`);
  }

  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const rows = await query(
    `SELECT ${DETAIL_COLUMNS}
       FROM news n
       ${clause}
      ORDER BY COALESCE(n.published_at, n.created_at) DESC, n.id DESC
      LIMIT ? OFFSET ?`,
    [...params, limit, offset],
  );
  return rows;
}

async function countAdmin({ status, q }) {
  const params = [];
  const where = [];

  if (status) {
    where.push('status = ?');
    params.push(status);
  }
  if (q) {
    where.push('(title LIKE ? OR excerpt LIKE ?)');
    params.push(`%${q}%`, `%${q}%`);
  }

  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const row = await queryOne(`SELECT COUNT(*) AS total FROM news ${clause}`, params);
  return Number(row.total);
}

async function findById(id) {
  return queryOne(`SELECT ${DETAIL_COLUMNS} FROM news n WHERE n.id = ?`, [id]);
}

async function slugExists(slug, exceptId = 0) {
  const row = await queryOne('SELECT id FROM news WHERE slug = ? AND id <> ?', [slug, exceptId]);
  return Boolean(row);
}

async function create(data) {
  const result = await query(
    `INSERT INTO news (slug, title, excerpt, content, source_url, status, published_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [data.slug, data.title, data.excerpt, data.content, data.source_url, data.status, data.published_at],
  );
  return result.insertId;
}

async function update(id, data) {
  await query(
    `UPDATE news
        SET slug = ?, title = ?, excerpt = ?, content = ?, source_url = ?, status = ?, published_at = ?
      WHERE id = ?`,
    [data.slug, data.title, data.excerpt, data.content, data.source_url, data.status, data.published_at, id],
  );
}

async function remove(id) {
  await query('DELETE FROM news WHERE id = ?', [id]);
}

// Теги новости заменяются целиком: старые связи удаляются, новые вставляются.
async function setTags(newsId, tagIds) {
  await query('DELETE FROM news_tag_links WHERE news_id = ?', [newsId]);
  if (!tagIds.length) return;
  const values = tagIds.map(() => '(?, ?)').join(', ');
  const params = tagIds.flatMap((tagId) => [newsId, tagId]);
  await query(`INSERT INTO news_tag_links (news_id, tag_id) VALUES ${values}`, params);
}

async function tagIdsByNewsId(newsId) {
  const rows = await query('SELECT tag_id FROM news_tag_links WHERE news_id = ?', [newsId]);
  return rows.map((row) => row.tag_id);
}

async function findTagByName(name) {
  return queryOne('SELECT id, name, slug FROM news_tags WHERE name = ?', [name]);
}

async function createTag({ name, slug }) {
  const result = await query('INSERT INTO news_tags (name, slug) VALUES (?, ?)', [name, slug]);
  return result.insertId;
}

async function tagSlugExists(slug) {
  const row = await queryOne('SELECT id FROM news_tags WHERE slug = ?', [slug]);
  return Boolean(row);
}

module.exports = {
  findPublished,
  countPublished,
  findPublishedBySlug,
  findPublishedById,
  tagsByNewsIds,
  listTags,
  findTagBySlug,
  findAdmin,
  countAdmin,
  findById,
  slugExists,
  create,
  update,
  remove,
  setTags,
  tagIdsByNewsId,
  findTagByName,
  createTag,
  tagSlugExists,
};
