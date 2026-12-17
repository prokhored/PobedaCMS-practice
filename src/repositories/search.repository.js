const { query } = require('../config/database');

// Экранируем служебные символы LIKE, иначе запрос «100%» начнёт искать по шаблону.
function toLikePattern(value) {
  return `%${value.replace(/[\\%_]/g, (ch) => `\\${ch}`)}%`;
}

async function news(term, limit) {
  const pattern = toLikePattern(term);
  return query(
    `SELECT id, slug, title, excerpt, published_at
       FROM news
      WHERE status = 'published' AND (title LIKE ? OR content LIKE ?)
      ORDER BY published_at DESC, id DESC
      LIMIT ?`,
    [pattern, pattern, limit],
  );
}

async function pages(term, limit) {
  const pattern = toLikePattern(term);
  return query(
    `SELECT id, slug, title
       FROM pages
      WHERE is_published = 1 AND (title LIKE ? OR content LIKE ?)
      ORDER BY sort_order, id
      LIMIT ?`,
    [pattern, pattern, limit],
  );
}

async function houses(term, limit) {
  const pattern = toLikePattern(term);
  return query(
    `SELECT id, slug, kind, name, city, street, house_number
       FROM houses
      WHERE is_active = 1 AND CONCAT_WS(' ', city, street, house_number, name) LIKE ?
      ORDER BY sort_order, id
      LIMIT ?`,
    [pattern, limit],
  );
}

module.exports = { news, pages, houses, toLikePattern };
