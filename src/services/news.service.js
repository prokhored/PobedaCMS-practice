const repo = require('../repositories/news.repository');

function toPublic(news, tags = []) {
  return {
    id: news.id,
    slug: news.slug,
    title: news.title,
    excerpt: news.excerpt,
    published_at: news.published_at,
    tags,
  };
}

// Теги подтягиваются одним запросом на весь список и раскладываются по id новости.
async function withTags(rows) {
  const map = await repo.tagsByNewsIds(rows.map((row) => row.id));
  return rows.map((row) => toPublic(row, map.get(row.id) || []));
}

async function oneWithTags(row) {
  const map = await repo.tagsByNewsIds([row.id]);
  return toPublic(row, map.get(row.id) || []);
}

module.exports = { toPublic, withTags, oneWithTags };
