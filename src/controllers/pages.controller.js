const pagesRepo = require('../repositories/pages.repository');
const { parseSlug } = require('../utils/params');
const { ApiError } = require('../utils/api-error');

async function list(req, res) {
  const rows = await pagesRepo.listPublished();
  res.json({ data: rows });
}

async function detail(req, res) {
  const slug = parseSlug(req.params.slug, 'Slug страницы');
  const page = await pagesRepo.findPublishedBySlug(slug);
  if (!page) throw ApiError.notFound('Страница не найдена');

  res.json({ data: page });
}

module.exports = { list, detail };
