const newsRepo = require('../repositories/news.repository');
const newsService = require('../services/news.service');
const { parsePagination, paginationMeta } = require('../utils/pagination');
const { parseSlug, parseId } = require('../utils/params');
const { ApiError } = require('../utils/api-error');

async function list(req, res) {
  const pagination = parsePagination(req.query);
  const tagSlug = req.query.tag ? parseSlug(req.query.tag, 'Тег') : null;

  if (tagSlug) {
    const tag = await newsRepo.findTagBySlug(tagSlug);
    if (!tag) throw ApiError.notFound('Тег не найден');
  }

  const [rows, total] = await Promise.all([
    newsRepo.findPublished({ ...pagination, tagSlug }),
    newsRepo.countPublished({ tagSlug }),
  ]);

  res.json({
    data: await newsService.withTags(rows),
    meta: { ...paginationMeta(pagination, total), tag: tagSlug },
  });
}

async function detail(req, res) {
  // Ссылки на новости в интерфейсе идут по id (/news-item.html?id=), но API
  // принимает и slug — чисто цифровой параметр однозначно трактуется как id.
  const key = String(req.params.slug ?? '').trim();
  const numeric = /^\d+$/.test(key);

  const row = numeric
    ? await newsRepo.findPublishedById(parseId(key, 'Идентификатор новости'))
    : await newsRepo.findPublishedBySlug(parseSlug(key, 'Slug новости'));
  if (!row) throw ApiError.notFound('Новость не найдена');

  res.json({ data: { ...(await newsService.oneWithTags(row)), content: row.content, source_url: row.source_url } });
}

async function tags(req, res) {
  const rows = await newsRepo.listTags();
  res.json({
    data: rows.map((row) => ({ ...row, news_count: Number(row.news_count) })),
  });
}

module.exports = { list, detail, tags };
