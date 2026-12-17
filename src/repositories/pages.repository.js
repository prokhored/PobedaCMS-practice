const { query, queryOne } = require('../config/database');

async function findPublishedBySlug(slug) {
  return queryOne(
    `SELECT id, slug, title, content, sort_order, updated_at
       FROM pages WHERE slug = ? AND is_published = 1`,
    [slug],
  );
}

async function listPublished() {
  return query(
    `SELECT id, slug, title, sort_order, updated_at
       FROM pages WHERE is_published = 1 ORDER BY sort_order, id`,
  );
}

module.exports = { findPublishedBySlug, listPublished };
