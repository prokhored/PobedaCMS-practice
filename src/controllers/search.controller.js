const searchRepo = require('../repositories/search.repository');
const housesService = require('../services/houses.service');
const { ApiError } = require('../utils/api-error');

const MIN_LENGTH = 2;
const MAX_LENGTH = 100;
const PER_SECTION_LIMIT = 5;

// Поиск без полнотекстового индекса: LIKE по заголовку и тексту.
// Для объёма демо-данных этого достаточно, для реального сайта понадобился бы FULLTEXT.
async function search(req, res) {
  const term = String(req.query.q ?? '').trim();

  if (term.length < MIN_LENGTH) {
    throw ApiError.badRequest(`Введите минимум ${MIN_LENGTH} символа для поиска`);
  }
  if (term.length > MAX_LENGTH) {
    throw ApiError.badRequest(`Слишком длинный запрос: не больше ${MAX_LENGTH} символов`);
  }

  const [news, pages, houses] = await Promise.all([
    searchRepo.news(term, PER_SECTION_LIMIT),
    searchRepo.pages(term, PER_SECTION_LIMIT),
    searchRepo.houses(term, PER_SECTION_LIMIT),
  ]);

  const data = [
    ...news.map((row) => ({
      type: 'news',
      title: row.title,
      excerpt: row.excerpt,
      url: `/news-item.html?id=${row.id}`,
      date: row.published_at,
    })),
    // Все информационные страницы выведены блоками на /residents.html — ссылаемся на якорь.
    ...pages.map((row) => ({
      type: 'page',
      title: row.title,
      excerpt: null,
      url: `/residents.html#${row.slug}`,
      date: null,
    })),
    ...houses.map((row) => ({
      type: 'house',
      title: housesService.title(row),
      excerpt: null,
      url: `/house.html?slug=${encodeURIComponent(row.slug)}`,
      date: null,
    })),
  ];

  res.json({ data, meta: { query: term, total: data.length } });
}

module.exports = { search };
